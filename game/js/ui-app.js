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
    'opp.easy': 'Easy', 'opp.normal': 'Normal', 'opp.hard': 'Hard', 'opp.friend': 'vs Friend',
    'play.opponent': 'Opponent', 'play.army': 'Army',
    'army.tokugawa': 'Tokugawa', 'army.maurya': 'Maurya', 'army.random': 'Random',
    'army.tokugawa.full': 'Tokugawa Shogunate', 'army.maurya.full': 'Maurya Empire', 'army.title': 'ARMY',
    'howto.title': 'HOW TO WIN', 'howto.r1': 'Troops move like chess pieces', 'howto.r2': 'Tap an enemy to attack. Roll 7+ to hit',
    'howto.r3': 'Defeat the King, or lead when time runs out', 'howto.more': 'How to play',
    'howto.c1.t': 'Moves', 'howto.c1.b': 'Troops move like chess pieces. A pawn on the far row becomes a Queen.',
    'howto.c2.t': 'The Scale', 'howto.c2.b': 'MISS: nothing. CLASH: both lose 1 ❤. HIT: they lose ⚔ hearts. CRIT: instant K.O.',
    'howto.c3.t': 'Bonuses', 'howto.c3.b': 'Each ★ adds 5%. The % on an enemy already counts everything.',
    'howto.c4.t': 'Clock & points', 'howto.c4.b': '5:00 per match. Beat the King to win at once. At 0:00 captures score ♟1 ♞3 ♝3 ♜5 ♛9, then the Kings duel for +5.',
    'howto.c5.t': 'Stars', 'howto.c5.b': 'A K.O. earns a ★. At ★★★ a troop becomes a Legend: +1 ❤.',
    'howto.c6.t': 'King\'s Armour', 'howto.c6.b': 'An unhurt King can\'t be K.O.\'d in one blow.',
    'howto.c7.t': 'Elixir', 'howto.c7.b': '+1 each turn. Full bar = one ⚡ SPECIAL attack.',
    'howto.c8.t': 'Throw the die', 'howto.c8.b': 'Hold the button. Let go on gold: +5%.',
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
  /* V52:speed (round 3) — a selector is parsed once (tag, class string, id), not by two regexes per element: the battle
     screen builds ~250 elements in its mount task */
  var HSEL = {};
  function hsel(sel) {
    var c = HSEL[sel];
    if (c) return c;
    var m = String(sel).match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i) || [], cls = [], id = '';
    (m[2] || '').replace(/([.#])([\w-]+)/g, function (x, k, v) { if (k === '.') { if (cls.indexOf(v) < 0) cls.push(v); } else id = v; });
    return (HSEL[sel] = { tag: m[1] || 'div', cls: cls.join(' '), id: id });
  }
  function h(sel, attrs) {
    var hs = hsel(sel);
    var el = document.createElement(hs.tag);
    if (hs.cls) el.className = hs.cls;
    if (hs.id) el.id = hs.id;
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
  /** V4 §3.6: segmented HP bar (one rounded segment per ❤ up to 8, dense ticks above), data-hp / data-max / data-st.
      bar._set(hp, max?) redraws; o = {armour: true|false|null, testid, cls, dense: n} */
  function hpBar(hp, max, o) {
    o = o || {};
    var bar = h('div.hpbar' + (o.cls ? '.' + o.cls : ''), { 'data-testid': o.testid || 'hpbar' });
    bar._set = function (n, mx) {
      mx = mx == null ? (+bar.dataset.max || max) : mx; n = Math.max(0, Math.min(n, mx));
      if (bar.children.length !== mx) { bar.innerHTML = ''; for (var i = 0; i < mx; i++) bar.appendChild(h('i')); }
      bar.classList.toggle('dense', mx > (o.dense || 8));
      Array.prototype.forEach.call(bar.children, function (c, i) { c.classList.toggle('on', i < n); c.classList.remove('flash', 'ghost'); });
      var f = mx ? n / mx : 0;
      bar.dataset.hp = String(n); bar.dataset.max = String(mx);
      bar.dataset.st = f <= 0.25 || (n === 1 && mx >= 2) ? 'low' : f <= 0.5 ? 'mid' : 'hi';
    };
    bar._set(hp, max);
    if (o.armour != null) bar.classList.toggle('armour', !!o.armour);
    return bar;
  }
  var BADGE_KINDS = [['star', 'kos'], ['drop', 'wounds'], ['shield', 'blocks']];
  /** V4 §3.6 / O5: small emoji pills ⭐ K.O.s · 🩸 wounds · 🛡 blocks. o.zeros: show zero counts greyed (card / left panel).
      row._set(piece) redraws; row._earn(kind) pops one pill with a gold glow. */
  function badgeRow(p, o) {
    o = o || {};
    var row = h('div.bdgs' + (o.cls ? '.' + o.cls : ''), { 'data-testid': o.testid || 'plate-badges' });
    var pills = {};
    // V2 (docs/V2-mechanics.md §8): o.none — no V1 pills (a V2 piece shows its own badges in the same row)
    (o.none ? [] : BADGE_KINDS).forEach(function (bk) {
      var b = h('span.bdg.k-' + bk[0], { 'data-testid': 'badge-' + bk[0], 'data-n': '0', title: T('badge.' + bk[0]) });
      if (BC.glyphs) BC.glyphs.put(b, BC.glyphs.badge(bk[0], 0));
      b.appendChild(h('b', '0'));
      pills[bk[0]] = b; row.appendChild(b);
    });
    row._set = function (q, counts) {
      BADGE_KINDS.forEach(function (bk) {
        if (!pills[bk[0]]) return;
        var n = counts && counts[bk[0]] != null ? counts[bk[0]] : ((q && q[bk[1]]) || 0), b = pills[bk[0]];
        b.dataset.n = String(n); b.lastChild.textContent = String(n);
        b.classList.toggle('zero', !n); b.hidden = !n && !o.zeros;
      });
    };
    row._earn = function (kind, n, rm) {
      var b = pills[kind]; if (!b) return null;
      b.dataset.n = String(n); b.lastChild.textContent = String(n); b.hidden = false; b.classList.remove('zero');
      b.classList.add('new'); setTimeout(function () { b.classList.remove('new'); }, 900);
      if (!rm && b.animate) b.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.3)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      return b;
    };
    row._pill = function (kind) { return pills[kind]; };
    row._set(p);
    return row;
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
    maurya: { K: 'in-king', Q: 'in-queen', N: 'in-elephant', B: 'in-archer', R: 'in-mace-warrior', P: 'in-warrior' },
    china: { K: 'china-king', Q: 'china-queen', N: 'china-knight', B: 'china-bishop', R: 'china-rook', P: 'china-pawn' }
  };
  /** the playable armies, in hub order (V3 §2.1 ARMY_IDS; a new army in data.js shows up here with no code change) */
  function armyIds() {
    var D = BC.data || {};
    var ids = Array.isArray(D.ARMY_IDS) && D.ARMY_IDS.length ? D.ARMY_IDS.slice() : Object.keys(D.ARMIES || { tokugawa: 1, maurya: 1 });
    return ids.filter(function (id) { var a = D.ARMIES && D.ARMIES[id]; return !a || !!a.pieces8; });
  }
  /** team colour id of an army: ARMIES[id].team ('tk' | 'mr' | 'cn' | …) */
  function teamOf(army) {
    var a = BC.data && BC.data.ARMIES && BC.data.ARMIES[army];
    if (a && a.team) return a.team;
    return army === 'maurya' ? 'mr' : army === 'china' ? 'cn' : 'tk';
  }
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
    if (!r && !p.skin && p.rid && BC.data && BC.data.ROSTER) {      // lesson / mission pieces carry 'army.slot'
      var rp = String(p.rid).split('.'); r = (BC.data.ROSTER[rp[0]] || {})[rp[1]] || null;
    }
    var army = p.army in FALLBACK_ART ? p.army : (String(p.skin || '').indexOf('in-') >= 0 ? 'maurya' : 'tokugawa');
    var cls = p.cls;
    // owner round 2: a promoted pawn changes its figure — the new class's portrait (the army's own Queen / Knight / Rook / Bishop)
    var promoArt = null;
    if (p.promoted && cls !== 'P' && !p.skin) {
      var ros = BC.data && BC.data.ROSTER && (BC.data.ROSTER[p.army] || BC.data.ROSTER[army]);
      var re = ros ? (ros[cls === 'Q' ? 'Q' : cls + '1'] || ros[cls]) : null;
      promoArt = re && re.art ? re.art : (FALLBACK_ART[army][cls] || null);
    }
    var art = p.skin ? cut(p.skin) : (promoArt ? cut(promoArt) : (r ? cut(r.art) : cut(FALLBACK_ART[army][cls] || FALLBACK_ART[army].P)));
    var d = null;
    if (sc && typeof sc.describe === 'function') { try { d = sc.describe(p); } catch (e) { d = null; } }
    // BASH BATTLE: a troop type with no roster character (the grenadier) is named by its type, never by the chess class («Ладья»)
    var tk = p.type ? 'tr.unit.' + p.type : null, tn = tk ? T(tk) : null, role = tn && tn !== tk ? tn : T('cls.' + cls);
    var name = (sc && sc.names && sc.names[p.id]) ? TX(sc.names[p.id]) : (r ? TX(r.name) : (p.name ? TX(p.name) : role));
    var title = d && d.title ? TX(d.title) : (r ? TX(r.title) : role);
    if (p.promoted) title = T('match.captain');
    if (p.npc) title = T('m3.npc.title') + ' · ' + T('m3.npc.' + p.npc.kind);   // V3 round 5: a neutral NPC
    else if (p.hired) title = T('m3.hired') + ' · ' + T('m3.npc.' + p.hired.kind);   // round 5: a hired NPC
    return {
      name: name, title: title, cls: cls, army: army, art: art, mirror: !!(r && r.mirror) || !!p.mirror,
      trait: d ? (d.trait ? TX(d.trait) : null) : (r && r.trait ? TX(r.trait) : null),
      bio: d && d.bio ? TX(d.bio) : (r && r.bio ? TX(r.bio) : ''),
      dates: r && r.real && r.dates ? TX(r.dates) : null,
      slot: rosterSlot(state, p), extra: d && d.extra ? d.extra : null, shade: p.rim === 'shade',
      rival: !!(sc && sc.twins && sc.twins[p.id]),
      fem: !!(r && ((r.trait && /(ая|яя)$/.test(r.trait.ru || '')) || /queen|maiden/.test(r.art || '')) && r.name && r.name.ru !== 'Чжао Юнь')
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
    if (!state.players[side]) return 'npc';                  // V3 round 5: a neutral NPC
    return teamOf(state.players[side].army);
  }
  function armyLabel(army) {
    if (army === 'tokugawa' || army === 'maurya') return T('army.' + army);
    try { if (BC.i18n && BC.i18n.has && BC.i18n.has('army.' + army)) return T('army.' + army); } catch (e) { /* no i18n */ }
    var A = BC.data && BC.data.ARMIES && BC.data.ARMIES[army];
    if (A) return A.short || A.name || String(army);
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
  var MATCH_V = 4;                     // V4 §2.4 (was 3, V3 §2.9): saves older than v4 (or not on tier v4, or on a board that no longer exists) are dropped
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

  var VIEWS = ['cinematic', 'hybrid', 'classic'];
  var SETTINGS0 = { v: 1, volume: 0.7, muted: false, vibration: true, speed: 'normal', reducedMotion: false, view: 'cinematic', cries: false, battleAuto: 2, cmdDep: 'manual',
    boardMode: 'v1', advisor: true, mech: 'v3', play: 'aibattle4', cmdVer: 'aibattle4', battleView: 'board',
    rtDeck: null, rtAutoCards: true, rtEnemyEmotes: true };   // V5 real time: the deck (8 card ids or null = default), the leak guard, enemy emotes
  function normView(v) { return VIEWS.indexOf(v) >= 0 ? v : 'cinematic'; }
  /* V5:board — board mode V1 (one view for everyone) / V2 (the side to move turns into chess pieces, the rest stay heroes) */
  var BOARD_MODES = ['v1', 'v2'];
  function normBoardMode(v) { return BOARD_MODES.indexOf(v) >= 0 ? v : 'v1'; }
  /* V2 (docs/V2-mechanics.md): the rules version of new v4 matches — V3 "Brawl" is the default (owner 2026-12-04 round 3) */
  var MECHS = ['v1', 'v2', 'v3', 'v4'];   // V4 "Wheels": the fourth segment (V3 rules, battles on two wheels)          // V3 "Brawl" (docs/V3-mechanics.md §11): the third segment
  function normMech(v) { return MECHS.indexOf(v) >= 0 ? v : 'v3'; }
  /* the pre-match GAME MODE — Classic (turn by turn, every move by hand), Auto Battle («Автобитва», V5 real time: js/rt.js
     + js/ui-rt.js; both armies act at once, the player plays cards and gives orders) or Siege («Осада», V6: js/siege.js +
     js/ui-siege.js; V7: turns of one deploy from a visible reserve + one move, strike down the King). Quick vs AI only. */
  var PLAYS = ['aibattle', 'aibattle2', 'aibattle3', 'aibattle4', 'classic', 'auto', 'siege', 'treasure'];             // owner V12: COMMANDER (the command-freeze duel, js/aibattle.js) is the default, first card; then Classic / Auto / Siege / «Сокровища»
  var PLAY_ICON = { classic: '♟', auto: '⚡', siege: '♜', treasure: '💰', aibattle: '♛', aibattle2: '◆', aibattle3: '✦', aibattle4: '♛' };
  function normPlay(v) { return PLAYS.indexOf(v) >= 0 ? v : 'classic'; }
  /* owner (COMMANDER IV is the default): the mode picker shows ONE «COMMANDER» card; which version it plays (I..IV, IV the latest)
     is a dropdown in the main menu's Settings (bc1.settings.cmdVer). settings.play keeps the exact version ('aibattle'..'aibattle4'). */
  var CMD_VERS = ['aibattle', 'aibattle2', 'aibattle3', 'aibattle4'];
  var PLAY_CARDS = ['aibattle', 'classic', 'auto', 'siege', 'treasure'];   // the visible mode cards ('aibattle' = the one COMMANDER card)
  function isCmd(v) { return CMD_VERS.indexOf(v) >= 0; }
  function cmdVer() { return isCmd(settings && settings.cmdVer) ? settings.cmdVer : 'aibattle4'; }
  /** the card a mode belongs to: every COMMANDER version is the one 'aibattle' card */
  function playCard(v) { v = normPlay(v); return isCmd(v) ? 'aibattle' : v; }
  /* ===== V5:field — where a V3-rule fight plays: on the board (two d20 over the squares, the default) or in the battle window
     (the cinematic, unchanged). Auto Battle always fights on the board. ===== */
  var BATTLE_VIEWS = ['board', 'window'];
  function normBattleView(v) { return BATTLE_VIEWS.indexOf(v) >= 0 ? v : 'board'; }
  /** does this V3-rule state fight on the board? (real-time matches always; else the setting) */
  function boardFights(state) {
    if (state && state.cfg && state.cfg.rt) return true;
    return normBattleView(settings.battleView) === 'board';
  }
  /* ===== /V5:field ===== */
  var LESSON_IDS = ['move', 'fight', 'special', 'win'];
  function progress0() {
    return { v: 1, matches: 0, wins: 0, draws: 0, lossStreak: 0, career: {}, cardsUnlocked: false, tutorialDone: false, lastSetup: null, hints: {},
      lessons: { move: false, fight: false, special: false, win: false }, chooserSeen: false };
  }
  /** old saves: tutorialDone ⇒ all four lessons done (V3 §4.3) */
  function migrateProgress(p) {
    p.career = p.career || {}; p.hints = p.hints || {};
    var L = p.lessons && typeof p.lessons === 'object' ? p.lessons : {};
    p.lessons = {};
    LESSON_IDS.forEach(function (id) { p.lessons[id] = !!L[id] || !!p.tutorialDone; });
    p.tutorialDone = LESSON_IDS.every(function (id) { return p.lessons[id]; }) || !!p.tutorialDone;
    if (typeof p.draws !== 'number') p.draws = 0;
    return p;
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
    settings.view = normView(settings.view);
    if (html.getAttribute('data-view') !== settings.view) html.setAttribute('data-view', settings.view);
    settings.boardMode = normBoardMode(settings.boardMode);
    if (html.getAttribute('data-board') !== settings.boardMode) html.setAttribute('data-board', settings.boardMode);
    audioCall('setVolume', settings.volume);
    audioCall('setHaptics', !!settings.vibration);
    audioCall('setMuted', !!settings.muted);
    audioCall('setCries', settings.cries !== false);
  }
  /** VIEW toggle (V3 §4.4): Heroes / Hybrid / Classic, live, persisted in bc1.settings.view */
  function setView(v, quiet) {
    v = normView(v);
    if (settings.view === v) return;
    settings.view = v; saveSettings();
    if (hasDOM) document.dispatchEvent(new CustomEvent('bc:view', { detail: { view: v } }));
    if (!quiet) toast(T('view.toast', { name: T('view.' + v) }));
  }
  /** V5:board — BOARD toggle V1 / V2, live, persisted in bc1.settings.boardMode; fires 'bc:boardmode' */
  function setBoardMode(v, quiet) {
    v = normBoardMode(v);
    if (settings.boardMode === v) return;
    settings.boardMode = v; saveSettings();
    if (hasDOM) document.dispatchEvent(new CustomEvent('bc:boardmode', { detail: { mode: v } }));
    if (!quiet) toast(T(v === 'v2' ? 'bm.toast2' : 'bm.toast1'));
  }
  /** V5:board — the general's advice on / off (bc1.settings.advisor) */
  function setAdvisor(on) {
    settings.advisor = !!on; saveSettings();
    if (hasDOM) document.dispatchEvent(new CustomEvent('bc:advisor', { detail: { on: settings.advisor } }));
  }
  /** V2 (docs/V2-mechanics.md): the MECHANICS toggle V1 / V2 (bc1.settings.mech); a match already running keeps its rules */
  function setMech(v) {
    v = normMech(v);
    if (settings.mech === v) return;
    settings.mech = v; saveSettings();          // the in-match settings sheet says the match being played keeps its rules (mech.next)
    if (hasDOM) document.dispatchEvent(new CustomEvent('bc:mech', { detail: { mech: v } }));
  }
  function setCries(on) { settings.cries = !!on; settings.criesV41 = true; saveSettings(); }
  /** the GAME MODE toggle Classic / Auto Battle (bc1.settings.play); fires 'bc:play'. A running match keeps its mode. */
  function setPlay(v) {
    v = normPlay(v);
    if (settings.play === v) return;
    settings.play = v; if (isCmd(v)) settings.cmdVer = v;
    saveSettings();
    if (hasDOM) document.dispatchEvent(new CustomEvent('bc:play', { detail: { play: v } }));
  }
  /** Settings › «Версия COMMANDER» (I..IV): remembers the version and makes COMMANDER (that version) the game mode */
  function setCmdVer(v) {
    v = isCmd(v) ? v : 'aibattle4';
    var same = settings.cmdVer === v;
    settings.cmdVer = v;
    if (normPlay(settings.play) !== v) setPlay(v); else if (!same) saveSettings();
  }
  /** V5:field — Battles: on board / in window (bc1.settings.battleView); fires 'bc:battleview' */
  function setBattleView(v, quiet) {
    v = normBattleView(v);
    if (settings.battleView === v) return;
    settings.battleView = v; saveSettings();
    if (hasDOM) document.dispatchEvent(new CustomEvent('bc:battleview', { detail: { view: v } }));
    if (!quiet) toast(T('ff.toast', { v: T('ff.set.' + v) }));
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
  /** V4 §3.2: Fast = ×0.5; ?speed=turbo = ×0.1 (QA, still needs the TAP) */
  function speedK() { var s = speed(); return s === 'instant' ? 0 : params.speed === 'turbo' ? 0.1 : (s === 'fast' ? 0.5 : 1); }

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
  var ROUTES = ['hub', 'match', 'results', 'army', 'campaign', 'settings', 'howto', 'tutorial', 'games', 'rt', 'siege', 'treasure', 'aibattle'];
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
  /* V52:speed — the built page (dist/) boots on the hub's own code and fetches the rest (battle screen, AI, dice, campaign,
     history, quips, banter) right after (BC.late, see tools/build.js). A screen other than the hub waits for it behind the
     boot splash; the dev page loads every file up front (no BC.late: always ready). */
  var lateWant = null;
  function lateReady() { return !BC.late || BC.late.ready; }
  function lateP() { return lateReady() ? Promise.resolve() : new Promise(function (r) { BC.late.then(r); }); }
  function lateSplash() {
    if (!hasDOM || lateWant != null) return;
    var app0 = document.getElementById('app');
    if (current && current.unmount) { try { current.unmount(); } catch (e) { console.warn(e); } }
    current = null; lateWant = '';
    app0.className = 'app'; app0.innerHTML = '<div class="boot" aria-label="Loading"><img src="assets/ui/logo.webp" alt="" width="132" height="132"><i></i></div>';
  }
  function mount(name) {
    if (!hasDOM) return;
    if (name !== 'hub' && !lateReady()) {
      lateSplash();
      lateWant = name;
      BC.late.then(function () { var n = lateWant; lateWant = null; if (n) mount(n); });
      return;
    }
    lateWant = null;                                         // a screen mounted (the hub, say): a held start is dropped
    var appEl = document.getElementById('app');
    if (current && current.unmount) { try { current.unmount(); } catch (e) { console.warn(e); } }
    appEl.innerHTML = '';
    appEl.className = 'app route-' + name;
    currentName = name;
    if (name === 'match' && !M.state) { if (!M.resume()) { name = 'hub'; currentName = 'hub'; appEl.className = 'app route-hub'; } }
    if (name === 'rt' && !(routeParams.rt && routeParams.rt.rs && !routeParams.rt.rs.over)) { name = 'hub'; currentName = 'hub'; appEl.className = 'app route-hub'; }   // V5: a real-time match is never saved
    if (name === 'siege' && !(routeParams.siege && routeParams.siege.rs && !routeParams.siege.rs.over)) { name = 'hub'; currentName = 'hub'; appEl.className = 'app route-hub'; }   // V6: a Siege match is never saved either
    if (name === 'treasure' && !(routeParams.treasure && routeParams.treasure.rs && !routeParams.treasure.rs.over)) { name = 'hub'; currentName = 'hub'; appEl.className = 'app route-hub'; }   // V8: nor a Treasure match
    if (name === 'aibattle' && !(routeParams.aibattle && routeParams.aibattle.rs && !routeParams.aibattle.rs.over)) { name = 'hub'; currentName = 'hub'; appEl.className = 'app route-hub'; }   // AI BATTLE is never saved either
    var mod = name === 'campaign' ? (BC.uiCampaign && BC.uiCampaign.mount ? BC.uiCampaign : null)
            : name === 'rt' ? (BC.rtui && BC.rtui.screen ? BC.rtui.screen : null)
            : name === 'siege' ? (BC.siegeui && BC.siegeui.screen ? BC.siegeui.screen : null)
            : name === 'treasure' ? (BC.treasureui && BC.treasureui.screen ? BC.treasureui.screen : null)
            : name === 'aibattle' ? (BC.treasureui && BC.treasureui.screen ? BC.treasureui.screen : null)
            : name === 'games' ? (BC.hub && BC.hub.screen ? BC.hub.screen : null)
            : (BC.screens && BC.screens[name]);
    if (!mod) { mod = BC.screens.hub; currentName = 'hub'; appEl.className = 'app route-hub'; }
    current = mod;
    if (currentName === 'match' && M.state && M.state.cfg && M.state.cfg.human && M.state.cfg.human.length < 2) setTimeout(function () { try { aiwStart(); } catch (e) { /* no worker */ } }, 0);   // V52:speed — warm the AI worker
    try { mod.mount(appEl, routeParams[name] || {}); }
    catch (e) {
      console.error(e);
      appEl.innerHTML = ''; current = BC.screens.hub; currentName = 'hub'; appEl.className = 'app route-hub';
      BC.screens.hub.mount(appEl, {});
    }
    try { win().scrollTo(0, 0); } catch (e) { /* jsdom */ }
    try { document.documentElement.classList.toggle('in-match', !!appEl.querySelector('.match')); } catch (e) { /* jsdom */ }   // V52:speed (round 3)
    if (BC.fx && BC.fx.screenState) { try { BC.fx.screenState(); } catch (e) { /* no fx */ } }   // V51:debug — no html.cine-* left from a screen that went away mid-battle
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
    if (e.key === 'Escape' && (currentName === 'settings' || currentName === 'army' || currentName === 'tutorial' || currentName === 'howto' || currentName === 'games')) { e.preventDefault(); go('hub'); return; }
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !/input|textarea|select/i.test(e.target.tagName)) toggleMute();
  }

  // ================================================================== match controller (BC.match)
  function E() { return BC.engine; }
  var M = { state: null, script: null, meta: null, stats: null, busy: false, view: null, finished: false, ui: null, _aiToken: 0, guide: null,
    paused: false, _pauseP: null, _unpause: null, lesson: null, _playing: false, _playSeq: 0, prelude: null };
  /* pause (§4.6): the AI and event playback wait while the pause sheet / ☰ panel is open; the clock holds too */
  M.pause = function () {
    clock.pause('menu');
    if (M.paused) return;
    M.paused = true;
    M._pauseP = new Promise(function (r) { M._unpause = r; });
  };
  M.unpause = function () {
    clock.resume('menu');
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
  M.resetUI = function () { M.ui = freshUI(); };   // V51:debug — the match screen went away: no stale selection on its return
  var OPP_KEY = { rookie: 'opp.easy', veteran: 'opp.normal', warlord: 'opp.hard', hotseat: 'opp.friend' };
  var THINK = { rookie: 700, veteran: 900, warlord: 1100 };

  M.isHuman = function (side) { return !!(M.state && M.state.cfg.human.indexOf(side) >= 0); };
  M.humanSide = function () { if (!M.state) return 'p1'; var hs = M.state.cfg.human; return hs.length === 1 ? hs[0] : M.state.turn; };
  /** the side drawn at the bottom: the human (vs AI) or always p1 (vs Friend: no board flip, §4.9) */
  M.bottomSide = function () { if (!M.state) return 'p1'; return M.state.cfg.human.length === 1 ? M.state.cfg.human[0] : 'p1'; };
  M.flipped = function () { return M.bottomSide() === 'p2'; };
  M.myTurn = function () { return !!(M.state && !M.state.over && !M.prelude && M.isHuman(M.state.turn) && !M.busy && !(M.lesson && M.lesson.done)); };
  /** V2 (docs/V2-mechanics.md): the rules version new v4 matches get from the settings toggle ('v1' | 'v2') */
  M.mech = function () { return normMech(settings.mech); };
  M.hotseat = function () { return !!(M.state && M.state.cfg.human.length > 1); };
  M.speed = speed;
  M.tierHas = function (flag) {
    var T0 = M.state && BC.data.TIERS[M.state.cfg.tier];
    return !!(T0 && T0[flag]);
  };
  /* V3 removes the hand of cards from every mode (D4); legacy tiers keep the flag for old saves only */
  M.cardsOn = function () { return M.tierHas('cards') && ['tutorial', 'lesson'].indexOf(M.state.cfg.mode) < 0 && !M.tierHas('elixir'); };
  M.oppLabel = function () { return T(OPP_KEY[(M.meta && M.meta.opponent) || 'veteran'] || 'opp.normal'); };
  /** 'quick' | 'friend' | 'lesson' | 'mission' | 'campaign' (legacy script) */
  M.kind = function () { return (M.meta && M.meta.kind) || (M.script ? 'campaign' : (M.hotseat() ? 'friend' : 'quick')); };

  function randomSeed() {
    try { var a = new Uint32Array(1); win().crypto.getRandomValues(a); return a[0] >>> 0; } catch (e) { return (Date.now() * 2654435761) >>> 0; }
  }
  /** the next playable army after `a` (V3 §4.2: never a hard-coded pair) */
  function otherArmy(a) {
    var ids = armyIds(); if (!ids.length) return a === 'tokugawa' ? 'maurya' : 'tokugawa';
    var i = ids.indexOf(a);
    return ids[(i + 1) % ids.length] === a ? (ids[0] === a ? ids[1] || a : ids[0]) : ids[(i + 1) % ids.length];
  }
  /** a seeded pick among the armies that are not `a` (the 🎲 rival) */
  function randomRival(a, seed) {
    var pool = armyIds().filter(function (x) { return x !== a; });
    if (!pool.length) return otherArmy(a);
    return pool[((seed >>> 5) >>> 0) % pool.length];
  }
  function tierFor() {
    var TI = BC.data.TIERS;
    return TI.v4 ? 'v4' : (TI.v3 ? 'v3' : (TI.basic ? 'basic' : 1));     // V4 §0.2 R12: every new match is tier v4
  }
  /** the match clock: 5:00, a V3 "Brawl" match 3:00 (round 3: COMBAT_M3.SCHED.ms); ?clock=<seconds> overrides (300 = the old 5:00
   *  V3 match, its schedule stretched by E.m3.sched) */
  function matchMs(mech) {
    if (params.clock != null && isFinite(+params.clock) && +params.clock > 0) return Math.round(+params.clock * 1000);
    var C3 = BC.data && BC.data.COMBAT_M3;
    if (mech === 'v4') mech = 'v3';                 // V4 "Wheels" plays on the V3 clock
    if (mech === 'v3' && C3 && C3.SCHED) return C3.SCHED.ms;
    return (BC.data && BC.data.MATCH_MS) || 300000;
  }
  function deckFor(army) { var A = BC.data.ARMIES[army]; return ((A && (A.deck || A.starter)) || []).slice(); }

  /** V3 §9.2: M.start({kind:'quick'|'friend'|'lesson'|'mission', lesson, mission, army, rival, opponent, seed}).
   *  Legacy shapes still work: {opponent:'hotseat'} = friend, {tutorial:true} = lesson 1. */
  M.start = function (opts) {
    if (!lateReady()) { lateSplash(); lateP().then(function () { if (lateWant === '') { lateWant = null; M.start(opts); } }); return; }   // V52:speed — built page: rules + battle screen still loading
    opts = opts || {};
    M.script = null; M.prelude = null;
    var seed = opts.seed != null ? opts.seed >>> 0 : (params.seed != null ? (+params.seed >>> 0) : randomSeed());
    var kind = opts.kind || (opts.tutorial ? 'lesson' : (opts.opponent === 'hotseat' ? 'friend' : 'quick'));
    var ids = armyIds();
    var army = opts.army === 'random' || !opts.army || ids.indexOf(opts.army) < 0 ? ids[(seed >>> 3) % ids.length] : opts.army;
    if (kind === 'lesson') { M.startLesson(opts.lesson || 'move', army, seed); return; }
    if (kind === 'mission') {
      var C = BC.campaign;
      if (C && typeof C.buildCfg === 'function') {
        var mc = C.buildCfg(opts.mission, army);
        if (mc.tier === 'v4') mc.mech = M.mech();                 // V2 (docs/V2-mechanics.md): campaign skirmishes read the toggle
        var ms = E().newMatch(mc);
        M.begin(ms, { kind: 'mission', mission: opts.mission, opponent: (mc.ai && (mc.ai.p2 || mc.ai.p1)) || 'veteran', army: army, humanSide: 'p1' }, M.preludeFor(mc, ms, { roll: false }));
        return;
      }
      kind = 'quick';
    }
    var hot = kind === 'friend';
    var rival = opts.rival && opts.rival !== 'random' && ids.indexOf(opts.rival) >= 0 && opts.rival !== army ? opts.rival : randomRival(army, seed);
    var tier = tierFor(), mech = tier === 'v4' ? M.mech() : 'v1';
    var autoPlay = kind === 'quick' && !hot && tier === 'v4' && normPlay(settings.play) === 'auto';   // Auto Battle: Quick vs AI only (real time)
    if (autoPlay && BC.rt && BC.rtui) { M.startRT({ army: army, rival: rival, opponent: opts.opponent && opts.opponent !== 'hotseat' ? opts.opponent : 'veteran', seed: seed }); return; }   // V5: «Автобитва» is real time
    var siegePlay = kind === 'quick' && !hot && tier === 'v4' && normPlay(settings.play) === 'siege';   // V6 «Осада»: Quick vs AI only (real time)
    if (siegePlay && BC.siege && BC.siegeui) { M.startSiege({ army: army, rival: rival, opponent: opts.opponent && opts.opponent !== 'hotseat' ? opts.opponent : 'veteran', seed: seed }); return; }
    if (siegePlay) console.warn('siege: js/siege.js is not loaded, a Classic match starts instead');
    var treasurePlay = kind === 'quick' && !hot && tier === 'v4' && normPlay(settings.play) === 'treasure';   // V8 «Сокровища»: Quick vs AI only
    if (treasurePlay && BC.treasure && BC.treasureui) { M.startTreasure({ army: army, rival: rival, opponent: opts.opponent && opts.opponent !== 'hotseat' ? opts.opponent : 'veteran', seed: seed }); return; }
    if (treasurePlay) console.warn('treasure: js/treasure.js is not loaded, a Classic match starts instead');
    var aiBattlePlay = kind === 'quick' && !hot && tier === 'v4' && /^aibattle[234]?$/.test(normPlay(settings.play));   // AI BATTLE (II: the mass version): the command-freeze duel (Quick vs AI only)
    if (aiBattlePlay && BC.aibattle && BC.treasure && BC.treasureui) { M.startAiBattle({ army: army, rival: rival, opponent: opts.opponent && opts.opponent !== 'hotseat' ? opts.opponent : 'veteran', seed: seed, ver: ({ aibattle2: 2, aibattle3: 3, aibattle4: 4 })[normPlay(settings.play)] || 1 }); return; }
    if (aiBattlePlay) console.warn('aibattle: js/aibattle.js is not loaded, a Classic match starts instead');
    var first = E().coinFlip(seed);
    // V2 (docs/V2-mechanics.md §6): the Kings' roll decides who moves first, so the player always holds p1 (the bottom)
    var humanSide = hot || first === 0 || mech === 'v2' || mech === 'v3' || mech === 'v4' ? 'p1' : 'p2', aiSide = humanSide === 'p1' ? 'p2' : 'p1';
    var armies = {}; armies[humanSide] = army; armies[aiSide] = rival;
    var ai = { p1: null, p2: null }; if (!hot) ai[aiSide] = opts.opponent && opts.opponent !== 'hotseat' ? opts.opponent : 'veteran';
    var cfg = { board: 'sekigahara8', tier: tier, mode: hot ? 'hotseat' : 'ai', armies: armies, ai: ai,
      human: hot ? ['p1', 'p2'] : [humanSide], seed: seed, speed: speed(), clock: { ms: matchMs(tier === 'v4' ? mech : 'v1') } };
    if (tier === 'v4') cfg.mech = mech;
    if (BC.data.TIERS[tier] && BC.data.TIERS[tier].cards) { cfg.decks = { p1: deckFor(armies.p1), p2: deckFor(armies.p2) }; }
    var st = E().newMatch(cfg);
    M.begin(st, { kind: kind, opponent: hot ? 'hotseat' : ai[aiSide], army: army, rival: rival, humanSide: humanSide }, M.preludeFor(cfg, st, { roll: true }));
  };
  /** V5 «Автобитва» in real time (js/rt.js + js/ui-rt.js): both armies act at once; no turns, no save, no watchdog.
   *  The player is always p1 (the bottom); the AI plays its level's deck, the player the deck from settings.rtDeck. */
  M.startRT = function (o) {
    o = o || {};
    if (M.state && !M.state.over && !M.prelude) M.save();             // a classic match in progress keeps its save
    M._aiToken++; M.unpause && M.unpause();
    M.state = null; M.prelude = null; M.busy = false; M._playing = false;
    var lvl = ['rookie', 'veteran', 'warlord'].indexOf(o.opponent) >= 0 ? o.opponent : 'veteran';
    var deck = BC.data.rtDeck(settings.rtDeck || BC.data.RT_DECKS.default);
    var rs = BC.rt.create({ seed: o.seed >>> 0, armies: { p1: o.army, p2: o.rival }, ai: { p1: null, p2: lvl }, human: ['p1'],
      decks: { p1: deck }, autoCards: settings.rtAutoCards === false ? 'off' : 'guard',
      pilot: { p1: settings.rtPilot !== false } });                       // V5b: a remembered Manual starts the match manual (replays exact)
    var meta = { kind: 'quick', opponent: lvl, army: o.army, rival: o.rival, humanSide: 'p1', rt: true, startedAt: Date.now() };
    go('rt', { rs: rs, meta: meta });
    return rs;
  };
  /** the end of a real-time match: progress, the V6 barracks record, then the results screen (with the RT stats in meta.rt) */
  M.finishRT = function (rs, meta, opts) {
    var s = rs.s, o = rs.over || {}, won = o.winner === 'p1';
    meta = Object.assign({}, meta || {}, { rt: { stats: rs.stats.p1, foe: rs.stats.p2, reason: o.reason, score: o.score, t: rs.t } });
    progress.matches++;
    if (won) { progress.wins++; progress.lossStreak = 0; } else progress.lossStreak = (progress.lossStreak || 0) + 1;
    saveProgress();
    if (BC.meta && BC.meta.recordMatch) {
      try {
        var rec = BC.meta.recordMatch(BC.meta.load(), { game: 'chess', result: won ? 'win' : 'loss',
          difficulty: { rookie: 'easy', veteran: 'normal', warlord: 'hard' }[meta.opponent] || 'normal',
          opponent: (s.cfg.armies && s.cfg.armies.p2) || null, captures: o.score ? o.score.p1 : 0, heroes: [] }, Date.now());
        if (rec.ok) { BC.meta.save(rec.state); meta.v6 = { reward: rec.reward, levelUps: rec.levelUps, unlocks: rec.unlocks }; }
      } catch (e) { console.warn('v6 meta', e); }
    }
    if (opts && opts.toHub) { go('hub', {}, { replace: true }); if (!won) toast(T('menu.quitDone')); return; }   // V5b «Выйти из боя» (a match already won in its end beat stays a win: no «loss» toast)
    var kos = {}; Object.keys(rs.stats.p1.mvp || {}).forEach(function (id) { kos[id] = rs.stats.p1.mvp[id]; });
    Object.keys(rs.stats.p2.mvp || {}).forEach(function (id) { kos[id] = rs.stats.p2.mvp[id]; });
    go('results', { state: s, human: 'p1', win: won, draw: false, stats: { kos: kos, attacks: 0 }, meta: meta, rankUps: [], tutorial: false,
      unlockedCards: false, lossStreak: progress.lossStreak, kind: 'quick' }, { replace: true });
  };
  /** «Осада» / Siege (js/siege.js + js/ui-siege.js, V7): King e1 and two plain rooks a1 / h1, a visible reserve deployed with
   *  elixir onto ranks 1–3; turn-based (one deploy + one move a turn), elixir in real time. No save, no watchdog; the player is p1. */
  M.startSiege = function (o) {
    o = o || {};
    if (M.state && !M.state.over && !M.prelude) M.save();             // a classic match in progress keeps its save
    M._aiToken++; M.unpause && M.unpause();
    M.state = null; M.prelude = null; M.busy = false; M._playing = false;
    var lvl = ['rookie', 'veteran', 'warlord'].indexOf(o.opponent) >= 0 ? o.opponent : 'veteran';
    var rs = BC.siege.create({ seed: o.seed >>> 0, armies: { p1: o.army, p2: o.rival }, ai: { p1: null, p2: lvl }, human: ['p1'],
      pilot: { p1: settings.rtPilot !== false } });                       // the V5b Manual | Auto choice carries over (replays exact)
    var meta = { kind: 'quick', opponent: lvl, army: o.army, rival: o.rival, humanSide: 'p1', siege: true, startedAt: Date.now() };
    if (!progress.siegePlayed) { progress.siegePlayed = true; saveProgress(); }   // the «НОВОЕ» ribbon goes after the first Siege match
    go('siege', { rs: rs, meta: meta });
    return rs;
  };
  /** the end of a Siege match: progress (a draw counts as a draw), the V6 barracks record, then the one-screen results with the
   *  Siege block (meta.siege: reason, King ❤, eaten + material, turns, your stats and the enemy's). opts.toHub (☰ Quit): straight to the hub. */
  M.finishSiege = function (rs, meta, opts) {
    var s = rs.s, o = rs.over || {}, won = o.winner === 'p1', draw = !!o.draw || (o.winner == null && !!rs.over);
    var st = (rs.stats && rs.stats.p1) || {}, foe = (rs.stats && rs.stats.p2) || {};
    meta = Object.assign({}, meta || {}, { siege: { reason: o.reason || 'surrender', kingHp: o.kingHp || null, kingKill: !!o.kingKill, eaten: o.eaten || null,
      eatenValue: o.eatenValue || null, turns: o.turns != null ? o.turns : null, firstBlood: o.firstBlood || null, t: o.t != null ? o.t : rs.t, late: !!o.late, stats: st, foe: foe } });
    progress.matches++;
    if (won) { progress.wins++; progress.lossStreak = 0; }
    else if (draw) { progress.draws = (progress.draws || 0) + 1; }
    else progress.lossStreak = (progress.lossStreak || 0) + 1;
    saveProgress();
    if (BC.meta && BC.meta.recordMatch) {
      try {
        var rec = BC.meta.recordMatch(BC.meta.load(), { game: 'chess', result: won ? 'win' : draw ? 'draw' : 'loss',
          difficulty: { rookie: 'easy', veteran: 'normal', warlord: 'hard' }[meta.opponent] || 'normal',
          opponent: (s.cfg.armies && s.cfg.armies.p2) || null, captures: o.eaten ? o.eaten.p1 || 0 : 0, heroes: [] }, Date.now());
        if (rec.ok) { BC.meta.save(rec.state); meta.v6 = { reward: rec.reward, levelUps: rec.levelUps, unlocks: rec.unlocks }; }
      } catch (e) { console.warn('v6 meta', e); }
    }
    if (opts && opts.toHub) { go('hub', {}, { replace: true }); if (!won && !draw) toast(T('menu.quitDone')); return; }
    var kos = {}; ['p1', 'p2'].forEach(function (sd) { var mv = (rs.stats && rs.stats[sd] && rs.stats[sd].mvp) || {}; Object.keys(mv).forEach(function (id) { kos[id] = mv[id]; }); });
    go('results', { state: s, human: 'p1', win: won, draw: draw, stats: { kos: kos, attacks: 0 }, meta: meta, rankUps: [], tutorial: false,
      unlockedCards: false, lossStreak: progress.lossStreak, kind: 'quick' }, { replace: true });
  };
  /** «Сокровища» / Treasure (js/treasure.js + js/ui-treasure.js, V8): a tall field, three gold islands, carts, cannons and
   *  squads moved by wings; turn-based, d20 fights. No save; the player is p1 (the bottom). */
  M.startTreasure = function (o) {
    o = o || {};
    if (M.state && !M.state.over && !M.prelude) M.save();             // a classic match in progress keeps its save
    M._aiToken++; M.unpause && M.unpause();
    M.state = null; M.prelude = null; M.busy = false; M._playing = false;
    var lvl = ['rookie', 'veteran', 'warlord'].indexOf(o.opponent) >= 0 ? o.opponent : 'veteran';
    var rs = BC.treasure.create({ seed: o.seed >>> 0, armies: { p1: o.army, p2: o.rival }, ai: { p1: null, p2: lvl }, human: ['p1'], hold: ['p1'], handDeploy: true, deployPhase: o.deploy !== false });   // ADDENDUM 18: the player deploys first; owner V10 (set 5): hold ['p1'] — manual army (no auto-advance); handDeploy — the player taps ready cards to reinforce (no auto-spawn)
    var meta = { kind: 'quick', opponent: lvl, army: o.army, rival: o.rival, humanSide: 'p1', treasure: true, startedAt: Date.now() };
    if (!progress.treasurePlayed) { progress.treasurePlayed = true; saveProgress(); }   // the «НОВОЕ» ribbon goes after the first match
    go('treasure', { rs: rs, meta: meta });
    return rs;
  };
  /** AI BATTLE (js/aibattle.js + the Treasure engine/screen): the command-freeze duel. Both armies auto-fight on the real-time
   *  engine; the player owns only the three lane doctrines + a scarce purse of Commands + the freeze. The chosen opponent tier
   *  picks the named general (rookie→Рекрут, veteran→Десятник, warlord→Темник). No hold, no hand-deploy — the player's army
   *  auto-advances and auto-reinforces. Reuses M.finishTreasure for the results (meta carries treasure + aib). */
  M.startAiBattle = function (o) {
    o = o || {};
    if (M.state && !M.state.over && !M.prelude) M.save();
    M._aiToken++; M.unpause && M.unpause();
    M.state = null; M.prelude = null; M.busy = false; M._playing = false;
    var lvl = ['rookie', 'veteran', 'warlord'].indexOf(o.opponent) >= 0 ? o.opponent : 'veteran';
    var byTier = { rookie: 'rekrut', veteran: 'desatnik', warlord: 'temnik' };
    var general = BC.aibattle.generalById(byTier[lvl] || 'desatnik');
    var rs = BC.treasure.create(BC.aibattle.cfgFor(general, o.army, o.rival, o.seed >>> 0, o.ver || (o.v2 ? 2 : 1)));
    var meta = { kind: 'quick', opponent: lvl, army: o.army, rival: o.rival, humanSide: 'p1', treasure: true, aib: true, autoDep: settings.cmdDep === 'auto', v2: o.ver === 2 || !!o.v2, ver: o.ver || (o.v2 ? 2 : 1), general: general.id, startedAt: Date.now() };
    go('aibattle', { rs: rs, meta: meta });
    return rs;
  };
  /** the end of a Treasure match: progress, the V6 barracks record (squad leaders + the General, §12), then the shared results
   *  screen with the Treasure block (meta.treasure). opts.toHub (☰ Quit): straight to the hub. */
  /** your heroes' troop types by roster slot (the results name a rosterless hero by his type) */
  function heroTypes(rs) {
    var o = {}, hs = (rs.stats && rs.stats.p1 && rs.stats.p1.heroes) || {}, f = BC.treasureui && BC.treasureui._ && BC.treasureui._.slotType;
    Object.keys(hs).forEach(function (sl) { var t = null; try { t = f ? f(rs, 'p1', sl) : null; } catch (e) { t = null; } if (t) o[sl] = t; });
    return o;
  }
  M.finishTreasure = function (rs, meta, opts) {
    var o = rs.over || {}, won = o.winner === 'p1', draw = !o.winner && !!rs.over;
    var st = (rs.stats && rs.stats.p1) || {}, foe = (rs.stats && rs.stats.p2) || {};
    var armies = (rs.cfg && rs.cfg.armies) || { p1: meta && meta.army, p2: meta && meta.rival };
    var bigIsl = null; (rs.islands || []).forEach(function (i) { if (i.id === 'big') bigIsl = i; });
    meta = Object.assign({}, meta || {}, { treasure: { reason: o.reason || 'surrender', round: o.round != null ? o.round : rs.round,
      campHp: o.campHp || { p1: rs.camps && rs.camps.p1 ? rs.camps.p1.hp : null, p2: rs.camps && rs.camps.p2 ? rs.camps.p2.hp : null },
      castle: o.castle !== undefined ? o.castle : (bigIsl ? bigIsl.owner || null : null),
      banked: o.banked || { p1: st.goldBanked || 0, p2: foe.goldBanked || 0 }, stats: st, foe: foe, winner: o.winner || null, army: armies.p1,
      score: o.score || (BC.treasure && BC.treasure.score && rs.stats ? { p1: BC.treasure.score(rs, 'p1'), p2: BC.treasure.score(rs, 'p2') } : null), fallen: o.fallen || null,
      heroTypes: heroTypes(rs),
      // real time (ADDENDUM 22): the results show the battle time, kills and forts taken — never turns / the Camp / fights won
      rt: !!rs.rt || !!(rs.cfg && rs.cfg.deployPhase && rs.cfg.rt !== false), ms: rs.rt ? rs.t || 0 : null,
      kills: { p1: st.kills || 0, p2: foe.kills || 0 },
      forts: { p1: (st.captures && st.captures.island) || 0, p2: (foe.captures && foe.captures.island) || 0 },   // ADDENDUM 19: the points
      felled: o.towers || null, ot: o.ot || 0 } });   // ADDENDUM 27 B: enemy towers each side destroyed, the overtime reached
    progress.matches++;
    if (won) { progress.wins++; progress.lossStreak = 0; }
    else if (draw) { progress.draws = (progress.draws || 0) + 1; }
    else progress.lossStreak = (progress.lossStreak || 0) + 1;
    saveProgress();
    if (BC.meta && BC.meta.recordMatch) {
      try {
        var heroes = [], hs = st.heroes || {};
        Object.keys(hs).forEach(function (slot) {
          var x = hs[slot] || {}, mo = x.moment ? T('tr.moment.' + x.moment) : null;
          heroes.push({ key: armies.p1 + '.' + slot, captures: x.kills || 0, deaths: x.routed ? 1 : 0, moment: mo && mo.indexOf('tr.moment') !== 0 ? mo : null });
        });
        var rec = BC.meta.recordMatch(BC.meta.load(), { game: 'treasure', result: won ? 'win' : draw ? 'draw' : 'loss',
          difficulty: { rookie: 'easy', veteran: 'normal', warlord: 'hard' }[meta.opponent] || 'normal',
          opponent: armies.p2 || null, captures: st.kills || 0, heroes: heroes }, Date.now());
        if (rec.ok) { BC.meta.save(rec.state); meta.v6 = { reward: rec.reward, levelUps: rec.levelUps, unlocks: rec.unlocks }; }
      } catch (e) { console.warn('v8 meta', e); }
    }
    if (opts && opts.toHub) { go('hub', {}, { replace: true }); if (!won && !draw) toast(T('menu.quitDone')); return; }
    go('results', { state: BC.treasureui && BC.treasureui._ && BC.treasureui._.resultState ? BC.treasureui._.resultState(rs) : null, human: 'p1', win: won, draw: draw,
      stats: { kos: {}, attacks: 0 }, meta: meta, rankUps: [], tutorial: false, unlockedCards: false, lossStreak: progress.lossStreak, kind: 'quick' }, { replace: true });
  };
  /* V2 (docs/V2-mechanics.md §5–§6): the pre-match prelude — the General's gifts (each human side on its screen, the AI side
     placed by E.autoGifts) and the Kings' roll (cfg.first). The match is begun on a gift-less preview state; nothing moves,
     saves or ticks until BC.v2ui hands back {gifts, first} and the match is rebuilt with cfg.gifts / cfg.first. */
  /** the prelude record for a fresh V2 match (null under V1): {cfg, sides (human sides with a full gift set), ai (sides
   *  gifted automatically), roll} — a side whose army lacks a category (custom mission setups) gets no gifts */
  M.preludeFor = function (cfg, state, o) {
    o = o || {};
    if (state && E().mech && (E().mech(state) === 'v3' || E().mech(state) === 'v4')) return o.roll !== false ? { cfg: Object.assign({}, cfg), sides: [], ai: [], roll: true, ui: null } : null;   // V3: no gifts, the Kings' roll only
    if (!state || !E().mech || E().mech(state) !== 'v2') return null;
    var full = function (side) { return ['sword1', 'shield1', 'sword2', 'shield2'].every(function (k) { return E().giftTargets(state, side, k).length > 0; }); };
    var sides = [], ai = [];
    ['p1', 'p2'].forEach(function (side) { if (!full(side)) return; if (state.cfg.human.indexOf(side) >= 0) sides.push(side); else ai.push(side); });
    var roll = o.roll !== false;
    if (!sides.length && !ai.length && !roll) return null;
    return { cfg: Object.assign({}, cfg), sides: sides, ai: ai, roll: roll, ui: null };
  };
  /** the prelude is over: rebuild the match with the gifts and the first mover, then play on (the screen stays mounted) */
  M.finishPrelude = function (res) {
    var P = M.prelude; if (!P) return false;
    res = res || {};
    var c = Object.assign({}, P.cfg, { gifts: res.gifts || null });
    if (P.roll && (res.first === 'p1' || res.first === 'p2')) c.first = res.first;
    var st;
    try { st = E().newMatch(c); } catch (e) { console.error(e); delete c.gifts; st = E().newMatch(c); }
    M.prelude = null;
    M._aiToken++;
    M.state = st; M.busy = false; M._playing = false; M.ui = freshUI();
    M.meta.first = st.first || 'p1'; M.meta.gifts = st.gifts || null;
    M.save();
    if (M.view) { M.refresh(); }
    M.after();
    return true;
  };
  M.begin = function (state, meta, prelude) {
    M._aiToken++; M.unpause();
    M.state = state; M.finished = false; M.busy = false; M._playing = false;
    M.prelude = prelude || null;
    if (M.prelude) M.discard();                                // V2 prelude: the old save goes now (a new match was started)
    M.stats = { kos: {}, attacks: 0 };
    M.meta = Object.assign({ lastMove: null, opponent: 'veteran', startedAt: Date.now(), humanAttacks: 0, yourTurnShown: false }, meta || {});
    var hs = state.cfg.human;
    if (!M.meta.kind) M.meta.kind = M.script ? 'campaign' : (state.cfg.human.length > 1 ? 'friend' : 'quick');
    M.meta.startSlots = [];
    state.board.forEach(function (p) {
      if (!p || hs.indexOf(p.side) < 0) return;
      var sl = rosterSlot(state, p);
      if (sl && !p.skin) M.meta.startSlots.push({ id: p.id, key: p.army + '.' + sl });
    });
    M.ui = freshUI();
    if (M.meta.kind !== 'lesson') { M.lesson = null; M.guide = null; }
    clock.reset(state.cfg.clock && !M.script && M.meta.kind !== 'lesson' && M.meta.kind !== 'mission' ? (M.meta.clockMs != null ? M.meta.clockMs : state.cfg.clock.ms) : null);
    audioCall('setArmy', state.players[hs[0]].army);
    M.save();
  };
  M.save = function () {
    if (!M.state || M.prelude || M.script || ['tutorial', 'lesson'].indexOf(M.state.cfg.mode) >= 0 || M.meta.kind === 'lesson' || M.meta.kind === 'mission') return;
    if (M.state.over) { drop(KEYS.match); return; }
    if (clock.live()) M.meta.clockMs = Math.round(clock.left());
    store(KEYS.match, { v: MATCH_V, kind: 'match', tier: M.state.cfg.tier, state: M.state, meta: M.meta, stats: M.stats, savedAt: Date.now() });
  };
  /* V52:speed — the save (a JSON + localStorage write of the whole match, 10–25 ms at CPU ×4) waits for the board to be the
     human's and quiet: during a hop, the AI's think or a battle it would be a dropped frame. A save asked for meanwhile stays
     due and goes in the human's turn (beginHumanTurn). Leaving the match / hiding the tab still saves at once. */
  var saveDue = false;
  function idleSave() {
    saveDue = true;
    var w = win(), go = function () {
      if (!saveDue) return;
      if (M.busy || M._playing || (M.state && !M.state.over && M.myTurn && !M.myTurn())) return;   // later: beginHumanTurn
      saveDue = false;
      try { M.save(); } catch (e) { /* storage full / private mode */ }
    };
    if (w && typeof w.requestIdleCallback === 'function') w.requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
  }
  function validSave(s) { return !!(s && s.state && !s.state.over && s.state.cfg && !s.state.cfg.rt && (!BC.data.TIERS.v4 || s.state.cfg.tier === 'v4') && BC.data.BOARDS[s.state.cfg.board] && (s.state.size || 8) === 8); }
  M.resume = function () {
    var s = load(KEYS.match, MATCH_V);
    if (!validSave(s)) return false;
    M._aiToken++; M.script = null;
    M.state = s.state; M.meta = s.meta || {}; M.stats = s.stats || { kos: {}, attacks: 0 };
    M.ui = freshUI(); M.busy = false; M.finished = false; M.guide = null; M.lesson = null; M._playing = false; M.prelude = null;
    clock.reset(M.state.cfg.clock ? (M.meta.clockMs != null ? M.meta.clockMs : M.state.cfg.clock.ms) : null);
    return true;
  };
  M.hasSave = function () { return validSave(load(KEYS.match, MATCH_V)); };
  M.savedSummary = function () {
    var s = load(KEYS.match, MATCH_V); if (!validSave(s)) return null;
    return { round: s.state.round, opponent: (s.meta && s.meta.opponent) || 'veteran', clockMs: s.meta && s.meta.clockMs,
      army: s.meta && s.meta.army, rival: s.meta && s.meta.rival };
  };
  M.discard = function () { drop(KEYS.match); };

  // ------------------------------------------------------------------ the action path
  /** legacy campaign coach faces only (old saves of the v2 campaign); V3 lessons and missions never force a face (D10) */
  function decorate(action) {
    if (action.type !== 'attack') return action;
    var i = M.meta.humanAttacks++;
    var f = null;
    if (M.script && M.script.coach && M.script.coach.forceFaces && M.script.coach.forceFaces[i] != null) f = M.script.coach.forceFaces[i];
    if (f == null) return action;
    if (f === 'clash6') {
      var o = null; try { o = E().odds(M.state, action.from, action.to, { strike: action.strike }); } catch (e) { o = null; }
      var mod = o ? o.mod : 0;
      f = Math.max(2, Math.min(19, 6 - mod));
    }
    return Object.assign({}, action, { face: f, scripted: true });
  }
  function preRollOn() { return !!(BC.fx && typeof BC.fx.preRoll === 'function'); }
  M.act = function (action, opts) {
    opts = opts || {};
    if (!M.state || M.state.over || (M.lesson && M.lesson.done)) return false;
    if (M.busy && !opts.ai) return false;
    if (!opts.ai && !M.isHuman(M.state.turn)) return false;
    /* a human attack goes through the battle screen's pre-roll half first (V3 §3: choose ATTACK/SPECIAL, HOLD) */
    if (!opts.ai && !opts.rolled && action.type === 'attack' && preRollOn()) {
      if (!legalFor(M.state, action)) { haptic([20, 40, 20]); if (M.view && M.view.nudge) M.view.nudge(); return false; }
      M.attack(action.from, action.to, action);
      return true;
    }
    /* V4 "Wheels": the AI's attack on a human defender stops on two wheels first — the AI's own, then the defender's (the
       human taps it); the stops ride in the action (a.wheel), so the engine and any replay read the same battle */
    if (opts.ai && !opts.wheeled && action.type === 'attack' && !action.wheel && BC.fx && BC.fx.aiWheels && E().mech && E().mech(M.state) === 'v4' && !M.lesson) {
      var sW = M.state, tokW = M._aiToken;
      M.busy = true; clock.pause('cine');
      BC.fx.aiWheels({ state: sW, from: action.from, to: action.to, view: M.view, defHuman: M.isHuman(sW.turn === 'p1' ? 'p2' : 'p1') }).catch(function (e) { console.error(e); return null; }).then(function (w) {
        if (M.state !== sW || tokW !== M._aiToken) return;
        M.busy = false;
        var aW = Object.assign({}, action);
        if (w && w.a != null) aW.wheel = { a: w.a, d: w.d };
        if (!M.act(aW, Object.assign({}, opts, { wheeled: true }))) { clock.resume('cine'); if (BC.fx.closeAll) BC.fx.closeAll(); M.refresh(); }
      });
      return true;
    }
    if (!opts.ai) action = decorate(action);
    /* V3 "Brawl" (docs/V3-mechanics.md §1): every action applied in the live match carries the elapsed playing time a.t
       (the engine keeps s.m3.t = max(s.m3.t, a.t)); AI search and hypothetical applies never carry one */
    if (M.state.m3 && clock.live() && M.state.cfg.clock && action.t == null) action = Object.assign({}, action, { t: Math.max(0, Math.round((M.state.cfg.clock.ms || matchMs('v3')) - clock.left())) });
    var prev = M.state, res;
    try { res = E().apply(prev, action); }
    catch (e) { haptic([20, 40, 20]); if (M.view && M.view.nudge) M.view.nudge(); return false; }
    M.state = res.state;
    noteEvents(prev, res.events, action);
    /* V51:fix (round 3) — a battle ply is saved once its battle screen has gone, in an idle moment: the synchronous localStorage
       write of the whole match (~25 ms at CPU ×4) sat in the STOP tap's task, i.e. in the first frames of the dice. Leaving the
       match (hub, back, reload) still saves at once (route change / beforeunload). */
    var battle = isBattle(res.events);
    if (!battle) idleSave();                         // V52:speed — a quiet move saves in an idle moment too (not in the tap's task)
    M.ui = freshUI();
    /* V52:speed — a battle ply (the player's attack, after STOP) clears the selection when its screen is gone: under the opaque
       screen the dots / tags / badges re-layout was a dropped frame at the throw, for a board nobody sees */
    if (battle && BC.fx && BC.fx.current && BC.fx.current()) M._clearSel = true;
    else if (M.view && M.view.clearSelection) M.view.clearSelection();
    if (M.lesson) lessonNote(action, res.events, prev);
    var seq = ++M._playSeq;
    (function (opts) {
      if (!opts.ai && !M.lesson && !M.script) {   // V52:speed — think during the show (posted after the tap's first frame)
        var sAI = M.state;
        afterPaint(function () { if (M.state === sAI) { try { M.aiStart(sAI); } catch (e) { console.warn(e); } } });
      }
    })(opts);
    M.play(prev, res.events, action, !!opts.ai, seq, { manual: !opts.ai && M.isHuman(prev.turn) && action.type === 'attack', hand: !opts.ai && M.isHuman(prev.turn) }).then(function () {
      if (battle) idleSave();
      if (seq !== M._playSeq) return;               // V51:debug — the watchdog already resolved this ply (late finish: ignore)
      // V5:generals — both generals comment on the resolved ply (moves and battles alike), after the battle screen closed.
      /* V52:speed (round 3) — in a task of its own after the next frame: react() + the bubble's measuring (12–26 ms at CPU ×4)
         sat in the landing task, on top of the HUD refresh (a 100 ms task; the bubble itself appears ~1 frame later) */
      if (BC.hud && BC.hud.generals) { var mGen = M.meta; afterPaint(function () { if (M.meta !== mGen) return; try { BC.hud.generals(prev, res.events); } catch (e) { console.warn(e); } }); }
      if (M.script && M.script.onResolved) { try { M.script.onResolved(action, res.events); } catch (e) { console.warn(e); } }
      if (M.lesson && lessonCheck()) return;
      M.after();
    });
    return true;
  };
  /** V3 §9.2: a human attack. Clock holds 'cine' → BC.fx.preRoll (→ {special, power}) → apply → BC.fx.play → resume. */
  M.attack = function (from, to, base) {
    if (!M.myTurn()) return Promise.resolve(false);
    var a0 = Object.assign({}, base || {}, { type: 'attack', from: from, to: to });
    delete a0.special; delete a0.power;
    var canHit = legalFor(M.state, a0), dec = deceitAt(M.state, from, to);
    if (!canHit && !dec) return Promise.resolve(false);
    M.busy = true; clock.pause('cine');
    if (M.view) M.view.lock(true);
    var s0 = M.state, token = M._aiToken, scr = null;
    var pre = preRollOn() ? Promise.resolve().then(function () {
      var p = BC.fx.preRoll({ state: s0, from: from, to: to, side: s0.turn, view: M.view, action: a0 });
      scr = BC.fx.current ? BC.fx.current() : null;   // V51:debug — the STOP screen this attack opened
      return p;
    }) : Promise.resolve(null);
    return pre.catch(function (e) { console.error(e); return null; }).then(function (ch) {
      if (M.state !== s0 || token !== M._aiToken) {   // time ran out or the match left meanwhile
        /* V51:debug — a stale chain (its screen went away: back / Continue, time-up) resolves late, e.g. by the dial's idle
           STOP. It must not touch what is live now: no busy / lock reset under a newer attack, no closing of a newer
           battle screen — only its own, if that is somehow still up. */
        if (scr && BC.fx.current && BC.fx.current() === scr && BC.fx.closeAll) BC.fx.closeAll();
        return false;
      }
      M.busy = false;
      if (M.view) M.view.lock(false);
      ch = ch || {};
      if (ch.cancel) { clock.resume('cine'); M.refresh(); return false; }
      if (ch.deceit && ch.action) {                            // V3: Recruit (the DECEPTION section)
        var okD = M.act(Object.assign({}, ch.action), { rolled: true });
        if (!okD && canHit) okD = M.act(a0, { rolled: true });
        if (!okD) { clock.resume('cine'); if (BC.fx && BC.fx.closeAll) BC.fx.closeAll(); M.refresh(); }
        return okD;
      }
      if (!canHit) { clock.resume('cine'); if (BC.fx && BC.fx.closeAll) BC.fx.closeAll(); M.refresh(); return false; }
      var a = Object.assign({}, a0);
      if (ch.special) a.special = true;
      if (ch.super && !ch.special) a.super = true;             // V5:battle — the hero's super armed in the battle window
      if (ch.skill2 && !ch.special) a.skill2 = ch.skill2;      // V2 (docs/V2-mechanics.md §7): the class skill armed in the super row
      if (ch.power) a.power = true;
      if (ch.wheel) a.wheel = { a: ch.wheel.a, d: ch.wheel.d };   // V4 "Wheels": both stops ride in the action (replays)
      var ok = M.act(a, { rolled: true });
      if (!ok && (a.special || a.power || a.super || a.skill2)) ok = M.act(a0, { rolled: true });   // never lose the turn to a refused option
      if (!ok) { clock.resume('cine'); if (BC.fx && BC.fx.closeAll) BC.fx.closeAll(); M.refresh(); }   // V51:debug — no stale STOP screen
      return ok;
    });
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
  /** V52:speed — run f in a task of its own just after the next frame (a hidden tab: a plain timeout) */
  function afterPaint(f) {
    var w = win();
    if (w && typeof w.requestAnimationFrame === 'function' && !(w.document && w.document.hidden)) w.requestAnimationFrame(function () { setTimeout(f, 0); });
    else setTimeout(f, 0);
  }
  function isBattle(events) { return (events || []).some(function (ev) { return ev.t === 'combat' || ev.t === 'duel' || ev.t === 'timeUp' || ev.t === 'm3recruit'; }); }
  /** V3: is the DECEPTION option (Recruit) open from → to? (round 5: only on a square the piece could capture) */
  function deceitAt(state, from, to) {
    try {
      var E = BC.engine;
      if (!E || !E.m3 || !E.m3.deceitRows || !state || !state.cfg || state.cfg.mech !== 'v3') return false;
      return E.m3.deceitRows(state, from, to).some(function (r) { return r.available; });
    } catch (e) { return false; }
  }
  M.deceitAt = function (from, to) { return deceitAt(M.state, from, to); };
  M.play = function (prev, events, action, byAI, seq, o) {
    M.busy = true; M._playing = true;
    M._wd.busy = null;                                         // the busy grace counts per ply, never across a chain of plies
    var cine = isBattle(events);
    if (cine) clock.pause('cine');
    if (M.view) M.view.lock(true);
    var p, fctx = { prev: prev, state: M.state, view: M.view, action: action, byAI: byAI };
    try { p = (M.view && BC.fx && BC.fx.play) ? BC.fx.play(events, fctx) : Promise.resolve(); }
    catch (e) { p = Promise.reject(e); }            // V51:debug — a synchronous throw must not leave M.busy stuck
    return p.catch(function (e) {
      console.error(e);
      if (BC.fx && BC.fx.closeAll) BC.fx.closeAll();
      if (M.view && M.view.board && M.view.board.setState && M.state) M.view.board.setState(M.state);   // the board shows the applied ply
    }).then(function () {
      if (seq != null && seq !== M._playSeq) return; // V51:debug — the watchdog moved on: a late finish never touches the new ply's flags
      M.busy = false; M._playing = false; M._wd.busy = null;
      if (cine) clock.resume('cine');
      if (M._clearSel) { M._clearSel = false; if (M.view && M.view.clearSelection) { try { M.view.clearSelection(); } catch (e) { console.warn(e); } } }
      if (M.view) M.view.lock(false);
      try { M.refresh(); M._rfDone = M.state; } catch (e) { console.warn(e); }   // V51:debug — a HUD refresh error must not swallow the next turn
    });
  };
  M.after = function () {
    var s = M.state; if (!s) return;
    if (M.prelude) { preludeShow(); return; }                // V2 §5–§6: gifts + Kings' roll first (nothing moves meanwhile)
    if (s.over) { M.finish(); return; }
    if (M.lesson && M.lesson.done) return;
    clock.start();
    if (clock.live() && clock.left() <= 0) { M.timeUp(); return; }
    if (!M.isHuman(s.turn)) { M.aiTurn(); return; }
    M.beginHumanTurn();
  };
  /** V2 (docs/V2-mechanics.md §5–§6): open the prelude screens over the match screen (once per mount) */
  function preludeShow() {
    var P = M.prelude;
    if (!P || !hasDOM || !M.view || !M.view.root) return;
    if (P.ui && P.ui.isConnected) return;
    if (!BC.v2ui || !BC.v2ui.run) { M.finishPrelude({ gifts: null, first: 'p1' }); return; }
    P.ui = BC.v2ui.run(M.view.root, M.state, P, function (res) { if (M.prelude === P) M.finishPrelude(res); });
  }
  M.beginHumanTurn = function () {
    var s = M.state;
    var fresh = M.meta.seenPly !== s.ply;
    M.meta.seenPly = s.ply;
    /* V52:speed (round 3) — M.play's end has just refreshed the HUD for this very state (same task): the second full refresh
       (both banners, 32 units, the board's decorations: ~35 ms at CPU ×4) doubled the landing task */
    if (M._rfDone !== s) M.refresh();
    M._rfDone = null;
    if (saveDue) idleSave();                                  // V52:speed — the ply(s) since the last save, in the human's turn
    if (fresh && M.view && M.view.turnStart) M.view.turnStart(s.turn);
    if (M.script && M.script.onTurn) { try { M.script.onTurn(); } catch (e) { console.warn(e); } }
  };
  M.refresh = function () { M._rfDone = null; if (M.view) M.view.refresh(); };

  // ------------------------------------------------------------------ AI turn (§2.1 E7, §3.6)
  function mulberry32(a) {
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  M.thinkMs = function (s, second) {
    if (speed() === 'instant') return 40;
    var lvl = s.cfg.ai[s.turn] || 'rookie', TA = BC.timing && BC.timing.NORMAL.ai;
    // V52:speed — the floor under the AI's own think (THE timing table: 240–300 ms + ≤ 60 ms jitter; was 700–1100 + 150)
    var base = TA ? (TA.think[lvl] || TA.think.veteran) : (THINK[lvl] || 900);
    if (second) base = TA ? TA.thinkSecond : 520;            // the AI's action after its own card play
    return base + Math.floor(mulberry32((s.cfg.seed ^ s.ply) >>> 0)() * (TA ? TA.jitter : 150));
  };
  M.aiTurn = function () {
    var token = ++M._aiToken, s = M.state;
    M.busy = true; M._wd.busy = null;
    var second = !!s.players[s.turn].cardPlayed;
    if (M.view) { M.view.lock(true); M.view.thinking(true); }
    var floor = M.thinkMs(s, second), t0 = Date.now();
    var gate = (M.script && M.script.gate) ? M.script.gate() : Promise.resolve();
    if (!lateReady()) gate = gate.then(lateP);               // V52:speed — the AI lives in the late bundle of the built page
    var job = M.aiStart(s);                                   // V52:speed — usually already running since the player's action
    gate.then(M.whenRunning).then(function () { t0 = Date.now(); return job ? null : raf2(); }).then(function () {
      if (token !== M._aiToken || M.state !== s) return null;
      var action = null;
      if (!action && M.script && M.script.aiAction) { try { action = M.script.aiAction(s); } catch (e) { action = null; } }
      if (!action && M.lesson) action = M.lessonAI(s);
      if (!action && s.cfg.mode === 'tutorial') action = M.tutorialAI(s);
      var pick = action ? Promise.resolve(action) : (job && job.promise ? job.promise : Promise.resolve().then(function () { return M.chooseAI(s); }));
      return pick.then(function (act) {
        if (M._aiJob === job) M._aiJob = null;
        return delay(Math.max(0, floor - (Date.now() - t0))).then(M.whenRunning).then(function () { return act; });
      });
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

  // ------------------------------------------------------------------ V51:debug — the turn watchdog
  /* Owner: "no movement after battle, can't select pieces". Whatever leaves the shell stuck (a promise that never settles,
     an exception mid-battle, a dropped AI turn, a battle-screen remnant), the turn must still resolve. wdCheck() is pure
     bookkeeping over a snapshot (node-testable); the 1 s interval below applies its verdict:
       'cine'   — a battle screen is up but nothing drives it (not busy) for 2 s → remove it, refresh
       'frozen' — busy under a battle screen whose phase has not changed for 15 s, in a phase that does not wait for the
                  player (TAP, the human's STOP dial, the duel / tally wait for a person) → treated like 'busy'
       'busy'   — busy > 10 s with nothing on top (no battle screen, sheet, history, pause, hidden tab) → force the ply to
                  resolve (tear down, unlock, refresh, M.after) and warn
       'ai'     — the AI's turn, idle (not busy) and nothing on top for 3 s → M.after() starts it (not in lessons / scripts:
                  they hold the AI on purpose)
     Game rules never change: the engine state is untouched, only the UI flow is unstuck. A late finish of the stuck chain
     is ignored (M._playSeq / M._aiToken). */
  M.WD_MS = { busy: 10000, cine: 2000, ai: 3000, frozen: 15000, field: 20000 };
  M._wd = { busy: null, cine: null, ai: null, frozen: null, field: null, fired: [] };
  var WD_WAIT = { tap: 1, duel: 1, tally: 1, time: 1 };
  M.wdCheck = function (t, env) {
    var W = M._wd, s = M.state;
    env = env || {};
    var live = !!(s && !s.over && !M.finished && !M.paused && !M.prelude && !env.hidden && env.route === 'match' && !(M.lesson && M.lesson.done));
    if (!live) { W.busy = W.cine = W.ai = W.frozen = W.field = null; return null; }
    var overlay = !!(env.sheet || env.hist);
    if (env.cine && !M.busy && !overlay) { if (W.cine == null) W.cine = t; if (t - W.cine >= M.WD_MS.cine) { W.cine = null; return 'cine'; } } else W.cine = null;
    var waits = WD_WAIT[env.phase] || (env.phase === 'hold' && !M._playing);
    if (env.cine && M.busy && !overlay && !waits && env.phaseAge != null) { if (env.phaseAge >= M.WD_MS.frozen) return 'frozen'; }
    /* a fight playing on the board (BC.field, V5) is a live show like the battle window: it drives itself and ends on its own */
    /* …but only for so long: a board show that outlives WD_MS.field (a lost end timer) is a hang like any other */
    if (env.field) { if (W.field == null) W.field = t; } else W.field = null;
    var field = !!env.field && t - W.field < M.WD_MS.field;
    if (M.busy && !env.cine && !field && !overlay) { if (W.busy == null) W.busy = t; if (t - W.busy >= M.WD_MS.busy) { W.busy = null; return 'busy'; } } else W.busy = null;
    if (!M.busy && !M.isHuman(s.turn) && !env.cine && !field && !overlay && !M.lesson && !M.script) { if (W.ai == null) W.ai = t; if (t - W.ai >= M.WD_MS.ai) { W.ai = null; return 'ai'; } } else W.ai = null;
    return null;
  };
  M.wdApply = function (verdict) {
    if (!verdict) return;
    M._wd.fired.push({ v: verdict, ply: M.state && M.state.ply, at: Date.now() });
    if (M._wd.fired.length > 50) M._wd.fired.shift();
    console.warn('[watchdog] ' + verdict + ' at ply ' + (M.state && M.state.ply) + ' — forcing the turn on');
    if (verdict === 'cine') { if (BC.fx && BC.fx.closeAll) BC.fx.closeAll(); clock.resume('cine'); M.refresh(); return; }
    if (verdict === 'busy' || verdict === 'frozen') {
      M._aiToken++; M._playSeq++;                  // late resolutions of the stuck chain are ignored
      if (BC.fx && BC.fx.closeAll) BC.fx.closeAll();
      if (BC.field && BC.field.clear) { try { BC.field.clear(); } catch (e) { /* gone */ } }   // a stuck board fight lets go of its pieces
      M.busy = false; M._playing = false; clock.resume('cine');
      if (M.view) { M.view.lock(false); if (M.view.thinking) M.view.thinking(false); if (M.view.board && M.view.board.setState) M.view.board.setState(M.state); }
      M.ui = freshUI(); M.refresh();
      M.after();
      return;
    }
    if (verdict === 'ai') M.after();
  };
  var wdPh = { key: null, at: 0 };
  function wdTick() {
    if (!hasDOM || !M.state) return;
    var c = document.querySelector('.cine:not(.out)'), t = now();
    var key = c ? (c.__wdId || (c.__wdId = Math.random())) + '|' + (c.dataset.phase || '') : null;
    if (key !== wdPh.key) { wdPh.key = key; wdPh.at = t; }
    var fb = 0; try { fb = BC.field && BC.field.busyIds ? BC.field.busyIds().length : 0; } catch (e) { fb = 0; }
    var env = { cine: !!c, phase: c ? c.dataset.phase : null, phaseAge: c ? t - wdPh.at : null, sheet: !!document.querySelector('.layer:not(.out)'), hist: !!document.querySelector('.hist:not(.out)'),
      hidden: !!document.hidden, route: currentName, field: fb > 0 };
    if (env.hidden) wdPh.at = t;                   // a hidden tab freezes the battle on purpose: its time does not count
    try { M.wdApply(M.wdCheck(t, env)); } catch (e) { console.warn(e); }
  }
  function aiClock() { return (win().performance && win().performance.now) ? win().performance.now() : Date.now(); }
  function aiOpts(s) {
    var side = s.turn, level = s.cfg.ai[side] || 'rookie';
    var opts = { level: level, side: side, now: aiClock, clock: aiClock, budget: 250, seed: s.cfg.seed, humanSide: s.cfg.human[0] };
    if (clock.live() && M.state === s) opts.timeLeftMs = Math.max(0, Math.round(clock.left()));
    /* Quick Battle on Normal plays casual (QA r2: Normal routed new players in under a minute): no King shots before
       ply 8 and a looser pick. The campaign keeps its tuned fights. */
    if (level === 'veteran' && !M.script && s.cfg.mode === 'ai') { opts.casual = true; opts.slack = 0.55; opts.kingSafePly = 8; }
    return opts;
  }
  /** the AI's raw pick → a legal action (promo Q, a refused «Натиск» dropped), else the fallback */
  function aiFinish(s, act) {
    if (act && act.action) act = act.action;
    if (act && !(act.type && legalFor(s, act))) act = null;
    if (act && act.promo) act = Object.assign({}, act, { promo: 'Q' });
    if (act && act.special && !legalFor(s, act)) { act = Object.assign({}, act); delete act.special; }
    return act || fallbackAI(s);
  }
  /* V52:speed — the AI thinks without freezing the screen: BC.ai.planAsync slices its search (same nodes, same move; the
     wall cap counts compute time only), small slices while something animates (a hop, the battle screen: the frames come
     first), bigger ones while it just "thinks". M.aiStart(s) starts it EARLY — right after the player's own action applied
     (during their hop / battle) — and M.aiTurn picks the running job up, so the AI's reply starts within ~0.5 s. */
  var aiSched = {
    slice: function () { return M._playing ? (document.querySelector && document.querySelector('.cine') ? 6 : 10) : 16; },
    defer: function (f) {                                        // a message-channel hop: no 4 ms timer clamp, frames still go first
      if (!aiSched.ch && typeof MessageChannel !== 'undefined') { var ch = new MessageChannel(), q = []; ch.port1.onmessage = function () { var g = q.shift(); if (g) g(); }; aiSched.ch = { q: q, post: function () { ch.port2.postMessage(0); } }; }
      if (aiSched.ch) { aiSched.ch.q.push(f); aiSched.ch.post(); } else setTimeout(f, 0);
    }
  };
  /* V52:speed — the AI's search runs in a Web Worker when the page can start one (http(s); the rules are importScripts'ed:
     the dev files one by one, the built page's dist/ai-core.js). The worker answers with ai.plan()'s pick for the very same
     state and options; the main thread only checks it is legal. No worker (file://, a refused blob, a slow first load, an
     error, 4 s without an answer): the sliced search above, on the main thread. */
  var AIW = { w: null, ok: false, dead: false, seq: 0, pend: {}, cur: null };
  var AIW_SHIM = 'self.onmessage=function(e){var d=e.data,r=null,err=null;try{var o=d.opts||{};o.now=o.clock=function(){return performance.now()};' +
    'var p=self.BC.ai.plan(d.state,o.level,o.clock,o);r={action:p.action,value:p.value,depth:p.depth,nodes:p.nodes,level:p.level,ms:p.ms}}' +
    'catch(x){err=String(x&&x.message||x)}self.postMessage({id:d.id,r:r,err:err})};self.postMessage({ready:1});';
  function aiwUrls() {
    var base = (BC.late && BC.late.base) || '';
    try { if (!base) base = new URL('.', document.baseURI).href; } catch (e) { return null; }
    if (!/^https?:/.test(base)) return null;                       // file://: a blob worker cannot importScripts local files
    return BC.late ? [base + 'ai-core.js' + (BC.late.v ? '?v=' + BC.late.v : '')] : ['util', 'rng', 'data', 'data-campaign', 'engine', 'cards', 'ai'].map(function (f) { return base + 'js/' + f + '.js'; });
  }
  function aiwKill() { if (AIW.w) { try { AIW.w.terminate(); } catch (e) { /* gone */ } } AIW.w = null; AIW.ok = false; Object.keys(AIW.pend).forEach(function (k) { AIW.pend[k].reject(new Error('ai worker gone')); }); AIW.pend = {}; AIW.cur = null; }
  function aiwStart() {
    if (AIW.w || AIW.dead || !hasDOM || typeof Worker === 'undefined' || typeof Blob === 'undefined' || !win().URL || !win().URL.createObjectURL) return AIW.w;
    var urls = aiwUrls(); if (!urls) { AIW.dead = true; return null; }
    try {
      var src = 'importScripts(' + urls.map(function (u) { return JSON.stringify(u); }).join(',') + ');' + AIW_SHIM;
      AIW.w = new Worker(win().URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    } catch (e) { AIW.dead = true; AIW.w = null; return null; }
    AIW.w.onmessage = function (e) {
      var d = e.data || {};
      if (d.ready) { AIW.ok = true; return; }
      var P = AIW.pend[d.id]; if (!P) return;
      delete AIW.pend[d.id]; if (AIW.cur === d.id) AIW.cur = null;
      if (d.err || !d.r) P.reject(new Error(d.err || 'ai worker: no pick')); else P.resolve(d.r);
    };
    AIW.w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); AIW.dead = true; aiwKill(); };
    return AIW.w;
  }
  function aiwPlan(s, opts) {
    if (!AIW.ok || !AIW.w) return null;
    var id = ++AIW.seq, o = {};
    Object.keys(opts).forEach(function (k) { if (typeof opts[k] !== 'function') o[k] = opts[k]; });
    var job = { cancel: function () { if (AIW.pend[id]) { delete AIW.pend[id]; if (AIW.cur === id) aiwKill(); } } };
    job.promise = new Promise(function (res, rej) {
      AIW.pend[id] = { resolve: res, reject: rej }; AIW.cur = id;
      setTimeout(function () { if (AIW.pend[id]) { aiwKill(); rej(new Error('ai worker: timeout')); } }, 4000);
      try { AIW.w.postMessage({ id: id, state: s, opts: o }); } catch (e) { delete AIW.pend[id]; rej(e); }
    });
    return job;
  }
  /** one planning job on the worker (or the sliced search): {state, promise → a legal action, cancel(), abandon()} — the body
   *  M.aiStart always had (abandon() leaves a busy worker be) */
  function planJob(s, opts, fallback) {
    var A = BC.ai, stop = null, job = { state: s, dead: false, cancel: function () { job.dead = true; if (stop) stop(); },
      abandon: function () { job.dead = true; if (!job.worker && stop) stop(); } };
    if (!A || typeof A.planAsync !== 'function') return null;
    var sliced = function () { var j = hasDOM ? A.planAsync(s, opts, aiSched) : A.planAsync(s, opts, {}); stop = j.cancel; return j.promise; };
    try {
      if (hasDOM) aiwStart();
      var wj = hasDOM ? aiwPlan(s, opts) : null, pick;
      if (wj) { stop = wj.cancel; job.worker = true; pick = wj.promise.then(null, function (e) { console.warn(e); job.worker = false; return job.dead ? new Promise(function () {}) : sliced(); }); }
      else pick = sliced();
      job.promise = pick.then(function (r) { return aiFinish(s, r); }, function (e) { console.warn(e); return fallback(s); });
    } catch (e) { console.warn(e); return null; }
    return job;
  }
  M.aiStart = function (s) {
    if (!s || s.over || M.isHuman(s.turn) || (M.script && M.script.aiAction) || M.lesson || s.cfg.mode === 'tutorial') return null;
    if (M._aiJob && M._aiJob.state === s) return M._aiJob;
    if (M._aiJob && M._aiJob.cancel) M._aiJob.cancel();
    if (!BC.ai || typeof BC.ai.planAsync !== 'function' || !hasDOM) return null;
    var job = planJob(s, aiOpts(s), M.chooseAI);
    if (!job) return null;
    M._aiJob = job;
    return job;
  };
  M.chooseAI = function (s) {
    var side = s.turn, level = s.cfg.ai[side] || 'rookie', A = BC.ai, act = null;
    var opts = aiOpts(s);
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
    return aiFinish(s, act);
  };
  function legalFor(s, a) { try { E().apply(s, a, { sim: true }); return true; } catch (e) { return false; } }
  function plainActs(s) {
    return E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false })
      .filter(function (a) { return (a.type === 'move' || a.type === 'attack') && (!a.promo || a.promo === 'Q') && !a.special; });
  }
  /* a gentle opponent (kept for the legacy 'tutorial' mode): after the opening it only walks for its first 6 turns, never
     attacks the King, and 60% of the time makes a quiet move. Deterministic per seed and ply. */
  M.tutorialAI = function (s, choose) {
    var side = s.turn, R = mulberry32(((s.cfg.seed || 1600) * 31 + s.ply * 977) >>> 0);
    var acts = plainActs(s);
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
  /* the lesson opponent (V3 §4.3): it never attacks, so nobody loses a lesson by accident. It walks its King first
     (lesson 4: King only); a lesson's own goal never depends on what it does. Deterministic per seed and ply. */
  M.lessonAI = function (s) {
    var side = s.turn, R = mulberry32(((s.cfg.seed || 1601) * 131 + s.ply * 977) >>> 0);
    var acts = plainActs(s);
    if (!acts.length) return { type: 'pass' };
    var kSq = null; try { kSq = E().kingSq(s, side); } catch (e) { kSq = null; }
    var quiet = acts.filter(function (a) { return a.type === 'move'; });
    var kingQuiet = quiet.filter(function (a) { return a.from === kSq; });
    var L = M.lesson || {};
    /* keep the King on its back two ranks, away from the action, and off the lesson's flag */
    var calm = kingQuiet.filter(function (a) { var r = +a.to.slice(1); return (side === 'p2' ? r >= 7 : r <= 2) && a.to !== L.flag; });
    var pool = calm.length ? calm : (kingQuiet.length ? kingQuiet : (L.id === 'win' ? [] : quiet.filter(function (a) { return a.to !== L.flag; })));
    if (!pool.length) pool = L.id === 'win' && kingQuiet.length ? kingQuiet : quiet;
    if (!pool.length) return { type: 'pass' };
    return pool[Math.floor(R() * pool.length)];
  };
  function fallbackAI(s) {
    var acts = E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false })
      .filter(function (a) { return a.type !== 'rest' && (!a.promo || a.promo === 'Q') && !a.special; });
    if (!acts.length) return { type: 'pass' };
    var best = null, bv = -1e9, V = (BC.data && BC.data.MATERIAL) || { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
    acts.forEach(function (a, i) {
      var v = ((s.ply * 7 + i * 13) % 17) / 100;
      if (a.type === 'attack') {
        var o = E().odds(s, a.from, a.to), d = s.board[E()._.I(s, a.to)];
        if (o && d) v += o.kill * (d.cls === 'K' ? 12 : (V[d.cls] || 1)) * 2 + o.hit * 0.5;
      }
      if (v > bv) { bv = v; best = a; }
    });
    return best;
  }
  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function raf2() { return new Promise(function (r) { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { requestAnimationFrame(r); }); else setTimeout(r, 16); }); }

  // ------------------------------------------------------------------ TUTORIAL mode: lessons (V3 §4.3, D10)
  /* The UI fallback for js/data.js LESSONS (core owns the data; ids, positions and goals per V3 §4.3). A core entry with
     the same id wins field by field (setup, seed, elixirStart, flag…). Goals count actions, never outcomes, and no face
     is ever forced, so every % shown in a lesson is the engine's true odds. */
  var LESSONS_UI = [
    { id: 'move', icon: 'N', seed: 1601, flag: 'c5', goal: { kind: 'reach', cls: 'N', sq: 'c5' },
      setup: { p1: [{ sq: 'e1', cls: 'K' }, { sq: 'b1', cls: 'N' }, { sq: 'c1', cls: 'B' }, { sq: 'd2', cls: 'P' }, { sq: 'e2', cls: 'P' }],
        p2: [{ sq: 'e8', cls: 'K' }, { sq: 'd7', cls: 'P' }] } },
    { id: 'fight', icon: 'R', seed: 1602, goal: { kind: 'attacks', n: 2 },
      setup: { p1: [{ sq: 'e1', cls: 'K' }, { sq: 'd1', cls: 'R' }, { sq: 'c3', cls: 'N' }, { sq: 'd4', cls: 'P' }],
        p2: [{ sq: 'e8', cls: 'K' }, { sq: 'e5', cls: 'P' }, { sq: 'c6', cls: 'P' }, { sq: 'f6', cls: 'B' }] } },
    { id: 'special', icon: 'Q', seed: 1603, elixirStart: { p1: 3, p2: 0 }, goal: { kind: 'special', n: 1 },
      setup: { p1: [{ sq: 'e1', cls: 'K' }, { sq: 'd1', cls: 'Q' }, { sq: 'f3', cls: 'N' }, { sq: 'e4', cls: 'P' }],
        p2: [{ sq: 'e8', cls: 'K' }, { sq: 'e6', cls: 'R' }, { sq: 'd6', cls: 'P' }] } },
    { id: 'win', icon: 'K', seed: 1604, ai: 'rookie', goal: { kind: 'win' },
      setup: { p1: [{ sq: 'g1', cls: 'K' }, { sq: 'd4', cls: 'Q' }, { sq: 'a1', cls: 'R' }, { sq: 'f2', cls: 'P' }, { sq: 'g2', cls: 'P' }, { sq: 'h2', cls: 'P' }],
        p2: [{ sq: 'e8', cls: 'K' }, { sq: 'e7', cls: 'P' }] } }
  ];
  /** the four lessons, merged with core's LESSONS when present */
  function lessons() {
    var core = (BC.data && Array.isArray(BC.data.LESSONS)) ? BC.data.LESSONS : [];
    return LESSONS_UI.map(function (L) {
      var c = core.filter(function (x) { return x && x.id === L.id; })[0];
      var out = Object.assign({}, L, c || {});
      out.goal = L.goal;                                        // the shell counts goals in its own (action) terms
      var one = function (v) { return Array.isArray(v) ? v[0] : v; };
      if (c && c.goal && c.goal.sq && L.goal.kind === 'reach' && typeof one(c.goal.sq) === 'string') { out.goal = Object.assign({}, L.goal, { sq: one(c.goal.sq) }); out.flag = one(c.goal.sq); }
      if (c && typeof one(c.flag || c.flags) === 'string') out.flag = one(c.flag || c.flags);
      if (typeof out.flag !== 'string') out.flag = L.flag || null;
      out.icon = L.icon;
      return out;
    });
  }
  function lessonById(id) { return lessons().filter(function (L) { return L.id === id; })[0] || lessons()[0]; }
  /** roster slot per class, in file order (K, Q, N1, N2, B1, …, P1…P8), so lesson troops are real people too */
  function stampSlots(list, army) {
    var n = {}, sorted = list.slice().sort(function (a, b) { return a.sq.charCodeAt(0) - b.sq.charCodeAt(0) || (+a.sq.slice(1)) - (+b.sq.slice(1)); });
    var slotOf = {};
    sorted.forEach(function (e) {
      var c = e.cls; n[c] = (n[c] || 0) + 1;
      slotOf[e.sq] = (c === 'K' || c === 'Q') ? c : c + n[c];
    });
    var R = BC.data && BC.data.ROSTER && BC.data.ROSTER[army];
    return list.map(function (e) {
      var x = Object.assign({}, e), slot = slotOf[e.sq];
      if (R && R[slot] && !x.rid) { x.rid = army + '.' + slot; if (!x.art) x.art = R[slot].art; }
      return x;
    });
  }
  /** the engine cfg of a lesson (pure; exported for tests) */
  M.lessonCfg = function (id, army, rival) {
    var L = lessonById(id), D = BC.data;
    army = army && D.ARMIES[army] ? army : 'tokugawa';
    rival = rival && D.ARMIES[rival] && rival !== army ? rival : otherArmy(army);
    if (typeof D.lessonCfg === 'function' && Array.isArray(D.LESSONS) && D.LESSONS.some(function (x) { return x.id === L.id; })) {
      var cc = D.lessonCfg(L.id, army, rival);                // core's cfg (stamps the roster on the lesson troops)
      cc.speed = speed(); cc.mode = 'lesson'; cc.clock = null;
      return cc;
    }
    var board = D.BOARDS.skirmish8 ? 'skirmish8' : 'sekigahara8';
    var setup = { p1: stampSlots(L.setup.p1, army), p2: stampSlots(L.setup.p2, rival) };
    var cfg = { board: board, tier: tierFor(), mode: 'lesson', armies: { p1: army, p2: rival }, ai: { p1: null, p2: L.ai || 'rookie' },
      human: ['p1'], seed: L.seed != null ? L.seed : 1601, speed: speed(), setup: setup, clock: null, lesson: L.id,
      skirmish: { roundCap: 40, cap: 40, levels: false, rout: false } };
    if (L.elixirStart) cfg.elixirStart = Object.assign({}, L.elixirStart);
    if (!D.BOARDS.skirmish8) delete cfg.skirmish;
    return cfg;
  };
  M.startLesson = function (id, army, seed) {
    if (!lateReady()) { lateSplash(); lateP().then(function () { if (lateWant === '') { lateWant = null; M.startLesson(id, army, seed); } }); return; }
    var L = lessonById(id);
    var cfg = M.lessonCfg(L.id, army);
    var idx = lessons().map(function (x) { return x.id; }).indexOf(L.id);
    M.lesson = { id: L.id, idx: idx, n: lessons().length, goal: L.goal, flag: L.flag || null, attacks: 0, specials: 0, kingHits: 0,
      selected: {}, react: null, done: false, failed: false, army: cfg.armies.p1 };
    M.begin(E().newMatch(cfg), { kind: 'lesson', lesson: L.id, opponent: 'rookie', army: cfg.armies.p1, humanSide: 'p1' });
    M.guide = lessonGuide();
    emitLesson('start');
  };
  function emitLesson(type, extra) {
    if (!hasDOM || !M.lesson) return;
    document.dispatchEvent(new CustomEvent('bc:lesson', { detail: Object.assign({ type: type, lesson: M.lesson.id, idx: M.lesson.idx }, extra || {}) }));
  }
  function pieceAtSq(s, sq) { try { return s.board[E()._.I(s, sq)] || null; } catch (e) { return null; } }
  function findPiece(s, side, cls) { return s.board.filter(function (p) { return p && p.side === side && p.cls === cls; })[0] || null; }
  /** shortest legal knight walk to the flag (for the pointer) */
  function knightStep(s, from, to) {
    var f = function (q) { return [q.charCodeAt(0) - 97, +q.slice(1) - 1]; }, sq = function (c, r) { return String.fromCharCode(97 + c) + (r + 1); };
    var seen = {}, Q = [[from, null]]; seen[from] = 1;
    var J = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
    while (Q.length) {
      var cur = Q.shift(), c = f(cur[0]);
      if (cur[0] === to) return cur[1];
      J.forEach(function (j) {
        var x = c[0] + j[0], y = c[1] + j[1]; if (x < 0 || y < 0 || x > 7 || y > 7) return;
        var n = sq(x, y); if (seen[n]) return;
        var occ = pieceAtSq(s, n); if (occ && n !== to) return;
        seen[n] = 1; Q.push([n, cur[1] || n]);
      });
    }
    return to;
  }
  /** the attack the coach points at; a troop already selected keeps the pointer (no flip-flopping between attackers) */
  function bestAttack(s, sel) {
    var best = null, bv = -1;
    try {
      plainActs(s).forEach(function (a) {
        if (a.type !== 'attack') return;
        var d = pieceAtSq(s, a.to); if (!d) return;
        var o = E().odds(s, a.from, a.to);
        var p = o ? (o.v === 4 ? o.headline.value / 100 : o.hit) : 0;      // V4: the K.O.% the board chip shows
        var v = p + (d.cls === 'K' ? 2 : 0) + (sel && a.from === sel ? 10 : 0);
        if (v > bv) { bv = v; best = { from: a.from, to: a.to, hit: p, v4: !!(o && o.v === 4) }; }
      });
    } catch (e) { best = null; }
    return best;
  }
  /** the coach (compatible with the v2 guide renderer: step() → {line, pointer, wait, auto}; V3 adds key/vars/target).
   *  Lines react to what actually happened; nothing is scripted to succeed. */
  function lessonGuide() {
    var G = { lesson: true, i: 0 };
    G.step = function () { return M.lessonCoach(); };
    G.aiAction = null;
    return G;
  }
  function coachStep(key, vars, pointer, extra) {
    var st = Object.assign({ key: key, vars: vars || null, pointer: pointer }, extra || {});
    st.line = vars ? T(key, vars) : key;                     // pre-filled when it has variables (the renderer passes none)
    return st;
  }
  /** V3 hook for match-ui: the current coach line {key, vars, line, pointer, wait?, auto?, target?} or null */
  M.lessonCoach = function () {
    var L = M.lesson, s = M.state;
    if (!L || !s || L.done || s.over) return null;
    // the reaction line ("HIT! …" / "Missed …") counts its 2.6 s from when the battle screen closes, not from the tap (QA desk: lesson 2 never showed it)
    if (L.react && L.react.pending && !(hasDOM && document.querySelector('.cine'))) { L.react.pending = false; L.react.until = Date.now() + 2600; }
    if (L.react && L.react.pending) return null;                // still on the battle screen
    if (L.react && L.react.until > Date.now()) return coachStep(L.react.key, L.react.vars, L.react.pointer, { auto: 1800, react: true });
    if (s.turn !== 'p1') return null;
    var sel = M.ui && M.ui.sel;
    if (L.id === 'move') {
      var N = findPiece(s, 'p1', 'N'); if (!N) return null;
      var nSq = sqOfPiece(s, N);
      if (sel !== nSq) return coachStep(L.moved ? 'tut.flag' : 'tut.tapTroop', null, nSq, { wait: { select: nSq } });
      var next = knightStep(s, nSq, L.flag || 'c5');
      return coachStep(L.moved ? 'tut.flag' : (L.dotShown ? 'tut.knightL' : 'tut.tapDot'), null, next, { target: 'square' });
    }
    if (L.id === 'fight' || L.id === 'special' || L.id === 'win') {
      var full = s.players.p1.elixir != null && s.players.p1.elixir >= ((BC.data.ELIXIR && BC.data.ELIXIR.cost) || 5);
      if (L.id === 'special' && !full) {
        var mover = findPiece(s, 'p1', 'N') || findPiece(s, 'p1', 'Q');
        var mSq = mover ? sqOfPiece(s, mover) : null;
        // not full yet: walk a troop to charge the bar (+1 per turn). Selected → point at one of its dots
        if (mSq && sel === mSq) {
          var mv = plainActs(s).filter(function (a) { return a.type === 'move' && a.from === mSq; });
          var safe = mv.filter(function (a) { var r = parseInt(a.to.slice(1), 10); return r <= 4; });   // stay on our half
          var pick = (safe.length ? safe : mv)[0];
          if (pick) return coachStep('tut.charge', null, pick.to, { target: 'square' });
        }
        return coachStep(sel ? 'tut.tapTroop' : 'tut.charge', null, mSq, { target: 'square', wait: { select: mSq } });
      }
      var ba = bestAttack(s, sel);
      if (L.id === 'win') {
        var ek = null; try { ek = E().kingSq(s, 'p2'); } catch (e) { ek = null; }
        var kAtt = null;
        plainActs(s).forEach(function (a) { if (a.type === 'attack' && a.to === ek && (!kAtt || a.from === sel)) kAtt = a; });
        if (kAtt && sel !== kAtt.from) return coachStep('tut.beatKing', null, kAtt.from, { target: 'square' });
        if (kAtt) return coachStep('tut.beatKing', null, ek, { target: 'enemy' });
        var ap = approach(s, ek, sel);                         // no shot at the King yet: walk a troop into range
        if (ap && sel !== ap.from) return coachStep('tut.beatKing', null, ap.from, { target: 'square' });
        if (ap) return coachStep('tut.beatKing', null, ap.to, { target: 'square' });
        if (ba && sel !== ba.from) return coachStep('tut.beatKing', null, ba.from, { target: 'square' });
        if (ba) return coachStep('tut.beatKing', null, ba.to, { target: 'enemy' });
        return null;
      }
      if (!ba) {
        var anyMove = plainActs(s).filter(function (a) { return a.type === 'move'; })[0];
        return anyMove ? coachStep('tut.tapTroop', null, sel === anyMove.from ? anyMove.to : anyMove.from, { target: 'square' }) : null;
      }
      if (sel !== ba.from) return coachStep(L.id === 'special' ? 'elixir.tipFull' : 'tut.tapTroop', null, ba.from, { wait: L.id === 'fight' && L.attacks === 0 ? { select: ba.from } : null });
      if (L.id === 'special') return coachStep('elixir.tipFull', null, ba.to, { target: 'special' });
      if (ba.v4) return coachStep(L.attacks === 0 ? 'tut.pct4' : 'tut.hold4', { p: Math.round(ba.hit * 100) }, ba.to, { target: 'enemy' });
      return coachStep(L.attacks === 0 ? 'tut.pct' : 'tut.hold', { p: Math.round(ba.hit * 100) }, ba.to, { target: 'enemy' });
    }
    return null;
  };
  /** a quiet move after which that troop can attack `target` (lesson 4: walk the Queen into range of the King) */
  function approach(s, target, sel) {
    if (!target) return null;
    var moves = plainActs(s).filter(function (a) { return a.type === 'move'; });
    if (sel) moves.sort(function (a, b) { return (b.from === sel) - (a.from === sel); });
    for (var i = 0; i < moves.length; i++) {
      try {
        var nx = E().apply(s, moves[i], { sim: true }).state;
        var t = E().clone(nx); t.turn = 'p1';
        if (legalFor(t, { type: 'attack', from: moves[i].to, to: target })) return moves[i];
      } catch (e) { /* next */ }
    }
    return null;
  }
  function sqOfPiece(s, p) { for (var i = 0; i < s.board.length; i++) if (s.board[i] === p) return BC.util.idxToSq(i, s.size); return null; }
  /** a human select (no engine action) moves the coach on */
  M.guideSelect = function (sq) {
    var L = M.lesson;
    if (L && L.id === 'move') { var p = pieceAtSq(M.state, sq); if (p && p.cls === 'N' && p.side === 'p1') L.dotShown = L.dotShown || L.selectedOnce; L.selectedOnce = true; }
    if (M.view && M.view.guideUpdate) M.view.guideUpdate();
  };
  /** lessons restrict nothing but the first taught tap */
  M.guideAllows = function () { return true; };
  function lessonNote(action, events, prev) {
    var L = M.lesson; if (!L || prev.turn !== 'p1') return;
    if (action.type === 'move' && L.id === 'move') { L.moved = true; L.dotShown = true; }
    var cb = events.filter(function (ev) { return ev.t === 'combat'; })[0];
    if (action.type === 'attack' && cb) {
      L.attacks++;
      var spent = action.special || events.some(function (ev) { return ev.t === 'elixir' && ev.reason === 'special'; }) || !!cb.special;
      if (spent) L.specials++;
      var band = cb.band || (cb.killedDef || (cb.dmgDef > 0) ? 'hit' : (cb.dmgAtt > 0 ? 'clash' : 'miss'));
      var key = band === 'miss' ? 'tut.miss' : band === 'clash' ? 'tut.clash' : 'tut.hit';
      if (cb.v === 4) key = { ko: 'tut.ko', wound: 'tut.wound', none: 'tut.miss', backfire: 'tut.backfire' }[cb.kind] || 'tut.miss';   // V4 §4.2: by ev.kind
      if (L.id === 'special' && spent) key = 'tut.rare';
      var def = pieceAtSq(prev, action.to);
      if (L.id === 'win' && def && def.cls === 'K') { L.kingHits++; if (cb.v === 4 ? cb.armourCrack === 'def' : (!cb.killedDef && (cb.armour || cb.armourSaved || band !== 'miss'))) key = cb.v === 4 ? 'tut.armour4' : 'tut.armour'; }
      L.react = { key: key, vars: null, pointer: action.to, until: Date.now() + 2600, pending: hasDOM };
    }
    emitLesson('action', { action: action });
  }
  /** after each resolved action: done / failed? returns true when the lesson took over the flow */
  function lessonCheck() {
    var L = M.lesson, s = M.state; if (!L || L.done) return !!(L && L.done);
    var g = L.goal || {}, ok = false;
    if (s.over) {
      if (s.over.winner === 'p1' && g.kind === 'win') ok = true;
      else if (s.over.winner !== 'p1') { lessonFail(); return true; }
      else ok = true;                                     // any other win also finishes the lesson
    }
    if (g.kind === 'reach') { var p = pieceAtSq(s, g.sq); ok = ok || !!(p && p.side === 'p1' && (!g.cls || p.cls === g.cls)); }
    if (g.kind === 'attacks') ok = ok || L.attacks >= (g.n || 2);
    if (g.kind === 'special') ok = ok || L.specials >= (g.n || 1);
    if (!ok) return false;
    M.lessonDone();
    return true;
  }
  M.lessonDone = function () {
    var L = M.lesson; if (!L || L.done) return;
    L.done = true; M._aiToken++; M.busy = false; M.guide = null;
    progress.lessons = progress.lessons || {};
    progress.lessons[L.id] = true;
    progress.tutorialDone = LESSON_IDS.every(function (id) { return progress.lessons[id]; });
    saveProgress();
    if (M.view && M.view.guideUpdate) M.view.guideUpdate();
    emitLesson('done');
    var next = lessons()[L.idx + 1] || null;
    var show = function () {
      if (M.lesson !== L) return;
      if (BC.screens && BC.screens.lessonDone) BC.screens.lessonDone({ lesson: L.id, idx: L.idx, next: next ? next.id : null, last: !next, army: L.army });
    };
    setTimeout(show, speed() === 'instant' ? 0 : 700);
  };
  function lessonFail() {
    var L = M.lesson; if (!L) return;
    L.failed = true; L.done = true; M._aiToken++;
    emitLesson('fail');
    toast(T('tut.retry'), { kind: 'warn' });
    setTimeout(function () { if (M.lesson === L) M.restartLesson(); }, speed() === 'instant' ? 0 : 1200);
  }
  M.restartLesson = function () {
    var L = M.lesson; if (!L) return;
    M.startLesson(L.id, L.army);
    mount('match');
  };
  M.skipLesson = function () {
    var L = M.lesson; if (!L) return;
    M.lessonDone();
  };
  M.lessons = lessons;
  M.lessonProgress = function () {
    var done = LESSON_IDS.filter(function (id) { return progress.lessons && progress.lessons[id]; }).length;
    var next = LESSON_IDS.filter(function (id) { return !(progress.lessons && progress.lessons[id]); })[0] || null;
    return { done: done, total: LESSON_IDS.length, next: next, map: Object.assign({}, progress.lessons || {}) };
  };
  /* the v2 hud's "Skip" button calls this; in a lesson it skips the lesson */
  M.skipGuide = function () { if (M.lesson) M.skipLesson(); else { M.guide = null; if (M.view && M.view.guideUpdate) M.view.guideUpdate(); } };
  M.guideAutoDone = function () {
    var L = M.lesson;
    if (L && L.react) L.react = null;
    if (M.view && M.view.guideUpdate) M.view.guideUpdate();
  };

  // ------------------------------------------------------------------ the 5-minute match clock (V3 D1, D2, §4.1)
  /* UI-owned wall time; the engine never reads it. Runs only for a live V3 Quick / vs Friend match with no hold reason.
     Reasons: cine (battle screen), menu (☰ / pause), sheet (character card), history (history board), hidden (tab), timeup. */
  var CL = { ms: null, total: null, holds: {}, t0: null, bt0: null, timer: null, watch: null, fns: [], lastSec: null, started: false, firing: false };
  function now() { return (win().performance && win().performance.now) ? win().performance.now() : Date.now(); }
  var clock = {
    /** ms left (null when this match has no clock) */
    left: function () { if (CL.ms == null) return null; return Math.max(0, CL.t0 != null ? CL.ms - (now() - CL.t0) : (CL.bt0 != null ? CL.ms - (now() - CL.bt0) : CL.ms)); },
    total: function () { return CL.total; },
    live: function () { return CL.ms != null && !!M.state && !M.state.over; },
    running: function () { return clock.live() && CL.started && CL.t0 != null; },
    holds: function () { return Object.keys(CL.holds); },
    pause: function (reason) { settle(); CL.holds[reason || 'menu'] = 1; sync(); },
    resume: function (reason) { settle(); delete CL.holds[reason || 'menu']; sync(); },
    set: function (ms) { settle(); CL.ms = Math.max(0, +ms || 0); if (CL.total == null) CL.total = CL.ms; CL.lastSec = null; sync(); tick(); },
    onTick: function (fn) { CL.fns.push(fn); return function () { CL.fns = CL.fns.filter(function (f) { return f !== fn; }); }; },
    start: function () { if (CL.ms == null || CL.started) return; CL.started = true; sync(); tick(); },
    reset: function (ms) {
      CL.ms = ms == null ? null : Math.max(0, ms); CL.total = CL.ms; CL.t0 = null; CL.bt0 = null; CL.started = false; CL.firing = false; CL.lastSec = null;
      var keep = {}; if (CL.holds.hidden) keep.hidden = 1; CL.holds = keep;
      sync(); emit();
    },
    fmt: function (ms) { var t = Math.ceil(Math.max(0, ms || 0) / 1000); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  };
  function settle() { if (CL.t0 != null) { CL.ms = clock.left(); CL.t0 = null; } }
  /* safety net: any battle screen, history board or sheet on top of the match holds the clock ('overlay'), even when the
     code that opened it did not call pause() itself */
  var OVERLAY_SEL = '.hist, .layer:not(.out)', CINE_SEL = '.cine';     // a battle screen holds as 'cineov' (V3: charged, below)
  function watchOverlays() {
    var want = CL.ms != null && CL.started && !!M.state && !M.state.over && hasDOM;
    if (want && !CL.watch) CL.watch = setInterval(function () {
      if (!(CL.ms != null && CL.started && M.state && !M.state.over)) { clearInterval(CL.watch); CL.watch = null; return; }
      var on = !!document.querySelector(OVERLAY_SEL), cn = !!document.querySelector(CINE_SEL);
      if (on && !CL.holds.overlay) clock.pause('overlay');
      else if (!on && CL.holds.overlay) clock.resume('overlay');
      if (cn && !CL.holds.cineov) clock.pause('cineov');
      else if (!cn && CL.holds.cineov) clock.resume('cineov');
    }, 150);
  }
  /* V3 round 3 (owner: a 3-minute match): in a Brawl match the 3:00 is real time. A battle screen still holds the clock (time-up
     never lands mid-fight), but its length is charged to the clock when it closes; menus, the history board, the promotion
     picker and a hidden tab stay free. CL.bt0 = when the charged hold began. */
  var CHARGED = { cine: 1, cineov: 1 };
  function charging() {
    if (CL.ms == null || !CL.started || !M.state || !M.state.m3 || M.state.over) return false;
    var ks = Object.keys(CL.holds);
    return ks.length > 0 && ks.every(function (k) { return CHARGED[k]; });
  }
  function chargeSync() {
    var on = charging();
    if (on && CL.bt0 == null) CL.bt0 = now();
    else if (!on && CL.bt0 != null) {
      CL.ms = Math.max(0, CL.ms - (now() - CL.bt0)); CL.bt0 = null;
      if (CL.ms <= 0) setTimeout(lateTimeUp, 0);
    }
  }
  function lateTimeUp() {
    if (CL.ms == null || CL.ms > 0 || CL.firing || !CL.started || !M.state || M.state.over || CL.bt0 != null) return;
    if (M._playing) { setTimeout(lateTimeUp, 150); return; }
    emit(); M.timeUp();
  }
  function sync() {
    watchOverlays();
    chargeSync();
    var run = CL.ms != null && CL.started && !!M.state && !M.state.over && !Object.keys(CL.holds).length && CL.ms > 0;
    if (run && CL.t0 == null) CL.t0 = now();
    if (!run) settle();
    if (run && !CL.timer && hasDOM) CL.timer = setInterval(tick, 200);
    if (!run && CL.timer) { clearInterval(CL.timer); CL.timer = null; }
  }
  function emit() {
    var l = clock.left();
    if (hasDOM) document.dispatchEvent(new CustomEvent('bc:clock', { detail: { left: l, total: CL.total, running: clock.running() } }));
    CL.fns.forEach(function (f) { try { f(l); } catch (e) { console.warn(e); } });
  }
  function tick() {
    if (CL.ms == null) return;
    var l = clock.left(), sec = Math.ceil(l / 1000);
    if (sec !== CL.lastSec) {
      CL.lastSec = sec; emit();
      if (clock.running() && sec <= 10 && sec > 0) sound('clockTick', { rate: sec <= 3 ? 1.15 : 1 });
    }
    if (l <= 0 && CL.started && !CL.firing && M.state && !M.state.over && CL.bt0 == null) {
      settle(); CL.ms = 0;
      if (M._playing) return;            // a move is still sliding: try on the next tick
      M.timeUp();
    }
  }
  M.clock = clock;

  /** V3 §9.2: at 0:00 — clear selection, stop the AI, hold 'timeup', apply {type:'timeUp'}, play BC.fx.timeUp, results */
  M.timeUp = function () {
    var s = M.state;
    if (!s || s.over || !s.cfg.clock || CL.firing) return Promise.resolve(false);
    if (M._playing) { return delay(120).then(M.timeUp); }
    CL.firing = true;
    M._aiToken++; M.ui = freshUI();
    if (M.view) { if (M.view.clearSelection) M.view.clearSelection(); if (M.view.thinking) M.view.thinking(false); }
    settle(); CL.ms = 0; clock.pause('timeup'); emit();
    var res;
    try { res = E().apply(s, { type: 'timeUp' }); }
    catch (e) { console.warn('timeUp: the engine has no V3 scoring yet', e && e.message); CL.firing = false; M.busy = false; return Promise.resolve(false); }
    M.state = res.state; M.busy = true; M._playing = true;
    if (M.view) M.view.lock(true);
    var ctx = { prev: s, state: M.state, view: M.view, events: res.events };
    var p = (BC.fx && typeof BC.fx.timeUp === 'function') ? Promise.resolve().then(function () { return BC.fx.timeUp(res.events, ctx); }) : Promise.resolve();
    return p.catch(function (e) { console.error(e); }).then(function () {
      M.busy = false; M._playing = false;
      if (M.view) M.view.lock(false);
      M.finish();
      return true;
    });
  };

  // ------------------------------------------------------------------ finish (§4.7, §4.8; V3 draws)
  M.finish = function () {
    if (M.finished) return; M.finished = true;
    var s = M.state, over = s.over;
    clock.pause('timeup');
    if (M.script && M.script.ownsFinish) {
      var sc = M.script, w0 = speed() === 'instant' ? 0 : 500;
      setTimeout(function () { if (M.script === sc) { try { sc.onFinish({ state: s, stats: M.stats }); } catch (e) { console.error(e); } } }, w0);
      return;
    }
    if (M.lesson) { lessonCheck(); return; }
    var hot = M.hotseat(), mode = s.cfg.mode;
    var human = hot ? null : s.cfg.human[0];
    var draw = !!(over && (over.draw || over.winner == null));
    var won = human ? (draw ? null : over.winner === human) : null;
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
    if (!tutorial) {
      progress.matches++;
      if (won === true) progress.wins++;
      if (draw) progress.draws = (progress.draws || 0) + 1;
      /* a draw counts as neither a win nor a loss (V3 §4.12) */
      if (won === true) progress.lossStreak = 0;
      else if (won === false) progress.lossStreak = (progress.lossStreak || 0) + 1;
    }
    saveProgress();
    drop(KEYS.match);
    // V6 (docs/V6-hub.md §9.3): chess results feed the Barracks — gold, xp, hero chronicles. Never affects the match.
    if (!hot && !tutorial && human && BC.meta && BC.roster) {
      try {
        var foe = human === 'p1' ? 'p2' : 'p1', lvl = (s.cfg.ai && s.cfg.ai[foe]) || 'rookie';
        var alive = {}; (s.board || []).forEach(function (p) { if (p) alive[p.id] = true; });
        var heroes = [];
        M.meta.startSlots.forEach(function (x) {
          var c = BC.roster.cardForKey(x.key);
          if (c) heroes.push({ card: c.id, captures: M.stats.kos[x.id] || 0, died: !alive[x.id] });
        });
        var caps = heroes.reduce(function (a, x) { return a + x.captures; }, 0);
        var rec = BC.meta.recordMatch(BC.meta.load(), {
          game: 'chess', result: draw ? 'draw' : won ? 'win' : 'loss',
          difficulty: { rookie: 'easy', veteran: 'normal', warlord: 'hard' }[lvl] || 'normal',
          opponent: (s.cfg.armies && s.cfg.armies[foe]) || null,
          captures: caps, heroes: heroes }, Date.now());
        if (rec.ok) { BC.meta.save(rec.state); M.meta.v6 = { reward: rec.reward, levelUps: rec.levelUps, unlocks: rec.unlocks }; }
      } catch (e) { console.warn('v6 meta', e); }
    }
    if (M._quitToHub) {                                        // V5b «Выйти из боя»: the loss is counted, the hub comes next
      M._quitToHub = false; M.script = null;
      clock.reset(null); M.state = null; M.guide = null;
      go('hub', {}, { replace: true });
      toast(T('menu.quitDone'));
      return;
    }
    var res = { state: s, human: human, win: won, draw: draw, stats: M.stats, meta: M.meta, rankUps: rankUps, tutorial: tutorial, unlockedCards: false,
      lossStreak: progress.lossStreak, kind: M.kind() };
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
  /** V5b «Выйти из боя»: the match ends as a loss through the resign path (progress, streak, barracks record), then the hub
   *  instead of the results screen. A match still in its prelude (the Kings' roll) is resigned the same way. */
  M.quit = function () {
    if (!M.state || M.state.over || M.script || M.lesson) { M.leave(); return; }
    M.prelude = null;
    M._quitToHub = true;
    M.surrender();
    if (M._quitToHub) { M._quitToHub = false; M.leave(); }        // the resign did not finish the match: never strand the player
  };
  M.leave = function (to) {
    M._aiToken++; M.busy = false;
    if (M.script && M.script.onLeave) { M.script.onLeave(); return; }
    var wasLesson = !!M.lesson;
    M.save(); clock.reset(null); M.state = null; M.lesson = null; M.guide = null;
    go(to || (wasLesson ? 'tutorial' : 'hub'), {}, { replace: true });
  };

  // ================================================================== top bar, ☰ MENU, clock chip (V3 §4.1, U §1)
  function isDesk() { return hasDOM && win().innerWidth >= 1000 && win().innerHeight >= 600; }
  /** run fn on a document event while el is in the page; unhooks itself once el is gone */
  function live(el, evt, fn) {
    if (!hasDOM) return;
    var mounted = false;
    function on(e) { if (!el.isConnected) { if (mounted) document.removeEventListener(evt, on); return; } mounted = true; fn(e); }
    document.addEventListener(evt, on);
    requestAnimationFrame(function () { mounted = true; });
  }
  function soundBtn(cls) {
    var b = iconBtn(settings.muted ? 'mute' : 'sound', T('a11y.sound'), function () { toggleMute(); }, { class: 'tb-sound' + (cls ? ' ' + cls : ''), 'data-testid': 'sound' });
    live(b, 'bc:mute', function () { b.querySelector('use').setAttribute('href', '#i-' + (settings.muted ? 'mute' : 'sound')); });
    return b;
  }
  /** the VIEW segment: [🧍 HEROES] [🧍♟ HYBRID] [♟ CLASSIC] (icons + labels; labels hide below 1200 px) */
  function viewSeg(cls) {
    var opts = VIEWS.map(function (v) {
      var ic = v === 'classic' ? icon('pawn') : v === 'hybrid' ? h('span.vs-two', icon('hero'), icon('pawn', 'vs-small')) : icon('hero');
      return { v: v, node: h('span.vs-in', ic, h('span.vs-l', T('view.' + v))) };
    });
    var el = seg(opts, settings.view, function (v) { setView(v); }, 'view-seg' + (cls ? ' ' + cls : ''));
    el.setAttribute('aria-label', T('view.title')); el.setAttribute('data-testid', 'view-seg');
    Array.prototype.forEach.call(el.children, function (b) { b.setAttribute('title', T('view.' + b.dataset.v)); b.setAttribute('aria-label', T('view.' + b.dataset.v)); });
    live(el, 'bc:view', function () { Array.prototype.forEach.call(el.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === settings.view)); }); });
    return el;
  }
  /** V5:board — the BOARD segment [V1] [V2] (hub, settings): V2 = the side to move shows chess pieces, the rest stay heroes */
  function boardSeg(cls) {
    var opts = BOARD_MODES.map(function (v) {
      var ic = v === 'v2' ? h('span.vs-two', icon('pawn'), icon('hero', 'vs-small')) : icon('hero');
      return { v: v, node: h('span.bm-in', ic, h('b.bm-l', T('bm.' + v + '.l'))) };
    });
    var el = seg(opts, settings.boardMode, function (v) { setBoardMode(v); }, 'board-seg' + (cls ? ' ' + cls : ''));
    el.setAttribute('aria-label', T('bm.title')); el.setAttribute('data-testid', 'board-seg');
    Array.prototype.forEach.call(el.children, function (b) { var d = T('bm.' + b.dataset.v + '.d'); b.setAttribute('title', d); b.setAttribute('aria-label', T('bm.' + b.dataset.v + '.l') + ': ' + d); });
    live(el, 'bc:boardmode', function () { Array.prototype.forEach.call(el.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === settings.boardMode)); }); });
    return el;
  }
  /** V2 (docs/V2-mechanics.md): the MECHANICS segment [V1] [V2] (settings) */
  function mechSeg(cls) {
    // V2 (docs/V2-mechanics.md): «V1 · Classic» / «V2 · Growth» — never two bare V1 · V2 rows next to each other (Board mode)
    var el = seg(MECHS.map(function (v) { return { v: v, node: h('span.mech-in', h('b.mech-v', v.toUpperCase()), h('small.mech-w', T('mech.' + v + '.s'))) }; }), settings.mech, function (v) { setMech(v); }, 'mech-seg' + (cls ? ' ' + cls : ''));
    el.setAttribute('aria-label', T('mech.set')); el.setAttribute('data-testid', 'mech-seg');
    Array.prototype.forEach.call(el.children, function (b) { var d = T('mech.' + b.dataset.v + '.d'); b.setAttribute('title', d); b.setAttribute('aria-label', b.dataset.v.toUpperCase() + ': ' + d); });
    live(el, 'bc:mech', function () { Array.prototype.forEach.call(el.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === settings.mech)); }); });
    return el;
  }
  /** the GAME MODE segment [♟ Classic] [⚡ Auto Battle] [♜ Siege «НОВОЕ»] (hub thumb zone, settings) */
  function playSeg(cls) {
    var el = seg(PLAY_CARDS.map(function (v) { return { v: v, node: h('span.play-in', h('b.play-ic', { 'aria-hidden': 'true' }, PLAY_ICON[v] || '♟'), h('span.play-l', T('play.' + v)),
      v === 'siege' && !progress.siegePlayed ? h('span.play-new.stroke-sm', { 'data-testid': 'play-siege-new' }, T('hub.new')) : null,
      v === 'treasure' && !progress.treasurePlayed ? h('span.play-new.stroke-sm', { 'data-testid': 'play-treasure-new' }, T('hub.new')) : null) }; }),
      playCard(settings.play), function (v) { setPlay(v === 'aibattle' ? cmdVer() : v); }, 'play-seg' + (cls ? ' ' + cls : ''));
    el.setAttribute('aria-label', T('play.set')); el.setAttribute('data-testid', 'play-mode');
    var tip = function (b) { b.setAttribute('title', T('play.' + (b.dataset.v === 'aibattle' ? cmdVer() : b.dataset.v) + '.d')); };
    Array.prototype.forEach.call(el.children, function (b) { tip(b); b.setAttribute('data-testid', 'play-' + b.dataset.v); });
    live(el, 'bc:play', function () { Array.prototype.forEach.call(el.children, function (b) { tip(b); b.setAttribute('aria-pressed', String(b.dataset.v === playCard(settings.play))); }); });
    return el;
  }
  function openHowto() { try { if (BC.screens && BC.screens.howtoCarousel) BC.screens.howtoCarousel(); } catch (e) { console.warn(e); } }
  function openSettings(inMatch) {
    if (inMatch && BC.screens && BC.screens.settingsSheet) { BC.screens.settingsSheet(); return; }
    go('settings');
  }
  /** the ☰ button: 48 px purple tile on phones, a "☰ MENU" pill on desktop. data-testid=menu everywhere. */
  function menuButton(ctx) {
    var b = h('button.menu-btn', { type: 'button', 'data-testid': 'menu', 'aria-label': T('menu.a11y'), title: T('menu.a11y') },
      icon('menu'), h('span.mb-l.stroke-sm', T('menu.title')));
    b.addEventListener('click', function (e) { e.stopPropagation(); sound('tap'); menuPanel(typeof ctx === 'function' ? ctx() : ctx); });
    return b;
  }
  /** a live clock chip "4:59" (data-testid=clock); urgent at ≤ 30 s */
  function clockChip() {
    var t = h('b.ck-t.stroke-sm', clock.fmt(clock.left()));
    var el = h('div.clock', { 'data-testid': 'clock', role: 'timer' }, icon('clock', 'ck-ic'), t);
    function paint(l) {
      if (l == null) { el.hidden = true; return; }
      el.hidden = false;
      var txt = clock.fmt(l);
      if (t.textContent !== txt) t.textContent = txt;
      var urgent = l <= 30000;
      el.classList.toggle('urgent', urgent);
      el.classList.toggle('zero', l <= 0);
      el.classList.toggle('held', !clock.running() && l > 0);
      if (urgent && l > 0 && !reducedMotion() && el.isConnected) { el.classList.remove('beat'); void el.offsetWidth; el.classList.add('beat'); }
      el.setAttribute('aria-label', T('clock.a11y', { t: txt }));
    }
    paint(clock.left());
    live(el, 'bc:clock', function (e) { paint(e.detail ? e.detail.left : clock.left()); });
    return el;
  }
  /** BC.ui.topBar({left:'back'|'home'|null, title, lessonChip, chip, clock, onBack, menu}) → div.topbar (U §1.1) */
  function topBar(opts) {
    opts = opts || {};
    var bar = h('div.topbar' + (opts.cls ? '.' + opts.cls : ''), { 'data-testid': 'topbar' });
    var left = h('div.tb-left');
    if (opts.left) {
      var homeIc = opts.left === 'home';
      var lb = h('button.ibtn.tb-back', { type: 'button', 'aria-label': T(homeIc ? 'btn.home' : 'btn.back'), title: T(homeIc ? 'btn.home' : 'btn.back'), 'data-testid': 'back' },
        icon(homeIc ? 'home' : 'back'), h('span.tb-back-l.stroke-sm', T(homeIc ? 'btn.home' : 'btn.back')));
      lb.addEventListener('click', function () { sound('tap'); if (opts.onBack) opts.onBack(); else go('hub', {}, { replace: true }); });
      left.appendChild(lb);
    }
    if (opts.logo) left.appendChild(h('img.tb-logo', { src: 'assets/ui/logo.webp', alt: 'TIMURAJI · Battle Chess' }));
    var mid = h('div.tb-mid');
    if (opts.clock) mid.appendChild(clockChip());
    else if (opts.lessonChip) mid.appendChild(h('div.tb-chip.lesson-chip.stroke-sm', { 'data-testid': 'lesson-chip' }, opts.lessonChip));
    else if (opts.chip) mid.appendChild(h('div.tb-chip.stroke-sm', opts.chip));
    else if (opts.title) mid.appendChild(h('h1.tb-title.stroke', opts.title));
    var right = h('div.tb-right');
    if (opts.quick !== false) {
      right.appendChild(h('div.tb-quick', viewSeg(), langToggle(),
        h('button.tb-help', { type: 'button', 'data-testid': 'howto', onClick: function () { sound('tap'); openHowto(); } }, icon('help'), h('span.stroke-sm', T('pause.howto'))),
        iconBtn('gear', T('a11y.settings'), function () { openSettings(opts.inMatch); }, { class: 'tb-gear' })));
    }
    right.appendChild(soundBtn('tb-snd'));
    right.appendChild(menuButton(opts.menu || { kind: 'other' }));
    bar.appendChild(left); bar.appendChild(mid); bar.appendChild(right);
    return bar;
  }
  /** a tiny square preview for a VIEW tile: cutout / cutout + corner glyph / glyph */
  function viewPreview(v) {
    var sq = h('div.vt-sq');
    if (v !== 'classic') sq.appendChild(h('img.vt-fig', { src: cut('jp-shogun-ieyasu'), alt: '' }));
    if (v !== 'cinematic' && BC.glyphs) {
      var g = BC.glyphs.el(BC.glyphs.svg('K', 'tk'));
      sq.appendChild(v === 'hybrid' ? h('span.vt-disc', g) : h('span.vt-cls', g));
    }
    return sq;
  }
  /** V5b «Выйти из боя» / "Quit battle": a confirm sheet over the menu («the battle counts as a loss»); yes closes both and
   *  runs onQuit (Classic: M.quit, real time: the screen's quit — both a loss, straight back to the hub). */
  function quitBtn(menu, onQuit) {
    return btn('dark', T('menu.quit'), function () { quitConfirm(function () { menu.close(); if (onQuit) onQuit(); }); }, { class: 'wide mp-quit', 'data-testid': 'menu-quit' });
  }
  function quitConfirm(onYes) {
    var q = sheet({ cls: 'quit-layer', testid: 'quit-sheet' });
    q.body.classList.add('quit-sheet');
    q.body.appendChild(h('h2.sheet-title.stroke', T('menu.quit')));
    q.body.appendChild(h('p.quit-ask', T('menu.quitAsk')));
    q.body.appendChild(h('div.quit-row',
      btn('dark', T('menu.quitNo'), function () { q.close(); }, { 'data-testid': 'quit-no' }),
      btn('orange', T('menu.quitYes'), function () { q.close(); onYes(); }, { 'data-testid': 'quit-yes' })));
    return q;
  }
  /** BC.ui.menuPanel(ctx): the ☰ panel (U §1.2). ctx.kind: 'hub' | 'other' | 'match' | 'lesson' | 'campaign' | 'mission' | 'rt' | 'siege'
   *  (ctx.onQuit; ctx.onHowto replaces the how-to carousel) */
  function menuPanel(ctx) {
    ctx = ctx || {};
    if (hasDOM && document.querySelector('.menu-layer:not(.out)')) return null;
    var inMatch = ['match', 'lesson', 'campaign', 'mission'].indexOf(ctx.kind) >= 0 && !!M.state;
    var inRT = ctx.kind === 'rt';                 // V5b: the real-time screen's ☰ (its driver pauses while any sheet is open)
    if (ctx.kind === 'siege' || ctx.kind === 'treasure' || ctx.kind === 'aibattle') inRT = true;        // V6 «Осада»: the same panel (Resume + «Выйти из боя»), its own how-to sheet; AI BATTLE rides the Treasure screen
    if (inMatch) M.pause();
    var s = sheet({ cls: 'menu-layer', panel: false, testid: 'menu-panel', onLang: fill, onClose: function () { if (inMatch) M.unpause(); if (ctx.onClose) ctx.onClose(); } });
    s.body.classList.add('menu-sheet');
    function fill() {
      var old = s.body.querySelector(':scope > .mp-in'); if (old) old.remove();
      var tiles = h('div.mp-tiles', { role: 'group', 'aria-label': T('view.title') });
      VIEWS.forEach(function (v) {
        var b = h('button.vt', { type: 'button', 'data-v': v, 'data-testid': 'view-' + v, 'aria-pressed': String(settings.view === v) },
          viewPreview(v), h('b.vt-l.stroke-sm', T('view.' + v)), h('small.vt-d', T('view.' + v + '.d')));
        b.addEventListener('click', function () {
          sound('tap'); setView(v);
          Array.prototype.forEach.call(tiles.children, function (x) { x.setAttribute('aria-pressed', String(x.dataset.v === v)); });
        });
        tiles.appendChild(b);
      });
      var snd = btn('purple', T(settings.muted ? 'menu.soundOff' : 'menu.soundOn'), function () {
        toggleMute(); snd.querySelector('.btn-label').textContent = T(settings.muted ? 'menu.soundOff' : 'menu.soundOn');
      }, { class: 'mp-half', 'data-testid': 'menu-sound' });
      var how = btn('purple', T('pause.howto'), function () { if (typeof ctx.onHowto === 'function') { s.close(); ctx.onHowto(); } else openHowto(); }, { class: 'mp-half', 'data-testid': 'menu-howto' });
      var set = btn('purple', T('set.title'), function () { if (!inMatch && !inRT) s.close(); openSettings(inMatch || inRT); }, { class: 'mp-half' });
      var ctxBlock = null;
      if (inRT) {
        ctxBlock = h('div.mp-ctx');
        ctxBlock.appendChild(btn('orange', T('btn.resume'), function () { s.close(); }, { class: 'wide big mp-resume', 'data-testid': 'resume' }));
        ctxBlock.appendChild(quitBtn(s, ctx.onQuit));
      } else if (inMatch) {
        ctxBlock = h('div.mp-ctx');
        ctxBlock.appendChild(btn('orange', T('btn.resume'), function () { s.close(); }, { class: 'wide big mp-resume', 'data-testid': 'resume' }));
        if (ctx.kind === 'lesson') {
          ctxBlock.appendChild(h('div.mp-row',
            btn('dark', T('menu.restart'), function () { s.close(); M.restartLesson(); }, { class: 'mp-half', 'data-testid': 'restart-lesson' }),
            btn('dark', T('menu.skipLesson'), function () { s.close(); M.skipLesson(); }, { class: 'mp-half', 'data-testid': 'skip-lesson' })));
          ctxBlock.appendChild(h('button.textbtn', { type: 'button', onClick: function () { sound('tap'); s.close(); M.leave('tutorial'); } }, T('menu.toTutorial')));
        } else if (ctx.kind === 'campaign' || ctx.kind === 'mission' || M.script) {
          ctxBlock.appendChild(btn('dark', T('camp.leaveFight'), function () { s.close(); M.leave(); }, { class: 'wide' }));
        } else {
          var sure = false, sureT = 0, label = T('pause.surrender');
          var sur = btn('dark', label, function () {
            if (!sure) { sure = true; sur.querySelector('.btn-label').textContent = T('pause.sure'); sureT = setTimeout(function () { sure = false; sur.querySelector('.btn-label').textContent = label; }, 2000); return; }
            clearTimeout(sureT); s.close(); M.surrender();
          }, { class: 'wide', 'data-testid': 'surrender' });
          ctxBlock.appendChild(sur);
          ctxBlock.appendChild(quitBtn(s, function () { M.quit(); }));
          ctxBlock.appendChild(h('button.textbtn', { type: 'button', 'data-testid': 'menu-home', onClick: function () { sound('tap'); s.close(); M.leave(); } }, T('btn.home')));
        }
      }
      s.body.appendChild(h('div.mp-in',
        h('h2.mp-title.stroke', T('menu.title')),
        h('div.mp-label', T('view.title')), tiles,
        h('div.mp-row', h('div.mp-half.mp-lang', langToggle()), snd),
        h('div.mp-label', T('set.speed')),
        seg([{ v: 'normal', label: T('set.speedNormal') }, { v: 'fast', label: T('set.speedFast') }], settings.speed === 'fast' ? 'fast' : 'normal',
          function (v) { settings.speed = v; saveSettings(); }, 'mp-speed'),   // Fast is one tap away mid-match (QA pacing)
        h('div.mp-row', how, set),
        ctxBlock));
    }
    fill();
    return s;
  }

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
      settings.view = normView(settings.view);
      /* V41 N3: synthetic battle cries default OFF — one-time reset of the v3-era stored `cries:true` */
      if (typeof settings.cries !== 'boolean' || !settings.criesV41) { settings.cries = false; settings.criesV41 = true; }
      if ([0, 2, 4].indexOf(settings.battleAuto) < 0) settings.battleAuto = 2;   // V4 §3.5 / V52: Auto quick (default) / Auto slow / Tap
      /* V52:speed — one-time move of the old Tap default to Auto · quick (owner: «всё очень долго»); a later Tap pick sticks */
      if (!settings.autoV52) { if (settings.battleAuto === 0) settings.battleAuto = 2; settings.autoV52 = true; }
      settings.boardMode = normBoardMode(settings.boardMode);                    // V5:board
      settings.mech = normMech(settings.mech);                                   // V2 (docs/V2-mechanics.md)
      settings.play = normPlay(settings.play); delete settings.autoPace; delete settings.autoView;   // the game mode (the old hybrid's keys dropped)
      /* owner V12: one-time move of every save to COMMANDER, the new default game mode; a later explicit pick of another mode sticks */
      if (!settings.playCmd) { settings.play = 'aibattle4'; settings.playCmd = true; }
      /* owner: COMMANDER IV is the default — one-time move of every save's COMMANDER version to IV; a later explicit pick in Settings sticks */
      if (!settings.cmdVer4) { settings.cmdVer = 'aibattle4'; if (isCmd(settings.play)) settings.play = 'aibattle4'; settings.cmdVer4 = true; }
      if (isCmd(settings.play)) settings.cmdVer = settings.play; else if (!isCmd(settings.cmdVer)) settings.cmdVer = 'aibattle4';
      /* V2 fix: one-time move back to V1 (the old default was V2); a later explicit V2 pick sticks (mechV3 stays true) */
      if (!settings.mechV3) { settings.mech = 'v1'; settings.mechV3 = true; }
      /* V3 round 3 (owner): one-time move of every save to V3 "Brawl", the new default; a later explicit V1 / V2 pick sticks */
      if (!settings.mechR3) { settings.mech = 'v3'; settings.mechR3 = true; }
      if (typeof settings.advisor !== 'boolean') settings.advisor = true;
      settings.battleView = normBattleView(settings.battleView);                 // V5:field — a missing value becomes 'board'
      progress = migrateProgress(Object.assign(progress0(), load(KEYS.progress) || {}));
      api.progress = progress;
      if (params.reset) { resetProgress(); settings = Object.assign({}, SETTINGS0); api.settings = settings; drop(KEYS.settings); }
      try { if (win().localStorage.getItem('bc1.match')) { drop('bc1.match'); oldSaveCleared = true; } } catch (e) { /* storage blocked */ }
      /* V3 §2.9: a v2 save (6×6 boards, crowns race, cards) cannot be resumed under the new rules */
      var old = load(KEYS.match);
      if (old && (old.v !== MATCH_V || !old.state || !old.state.cfg || (BC.data.TIERS.v4 && old.state.cfg.tier !== 'v4') || !BC.data.BOARDS[old.state.cfg.board] || (old.state.size || 8) !== 8)) { drop(KEYS.match); oldSaveCleared = 'v3'; }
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
      document.addEventListener('visibilitychange', function () { if (document.hidden) clock.pause('hidden'); else clock.resume('hidden'); });
      // V51:fix (round 3) — a battle ply's save waits for its screen to go (idleSave): a phone that backgrounds the tab mid-battle saves now
      document.addEventListener('visibilitychange', function () { if (document.hidden && M.state && !M.state.over && !M.script) { try { M.save(); } catch (e) { /* storage */ } } });
      if (document.hidden) clock.pause('hidden');
      setInterval(wdTick, 1000);                     // V51:debug — the turn watchdog
      document.addEventListener('bc:lang', function () { document.documentElement.lang = lang(); if (current && current.onLang) { try { current.onLang(); } catch (e) { console.warn(e); } } });
      var name = parseHash();
      if (name === 'results' || name === 'howto') name = 'hub';
      if (name === 'match' && !M.hasSave()) name = 'hub';
      try { win().history.replaceState({ r: name }, '', '#/' + name); } catch (e) { /* file:// quirk */ }
      mount(name);
      if (oldSaveCleared) setTimeout(function () { toast(T(oldSaveCleared === 'v3' ? 'save.old' : 'toast.oldSave')); }, 400);
    }
  };
  if (hasDOM) document.addEventListener('DOMContentLoaded', boot.start);

  var ui = { h: h, icon: icon, cut: cut, btn: btn, iconBtn: iconBtn, langToggle: langToggle, seg: seg, hearts: hearts, hpBar: hpBar, badgeRow: badgeRow, stars: stars, sheet: sheet, playSeg: playSeg,
    T: T, TX: TX, lang: lang, setLang: setLang, charOf: charOf, team: team, armyLabel: armyLabel, audioArmy: audioArmy, rankOf: rankOf,
    CAREER_RANKS: CAREER_RANKS, FALLBACK_ART: FALLBACK_ART, fill: fill,
    topBar: topBar, menuPanel: menuPanel, menuButton: menuButton, clockChip: clockChip, viewSeg: viewSeg, boardSeg: boardSeg, mechSeg: mechSeg, soundBtn: soundBtn, teamOf: teamOf, armyIds: armyIds, isDesk: isDesk, live: live };
  var api = {
    settings: settings, progress: progress, params: function () { return params; },
    load: load, store: store, drop: drop, KEYS: KEYS,
    saveSettings: saveSettings, saveProgress: saveProgress, applySettings: applySettings, reducedMotion: reducedMotion,
    speed: speed, speedK: speedK, sound: sound, haptic: haptic, toggleMute: toggleMute, toast: toast, clearToasts: clearToasts, announce: announce,
    go: go, back: back, current: function () { return currentName; }, routeParams: function (n) { return routeParams[n] || {}; },
    resetProgress: resetProgress, otherArmy: otherArmy, randomRival: randomRival, armyIds: armyIds, delay: delay, raf2: raf2, firstGesture: firstGesture, ui: ui,
    setView: setView, setCries: setCries, VIEWS: VIEWS, setBoardMode: setBoardMode, setMech: setMech, MECHS: MECHS, normMech: normMech, setAdvisor: setAdvisor, BOARD_MODES: BOARD_MODES, normBoardMode: normBoardMode, SETTINGS0: SETTINGS0, normView: normView, migrateProgress: migrateProgress, LESSON_IDS: LESSON_IDS, MATCH_V: MATCH_V,
    openSettings: openSettings, openHowto: openHowto,
    BATTLE_VIEWS: BATTLE_VIEWS, normBattleView: normBattleView, setBattleView: setBattleView, boardFights: boardFights,
    PLAYS: PLAYS, normPlay: normPlay, setPlay: setPlay, PLAY_CARDS: PLAY_CARDS, CMD_VERS: CMD_VERS, isCmd: isCmd, cmdVer: cmdVer, setCmdVer: setCmdVer, playCard: playCard
  };
  if (hasDOM) win().BCT = { app: api, match: M, state: function () { return M.state; }, lang: lang, clock: clock };
  return { app: api, match: M, ui: ui };
});
