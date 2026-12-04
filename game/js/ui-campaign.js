/* ui-campaign.js — "Quick Missions" campaign screens (docs/V3.md §7, Appendix B §2.4–§2.6).
   The chapter road (8 mission nodes per chapter, stars under each), the mission card (one-line goal, 3 star lines, the
   people you meet, PLAY, History with a map pin), the chapter intro/outro, the result overlay (stars, new history cards)
   and the mission layer on the match screen: the round chip next to ☰, the goal chip, the 2 s goal banner, the one-time
   hint and the board markers (flag / gate tiles, gold ring on who you must keep alive, red reticle on your target).
   Rules come from BC.campaign (pure); fights run on the real match screen through BC.match.script.
   Every string goes through BC.t / BC.tx; the screen re-renders on a language switch.
   Exports BC.uiCampaign = { mount, unmount, onLang, onKey, hubChip, start, debug }. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function C() { return BC.campaign; }
  function D() { return BC.campData; }
  function A() { return BC.app; }
  function M() { return BC.match; }
  function ui() { return BC.ui; }
  function h() { return BC.ui.h.apply(null, arguments); }
  function T(k, v) { return BC.t ? BC.t(k, v) : k; }
  function TX(o, v) { return BC.ui.TX(o, v); }
  function isDesk() { return typeof window !== 'undefined' && window.innerWidth >= 1000 && window.innerHeight >= 600; }
  function reduced() { return !!(A() && A().reducedMotion && A().reducedMotion()); }
  function k() { var s = A() && A().speedK ? A().speedK() : 1; return s || 0; }
  function cut(art) { return ui().cut(art); }
  function sound(cue, opts) { try { A().sound(cue, opts || {}); } catch (e) { /* silent */ } }
  function later(fn, ms) { var t = setTimeout(fn, ms); if (V) V.timers.push(t); return t; }

  // ================================================================== icons (goal kinds; inline where the sprite has none)
  var SPRITE = { flag: 'flag', target: 'aim', shield: 'shield', hand: 'hand', crown: 'crown', star: 'star', lock: 'lock', clock: 'clock', map: 'map', play: 'play', check: 'check' };
  var INLINE = {
    hourglass: '<path d="M6 2h12v2h-1v3.2c0 1.6-.9 3-2.3 3.8L13.4 12l1.3 1c1.4.8 2.3 2.2 2.3 3.8V20h1v2H6v-2h1v-3.2c0-1.6.9-3 2.3-3.8l1.3-1-1.3-1C7.9 10.2 7 8.8 7 7.2V4H6zm3 2v3.2c0 .9.5 1.7 1.3 2.2L12 10.6l1.7-1.2c.8-.5 1.3-1.3 1.3-2.2V4zm3 9.4-1.7 1.2c-.8.5-1.3 1.3-1.3 2.2V20h6v-3.2c0-.9-.5-1.7-1.3-2.2z"/>',
    gate: '<path d="M2 4.2c3.2.9 6.6 1.4 10 1.4s6.8-.5 10-1.4v2.7c-1 .3-2 .5-3 .7V9h2v2.5h-2V21h-2.7v-9.5H7.7V21H5v-9.5H3V9h2V7.6c-1-.2-2-.4-3-.7zM7.7 8v1h8.6V8c-1.4.2-2.8.2-4.3.2S9.1 8.1 7.7 8z"/>',
    lotus: '<path d="M12 3c1.8 2 2.8 4.3 2.8 6.6 0 1.4-.4 2.8-1 4 1.6-1.6 3.8-2.7 6.2-3-.2 3.4-2.6 6.4-6 7.3h6v2H4v-2h6c-3.4-.9-5.8-3.9-6-7.3 2.4.3 4.6 1.4 6.2 3-.6-1.2-1-2.6-1-4C9.2 7.3 10.2 5 12 3z"/>'
  };
  var SVGNS = 'http://www.w3.org/2000/svg';
  function icon(name, cls) {
    if (SPRITE[name]) return ui().icon(SPRITE[name], cls);
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
    s.innerHTML = INLINE[name] || INLINE.lotus;
    return s;
  }
  function starRow(n, cls) {
    var w = h('span.qm-stars' + (cls ? '.' + cls : ''), { 'aria-label': T('camp.a11y.stars', { n: n }) });
    for (var i = 0; i < 3; i++) w.appendChild(icon('star', i < n ? 'on' : 'off'));
    return w;
  }

  // ================================================================== the save (bc3.campaign)
  var CS = null;               // the campaign save
  var V = null;                // the mounted campaign view
  var viewCh = null;           // the chapter on screen
  var rebuiltShown = false;
  function readRaw(key) { try { var r = window.localStorage.getItem(key); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function loadSave() {
    var s = C().load(readRaw(C().KEY));
    var hadOld = false;
    C().OLD_KEYS.forEach(function (key) { try { if (window.localStorage.getItem(key) != null) { hadOld = true; window.localStorage.removeItem(key); } } catch (e) { /* storage blocked */ } });
    if (hadOld && !rebuiltShown) { rebuiltShown = true; setTimeout(function () { try { A().toast(T('camp.rebuilt3')); } catch (e) { /* no toast */ } }, 350); }
    return s;
  }
  function save() { if (!CS) return; try { window.localStorage.setItem(C().KEY, JSON.stringify(C().serialize(CS, Date.now()))); } catch (e) { /* private mode */ } }
  function ensure() { if (!CS) CS = loadSave(); if (!CS) { CS = C().newSave(); save(); } return CS; }
  /* Reset progress (settings) clears the campaign too: the shell's reset knows only the v2 key */
  function hookReset() {
    var app = A();
    if (!app || app._qmReset) return;
    var orig = app.resetProgress;
    if (typeof orig !== 'function') return;
    app._qmReset = true;
    app.resetProgress = function () { var r = orig.apply(this, arguments); try { window.localStorage.removeItem(C().KEY); } catch (e) { /* blocked */ } CS = null; return r; };
  }
  if (typeof document !== 'undefined') {
    // V52:speed — in the built page this file arrives after boot (BC.late): DOMContentLoaded has already fired
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(hookReset, 0); });
    else setTimeout(hookReset, 0);
  }

  /** hub tile: "★ 5/48" once the campaign was opened */
  function hubChip() {
    var s = CS || C().load(readRaw(C().KEY));
    if (!s) return null;
    var t = C().totalStars(s);
    return { progress: '★ ' + t.have + '/' + t.max, have: t.have, max: t.max };
  }
  function chapterArmy(n) { var ch = C().chapter(n); return ch ? ch.army : 'tokugawa'; }
  function kingArt(army) { var R = BC.data.ROSTER[army]; return (R && R.K && R.K.art) || (army === 'maurya' ? 'in-king' : 'jp-shogun-ieyasu'); }
  function defaultCh() {
    var nx = C().nextMission(CS);
    if (nx) return C().mission(nx).ch;
    var last = D().CHAPTERS.filter(function (c) { return C().chapterUnlocked(CS, c.n); }).pop();
    return last ? last.n : 1;
  }

  // ================================================================== mount
  function mount(el, params) {
    params = params || {};
    hookReset();
    var m = M();
    // came back without a result (browser back, reload): the mission never happened
    if (m && m.script && m.script.mission && !params.result) { hudDetach(); m.script = null; if (m.state && !m.state.over) m.state = null; }
    ensure();
    var res0 = params.result; delete params.result;          // consumed: Back never replays an old result
    if (params.ch) viewCh = params.ch;
    if (!viewCh || !C().chapterUnlocked(CS, viewCh)) viewCh = defaultCh();
    var root = h('div.qm', { 'data-testid': 'camp' });
    el.appendChild(root);
    V = { el: el, root: root, timers: [] };
    render();
    if (res0) showResult(res0);
    else if (!CS.seenIntro['ch' + viewCh]) story(viewCh, 'intro');
  }
  function unmount() {
    if (!V) return;
    V.timers.forEach(clearTimeout);
    if (V.onResize) window.removeEventListener('resize', V.onResize);
    V = null;
  }
  function onLang() {
    if (!V) return;
    var st = V.scroll ? V.scroll.scrollTop : null, sl = V.scroll ? V.scroll.scrollLeft : null;
    render(true);
    if (V.scroll && st != null) { V.scroll.scrollTop = st; V.scroll.scrollLeft = sl; }
    if (V.relang) V.relang.slice().forEach(function (fn) { try { fn(); } catch (e) { /* layer gone */ } });
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      var full = V && V.el.querySelector('.qm-full:not(.out)');
      if (full && full._esc) { full._esc(); return true; }
      if (document.querySelector('.layer:not(.out), .hist')) return false;
      A().go('hub', {}, { replace: true }); return true;
    }
    return false;
  }

  // ================================================================== the road
  function render(keep) {
    var root = V.root;
    root.innerHTML = '';
    root.className = 'qm ch' + viewCh + (isDesk() ? ' desk' : '');
    root.appendChild(h('div.qm-bg', h('i.qm-sun'), h('i.qm-band')));
    root.appendChild(ui().topBar({ left: 'home', title: T('camp.title'), menu: { kind: 'other' }, onBack: function () { A().go('hub', {}, { replace: true }); } }));
    root.appendChild(chapterTabs());
    var ch = C().chapter(viewCh), cs = C().chapterStars(CS, viewCh);
    root.appendChild(h('div.qm-head',
      h('div.qm-h-title.stroke', TX(ch.title)),
      h('div.qm-h-stars', { 'data-testid': 'camp-chapter-stars' }, icon('star', 'on'), h('b.stroke-sm', cs.have + '/' + cs.max))));
    V.scroll = h('div.qm-scroll');
    root.appendChild(V.scroll);
    road(keep);
    if (!V.onResize) {
      V.lastW = window.innerWidth; V.lastH = window.innerHeight;
      V.onResize = debounce(function () {
        if (!V || (Math.abs(window.innerWidth - V.lastW) < 2 && Math.abs(window.innerHeight - V.lastH) < 2)) return;
        V.lastW = window.innerWidth; V.lastH = window.innerHeight; render(true);
      }, 150);
      window.addEventListener('resize', V.onResize);
    }
  }
  function chapterTabs() {
    var row = h('div.qm-tabs', { role: 'tablist' });
    D().CHAPTERS.forEach(function (ch) {
      var open = C().chapterUnlocked(CS, ch.n), on = ch.n === viewCh, cs = C().chapterStars(CS, ch.n);
      var b = h('button.qm-tab' + (on ? '.on' : '') + (open ? '' : '.locked'), { type: 'button', role: 'tab', 'aria-selected': String(on), 'data-testid': 'camp-tab-' + ch.n },
        h('img.qm-tab-k', { src: cut(kingArt(ch.army)), alt: '' }),
        h('span.qm-tab-t', h('b.stroke-sm', T('camp.chapterN', { n: ch.n })), h('small', TX(ch.title))),
        open ? h('span.qm-tab-s', icon('star', 'on'), String(cs.have)) : h('span.qm-tab-s', icon('lock')));
      b.addEventListener('click', function () {
        if (!open) { sound('tap'); shake(b); A().toast(T('camp.chapterLocked', { n: ch.n - 1 })); return; }
        if (on) return;
        sound('tap'); viewCh = ch.n; render();
        if (!CS.seenIntro['ch' + ch.n]) story(ch.n, 'intro');
      });
      row.appendChild(b);
    });
    return row;
  }
  var ZIG = [50, 74, 30, 70, 28, 72, 30, 52];
  function road(keep) {
    var list = C().missionsOf(viewCh), N = list.length, desk = isDesk();
    var W = V.scroll.clientWidth || window.innerWidth, H = V.scroll.clientHeight || (window.innerHeight - 200);
    var horiz = desk && W >= 900;
    var pts, RH;
    if (horiz) {
      RH = Math.max(380, H);
      var x0 = Math.max(110, (W - 1240) / 2 + 110), x1 = W - x0, mid = RH * 0.54, amp = Math.min(110, RH * 0.2);
      pts = list.map(function (m, i) { return { x: x0 + (x1 - x0) * i / Math.max(1, N - 1), y: mid + (i % 2 ? -amp : amp) * (i === 0 || i === N - 1 ? 0.4 : 1) }; });
    } else {
      var SP = 118, TOP = 120, BOT = 96;
      RH = TOP + (N - 1) * SP + BOT;
      var colW = Math.min(W, 460), off = (W - colW) / 2;
      pts = list.map(function (m, i) { return { x: off + colW * ZIG[i % ZIG.length] / 100, y: RH - BOT - i * SP }; });
    }
    var rd = h('div.qm-road' + (horiz ? '.horiz' : ''), { 'data-testid': 'camp-road', style: { height: RH + 'px' } });
    V.scroll.appendChild(rd);
    // the ribbon: soft and wide (no thin lines); the cleared part fills orange
    var curId = C().nextMission(CS, viewCh);
    var ci = curId ? list.map(function (m) { return m.id; }).indexOf(curId) : N - 1;
    var done = list.filter(function (m) { return C().status(CS, m.id) === 'cleared'; }).length;
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'qm-ribbon'); svg.setAttribute('width', W); svg.setAttribute('height', RH);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + RH); svg.setAttribute('aria-hidden', 'true');
    var rw = horiz ? 30 : 26;
    svg.appendChild(pathEl(pts, 'qm-rb-base', rw));
    if (done > 0) svg.appendChild(pathEl(pts.slice(0, Math.min(N, done + 1)), 'qm-rb-done', rw));
    rd.appendChild(svg);
    list.forEach(function (m, i) {
      var b = nodeBtn(m, i);
      b.style.left = pts[i].x + 'px'; b.style.top = pts[i].y + 'px';
      if (!horiz && ZIG[i % ZIG.length] > 60) b.classList.add('lab-l');
      rd.appendChild(b);
    });
    // the chapter's King stands by the mission you play next
    var at = ci < 0 ? N - 1 : ci;
    // phones: the King stands on the outer side of the node (the title label takes the inner side)
    var side = horiz ? -1 : (ZIG[at % ZIG.length] > 60 ? 1 : -1);
    var hero = figure(kingArt(chapterArmy(viewCh)), 'qm-hero', side < 0 && !horiz);
    hero.style.left = (pts[at].x + side * (horiz ? 0 : 72)) + 'px';
    hero.style.top = (pts[at].y + (horiz ? -96 : 18)) + 'px';
    rd.appendChild(hero);
    if (!keep) {
      if (horiz) V.scroll.scrollLeft = 0;
      else V.scroll.scrollTop = Math.max(0, pts[at].y - V.scroll.clientHeight * 0.55);
    }
  }
  function nodeBtn(m, i) {
    var st = C().status(CS, m.id), n = CS.stars[m.id] || 0;
    var cur = st === 'open' && C().nextMission(CS, m.ch) === m.id;
    var b = h('button.qm-node.' + st + (cur ? '.cur' : ''), { type: 'button', 'data-id': m.id, 'data-testid': 'camp-node-' + m.id,
      'aria-label': T('camp.a11y.node', { n: m.id, title: TX(m.title) }) + (st === 'cleared' ? ', ' + T('camp.a11y.stars', { n: n }) : '') });
    var disc = h('span.qm-disc', st === 'locked' ? icon('lock', 'qm-dic') : icon(m.icon, 'qm-dic'), h('b.qm-num.stroke-sm', String(i + 1)));
    b.appendChild(disc);
    if (st !== 'locked') b.appendChild(starRow(n, 'qm-nstars'));
    if (st !== 'locked' || cur) b.appendChild(h('span.qm-nlabel.stroke-sm', TX(m.title)));
    if (cur) b.appendChild(h('span.qm-playtag.stroke-sm', T('camp.play')));
    b.addEventListener('click', function () {
      if (st === 'locked') { sound('tap'); shake(b); A().toast(T('camp.lockedNode')); return; }
      sound('tap'); missionCard(m.id);
    });
    return b;
  }
  function pathEl(p, cls, w) {
    var d = 'M' + p[0].x + ' ' + p[0].y;
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      var c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6, c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      d += ' C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
    }
    var el = document.createElementNS(SVGNS, 'path');
    el.setAttribute('d', d); el.setAttribute('class', cls); el.setAttribute('stroke-width', w);
    el.setAttribute('fill', 'none'); el.setAttribute('stroke-linecap', 'round'); el.setAttribute('stroke-linejoin', 'round');
    return el;
  }
  function figure(art, cls, mirror) {
    var f = h('div.qm-fig' + (cls ? '.' + cls : ''), h('i.qm-fig-sh'), h('img.qm-fig-img', { src: cut(art), alt: '', draggable: 'false' }));
    if (mirror) f.classList.add('mirror');
    return f;
  }
  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function debounce(fn, ms) { var t = null; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }

  // ================================================================== mission card (§7: title, goal, 3 stars, PLAY, History)
  function starText(spec) {
    var L = C().starLine(spec), vars = Object.assign({}, L.vars);
    if (L.names) vars.name = L.names.map(function (o) { return TX(o); }).join(' ' + T('camp.and') + ' ');
    return T(L.key, vars);
  }
  function peopleOf(m) {
    var ids = [];
    m.p1.concat(m.p2).forEach(function (e) { var w = e[0]; if (w.charAt(0) !== '@' && ids.indexOf(w) < 0) ids.push(w); });
    return ids;
  }
  function personFace(id, opts) {
    opts = opts || {};
    var p = C().persona(id); if (!p) return null;
    var nm = TX(C().nameOf(id));
    var b = h('button.qm-face' + (opts.cls ? '.' + opts.cls : '') + (p.enemy ? '.foe' : ''), { type: 'button', 'data-id': id, title: nm, 'aria-label': nm },
      h('span.qm-face-img', h('img', { src: cut(p.art), alt: '' })), h('span.qm-face-n', nm));
    b.addEventListener('click', function () {
      sound('tap');
      try { if (BC.historyBoard && BC.historyBoard.openPersona) BC.historyBoard.openPersona(id); } catch (e) { console.warn(e); }
    });
    return b;
  }
  function missionCard(id) {
    var m = C().mission(id);
    var s = ui().sheet({ cls: 'qm-card-layer', panel: isDesk(), testid: 'camp-card', onLang: function () { fill(); } });
    function fill() {
      var old = s.body.querySelector(':scope > .qm-card'); if (old) old.remove();
      var best = CS.stars[id] || 0, pl = C().pin(m);
      var card = h('div.qm-card',
        h('div.qm-c-chips',
          h('span.qm-chip.kind', icon(m.icon), T('camp.kind.' + m.kind)),
          h('span.qm-chip', icon('clock'), T('camp.rounds', { n: m.rounds })),
          pl ? h('span.qm-chip.place', icon('map'), TX(pl.name)) : null),
        h('div.qm-c-n', T('camp.mission', { n: m.id })),
        h('h2.qm-c-title.stroke', TX(m.title)),
        h('div.qm-c-goal', { 'data-testid': 'camp-goal' }, icon(m.icon, 'qm-c-gic'), h('span', TX(m.goal))),
        h('p.qm-c-intro', TX(m.intro)));
      var stars = h('div.qm-c-stars', { 'data-testid': 'camp-star-lines' });
      m.stars.forEach(function (spec, i) {
        stars.appendChild(h('div.qm-c-star' + (i < best ? '.got' : ''), icon('star', i < best ? 'on' : 'off'), h('span', starText(spec))));
      });
      card.appendChild(stars);
      var ppl = peopleOf(m);
      if (ppl.length) {
        var row = h('div.qm-c-faces');
        ppl.forEach(function (pid) { var f = personFace(pid); if (f) row.appendChild(f); });
        card.appendChild(h('div.qm-c-label', T('camp.people')));
        card.appendChild(row);
      }
      card.appendChild(h('div.qm-c-btns',
        ui().btn('orange', T('camp.play'), function () { s.close(); start(id); }, { class: 'big qm-play', 'data-testid': 'camp-play' }),
        ui().btn('purple', T('camp.history'), function () { historySheet(id); }, { class: 'qm-histbtn', 'data-testid': 'camp-history' })));
      s.body.appendChild(card);
    }
    fill();
    return s;
  }
  /** the mission's history line + the chapter map with this mission's place pinned (BC.maps) */
  function historySheet(id) {
    var m = C().mission(id), ch = C().chapter(m.ch);
    var s = ui().sheet({ cls: 'qm-hist-layer', panel: isDesk(), testid: 'camp-hist', onLang: function () { fill(); } });
    function fill() {
      var old = s.body.querySelector(':scope > .qm-hist'); if (old) old.remove();
      var pl = C().pin(m), map = null;
      if (pl && BC.maps && BC.maps.svg) {
        map = h('div.qm-map', { 'data-testid': 'camp-map' });
        map.innerHTML = BC.maps.svg(ch.map, [{ lat: pl.lat, lon: pl.lon, label: TX(pl.name) }], { minSpan: 150 });
      }
      s.body.appendChild(h('div.qm-hist',
        h('div.qm-c-n', T('camp.mission', { n: m.id }) + ' · ' + TX(ch.title)),
        h('h2.qm-c-title.stroke', TX(m.title)),
        h('p.qm-h-text', TX(m.history)),
        map ? h('div.qm-c-label', T('camp.where')) : null,
        map,
        pl ? h('div.qm-h-pin', icon('flag'), h('b', TX(pl.name))) : null));
    }
    fill();
    return s;
  }

  // ================================================================== chapter intro / outro (full-screen card)
  function full(cls, testid) {
    var el = h('div.qm-full' + (cls ? '.' + cls : ''), { role: 'dialog', 'aria-modal': 'true', 'data-testid': testid || null });
    (V ? V.el : document.getElementById('app')).appendChild(el);
    requestAnimationFrame(function () { el.classList.add('in'); });
    return el;
  }
  function closeFull(el) {
    if (!el || el._closed) return; el._closed = true;
    if (V && V.relang && el._relang) V.relang = V.relang.filter(function (f) { return f !== el._relang; });
    el.classList.add('out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
  }
  function story(n, which, then) {
    var ch = C().chapter(n); if (!ch) { if (then) then(); return; }
    var el = full('qm-story.' + which, 'camp-' + which);
    function fill() {
      el.innerHTML = '';
      el.appendChild(h('div.rays'));
      var go = ui().btn('orange', T(which === 'intro' ? 'camp.start' : 'camp.continue'), close, { class: 'big', 'data-testid': 'camp-story-go' });
      el.appendChild(h('div.qm-story-in',
        h('div.qm-story-n.stroke-sm', T('camp.chapterN', { n: n })),
        h('h1.qm-story-t.stroke-lg', TX(ch.title)),
        figure(kingArt(ch.army), 'qm-story-k'),
        h('p.qm-story-p', TX(which === 'intro' ? ch.intro : ch.outro)),
        go));
    }
    function close() {
      if (which === 'intro') { CS.seenIntro['ch' + n] = true; save(); }
      closeFull(el);
      if (then) then();
    }
    el._esc = close; el._relang = fill;
    if (V) (V.relang = V.relang || []).push(fill);
    fill();
  }

  // ================================================================== start a mission (V3 §9.2 hand-off)
  function seedNow() {
    try { var a = new Uint32Array(1); window.crypto.getRandomValues(a); return a[0] >>> 0; } catch (e) { return (Date.now() * 2654435761) >>> 0; }
  }
  function start(id, opts) {
    opts = opts || {};
    ensure();
    var m = C().mission(id), match = M();
    if (!m || !match) return false;
    var army = chapterArmy(m.ch);
    var cfg = C().buildCfg(id, army, { seed: opts.seed != null ? opts.seed : seedNow(), speed: A().speed ? A().speed() : 'standard' });
    if (cfg.tier === 'v4' && match.mech) cfg.mech = match.mech();       // V2 (docs/V2-mechanics.md): skirmishes read the toggle
    var state;
    try { state = BC.engine.newMatch(cfg); } catch (e) { console.error(e); A().toast(TX(m.title)); return false; }
    match.script = null;
    match.begin(state, { kind: 'mission', mission: id, opponent: m.ai || 'veteran', army: army, humanSide: 'p1' }, match.preludeFor ? match.preludeFor(cfg, state, { roll: false }) : null);
    match.script = missionScript(id);
    viewCh = m.ch;
    A().go('match');
    hudAttach(id);
    return true;
  }
  function missionScript(id) {
    var m = C().mission(id);
    return {
      mission: id, campaign: { mission: id }, ownsFinish: true, teamBySide: true,
      aiAction: function (s) { try { return C().missionAI(s, (s.cfg.ai && s.cfg.ai.p2) || m.ai); } catch (e) { console.warn(e); return null; } },
      onTurn: function () { hudSync(true); },
      onResolved: function () { hudSync(true); },
      onFinish: function (r) {
        hudDetach();
        var st = r.state;
        var res = C().resultOf(m, st);
        var ap = C().applyResult(ensure(), id, res);
        CS = ap.save; save();
        var match = M();
        if (match.script && match.script.mission === id) match.script = null;
        match.state = null;
        A().go('campaign', { result: { id: id, res: res, ap: ap, fallen: st.over && st.over.fallen } }, { replace: true });
      },
      onLeave: function () {
        hudDetach();
        var match = M();
        match.script = null; match.state = null; match.lesson = null;
        A().go('campaign', {}, { replace: true });
      }
    };
  }

  // ================================================================== result overlay (stars, new history cards)
  function reasonText(r, m, fallen) {
    if (r.won) return T('camp.end.goal');
    if (r.reason === 'time') return T('camp.end.time');
    if (r.reason === 'escaped') return T('camp.end.escaped');
    if (r.reason === 'gate') return T('camp.end.gate');
    if (r.reason === 'lost') {
      var who = fallen || r.fallen || (m.kind === 'reach' || m.kind === 'mercy' ? m.target.who : null) || kingId(m);
      if (who) return T('camp.end.fallen', { name: TX(C().nameOf(who)) });
    }
    return T('camp.end.lost');
  }
  function kingId(m) { var k0 = m.p1.filter(function (e) { var p = C().persona(e[0], e[0].charAt(0) === '@' ? e[1] : null); return p && p.cls === 'K'; })[0]; return k0 ? k0[0] : null; }
  function nextId(id) {
    var all = D().MISSIONS, i = all.map(function (m) { return m.id; }).indexOf(id);
    var nx = all[i + 1];
    return nx && C().status(CS, nx.id) !== 'locked' ? nx.id : null;
  }
  function showResult(p) {
    var r = p.res, id = p.id, m = C().mission(id), ap = p.ap || {};
    if (!m || !r) return;
    var el = full('qm-res.' + (r.won ? 'won' : 'lost'), 'camp-result');
    var army = chapterArmy(m.ch);
    function fill() {
      el.innerHTML = '';
      el.appendChild(h('div.rays'));
      var box = h('div.qm-res-in');
      el.appendChild(box);
      box.appendChild(h('div.qm-c-n', T('camp.mission', { n: m.id }) + ' · ' + TX(m.title)));
      box.appendChild(h('h1.qm-res-title.stroke-lg', { 'data-testid': 'camp-res-title' }, reasonText(r, m, p.fallen)));
      // the mission's own hero (the protected / first named troop of your side), not always the King (QA desk minor)
      var star = (function () {
        var ids = (m.protect || []).concat((m.p1 || []).map(function (e) { return e && e[0]; })).filter(function (w) { return typeof w === 'string' && w.charAt(0) !== '@'; });
        var q = ids.length ? C().persona(ids[0]) : null;
        return q && q.art ? q.art : kingArt(army);
      })();
      var hero = r.won ? star : (function () { var w = p.fallen || r.fallen; var q = w && C().persona(w); return q ? q.art : kingArt(army); })();
      box.appendChild(figure(hero, 'qm-res-hero' + (r.won ? '.hop' : '.sad')));
      if (r.won) {
        var big = h('div.qm-res-stars', { 'data-testid': 'camp-res-stars', 'data-n': String(r.n) });
        for (var i = 0; i < 3; i++) big.appendChild(h('i' + (r.stars[i] ? '.on' : ''), icon('star')));
        box.appendChild(big);
        var lines = h('div.qm-res-lines');
        m.stars.forEach(function (spec, i) { lines.appendChild(h('div.qm-c-star' + (r.stars[i] ? '.got' : ''), icon(r.stars[i] ? 'check' : 'star', r.stars[i] ? 'on' : 'off'), h('span', starText(spec)))); });
        box.appendChild(lines);
        if (!reduced() && k()) Array.prototype.forEach.call(big.children, function (s, i) {
          s.classList.add('wait');
          later(function () { s.classList.remove('wait'); s.classList.add('pop'); if (s.classList.contains('on')) sound('star'); }, 350 + i * 260 * k());
        });
      } else {
        box.appendChild(h('p.qm-res-line', T('camp.tryAgain')));
      }
      if (ap.cards && ap.cards.length) {
        var cards = h('div.qm-res-cards', { 'data-testid': 'camp-new-cards' });
        ap.cards.forEach(function (cid, i) {
          var f = personFace(cid, { cls: 'card' });
          if (!f) return;
          if (!reduced() && k()) f.style.animationDelay = (0.9 + i * 0.12) + 's';
          cards.appendChild(f);
        });
        box.appendChild(h('div.qm-res-newcard.stroke-sm', ap.cards.length === 1 ? T('camp.newCard') : T('camp.newCards', { n: ap.cards.length })));
        box.appendChild(cards);
        box.appendChild(h('div.qm-res-tip', T('camp.tapCard')));
      }
      var foot = h('div.qm-res-foot');
      var nx = r.won ? nextId(id) : null;
      if (r.won) {
        if (nx) foot.appendChild(ui().btn('orange', T('camp.next'), function () { after(function () { missionCard(nx); }); }, { class: 'big', 'data-testid': 'camp-next' }));
        foot.appendChild(ui().btn(nx ? 'purple' : 'orange', T('camp.replay'), function () { closeFull(el); start(id); }, { class: nx ? 'wide' : 'big', 'data-testid': 'camp-replay' }));
      } else {
        foot.appendChild(ui().btn('orange', T('camp.retry'), function () { closeFull(el); start(id); }, { class: 'big', 'data-testid': 'camp-retry' }));
      }
      foot.appendChild(h('button.textbtn.qm-tomap', { type: 'button', 'data-testid': 'camp-map-btn', onClick: function () { sound('tap'); after(); } }, T('camp.map')));
      box.appendChild(foot);
    }
    /* leaving the overlay: the chapter outro and the next chapter's unlock come first */
    function after(then) {
      closeFull(el);
      if (ap.chapterCleared) {
        story(m.ch, 'outro', function () {
          if (ap.unlockedChapter) {
            A().toast(T('camp.chapterUnlocked', { n: ap.unlockedChapter }));
            viewCh = ap.unlockedChapter; if (V) render();
            if (!CS.seenIntro['ch' + viewCh]) story(viewCh, 'intro', then);
            else if (then) then();
          } else {
            A().toast(T('camp.complete'));
            if (then) then();
          }
        });
        ap.chapterCleared = false;
        return;
      }
      if (V) render(true);
      if (then) then();
    }
    el._esc = function () { after(); }; el._relang = fill;
    if (V) (V.relang = V.relang || []).push(fill);
    fill();
    sound(r.won ? 'victory' : 'defeat', { army: army });
  }

  // ================================================================== the mission layer on the match screen (V3 §7, C4)
  var HUD = null;
  function hudAttach(id) {
    hudDetach();
    HUD = { id: id, m: C().mission(id), sig: '', layoutSig: '', bannerDone: false, hinted: false, onLang: null };
    HUD.timer = setInterval(function () { hudSync(false); }, 250);
    HUD.onLang = function () { if (HUD) { HUD.sig = ''; hudSync(true); } };
    document.addEventListener('bc:lang', HUD.onLang);
    setTimeout(function () { hudSync(true); }, 0);
  }
  function hudDetach() {
    if (!HUD) return;
    clearInterval(HUD.timer);
    if (HUD.onLang) document.removeEventListener('bc:lang', HUD.onLang);
    HUD.timers && HUD.timers.forEach(clearTimeout);
    var root = document.querySelector('.match');
    if (root) Array.prototype.forEach.call(root.querySelectorAll('.qm-goal, .qm-round, .qm-banner, .qm-hint, .qm-mk'), function (x) { x.remove(); });
    HUD = null;
  }
  function hudLater(fn, ms) { if (!HUD) return; (HUD.timers = HUD.timers || []).push(setTimeout(fn, ms)); }
  function roundText(s, m) { var n = Math.min(s.round, m.rounds); return n >= m.rounds && !s.over ? T('camp.lastRound') : T('camp.roundOf', { n: n, max: m.rounds }); }
  function hudSync(force) {
    if (!HUD) return;
    var match = M(), s = match && match.state, m = HUD.m;
    var root = document.querySelector('#app .match');
    if (!s || !match.script || match.script.mission !== HUD.id) { if (!root) hudDetach(); return; }
    if (!root) return;
    var board = root.querySelector('[data-testid=board]') || root.querySelector('.board');
    // the round chip sits where the clock sits in a Quick match (left of ☰)
    var round = root.querySelector('.qm-round');
    if (!round) {
      round = h('div.qm-round.tb-chip', { 'data-testid': 'round-chip', role: 'status' }, icon('hourglass', 'qm-r-ic'), h('b.stroke-sm'));
      var top = root.querySelector('.m-top') || root.querySelector('.topbar .tb-right');
      var menu = top && (top.querySelector('[data-testid=pause]') || top.querySelector('[data-testid=menu]'));
      if (top && menu) top.insertBefore(round, menu); else if (top) top.appendChild(round); else { round.classList.add('free'); root.appendChild(round); }
    }
    var goal = root.querySelector('.qm-goal');
    if (!goal) {
      goal = h('div.qm-goal', { 'data-testid': 'goal-chip', role: 'status' }, icon(m.icon, 'qm-g-ic'), h('span.qm-g-t'), h('b.qm-g-r'));
      root.appendChild(goal);
    }
    var sig = [s.ply, s.round, !!s.over, BC.i18n && BC.i18n.lang ? BC.i18n.lang() : '', board ? board.querySelectorAll('.qm-mk').length : 0].join('|');
    if (force || sig !== HUD.sig) {
      HUD.sig = sig;
      round.querySelector('b').textContent = Math.min(s.round, m.rounds) + '/' + m.rounds;
      round.classList.toggle('urgent', m.rounds - s.round <= 1 && !s.over);
      round.setAttribute('aria-label', roundText(s, m));
      goal.querySelector('.qm-g-t').textContent = TX(m.chip || m.goal);
      var last = s.round >= m.rounds && !s.over;
      goal.querySelector('.qm-g-r').textContent = last ? T('camp.lastRound') : '';
      goal.querySelector('.qm-g-r').hidden = !last;
      goal.classList.toggle('urgent', last);
      if (board) markers(board, s, m);
    }
    layoutGoal(root, goal, board);
    if (!HUD.bannerDone && board) { HUD.bannerDone = true; hudLater(function () { var r2 = document.querySelector('#app .match'), b2 = r2 && (r2.querySelector('[data-testid=board]') || r2.querySelector('.board')); if (HUD && b2) banner(r2, b2, m); }, reduced() ? 200 : 1000 * Math.max(0.6, k() || 0.6)); }
  }
  /** free horizontal bands of the match screen over the board's columns (top to bottom), ignoring our own layers */
  function freeBands(root, bb) {
    var rb = root.getBoundingClientRect(), busy = [], board = root.querySelector('[data-testid=board]');
    Array.prototype.forEach.call(root.querySelectorAll('*'), function (x) {
      if (x.closest('.qm-goal, .qm-banner, .qm-hint') || (board && board.contains(x))) return;
      if (x.children.length && x.getBoundingClientRect().height > rb.height * 0.5) return;   // a big wrapper: its parts count
      var r = x.getBoundingClientRect();
      if (r.height < 6 || r.width < 6 || r.right <= bb.left || r.left >= bb.right || r.bottom <= rb.top || r.top >= rb.bottom) return;
      if (r.width >= rb.width * 0.8 && r.height >= rb.height * 0.8) return;          // a full-screen overlay layer
      var cs = window.getComputedStyle(x);
      if (cs.visibility === 'hidden' || +cs.opacity === 0 || cs.display === 'none') return;
      busy.push([Math.max(rb.top, r.top), Math.min(rb.bottom, r.bottom)]);
    });
    busy.push([bb.top, bb.bottom]);
    busy.sort(function (p, q) { return p[0] - q[0]; });
    var out = [], y = rb.top;
    busy.forEach(function (iv) { if (iv[0] > y) out.push([y, iv[0]]); y = Math.max(y, iv[1]); });
    if (y < rb.bottom) out.push([y, rb.bottom]);
    return out;
  }
  /** goal chip: just under the top bar when that band is free, else in the gap above the board, else over its top edge */
  function layoutGoal(root, goal, board) {
    if (!board) return;
    var rb = root.getBoundingClientRect(), bb = board.getBoundingClientRect();
    var key = [Math.round(bb.left), Math.round(bb.top), Math.round(bb.width), window.innerWidth, window.innerHeight].join(',');
    if (HUD.layoutSig === key && goal.style.top) return;
    HUD.layoutSig = key;
    var gh = goal.offsetHeight || 34;
    var lift = function (b) { return Math.max(b[0] + 8, rb.top + 16); };
    var band = freeBands(root, bb).filter(function (b) { return b[1] <= bb.top + 1 && b[1] - lift(b) >= gh + 4; })[0];
    goal.classList.remove('over', 'inrow');
    if (band) {
      goal.style.top = Math.round(lift(band) - rb.top) + 'px';
      goal.style.left = Math.round(bb.left - rb.left + bb.width / 2) + 'px';
      goal.style.maxWidth = Math.round(Math.min(bb.width - 12, 560)) + 'px';
      return;
    }
    // short screens: the free slot left of the round chip in the top row
    var round = root.querySelector('.qm-round'), rr = round && round.getBoundingClientRect();
    var slot = rr ? rr.left - rb.left - 20 : 0;
    if (rr && slot >= 130) {
      goal.classList.add('inrow');
      goal.style.top = Math.round(rr.top - rb.top + (rr.height - gh) / 2) + 'px';
      goal.style.left = '12px';
      goal.style.maxWidth = Math.round(slot) + 'px';
      return;
    }
    goal.classList.add('over');
    goal.style.top = Math.round(bb.top - rb.top + 6) + 'px';
    goal.style.left = Math.round(bb.left - rb.left + bb.width / 2) + 'px';
    goal.style.maxWidth = Math.round(Math.min(bb.width - 12, 560)) + 'px';
  }
  /** a free band below the board for the one-time hint, else null (then it floats over the enemy half) */
  function placeLow(root, el, board) {
    var rb = root.getBoundingClientRect(), bb = board.getBoundingClientRect(), eh = el.offsetHeight || 80;
    var band = freeBands(root, bb).filter(function (b) { return b[0] >= bb.bottom - 1 && b[1] - b[0] >= eh + 12; }).pop();
    el.style.left = Math.round(bb.left - rb.left + bb.width / 2) + 'px';
    if (band) { el.style.top = Math.round(band[0] + (band[1] - band[0] - eh) / 2 - rb.top) + 'px'; el.classList.add('qm-low'); return; }
    // no room: float over the enemy half, inside the board's own layer stack so the troops stay underneath
    var host = board.parentNode || root, hb = host.getBoundingClientRect();
    host.appendChild(el);
    el.classList.add('qm-floating');
    el.style.left = Math.round(bb.left - hb.left + bb.width / 2) + 'px';
    el.style.top = Math.round(bb.top - hb.top + bb.height * 0.22) + 'px';
  }
  function sqEls(board) {
    var map = {};
    Array.prototype.forEach.call(board.querySelectorAll('.b-squares > [data-sq], .sq[data-sq]'), function (d) { if (!map[d.dataset.sq]) map[d.dataset.sq] = d; });
    return map;
  }
  function markers(board, s, m) {
    var g = C().goalOf(m), U = BC.util, want = {};
    function add(sq, kind) { (want[sq] = want[sq] || []).push(kind); }
    (g.sq || []).forEach(function (q) { add(q, m.kind === 'hold' ? 'gate' : 'flag'); });
    if (m.kind === 'stop') for (var c = 0; c < s.size; c++) { var q0 = U.crToSq(c, 0); if (!want[q0]) add(q0, 'escape'); }
    s.board.forEach(function (p, i) {
      if (!p) return;
      var sq = U.idxToSq(i, s.size);
      if ((g.protect || []).indexOf(p.id) >= 0 || ((m.kind === 'reach' || m.kind === 'mercy') && p.id === g.who)) add(sq, 'guard');
      if ((m.kind === 'capture' || m.kind === 'king' || m.kind === 'stop') && p.id === g.who) add(sq, 'reticle');
      if (g.altWin && p.id === g.altWin.ko) add(sq, 'reticle');
    });
    var els = sqEls(board);
    Object.keys(els).forEach(function (sq) {
      var el = els[sq], kinds = want[sq] || [], have = el.querySelectorAll(':scope > .qm-mk');
      var cur = Array.prototype.map.call(have, function (x) { return x.dataset.k; }).sort().join(',');
      if (cur === kinds.slice().sort().join(',')) return;
      Array.prototype.forEach.call(have, function (x) { x.remove(); });
      kinds.forEach(function (kd) {
        var mk = h('i.qm-mk.' + kd, { 'data-k': kd, 'data-testid': 'mk-' + kd, 'aria-hidden': 'true' });
        if (kd === 'flag') mk.appendChild(icon('flag', 'qm-mk-ic'));
        if (kd === 'gate') mk.appendChild(icon('gate', 'qm-mk-ic'));
        if (kd === 'guard') mk.appendChild(icon('shield', 'qm-mk-ic'));
        el.appendChild(mk);
      });
    });
  }
  function banner(root, board, m) {
    var host = board.parentNode || root;
    var b = h('div.qm-banner', { 'data-testid': 'camp-banner', role: 'status' },
      h('div.qm-b-kind.stroke-sm', icon(m.icon), T('camp.kind.' + m.kind)),
      h('div.qm-b-goal.stroke', TX(m.goal)));
    host.appendChild(b);
    var K0 = k() || 0.01, hold = reduced() ? 1600 : 2000;
    requestAnimationFrame(function () { b.classList.add('in'); });
    hudLater(function () { b.classList.add('out'); }, hold * Math.max(0.6, K0));
    hudLater(function () { if (b.parentNode) b.parentNode.removeChild(b); hint(root, board, m); }, (hold + 350) * Math.max(0.6, K0));
  }
  /** a one-time coach hint per mission (Appendix B §2.2 list; hints only, never a forced face) */
  function hint(root, board, m) {
    if (!HUD || !m.hint || HUD.hinted) return;
    ensure();
    if (CS.hints[m.id]) return;
    HUD.hinted = true;
    CS.hints[m.id] = true; save();
    var b = h('div.qm-hint', { 'data-testid': 'camp-hint', role: 'status' },
      figure(kingArt(chapterArmy(m.ch)), 'qm-hint-k'), h('div.qm-hint-t', TX(m.hint)));
    root.appendChild(b);
    placeLow(root, b, board);
    var gone = function () { b.classList.add('out'); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 300); };
    b.addEventListener('pointerdown', gone);
    hudLater(gone, 5200);
  }

  return { uiCampaign: { mount: mount, unmount: unmount, onLang: onLang, onKey: onKey, hubChip: hubChip, start: start,
    debug: { save: function () { return CS; }, setSave: function (s) { CS = s; save(); }, reload: function () { CS = null; return ensure(); }, hud: function () { return HUD; }, bands: function () { var r = document.querySelector('#app .match'), b = r && r.querySelector('[data-testid=board]'); return r && b ? freeBands(r, b.getBoundingClientRect()) : null; } } } };
});
