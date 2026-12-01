/* ui-campaign.js — "The Ivory Road" campaign screens (REDESIGN.md §10.6, scratchpad campaign.md §3, §9).
   The road (one vertical ribbon per chapter, tap the glowing node), node cards, choice (the scale roll), recruit, camp,
   join reveal, chapter intro/outro, the fight result overlay and the squad. Rules come from BC.campaign; fights run on the
   real match screen (§10.10). Every string goes through BC.t / BC.tx; the screen re-renders on a language switch.
   Exports BC.uiCampaign = { mount, unmount, onLang, onKey, hubChip, debug }. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function C() { return BC.campaign; }
  function D() { return BC.campData; }
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function h() { return BC.ui.h.apply(null, arguments); }
  function T(k, v) { return BC.t ? BC.t(k, v) : k; }
  function TX(o, v) { return BC.ui.TX(o, v); }
  function isDesktop() { return typeof window !== 'undefined' && window.innerWidth >= 1000 && window.innerHeight >= 600; }
  function reduced() { return !!(A() && A().reducedMotion && A().reducedMotion()); }
  function k() { var s = A().speedK(); return s === 0 ? 0 : s; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function cut(art) { return ui().cut(art); }

  var ZIG = [50, 72, 30, 66, 34, 70, 32, 64, 50];
  var GLYPH = { P: '♟', N: '♞', B: '♝', R: '♜', Q: '♛', K: '♚' };
  var SVGNS = 'http://www.w3.org/2000/svg';
  /* node-type icons: inline SVG (the campaign never edits index.html) */
  var ICONS = {
    fight: '<path d="M4 3h3l9.5 9.5-1.6 1.6-1.4-1.4-1.5 1.5L4 6zM20 3h-3l-5 5 3 3 5-5zM6.3 14.6l3.1 3.1-1.6 1.6-.9-.9-2.6 2.6-1.6-1.6 2.6-2.6-.9-.9zm11.4 0 1.6 1.6-.9.9 2.6 2.6-1.6 1.6-2.6-2.6-.9.9-1.6-1.6z"/>',
    heist: '<path d="M8.5 2.5h7l-1.8 3.6h-3.4zM9.6 7.4h4.8c3.8 2 6.6 6 6.6 10 0 2.4-1.8 4.1-4.2 4.1H7.2C4.8 21.5 3 19.8 3 17.4c0-4 2.8-8 6.6-10zm1.6 3.4v1.1c-1.4.3-2.2 1.2-2.2 2.3 0 1.3 1 1.9 2.6 2.3 1 .2 1.3.5 1.3.9 0 .4-.4.7-1.1.7-.8 0-1.4-.3-1.9-.8l-1 1.2c.6.6 1.4 1 2.3 1.1V21h1.6v-1.1c1.4-.3 2.3-1.2 2.3-2.4 0-1.3-.9-2-2.6-2.4-1-.2-1.3-.4-1.3-.8s.4-.6 1-.6c.6 0 1.2.2 1.7.6l.9-1.2c-.6-.5-1.3-.8-2-.9v-1.2z"/>',
    choice: '<path fill-rule="evenodd" d="M12 1.6 21.2 7v10L12 22.4 2.8 17V7zm0 2.3L5 8l7 4 7-4zM4.8 9.7v6.2l6.2 3.6v-6.3zm14.4 0L13 13.2v6.3l6.2-3.6z"/>',
    camp: '<path d="M12 2c1.2 3.2 4.8 5 4.8 9.2A4.8 4.8 0 0 1 12 16a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.4 2-4.4.1 1.6.9 2.6 2 3 0-2.4-.5-4.6.8-7.8zM3.4 18.2l1-1.8L12 19l7.6-2.6 1 1.8L15.4 20l5.2 1.8-1 1.8L12 21l-7.6 2.6-1-1.8L8.6 20z"/>',
    boss: '<path d="M2.5 3.5c2.2 1.3 3.4 3.2 3.8 5.5A7.6 7.6 0 0 1 12 6.4 7.6 7.6 0 0 1 17.7 9c.4-2.3 1.6-4.2 3.8-5.5-.2 3.6-1.1 6.4-2.6 8.3.4 1 .6 2 .6 3.1V21H4.5v-6.1c0-1.1.2-2.1.6-3.1C3.6 9.9 2.7 7.1 2.5 3.5zM8 13.2v2.4h2.6v-2.4zm5.4 0v2.4H16v-2.4z"/>',
    coin: '<circle cx="12" cy="12" r="10" fill="#FFC93C"/><circle cx="12" cy="12" r="7.2" fill="#F5A623"/><path d="M12 6.8l1.5 3.4 3.7.3-2.8 2.4.9 3.6-3.3-1.9-3.3 1.9.9-3.6-2.8-2.4 3.7-.3z" fill="#FFE08A"/>'
  };
  function svgIcon(name, cls) {
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'ic cp-ic' + (cls ? ' ' + cls : ''));
    s.innerHTML = ICONS[name] || '';
    return s;
  }
  function coin(cls) { return svgIcon('coin', 'coin' + (cls ? ' ' + cls : '')); }
  function figure(art, cls, opts) {
    opts = opts || {};
    var f = h('div.cp-fig' + (cls ? '.' + cls : ''), h('div.cp-fig-sh'), h('img.cp-fig-img', { src: cut(art), alt: '', draggable: 'false' }));
    if (opts.mirror) f.classList.add('mirror');
    if (opts.delay != null) f.querySelector('img').style.animationDelay = (-opts.delay) + 's';
    return f;
  }
  function bust(art, cls, mirror) { return BC.hud && BC.hud.bust ? BC.hud.bust(cut(art), cls, mirror) : h('div.bust' + (cls ? '.' + cls : '')); }
  function capFirst(t) { t = String(t || ''); return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function armyOfArt(art) { return String(art || '').indexOf('in-') === 0 ? 'maurya' : 'tokugawa'; }
  function sound(cue, opts) { try { A().sound(cue, opts || {}); } catch (e) { /* silent */ } }

  // ================================================================== state and storage (§10.8)
  var CS = null;                // campaign state
  var V = null;                 // the mounted view
  var lastCur = null;           // current node before the last fight / action (for Musashi's hop)
  var rebuiltShown = false;
  var V0intro = true;            // the road plays its boss-to-you intro scroll once per visit
  function KEY() { return (A() && A().KEYS && A().KEYS.campaign) || 'bc2.campaign'; }
  function loadState() {
    var raw = A().load(KEY(), 2);
    var s = raw ? C().load(raw) : null;
    try {
      if (window.localStorage.getItem('bc1.campaign')) {
        A().drop('bc1.campaign');
        if (!rebuiltShown) { rebuiltShown = true; setTimeout(function () { A().toast(T('camp.rebuilt')); }, 300); }
      }
    } catch (e) { /* storage blocked */ }
    return s;
  }
  function save() { if (CS) A().store(KEY(), C().serialize(CS, Date.now())); }
  function ensureState() {
    if (!CS) CS = loadState();
    if (!CS) { CS = C().newCampaign((Date.now() ^ 0x1600) >>> 0); save(); }
    return CS;
  }

  /** hub tile (§10.6): null before the first open */
  function hubChip() {
    var s = CS || loadState();
    if (!s) return null;
    var ch = C().chapter(s.chapter), cur = C().currentNode(s, s.chapter), p = C().progress(s, s.chapter);
    return { place: ch.place, progress: p.done + '/' + p.total, icon: cur ? C().nodeAt(cur).node.type : 'boss', head: 'cut/jp-ronin-kenshin.webp' };
  }

  // ================================================================== mount
  function mount(el, params) {
    params = params || {};
    var M = BC.match;
    // came back from a fight without its result (browser back, reload): the fight never happened (J7)
    if (M && M.script && M.script.campaign && !params.result) { M.script = null; if (M.state && !M.state.over) M.state = null; }
    ensureState();
    if (CS.active && !params.result) { CS.active = null; save(); }
    V0intro = !params.result;
    var root = h('div.camp', { 'data-testid': 'camp' });
    el.appendChild(root);
    V = { el: el, root: root, tab: params.tab || 'road', timers: [], layers: [] };
    var res0 = params.result;
    delete params.result;                       // consumed: browser Back must not replay an old result overlay
    renderShell();
    if (res0) showResult(res0);
    else if (!CS.entered[CS.chapter]) chapterIntro(CS.chapter);
  }
  function unmount() {
    if (!V) return;
    V.timers.forEach(clearTimeout);
    if (V.onResize) window.removeEventListener('resize', V.onResize);
    V = null;
  }
  function onLang() {
    if (!V) return;
    var st = V.scroll ? V.scroll.scrollTop : null;
    renderShell(true);
    if (V.scroll && st != null) V.scroll.scrollTop = st;
    if (V.relang) V.relang.forEach(function (fn) { try { fn(); } catch (e) { /* layer gone */ } });
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      var l = document.querySelector('.layer, .cp-full');
      if (l) return false;
      A().go('hub'); return true;
    }
    return false;
  }

  // ================================================================== shell: top bar · road / squad · tabs
  function renderShell(keepScroll) {
    var root = V.root;
    root.innerHTML = '';
    root.className = 'camp ch' + CS.chapter;
    root.dataset.tab = V.tab;
    V.bg = h('div.cp-bg', h('div.cp-bg-in', h('i.cp-sun'), h('i.cp-band'), h('i.cp-glow')));
    for (var i = 0; i < 14; i++) V.bg.firstChild.appendChild(h('i.cp-mote', { style: { left: ((i * 37) % 100) + '%', top: ((i * 53) % 100) + '%', animationDelay: (-i * 0.9) + 's' } }));
    root.appendChild(V.bg);
    root.appendChild(topBar());
    V.scroll = h('div.cp-scroll');
    root.appendChild(V.scroll);
    root.appendChild(tabs());
    if (V.tab === 'squad') renderSquad(); else renderRoad(keepScroll);
  }
  function topBar() {
    var wanted = wantedPill(CS.heat);
    wanted.addEventListener('click', function () { sound('tap'); A().toast(T('camp.wantedInfo')); });
    V.wanted = wanted.querySelector('.cp-wpips');
    V.goldEl = h('b', String(CS.gold));
    var gold = h('div.cp-pill.cp-gold', { title: T('camp.gold') }, coin(), V.goldEl);
    var bar = h('div.cp-top',
      ui().iconBtn('back', T('btn.back'), function () { A().go('hub'); }, { class: 'cp-back' }),
      gold, wanted, h('div.sp'), ui().langToggle());
    var ch = C().chapter(CS.chapter);
    var chip = h('button.cp-chapter', { type: 'button', 'data-testid': 'camp-chapter', onClick: function () { sound('tap'); chapterSheet(); } },
      h('span.stroke-sm', T('camp.chapter', { n: CS.chapter, place: TX(ch.place).toUpperCase() })), ui().icon('down'));
    return h('div.cp-head', bar, chip);
  }
  /** Wanted: a skull, the word, and five pips — a penalty meter, never gold stars */
  function wantedPill(n, big) {
    var pips = h('span.cp-wpips');
    for (var i = 0; i < 5; i++) pips.appendChild(h('i' + (i < n ? '.on' : '.off')));
    return h('button.cp-pill.cp-wanted' + (big ? '.big' : ''), { type: 'button', title: T('camp.wanted'), 'aria-label': T('camp.wanted') + ' ' + n + '/5' },
      ui().icon('skull', 'cp-wsk'), h('span.cp-wlabel', T('camp.wanted')), pips);
  }
  function tabs() {
    var dot = C().bench(CS).concat(Object.keys(CS.roster)).some(function (cid) { return C().upgradeCost(CS, cid).ok; });
    function tab(id, label) {
      return h('button.cp-tab' + (V.tab === id ? '.on' : ''), { type: 'button', 'data-testid': 'camp-tab-' + id, 'aria-pressed': String(V.tab === id),
        onClick: function () { if (V.tab === id) return; sound('tap'); V.tab = id; renderShell(); } },
        h('span.stroke-sm', label), id === 'squad' && dot ? h('i.cp-dot') : null);
    }
    return h('div.cp-tabs', tab('road', T('camp.road')), tab('squad', T('camp.squad')));
  }
  function refreshPills(fromGold) {
    if (!V) return;
    if (V.goldEl) countTo(V.goldEl, fromGold != null ? fromGold : +V.goldEl.textContent || 0, CS.gold, 500);
    if (V.wanted) Array.prototype.forEach.call(V.wanted.children, function (s, i) {
      var on = i < CS.heat, was = s.classList.contains('on');
      s.classList.toggle('on', on); s.classList.toggle('off', !on);
      if (on !== was) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }
    });
  }
  function countTo(el, from, to, ms) {
    if (from === to || !k() || reduced()) { el.textContent = String(to); return; }
    var t0 = performance.now();
    (function step(now) {
      var p = Math.min(1, (now - t0) / ms);
      el.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }
  function chapterSheet() {
    var s = ui().sheet({ cls: 'cp-chsheet', panel: isDesktop() });
    s.body.appendChild(h('h2.title.stroke', T('camp.chapters')));
    var list = h('div.cp-chlist');
    D().CHAPTERS.forEach(function (ch) {
      var open = C().chapterUnlocked(CS, ch.n), p = C().progress(CS, ch.n);
      var boss = ch.nodes[ch.nodes.length - 1].enemy[0];
      var row = h('button.cp-chrow' + (open ? '' : '.locked') + (ch.n === CS.chapter ? '.on' : ''), { type: 'button', 'data-ch': ch.n },
        h('div.cp-chrow-fig', h('img', { src: cut(boss.art), alt: '' })),
        h('div.cp-chrow-txt', h('div.cp-chrow-n', T('camp.chapter', { n: ch.n, place: '' }).replace(/\s*·\s*$/, '')), h('div.cp-chrow-place.stroke-sm', TX(ch.place)),
          h('div.cp-chrow-sub', open ? (TX(ch.year) + ' · ' + p.done + '/' + p.total) : T('camp.chapterLocked'))));
      row.addEventListener('click', function () {
        if (!open) { sound('tap'); shake(row); return; }
        sound('tap'); s.close();
        if (ch.n === CS.chapter) return;
        CS = C().enterChapter(CS, ch.n); save(); lastCur = null;
        renderShell();
      });
      list.appendChild(row);
    });
    s.body.appendChild(list);
  }

  // ================================================================== the road (§3)
  function renderRoad(keepScroll) {
    var ch = C().chapter(CS.chapter), nodes = ch.nodes, N = nodes.length;
    var desk = isDesktop();
    var SP = desk ? 150 : 132, TOP = desk ? 420 : 380, BOT = 150;
    var W = V.scroll.clientWidth || window.innerWidth;
    var colW = Math.min(W, desk ? 620 : 520), off = (W - colW) / 2;
    var H = TOP + (N - 1) * SP + BOT;
    /* desktop: the whole chapter on one screen, left (start) to right (the boss), no scrolling */
    var horiz = desk && W >= 1000;
    if (horiz) H = Math.max(520, V.scroll.clientHeight || (window.innerHeight - 160));
    var road = h('div.cp-road' + (horiz ? '.horiz' : ''), { 'data-testid': 'camp-road', style: { height: H + 'px' } });
    V.scroll.appendChild(road);
    if (desk) {
      var pr = C().progress(CS, CS.chapter), bar = h('div.cp-di-bar', h('i', { style: { width: (pr.done / pr.total * 100) + '%' } }));
      V.root.appendChild(h('div.cp-deskinfo', h('span.chip.cp-year', TX(ch.year)), h('div.cp-di-place.stroke-lg', TX(ch.place)),
        h('div.cp-di-title', TX(ch.title)), h('div.cp-di-prog', bar, h('b.stroke-sm', pr.done + '/' + pr.total))));
    }
    var pts = nodes.map(function (n, i) { return { x: off + colW * ZIG[i % ZIG.length] / 100, y: H - BOT - i * SP }; });
    if (horiz) {
      /* the road fills the lower 60% of the screen, clear of the chapter title block at the top left */
      var x0 = Math.max(120, (W - 1280) / 2 + 120), x1 = W - Math.max(260, (W - 1280) / 2 + 220), mid = H * 0.64;
      var amp = Math.min(130, H * 0.15);
      var HZ = [0, -1, 1, -1, 1, -1, 1, -1, 0];
      pts = nodes.map(function (n, i) { return { x: x0 + (x1 - x0) * i / Math.max(1, N - 1), y: mid + HZ[i % HZ.length] * amp }; });
    }
    V.pts = pts;
    // the ribbon: soft, wide, no thin lines; the cleared part fills orange
    var curId = C().currentNode(CS, CS.chapter);
    var ci = curId ? C().nodeAt(curId).index : N - 1;
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'cp-ribbon'); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = '<defs><linearGradient id="cpRibbon" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFB347"/><stop offset="1" stop-color="#F2600C"/></linearGradient></defs>';
    var ext = horiz ? [{ x: -40, y: pts[0].y }].concat(pts) : [{ x: pts[0].x, y: H + 40 }].concat(pts);
    var rw = desk ? 44 : 36;
    svg.appendChild(pathEl(ext, 'cp-rb-base', rw));
    if (ci > 0 || CS.cleared[nodes[0].id]) svg.appendChild(pathEl(ext.slice(0, ci + 2), 'cp-rb-done', rw));
    road.appendChild(svg);
    // the boss stands on the top node — the goal is never hidden
    var bossNode = nodes[N - 1], bossE = bossNode.enemy && bossNode.enemy[0];
    if (bossE) {
      var bf = figure(bossE.art, 'cp-boss' + (curId === bossNode.id ? '.live' : '') + (CS.cleared[bossNode.id] ? '.beaten' : ''), { mirror: true });
      if (ch.enemyFaction === 'shade' && !bossE.noShade) bf.classList.add('shade');
      // desktop: up and to the right of its node, so it never stands on the node before it
      bf.style.left = (pts[N - 1].x + (horiz ? 80 : 0)) + 'px'; bf.style.top = (pts[N - 1].y + (horiz ? -10 : 0)) + 'px';
      road.appendChild(bf);
    }
    // nodes
    nodes.forEach(function (n, i) {
      var st = C().nodeStatus(CS, n.id);
      var b = nodeBtn(n, st, i);
      if (st === 'locked' && (horiz || i === ci + 1)) b.appendChild(h('span.cp-ntitle.dim', TX(n.title)));
      b.style.left = pts[i].x + 'px'; b.style.top = pts[i].y + 'px';
      road.appendChild(b);
    });
    /* the PLAY ribbon never prints over the chapter header: flip it under the disc when they would touch */
    if (desk) requestAnimationFrame(function () {
      var pl = road.querySelector('.cp-play'), hd = V && V.root && V.root.querySelector('.cp-deskinfo');
      if (!pl || !hd) return;
      var a = pl.getBoundingClientRect(), b2 = hd.getBoundingClientRect();
      if (a.left < b2.right + 8 && a.right > b2.left - 8 && a.top < b2.bottom + 8 && a.bottom > b2.top - 8) pl.parentNode.classList.add('play-below');
    });
    // Musashi beside the current node (or the top node when the chapter is done)
    var at = curId ? ci : N - 1;
    var side = ZIG[at % ZIG.length] >= 50 ? -1 : 1;
    var mus = figure('jp-ronin-kenshin', 'cp-musashi', { mirror: side < 0 });
    var off0 = curId && C().nodeAt(curId).node.type === 'boss' ? 30 : 0;
    var mx = pts[at].x + side * ((desk ? 104 : 92) + off0), my = pts[at].y + 40;
    if (horiz) { mx = pts[at].x - (curId && C().nodeAt(curId).node.type === 'boss' ? 150 : 122); my = pts[at].y + 34; mus.classList.toggle('mirror', false); }
    mus.style.left = mx + 'px'; mus.style.top = my + 'px';
    road.appendChild(mus);
    V.musashi = mus;
    // scroll: the current node at 60% of the screen height
    var target = Math.max(0, pts[at].y - V.scroll.clientHeight * 0.6);
    var hopFrom = lastCur && lastCur !== curId && C().nodeAt(lastCur).chapter.n === CS.chapter ? C().nodeAt(lastCur).index : null;
    if (horiz) { target = 0; }
    if (!keepScroll) V.scroll.scrollTop = hopFrom != null ? Math.max(0, pts[hopFrom].y - V.scroll.clientHeight * 0.6) : target;
    /* phone, first look at the road this visit: start on the boss (the goal), then glide down to where you stand */
    if (!keepScroll && !horiz && hopFrom == null && V0intro && target > 40 && k() && !reduced()) {
      V0intro = false;
      V.scroll.scrollTop = 0;
      V.timers.push(setTimeout(function () { if (V && V.scroll) smoothScroll(V.scroll, target, 1200); }, 650));
    }
    V0intro = false;
    V.scroll.addEventListener('scroll', parallax, { passive: true });
    parallax();
    if (hopFrom != null && !keepScroll) {
      var fromSide = ZIG[hopFrom % ZIG.length] >= 50 ? -1 : 1;
      var fx = pts[hopFrom].x + fromSide * (desk ? 104 : 92), fy = pts[hopFrom].y + 40;
      if (horiz) { fx = pts[hopFrom].x - 122; fy = pts[hopFrom].y + 34; }
      hop(mus, fx - mx, fy - my);
      smoothScroll(V.scroll, target, 700);
    }
    lastCur = curId;
    if (!V.onResize) {
      V.lastW = window.innerWidth;
      V.onResize = debounce(function () {
        if (!V || V.tab !== 'road' || Math.abs(window.innerWidth - V.lastW) < 2) return;
        V.lastW = window.innerWidth; renderShell(true);
      }, 150);
      window.addEventListener('resize', V.onResize);
    }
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
  function parallax() {
    if (!V || !V.scroll || !V.bg) return;
    var max = Math.max(1, V.scroll.scrollHeight - V.scroll.clientHeight);
    V.bg.firstChild.style.transform = 'translate3d(0,' + (-V.scroll.scrollTop * 0.4).toFixed(1) + 'px,0)';
    V.bg.firstChild.style.height = 'calc(100% + ' + Math.round(max * 0.4) + 'px)';
  }
  function smoothScroll(el, to, ms) {
    if (!k() || reduced()) { el.scrollTop = to; return; }
    var from = el.scrollTop, t0 = performance.now();
    (function step(now) {
      var p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      el.scrollTop = from + (to - from) * e;
      if (p < 1 && V && V.scroll === el) requestAnimationFrame(step);
    })(t0);
  }
  function hop(el, dx, dy) {
    if (!el.animate || !k() || reduced()) return;
    var f = [];
    for (var i = 0; i <= 6; i++) {
      var t = i / 6, base = 1 - t, lift = i % 2 ? -34 : 0;
      f.push({ transform: 'translate(' + (dx * base).toFixed(1) + 'px,' + (dy * base + lift).toFixed(1) + 'px)', offset: t });
    }
    var an = el.animate(f, { duration: 600 / (k() || 1) * 1.6, easing: 'ease-in-out' });
    an.onfinish = function () {
      sound('land');
      var r = el.getBoundingClientRect(), pr = el.parentNode && el.parentNode.getBoundingClientRect();
      if (pr && BC.fx && BC.fx.burst) BC.fx.burst(el.parentNode, r.left - pr.left + r.width / 2, r.bottom - pr.top - 6, 8, 'dust');
    };
  }
  function debounce(fn, ms) { var t = null; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function shake(el) {
    if (!el.animate || reduced()) return;
    el.animate([{ translate: '0 0' }, { translate: '6px 0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0 0' }], { duration: 360 });
  }
  function nodeIcon(n) {
    if (n.type === 'recruit') {
      return h('div.cp-pair', bust(D().CHARS[n.pick[0]].art, 'cp-pair-a'), bust(D().CHARS[n.pick[1]].art, 'cp-pair-b', true));
    }
    return svgIcon(n.type);
  }
  function nodeBtn(n, st, i) {
    var label = TX(n.title) + ' · ' + T('camp.type.' + n.type);
    var b = h('button.cp-node.' + st + '.t-' + n.type, { type: 'button', 'data-testid': 'camp-node', 'data-node': n.id, 'data-status': st, 'aria-label': label },
      h('span.cp-disc', nodeIcon(n)));
    if (st === 'current') {
      b.appendChild(h('span.cp-play.stroke-sm', T('camp.play')));
      b.appendChild(h('span.cp-ntitle', TX(n.title)));
    }
    if (st === 'cleared' && C().isFight(n)) {
      var md = (CS.cleared[n.id] && CS.cleared[n.id].medals) || 0, row = h('span.cp-medals');
      for (var m = 0; m < 3; m++) row.appendChild(h('i' + (m < md ? '.on' : '')));
      b.appendChild(row);
    }
    b.addEventListener('click', function () {
      if (st === 'locked') { sound('tap'); shake(b); A().toast(T('camp.lockedNode')); return; }
      sound('tap');
      openNode(n.id);
    });
    return b;
  }
  function openNode(id) {
    var x = C().nodeAt(id), n = x.node, st = C().nodeStatus(CS, id);
    if (C().isFight(n)) return nodeCard(id);
    if (st === 'cleared') return clearedNote(id);
    if (n.type === 'choice') return choiceCard(id);
    if (n.type === 'recruit') return recruitScreen(id);
    if (n.type === 'camp') return campScreen(id);
  }
  function clearedNote(id) {
    var n = C().nodeAt(id).node, txt = TX(n.beat), chip = null;
    if (n.type === 'choice') {
      var c = CS.choices[id] || {};
      txt = c.opt === 'b' ? TX(c.ok ? n.b.okText : n.b.failText) : (n.aText ? TX(n.aText) : TX(n.a.label));
    } else if (n.type === 'recruit') {
      var pick = CS.cleared[id] && CS.cleared[id].pick;
      if (pick) chip = h('span.chip.cp-chip-hot', TX(D().CHARS[pick].name) + ' · ' + T('camp.joined'));
    } else if (n.type === 'camp') chip = heatChip(n.heat != null ? n.heat : -1);
    var s = ui().sheet({ cls: 'cp-note-layer', panel: isDesktop() });
    s.body.classList.add('cp-note');
    s.body.appendChild(h('div.cp-type', T('camp.type.' + n.type)));
    s.body.appendChild(h('h2.title.stroke', TX(n.title)));
    s.body.appendChild(h('p.cp-beat', txt));
    if (chip) s.body.appendChild(h('div.cp-chips', chip));
  }
  function heatChip(v) { return h('span.chip.cp-chip-heat' + (v > 0 ? '.up' : '.down'), ui().icon('skull'), T(v > 0 ? 'camp.heatUp' : 'camp.heatDown', { n: Math.abs(v) })); }
  function modChip(mod) { return h('span.chip.cp-chip-mod', T('camp.mod.' + mod)); }
  function effectChips(list) {
    return C().effectChips(list).map(function (c) {
      if (c.k === 'gold') return h('span.chip.cp-chip-gold', coin(), (c.v > 0 ? '+' : '−') + Math.abs(c.v));
      if (c.k === 'heat') return heatChip(c.v);
      if (c.k === 'join') return h('span.chip.cp-chip-hot', TX(D().CHARS[c.id].name));
      return modChip(c.mod);
    });
  }

  // ================================================================== node card: FIGHT / HEIST / BOSS (§9.2)
  function nodeCard(id) {
    var x = C().nodeAt(id), n = x.node, ch = x.chapter;
    var replay = !!CS.cleared[id];
    var cfg = C().buildMatchCfg(CS, id, { replay: replay });
    var s = ui().sheet({ cls: 'cp-card-layer' + (n.type === 'boss' ? '.boss' : ''), panel: isDesktop(), testid: 'camp-node-card' });
    s.body.classList.add('cp-card');
    var body = s.body;
    if (n.type === 'boss') {
      var lead = cfg.setup.p2.filter(function (e) { return e.leader; })[0];
      var bf = figure(lead.skin, 'cp-card-boss', { mirror: true });
      if (lead.rim === 'shade') bf.classList.add('shade');
      s.el.appendChild(bf);
      body.classList.add('has-boss');
      var pin = function () { var r = body.getBoundingClientRect(); bf.style.top = Math.max(-40, r.top - bf.offsetHeight + 96) + 'px'; };
      requestAnimationFrame(function () { pin(); setTimeout(pin, 400); });
    }
    var tw = n.twist && D().TWISTS[n.twist];
    var twTxt = tw ? (n.type === 'boss' && n.boss ? TX(n.boss.power) : TX(tw.chip)) : '';
    body.appendChild(h('div.cp-card-top', tw ? h('span.chip.cp-twist', TX(tw.chip)) : null, n.twist === n.type ? null : h('span.cp-type', T('camp.type.' + n.type))));
    if (n.type === 'boss' && n.boss) {
      body.appendChild(h('h2.cp-boss-name.stroke', TX(n.boss.name)));
      body.appendChild(h('div.cp-boss-tag', TX(n.boss.tag)));
      body.appendChild(h('p.cp-beat.cp-power', twTxt));
    } else {
      body.appendChild(h('h2.title.stroke.cp-card-title', TX(n.title)));
      body.appendChild(h('p.cp-beat', TX(n.beat)));
    }
    // enemy strip: the leader first and bigger; tap a head for its card
    var strip = h('div.cp-strip');
    var foes = cfg.setup.p2.slice().sort(function (a, b) { return (b.leader ? 1 : 0) - (a.leader ? 1 : 0); });
    var tw0 = twinsOf(cfg);
    foes.forEach(function (e, i) {
      var hd = h('button.cp-foe' + (e.leader ? '.lead' : '') + (e.hunter ? '.hunter' : '') + (e.rim === 'shade' ? '.shade' : '') + (tw0[e.id] ? '.rival' : ''), { type: 'button', 'aria-label': TX(e.name) },
        bust(e.skin, 'cp-foe-bust', true));
      if (e.leader) hd.appendChild(h('span.cp-badge', ui().icon(e.courier ? 'bag' : 'crown')));
      if (e.hunter) hd.appendChild(h('span.cp-badge.skull', ui().icon('skull')));
      hd.style.animationDelay = (i * 40) + 'ms';
      hd.addEventListener('click', function () { sound('tap'); foeCard(id, e); });
      strip.appendChild(hd);
    });
    body.appendChild(strip);
    var hc = C().hunterCount(CS, id);
    var chips = h('div.cp-chips');
    if (hc) chips.appendChild(h('span.chip.cp-chip-hunt', ui().icon('skull'), T('camp.hunterChip', { n: hc })));
    C().pendingFor(CS, id).forEach(function (p) { chips.appendChild(modChip(p.mod)); });
    if (chips.children.length) body.appendChild(chips);
    // rewards
    var gold = C().nodeGold(CS, id, replay);
    var rew = h('div.cp-rewards', h('div.cp-rw', coin('big'), h('b.stroke-sm', '+' + gold)));
    if (n.type === 'heist') rew.appendChild(h('div.cp-rw.heat', heatChip(D().ECON.heat.heistWin)));
    var joiner = n.join && !CS.roster[n.join] ? n.join : null;
    if (joiner) rew.appendChild(h('div.cp-rw.join', bust(D().CHARS[joiner].art, 'cp-rw-bust'), h('span', T('camp.joinsOnWin'))));
    var md = replay ? (CS.cleared[id].medals || 0) : 0, mrow = h('div.cp-rw.medals');
    for (var m = 0; m < 3; m++) mrow.appendChild(h('i' + (m < md ? '.on' : '')));
    rew.appendChild(mrow);
    body.appendChild(rew);
    var label = replay ? [T('camp.replay', { g: gold }), coin()] : T('camp.fight');
    body.appendChild(ui().btn('orange', label, function () { s.close(); launch(id); }, { class: 'big wide cp-go', 'data-testid': 'camp-fight' }));
    void ch;
  }
  function foeCard(id, e) {
    if (!BC.hud || !BC.hud.openCharCard) return;
    var d = C().describePiece(CS, id, { side: 'p2', id: e.id, leader: e.leader, hunter: e.hunter, skills: e.skills, lvl: e.lvl }) || {};
    var C0 = BC.data.CLASSES[e.cls] || BC.data.CLASSES.P;
    var maxHp = C0.hp + (e.hpBonus || 0);
    BC.hud.openCharCard({
      ch: { name: TX(e.name), title: d.title ? TX(d.title) : T('cls.' + e.cls), trait: null, bio: d.bio ? TX(d.bio) : '', dates: null, art: cut(e.skin),
        mirror: !e.mirror, shade: e.rim === 'shade' },
      piece: { cls: e.cls, hp: e.hp != null ? e.hp : maxHp, maxHp: maxHp, stars: e.stars || 0, armour: false, army: armyOfArt(String(e.skin).replace('cut/', '')), side: 'p2' },
      team: 'tk', extra: d.extra || { level: e.lvl }
    });
  }

  // ================================================================== launch a fight on the real match screen (§10.10)
  function launch(id) {
    var x = C().nodeAt(id), n = x.node;
    var replay = !!CS.cleared[id];
    CS = C().startFight(CS, id, { replay: replay }); save();
    var cfg = C().buildMatchCfg(CS, id, { replay: replay });
    var match;
    try { match = BC.engine.newMatch(cfg); }
    catch (err) { console.error(err); CS.active = null; save(); A().toast(TX(n.title)); return; }
    var flags = {}, names = {};
    cfg.setup.p1.concat(cfg.setup.p2).forEach(function (e) {
      names[e.id] = e.name;
      if (e.hunter || e.courier || e.mirror) flags[e.id] = { hunter: !!e.hunter, courier: !!e.courier, mirror: !!e.mirror };
    });
    function tag(st) {
      if (!st || !st.board) return;
      st.board.forEach(function (p) { var f = p && flags[p.id]; if (f) { if (f.hunter) p.hunter = true; if (f.courier) p.courier = true; if (f.mirror) p.mirror = true; } });
    }
    tag(match);
    var twins = twinsOf(cfg);
    var lead = cfg.setup.p2.filter(function (e) { return e.leader; })[0] || cfg.setup.p2[0];
    var cap = cfg.skirmish.cap;
    var objective = n.type === 'heist' ? { kind: 'courier', name: lead.name, n: cap }
      : n.ally ? { kind: 'escort', name: n.ally.name, n: cap } : { kind: 'leader', name: lead.name, n: cap };
    var tw = n.twist && D().TWISTS[n.twist], twist = null;
    if (tw) {
      var vars = { n: cap, ally: n.ally ? n.ally.name : '', power: n.boss ? n.boss.power : '' };
      twist = { chip: n.boss ? n.boss.name : tw.chip, rule: formRule(tw.rule, vars) };
    }
    var coach = n.coach ? D().COACH : null;
    var M = BC.match, said = {};
    function coachSay(i, text) {
      if (said[i]) return; said[i] = true;
      coachBubble(text);
    }
    M.script = {
      campaign: { node: id, replay: replay },
      ownsFinish: true,
      teamBySide: true,
      objective: objective,
      koTarget: { have: 0, need: Math.ceil(match.start.p2 / 2) },
      twist: twist,
      coach: coach ? { forceFaces: coach.forceFaces.slice(), lines: coach.lines } : null,
      names: names,
      twins: twins,
      describe: function (piece) { try { return C().describePiece(CS, id, piece); } catch (e) { return null; } },
      onTurn: function () {
        var st = M.state; tag(st);
        if (!st || st.over) return;
        if (st.pending && st.pending.kind === 'niten' && st.pending.side === 'p1') { coachBubble(T('camp.nitenAgain'), 'niten' + st.ply); return; }
        if (coach && (M.meta.humanAttacks || 0) === 0) setTimeout(function () { coachSay(0, TX(coach.lines[0])); }, twist ? 2300 * (k() || 0.01) : 300);
      },
      onResolved: function (action) {
        tag(M.state);
        if (coach && action.type === 'attack' && M.isHuman && M.state && !M.state.over) {
          var na = M.meta.humanAttacks || 0;
          if (na >= 1 && na <= 2 && action.scripted) coachSay(na, TX(coach.lines[na]));
        }
      },
      onFinish: function (res) {
        var over = res.state && res.state.over, K0 = k();
        if (n.type === 'heist' && over && over.reason === 'cap' && over.winner !== 'p1' && K0 && !res.escapedShown) {
          res.escapedShown = true;
          var bw = document.querySelector('.match .m-board'), cp = res.state.board.filter(function (p) { return p && p.side === 'p2' && (p.courier || p.leader); })[0];
          var uel = cp && M.view && M.view.board && M.view.board.unitEl(cp.id);
          if (uel && uel.animate && !reduced()) uel.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0, translate: '0 -40px' }], { duration: 1100 * K0, fill: 'forwards' });
          if (bw && BC.fx && BC.fx.stamp) BC.fx.stamp(bw, T('camp.escaped'), 'escaped', 1300);
          sound('whoosh');
          var self = this;
          setTimeout(function () { self.onFinish(res); }, 1350 * K0);
          return;
        }
        var before = CS;
        var r = C().fightResult(CS, id, res.state, res.stats && res.stats.kos);
        CS = C().applyFightResult(CS, id, r); save();
        if (M.script && M.script.campaign && M.script.campaign.node === id) M.script = null;
        A().go('campaign', { result: { node: id, r: r, before: before } }, { replace: true });
        M.state = null;
      }
    };
    M.begin(match, { opponent: n.ai || 'veteran', humanSide: 'p1', campaign: true });
    lastCur = id;
    A().go('match');
  }
  /** enemies drawn with the same render as one of your troops get the darker "rival" grade, so a mirrored twin is never
      your own art (QA r1: Denkichi vs Collector Jirō looked like one figure facing itself) */
  function twinsOf(cfg) {
    var mine = {}, out = {};
    cfg.setup.p1.forEach(function (e) { mine[e.skin] = true; });
    cfg.setup.p2.forEach(function (e) { if (mine[e.skin] && e.rim !== 'shade') out[e.id] = true; });
    return out;
  }
  function formRule(tpl, vars) {
    var out = {};
    ['en', 'ru'].forEach(function (l) {
      out[l] = String(tpl[l] || tpl.en).replace(/\{(\w+)\}/g, function (m, key) {
        var v = vars[key]; if (v == null) return m;
        return typeof v === 'object' ? (v[l] || v.en) : String(v);
      });
    });
    return out;
  }
  /** a coach bubble from Musashi on the match screen (1-1 lines, the Two Heavens prompt) */
  function coachBubble(text, key) {
    var host = document.querySelector('.match');
    if (!host) return;
    if (key && host.querySelector('.cp-coach[data-key="' + key + '"]')) return;
    Array.prototype.forEach.call(host.querySelectorAll('.cp-coach'), function (x) { x.remove(); });
    var b = h('div.cp-coach', { 'data-key': key || '', role: 'status' }, figure('jp-ronin-kenshin', 'cp-coach-head'), h('div.cp-coach-txt.stroke-sm', text));
    host.appendChild(b);
    var gone = function () { b.classList.add('out'); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 300); };
    b.addEventListener('pointerdown', gone);
    setTimeout(gone, 4200);
  }

  // ================================================================== fight result overlay (J8, §6.6)
  function full(cls, testid) {
    var el = h('div.cp-full' + (cls ? '.' + cls : ''), { role: 'dialog', 'aria-modal': 'true', 'data-testid': testid || null });
    V.el.appendChild(el);                       // outside .camp: a re-render of the road never removes an open layer
    requestAnimationFrame(function () { el.classList.add('in'); });
    return el;
  }
  function closeFull(el) {
    el.classList.add('out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
  }
  function showResult(res) {
    var r = res.r, id = res.node, n = C().nodeAt(id).node;
    var el = full('cp-result' + (r.won ? '.won' : '.lost'), 'camp-result');
    el.appendChild(h('div.rays'));
    var fromGold = res.before ? res.before.gold : CS.gold;
    var box = h('div.cp-res-in');
    el.appendChild(box);
    box.appendChild(h('div.cp-res-node', TX(n.title)));
    box.appendChild(h('h1.cp-res-title.stroke-lg', T(r.won ? 'camp.victory' : 'camp.defeat')));
    sound(r.won ? 'victory' : 'defeat');
    var hero = figure('jp-ronin-kenshin', 'cp-res-hero' + (r.won ? '.hop' : '.sad'));
    box.appendChild(hero);
    var seq = [];
    if (r.won) {
      var medals = h('div.cp-res-medals');
      for (var m = 0; m < 3; m++) medals.appendChild(h('i' + (m < r.medals ? '.on' : '') + (m >= r.medals - r.newMedals && m < r.medals ? '.new' : ''), ui().icon('star')));
      box.appendChild(medals);
      seq.push(function () {
        Array.prototype.forEach.call(medals.children, function (md, i) {
          setTimeout(function () { md.classList.add('pop'); if (md.classList.contains('on')) sound('star'); }, i * 180 * (k() || 0.01));
        });
      });
    } else {
      var why = defeatWhy(r, n);
      if (why) box.appendChild(h('div.cp-res-why.stroke-sm', why));
      box.appendChild(h('p.cp-res-line', T('camp.nothingLost')));
    }
    // gold lines
    var lines = h('div.cp-res-gold');
    var total = r.gold.node + r.gold.medals + r.gold.bounty;
    if (r.gold.node) lines.appendChild(goldLine(T('camp.lineWin'), r.gold.node));
    if (r.gold.medals) lines.appendChild(goldLine(T('camp.lineMedals'), r.gold.medals));
    if (r.gold.bounty) lines.appendChild(goldLine(T('camp.lineBounty'), r.gold.bounty));
    if (total) box.appendChild(lines);
    // Wanted: only the change that really happened (already 0 and −1 → no chip)
    var heatApplied = res.before ? CS.heat - res.before.heat : r.heatDelta;
    if (r.won && heatApplied) box.appendChild(h('div.cp-chips.cp-res-heat', heatChip(heatApplied)));
    // K.O. strip: the troops who scored, with rank-ups
    var scorers = Object.keys(r.kos).filter(function (cid) { return r.kos[cid] > 0; });
    if (scorers.length) {
      var ko = h('div.cp-res-ko');
      scorers.forEach(function (cid) {
        var up = r.rankUps.filter(function (u) { return u.id === cid; })[0];
        ko.appendChild(h('div.cp-ko', bust(D().CHARS[cid].art, 'cp-ko-bust', D().CHARS[cid].mirror), h('b.stroke-sm', T('camp.koLine', { n: r.kos[cid] })),
          up ? h('span.chip.rankup', T('rank.' + up.rank)) : null));
      });
      box.appendChild(ko);
    }
    var foot = h('div.cp-res-foot');
    box.appendChild(foot);
    var done = false;
    function finish() {
      if (done) return; done = true;
      refreshPills(fromGold);
      if (r.won) {
        foot.appendChild(ui().btn('orange', T('camp.continue'), function () { after(); }, { class: 'big', 'data-testid': 'camp-continue' }));
      } else {
        foot.appendChild(ui().btn('orange', T('camp.tryAgain'), function () { closeFull(el); launch(id); }, { class: 'big', 'data-testid': 'camp-retry' }));
        foot.appendChild(ui().btn('purple', T('camp.road'), function () { closeFull(el); renderShell(); }, { class: 'wide', 'data-testid': 'camp-road-btn' }));
      }
    }
    function after() {
      closeFull(el);
      var chain = Promise.resolve();
      r.joined.forEach(function (cid) { chain = chain.then(function () { return joinReveal(cid); }); });
      chain.then(function () {
        if (r.chapterCleared) return chapterOutro(C().nodeAt(id).chapter.n);
        renderShell();
      });
    }
    seq.forEach(function (fn) { fn(); });
    var K = k();
    V.timers.push(setTimeout(function () { if (total) countLines(lines); }, (r.won ? 700 : 300) * (K || 0.01)));
    V.timers.push(setTimeout(finish, (r.won ? 1500 : 700) * (K || 0.01)));
    el.addEventListener('pointerdown', function () { if (!done) { Array.prototype.forEach.call(el.querySelectorAll('.cp-res-medals i'), function (x) { x.classList.add('pop'); }); finish(); } });
  }
  /** one line on why a fight was lost, so a casual player learns from it */
  function defeatWhy(r, n) {
    var lead = (n.enemy || []).filter(function (e) { return e.leader; })[0];
    if (r.reason === 'surrender') return T('camp.whyLeft');
    if (r.reason === 'cap') return n.type === 'heist' && lead && lead.name ? T('camp.whyEscaped', { name: TX(lead.name) }) : T('camp.whyTime');
    if (r.reason === 'rout') return T('camp.whyRout');
    if (r.reason === 'leader') return r.fallen ? T('camp.whyFell', { name: TX(r.fallen) }) : T('camp.whyRout');
    return null;
  }
  function goldLine(label, n) { var b = h('b.stroke-sm', '+0'); b.dataset.to = n; return h('div.cp-gl', h('span', label), h('span.cp-gl-v', b, coin())); }
  function countLines(lines) {
    Array.prototype.forEach.call(lines.querySelectorAll('b[data-to]'), function (b, i) {
      setTimeout(function () { countTo(b, 0, +b.dataset.to, 450); b.textContent = '+' + b.textContent; sound('crown'); }, i * 220 * (k() || 0.01));
      var to = +b.dataset.to;
      setTimeout(function () { b.textContent = '+' + to; }, i * 220 * (k() || 0.01) + 520);
    });
  }

  // ================================================================== join reveal (§9.5)
  function joinReveal(cid) {
    return new Promise(function (resolve) {
      var c = D().CHARS[cid];
      var el = full('cp-join', 'camp-join');
      el.appendChild(h('div.cp-burst'));
      var fig = figure(c.art, 'cp-join-fig', { mirror: c.mirror });
      el.appendChild(h('div.cp-join-in',
        fig,
        c.legendary ? h('span.chip.cp-legend', T('camp.legendary')) : null,
        h('div.cp-join-name.stroke-lg', TX(c.name)),
        h('div.cp-join-tag', TX(c.tag) + ' · ' + GLYPH[c.cls] + ' ' + T('cls.' + c.cls)),
        h('div.cp-join-stamp.stroke', T('camp.joinedSquad')),
        h('p.cp-join-bio', TX(c.bio)),
        h('div.cp-join-tap', T('camp.tapContinue'))));
      sound('star');
      if (!C().inSquad(CS, cid) && cid !== 'musashi') benchToast(900);
      var ready = false;
      V.timers.push(setTimeout(function () { ready = true; }, 700 * (k() || 0.01)));
      el.addEventListener('click', function () { if (!ready) return; sound('tap'); closeFull(el); resolve(); });
    });
  }

  var benchAt = 0;
  function benchToast(ms) {
    var now = Date.now();
    if (now - benchAt < 6000) return;
    benchAt = now;
    setTimeout(function () { A().toast(T('camp.onBench')); }, ms);
  }

  // ================================================================== chapter intro / outro (§9.6)
  function chapterIntro(n, unlocked, done) {
    var ch = C().chapter(n), bossE = ch.nodes[ch.nodes.length - 1].enemy[0];
    var el = full('cp-intro.ch' + n, 'camp-intro');
    el.appendChild(h('div.cp-intro-in',
      h('div.cp-intro-boss', h('img', { src: cut(bossE.art), alt: '' })),
      unlocked ? h('div.cp-unlocked.stroke', T('camp.chapterUnlocked', { n: n })) : null,
      h('span.chip.cp-year', TX(ch.year)),
      h('div.cp-place.stroke-lg', TX(ch.place)),
      h('p.cp-intro-line', TX(ch.intro)),
      n > 1 ? h('div.cp-newland', T('camp.newLand')) : null,
      ui().btn('orange', T(unlocked ? 'camp.go' : 'camp.start'), function () {
        CS = C().enterChapter(CS, n); save(); lastCur = null;
        V.relang = null; V0intro = true;
        closeFull(el); renderShell();
        if (done) done();
      }, { class: 'big', 'data-testid': unlocked ? 'camp-go' : 'camp-start' })));
    V.relang = [function () { if (el.parentNode) { el.remove(); chapterIntro(n, unlocked, done); } }];
  }
  function chapterOutro(n) {
    return new Promise(function (resolve) {
      var ch = C().chapter(n), bossE = ch.nodes[ch.nodes.length - 1].enemy[0];
      var el = full('cp-outro.ch' + n, 'camp-outro');
      var last = n >= D().CHAPTERS.length;
      var inner = h('div.cp-intro-in',
        h('div.cp-outro-boss', h('img', { src: cut(bossE.art), alt: '' })),
        h('p.cp-intro-line', TX(ch.outro)));
      el.appendChild(inner);
      var step2 = function () {
        inner.innerHTML = '';
        if (last) {
          inner.appendChild(h('div.cp-elephant', figure('in-elephant', 'cp-end-fig')));
          inner.appendChild(h('p.cp-intro-line.big', T('camp.ending')));
          inner.appendChild(h('div.cp-place.stroke-lg', T('camp.complete')));
          inner.appendChild(ui().btn('orange', T('camp.continue'), function () { closeFull(el); renderShell(); resolve(); }, { class: 'big', 'data-testid': 'camp-go' }));
        } else {
          closeFull(el);
          sound('victory');
          chapterIntro(n + 1, true, resolve);
        }
      };
      inner.appendChild(ui().btn('orange', T('camp.continue'), step2, { class: 'big', 'data-testid': 'camp-next' }));
    });
  }

  // ================================================================== choice (§7): A sure, B a roll on the scale
  function choiceCard(id) {
    var x = C().nodeAt(id), n = x.node;
    var o = C().choiceOdds(CS, id);
    var s = ui().sheet({ cls: 'cp-choice-layer', panel: isDesktop(), testid: 'camp-choice' });
    s.body.classList.add('cp-card', 'cp-choice');
    s.body.appendChild(h('div.cp-card-top', h('span.cp-type', T('camp.type.choice'))));
    s.body.appendChild(h('h2.title.stroke.cp-card-title', TX(n.title)));
    s.body.appendChild(h('p.cp-beat', TX(n.beat)));
    var need = n.a.cost && CS.gold < n.a.cost;
    var a = h('button.cp-opt.opt-a', { type: 'button', 'data-testid': 'camp-choice-a', disabled: need ? true : null },
      h('span.cp-opt-k', '✓'), h('span.cp-opt-main', h('span.cp-opt-label.stroke-sm', TX(n.a.label)), h('span.cp-opt-sub', need ? [T('camp.needGold', { n: n.a.cost }), coin()] : T('camp.sure'))),
      h('span.cp-opt-chips', effectChips(n.a.fx)));
    var by = o.by ? D().CHARS[o.by] : null;
    var b = h('button.cp-opt.opt-b', { type: 'button', 'data-testid': 'camp-choice-b' },
      h('span.cp-opt-k', svgIcon('choice')),
      h('span.cp-opt-main', h('span.cp-opt-label.stroke-sm', TX(n.b.label)),
        h('span.cp-opt-sub', h('span.chip.cp-talent', (by ? TX(by.name).split(' ').slice(-1)[0] + ' · ' : '') + TX(D().TALENTS[o.talent])), T('camp.needPct', { n: o.need, p: Math.round(o.p * 100) })),
        h('span.cp-opt-out.ok', h('b', '✓'), effectChips(n.b.ok)),
        h('span.cp-opt-out.bad', h('b', '✗'), effectChips(n.b.fail))),
      by ? h('span.cp-opt-by', bust(by.art, 'cp-by-bust', by.mirror), h('small', T('camp.lv', { n: o.bonus }))) : null);
    var opts = h('div.cp-opts', a, b);
    s.body.appendChild(opts);
    var stage = h('div.cp-roll');
    s.body.appendChild(stage);
    var locked = false;
    a.addEventListener('click', function () {
      if (locked || need) return; locked = true; sound('tap');
      var r = C().choose(CS, id, 'a'); var g0 = CS.gold; CS = r.state; save();
      opts.classList.add('chosen-a');
      stage.appendChild(h('div.cp-outcome', h('p', n.aText ? TX(n.aText) : TX(n.a.label)), h('div.cp-chips', effectChips(r.effects))));
      refreshPills(g0);
      setTimeout(function () { s.close(); renderShell(); }, 1400 * (k() || 0.05));
    });
    b.addEventListener('click', function () {
      if (locked) return; locked = true; sound('tap');
      var r = C().choose(CS, id, 'b'); var g0 = CS.gold; CS = r.state; save();     // written before the animation: reload cannot re-roll
      opts.classList.add('chosen-b');
      var army = by ? armyOfArt(by.art) : 'tokugawa';
      var p = BC.fx && BC.fx.scaleRoll ? BC.fx.scaleRoll(stage, { need: r.roll.need, face: r.roll.face, army: army }) : Promise.resolve({ ok: r.roll.ok });
      p.then(function () {
        stage.appendChild(h('div.cp-outcome' + (r.roll.ok ? '.ok' : '.bad'), h('p', TX(r.roll.ok ? n.b.okText : n.b.failText)), h('div.cp-chips', effectChips(r.effects))));
        refreshPills(g0);
        var gone = false, close = function () { if (gone) return; gone = true; s.close(); renderShell(); };
        setTimeout(function () { s.body.addEventListener('pointerdown', close); }, 200);
        setTimeout(close, 2600 * (k() || 0.05));
      });
    });
  }

  // ================================================================== recruit (§9.4)
  function recruitScreen(id) {
    var n = C().nodeAt(id).node;
    var el = full('cp-recruit', 'camp-recruit');
    el.appendChild(ui().iconBtn('close', T('btn.close'), function () { closeFull(el); }, { class: 'cp-full-x' }));
    var box = h('div.cp-rec-in', h('div.cp-type', T('camp.type.recruit')), h('h2.title.stroke', TX(n.title)), h('p.cp-beat', TX(n.beat)));
    var row = h('div.cp-rec-row');
    var picked = false;
    n.pick.forEach(function (cid, i) {
      var c = D().CHARS[cid];
      var card = h('button.cp-cand', { type: 'button', 'data-testid': 'camp-recruit-' + cid },
        figure(c.art, 'cp-cand-fig', { mirror: i === 1 ? !c.mirror : !!c.mirror, delay: i * 0.7 }),
        h('div.cp-cand-name.stroke', TX(c.name)),
        h('div.cp-cand-cls', GLYPH[c.cls] + ' ' + T('cls.' + c.cls) + ' · ' + TX(c.tag)),
        h('div.cp-cand-chips', h('span.chip.cp-talent', TX(D().TALENTS[c.talent])), h('span.chip.cp-skill', TX(D().SKILL_TEXT[c.skill]).split(':')[0])),
        h('div.cp-cand-skill', capFirst(TX(D().SKILL_TEXT[c.skill]).split(':').slice(1).join(':').trim())));
      card.addEventListener('click', function () {
        if (picked) return; picked = true;
        sound('select', { army: armyOfArt(c.art) });
        CS = C().recruit(CS, id, cid); save();
        el.classList.add('picked');
        card.classList.add('chosen');
        var other = row.querySelector('.cp-cand:not(.chosen)');
        var otherId = n.pick.filter(function (p) { return p !== cid; })[0];
        if (other) other.appendChild(h('div.cp-later', T('camp.joinsAfterBoss', { name: TX(D().CHARS[otherId].name) })));
        card.appendChild(h('div.cp-joined.stroke-lg', T('camp.joined')));
        var foot = h('div.cp-rec-foot');
        box.appendChild(foot);
        var cont = function () { closeFull(el); renderShell(); };
        if (!C().inSquad(CS, cid)) {
          // squad full: offer to swap the weakest member out right here (never a silent trip to the bench)
          var weakest = CS.squad.slice().sort(function (a, b) {
            return (CS.roster[a].lvl - CS.roster[b].lvl) || ((CS.roster[a].kos || 0) - (CS.roster[b].kos || 0)) ||
              (BC.data.CLASSES[D().CHARS[a].cls].hp - BC.data.CLASSES[D().CHARS[b].cls].hp);
          })[0];
          if (weakest) {
            foot.appendChild(h('div.cp-swap-q', T('camp.swapAsk', { out: TX(D().CHARS[weakest].name), in: TX(c.name) })));
            foot.appendChild(ui().btn('orange', T('camp.swapYes'), function () {
              CS = C().setSquad(CS, CS.squad.map(function (x) { return x === weakest ? cid : x; })); save(); cont();
            }, { class: 'big', 'data-testid': 'camp-swap' }));
            foot.appendChild(ui().btn('purple', T('camp.swapKeep'), cont, { class: 'wide', 'data-testid': 'camp-continue' }));
            return;
          }
        }
        foot.appendChild(ui().btn('orange', T('camp.continue'), cont, { class: 'big', 'data-testid': 'camp-continue' }));
      });
      row.appendChild(card);
    });
    box.insertBefore(row, null);
    el.appendChild(box);
  }

  // ================================================================== camp (§9.8)
  function campScreen(id) {
    var n = C().nodeAt(id).node;
    var el = full('cp-campfire', 'camp-camp');
    el.appendChild(ui().iconBtn('close', T('btn.close'), function () { closeFull(el); }, { class: 'cp-full-x' }));
    var fire = h('div.cp-fire', h('div.cp-fire-glow'), svgIcon('camp', 'cp-fire-ic'));
    for (var i = 0; i < 12; i++) fire.appendChild(h('i.cp-spark', { style: { left: (38 + (i * 23) % 26) + '%', animationDelay: (i * 0.23) + 's', animationDuration: (1.6 + (i % 4) * 0.3) + 's' } }));
    var mates = [];
    CS.squad.forEach(function (cid) { if (mates.length < 2 && !mates.some(function (m) { return D().CHARS[m].art === D().CHARS[cid].art; })) mates.push(cid); });
    var scene = h('div.cp-fire-scene',
      mates[0] ? figure(D().CHARS[mates[0]].art, 'cp-mate.m1', { mirror: !D().CHARS[mates[0]].mirror }) : null,
      figure('jp-ronin-kenshin', 'cp-mate.hero'),
      fire,
      mates[1] ? figure(D().CHARS[mates[1]].art, 'cp-mate.m2', { mirror: !!D().CHARS[mates[1]].mirror }) : null);
    var from = CS.heat, to = Math.max(0, Math.min(5, from + (n.heat != null ? n.heat : -1)));
    var pillB = wantedPill(from, true), pill = pillB.querySelector('.cp-wpips');
    el.appendChild(h('div.cp-camp-in', h('div.cp-type', T('camp.type.camp')), h('h2.title.stroke', TX(n.title)), scene, h('p.cp-beat', TX(n.beat)), pillB,
      h('div.cp-camp-btns',
        ui().btn('orange', T('camp.squad'), function () { done('squad'); }, { class: 'big', 'data-testid': 'camp-camp-squad' }),
        ui().btn('purple', T('camp.continue'), function () { done('road'); }, { class: 'wide', 'data-testid': 'camp-continue' }))));
    V.timers.push(setTimeout(function () {
      Array.prototype.forEach.call(pill.children, function (st, i) {
        if (i < from && i >= to) setTimeout(function () { st.classList.remove('on'); st.classList.add('off', 'drop'); sound('tick'); }, (from - 1 - i) * 220);
      });
    }, 700 * (k() || 0.01)));
    function done(tab) {
      CS = C().camp(CS, id); save();
      closeFull(el); V.tab = tab; renderShell();
    }
  }

  // ================================================================== squad (§9.7)
  var swapFrom = null;
  function renderSquad() {
    var wrap = h('div.cp-squad', { 'data-testid': 'camp-squad' });
    V.scroll.appendChild(wrap);
    var cap = C().squadCap(CS);
    wrap.appendChild(h('div.cp-sq-head', h('h2.title.stroke', T('camp.squadCount', { a: CS.squad.length, b: cap })),
      h('span.chip', T('camp.capNote', { c: CS.unlocked, n: cap }))));
    var line = h('div.cp-sq-line' + (swapFrom ? '.swapping' : ''));
    ['musashi'].concat(CS.squad).forEach(function (cid, i) {
      line.appendChild(member(cid, i, true));
    });
    wrap.appendChild(line);
    if (swapFrom) wrap.appendChild(h('div.cp-swap-hint.stroke-sm', T('camp.swapPick')));
    var benchIds = C().bench(CS);
    var waiting = [];
    Object.keys(CS.waiting).forEach(function (chn) { CS.waiting[chn].forEach(function (cid) { if (!CS.roster[cid]) waiting.push(cid); }); });
    if (benchIds.length || waiting.length) {
      wrap.appendChild(h('div.cp-sq-sub', T('camp.bench')));
      var grid = h('div.cp-bench');
      benchIds.forEach(function (cid, i) { grid.appendChild(member(cid, i, false)); });
      waiting.forEach(function (cid) {
        var c = D().CHARS[cid];
        grid.appendChild(h('div.cp-tile.waiting', figure(c.art, 'cp-tile-fig', { mirror: c.mirror }), h('div.cp-tile-name', TX(c.name)), h('div.cp-tile-sub', T('camp.afterBoss'))));
      });
      wrap.appendChild(grid);
    }
  }
  function member(cid, i, inLine) {
    var c = D().CHARS[cid], r = CS.roster[cid];
    var up = C().upgradeCost(CS, cid);
    var el = h('button.' + (inLine ? 'cp-mem' : 'cp-tile'), { type: 'button', 'data-testid': 'camp-member', 'data-char': cid },
      figure(c.art, inLine ? 'cp-mem-fig' : 'cp-tile-fig', { mirror: c.mirror, delay: i * 0.5 }),
      h('span.cp-lvl.stroke-sm' + (up.ok ? '.up' : ''), String(r.lvl)),
      inLine ? h('span.cp-mem-name', TX(c.name).split(' ').slice(-1)[0]) : h('div.cp-tile-name', TX(c.name)),
      inLine ? null : h('div.cp-tile-sub', GLYPH[c.cls] + ' ' + T('cls.' + c.cls)));
    if (inLine) el.style.animationDelay = (i * 50) + 'ms';
    el.addEventListener('click', function () {
      sound('select', { army: armyOfArt(c.art) });
      if (swapFrom && inLine && cid !== 'musashi') {
        var list = CS.squad.map(function (x) { return x === cid ? swapFrom : x; });
        CS = C().setSquad(CS, list); save(); swapFrom = null; renderShell(); return;
      }
      swapFrom = null;
      charSheet(cid);
    });
    return el;
  }
  function charSheet(cid) {
    var c = D().CHARS[cid], r = CS.roster[cid];
    var C0 = BC.data.CLASSES[c.cls] || BC.data.CLASSES.P;
    var maxHp = C0.hp + (r.lvl >= 4 ? 1 : 0);
    var info = { ch: { name: TX(c.name), title: TX(c.tag), trait: TX(D().TALENTS[c.talent]), bio: TX(c.bio), dates: null, art: cut(c.art), mirror: !!c.mirror },
      piece: { cls: c.cls, hp: maxHp, maxHp: maxHp, stars: 0, armour: c.cls === 'K' ? true : false, army: armyOfArt(c.art), side: 'p1' }, team: 'mr' };
    var s = ui().sheet({ cls: 'cc-layer.cp-char-layer', panel: isDesktop(), testid: 'char-card-layer' });
    s.body.classList.add('cc-sheet', 'cp-char');
    var card = BC.hud && BC.hud.charCardContent ? BC.hud.charCardContent(info) : h('div.cc');
    s.body.appendChild(card);
    var block = h('div.cp-cblock');
    function renderBlock() {
      block.innerHTML = '';
      r = CS.roster[cid];
      var pips = h('div.cp-pips');
      for (var l = 1; l <= 5; l++) pips.appendChild(h('i' + (l <= r.lvl ? '.on' : '')));
      block.appendChild(h('div.cp-cb-lvl', h('b.stroke-sm', T('camp.level', { n: r.lvl })), pips));
      var unlocked = r.lvl >= (c.skillFrom || 3);
      block.appendChild(h('div.cp-cb-skill' + (unlocked ? '' : '.locked'), h('span', TX(D().SKILL_TEXT[c.skill])), unlocked ? null : h('small', T('camp.skillLocked'))));
      block.appendChild(h('div.cp-cb-career', T('camp.career', { f: r.fights, w: r.wins, k: r.kos }) + ' · ' + T('rank.' + C().rankOf(r.kos))));
      var up = C().upgradeCost(CS, cid), ub;
      if (up.reason === 'max') ub = ui().btn('dark', T('camp.maxed'), null, { class: 'wide', disabled: true });
      else if (up.reason === 'cap') ub = ui().btn('dark', T('camp.maxNow', { c: up.nextCh, l: up.nextLvl }), null, { class: 'wide cp-cap', disabled: true });
      else if (up.reason === 'gold') ub = ui().btn('dark', [T('camp.needGold', { n: up.cost }), coin()], null, { class: 'wide', disabled: true });
      else ub = ui().btn('orange', [T('camp.upgrade', { n: up.cost }), coin()], function () {
        var g0 = CS.gold;
        CS = C().upgrade(CS, cid); save();
        sound('star');
        var img = card.querySelector('.cc-img');
        if (img && img.animate && !reduced()) img.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-34px) scale(1.06,.95)' }, { transform: 'translateY(0)' }], { duration: 300, easing: 'cubic-bezier(.34,1.56,.64,1)' });
        refreshPills(g0);
        renderBlock();
        var tb = V.root.querySelector('.cp-tabs'); if (tb) tb.parentNode.replaceChild(tabs(), tb);
        refreshSquadOnly();
      }, { class: 'big wide', 'data-testid': 'camp-upgrade' });
      if (up.reason !== 'max' && up.reason !== 'cap') {
        var nx = r.lvl + 1, gives = [T('camp.nextHit')];
        if (nx === 4) gives.push('+1 ❤');
        if (nx === (c.skillFrom || 3)) gives.push(T('camp.nextSkill', { s: TX(D().SKILL_TEXT[c.skill]).split(':')[0] }));
        var fx5 = BC.cards && BC.cards.SKILL_FX && BC.cards.SKILL_FX[c.skill];
        if (nx === 5 && fx5 && fx5.l5) gives.push(T('camp.nextMax'));
        block.appendChild(h('div.cp-next', h('b', T('camp.lv', { n: nx })), gives.map(function (g) { return h('span.chip', g); })));
      }
      block.appendChild(ub);
      if (cid !== 'musashi') {
        var inS = C().inSquad(CS, cid);
        var tg = ui().btn('purple', T(inS ? 'camp.toBench' : 'camp.addSquad'), function () {
          if (inS) { CS = C().setSquad(CS, CS.squad.filter(function (x) { return x !== cid; })); save(); s.close(); refreshSquadOnly(); return; }
          if (CS.squad.length < C().squadCap(CS)) { CS = C().setSquad(CS, CS.squad.concat([cid])); save(); s.close(); refreshSquadOnly(); return; }
          swapFrom = cid; s.close(); refreshSquadOnly(); A().toast(T('camp.swapPick'));
        }, { class: 'wide', 'data-testid': 'camp-squad-toggle' });
        block.appendChild(tg);
      }
    }
    renderBlock();
    s.body.appendChild(block);
  }
  function refreshSquadOnly() { if (V && V.tab === 'squad') { var st = V.scroll.scrollTop; V.scroll.innerHTML = ''; renderSquad(); V.scroll.scrollTop = st; } }

  return { uiCampaign: { mount: mount, unmount: unmount, onLang: onLang, onKey: onKey, hubChip: hubChip,
    debug: { state: function () { return CS; }, setState: function (s) { CS = s; save(); }, reload: function () { CS = null; return ensureState(); },
      launch: function (id) { launch(id); }, open: function (id) { openNode(id); } } } };
});
