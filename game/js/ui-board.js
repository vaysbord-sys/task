/* ui-board.js — board + token render, hints (dots, odds rings, pills), last-move trail, threat view, coordinates.
   Pure view: render(state, ui) draws whatever the engine state and the UI selection say. Tokens are keyed by piece id
   so moves can FLIP-animate (ui-fx) and a full render always reconciles to the engine truth. */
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
  var SVGNS = 'http://www.w3.org/2000/svg';

  /* Token crops (BUILD_SPEC §9: "Crops live in CROPS[path]; tune by eye, one line per render").
     data.js does not carry them, so the view owns the table. {x, y, scale}: object-position and zoom. */
  var CROPS = {
    'units/jp-shogun-ieyasu.webp': { x: 50, y: 20, s: 1.75 }, 'units/jp-king.webp': { x: 50, y: 18, s: 1.7 },
    'units/jp-queen.webp': { x: 52, y: 22, s: 1.75 }, 'units/jp-rider.webp': { x: 48, y: 14, s: 1.85 },
    'units/jp-cavalry-shingen.webp': { x: 46, y: 16, s: 1.7 }, 'units/jp-archer.webp': { x: 50, y: 18, s: 1.75 },
    'units/jp-fortress-general.webp': { x: 50, y: 20, s: 1.6 }, 'units/jp-ashigaru.webp': { x: 46, y: 22, s: 1.75 },
    'units/jp-ronin-kenshin.webp': { x: 50, y: 16, s: 1.8 }, 'units/jp-young-samurai.webp': { x: 52, y: 18, s: 1.7 },
    'units/jp-dark-samurai.webp': { x: 50, y: 20, s: 1.6 }, 'units/in-king.webp': { x: 50, y: 18, s: 1.7 },
    'units/in-queen.webp': { x: 50, y: 15, s: 1.95 }, 'units/in-elephant.webp': { x: 52, y: 12, s: 1.6 },
    'units/in-elephant-rider.webp': { x: 46, y: 16, s: 1.65 }, 'units/in-archer.webp': { x: 50, y: 18, s: 1.75 },
    'units/in-brute.webp': { x: 50, y: 22, s: 1.5 }, 'units/in-warrior.webp': { x: 50, y: 18, s: 1.7 },
    'units/in-mace-warrior.webp': { x: 48, y: 18, s: 1.7 }, 'units/in-spear-maiden.webp': { x: 50, y: 14, s: 1.85 },
    'units/jp-ieyasu-alt.webp': { x: 50, y: 18, s: 1.6 }, 'flat/jp-knight.webp': { x: 56, y: 24, s: 1.9 }
  };
  var CLASS_ART = {
    tokugawa: { P: 'units/jp-ashigaru.webp', N: 'units/jp-rider.webp', B: 'units/jp-archer.webp', R: 'units/jp-fortress-general.webp', Q: 'units/jp-queen.webp', K: 'units/jp-shogun-ieyasu.webp' },
    maurya: { P: 'units/in-warrior.webp', N: 'units/in-elephant.webp', B: 'units/in-archer.webp', R: 'units/in-brute.webp', Q: 'units/in-queen.webp', K: 'units/in-king.webp' }
  };
  var ASSET = 'assets/';

  function D() { return BC.data; }
  function E() { return BC.engine; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function icon(id, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function armyKey(army) { return army === 'maurya' ? 'mr' : 'tk'; }

  /** art path for a piece (relative to assets/) */
  function artFor(p) {
    if (p.skin) return p.skin.replace(/^assets\//, '');
    var ch = p.char && D().CHARACTERS[p.char];
    if (ch && ch.token) return ch.token;
    var a = CLASS_ART[p.army] || CLASS_ART.tokugawa;
    return a[p.cls] || a.P;
  }
  function charOf(p) { return (p.char && D().CHARACTERS[p.char]) || null; }
  function displayName(p) { try { return E().pieceName(p); } catch (e) { var c = charOf(p); return c ? c.name : D().CLASSES[p.cls].name; } }
  function portraitHTML(path, opts) {
    opts = opts || {};
    var c = CROPS[path] || { x: 50, y: 18, s: 1.6 };
    var s = opts.full ? 1 : c.s;
    var mirror = opts.mirror ? ' mirror' : '';
    return '<img class="art' + mirror + '" src="' + ASSET + path + '" alt="' + (opts.alt || '').replace(/"/g, '&quot;') + '" decoding="async" draggable="false" ' +
      'style="object-position:' + c.x + '% ' + c.y + '%;transform-origin:' + c.x + '% ' + c.y + '%;--zoom:' + s + '">';
  }

  /** a token node (board, rails, avatars). opts: {mini:bool, label:bool} */
  function tokenNode(p, opts) {
    opts = opts || {};
    var t = el('div', 'token' + (opts.mini ? ' token-mini' : ''));
    t.dataset.id = p.id; t.dataset.army = p.army; t.dataset.side = p.side; t.dataset.cls = p.cls;
    var ch = charOf(p), path = artFor(p);
    t.innerHTML =
      '<div class="tk-lift"><div class="tk-body">' +
        '<div class="tk-portrait">' + portraitHTML(path, { mirror: ch && ch.mirror, alt: displayName(p) }) + '</div>' +
        '<div class="tk-wash"></div>' +
        '<svg class="tk-rim" viewBox="0 0 100 100" aria-hidden="true"><use href="#rim-' + armyKey(p.army) + '"/></svg>' +
        '<span class="tk-laurel">' + icon('i-laurel') + '</span>' +
        '<span class="tk-badge">' + icon('g-' + p.cls) + '</span>' +
        '<span class="tk-hearts"></span><span class="tk-stars"></span>' +
        '<span class="tk-status"></span><span class="tk-armour">' + icon('i-shield') + '</span>' +
      '</div>' + plateHTML(p, ch, opts) + '</div>';
    if (p.leader && p.cls !== 'K') t.classList.add('leader');
    updateToken(t, p);
    return t;
  }
  var CAMPAIGN_ARMIES = { crew: 1, east: 1, west: 1, matsuo: 1, bandit: 1 };
  /** campaign boards: a skirmish leader wears a crown plate with his name; a named crew card or NPC wears a name plate,
      so Kanbei the Ear never looks like the two pawns beside him */
  function plateHTML(p, ch, opts) {
    if (opts.mini || !CAMPAIGN_ARMIES[p.army]) return '';
    var named = p.leader || p.fieldName || (ch && ch.hook && /\s/.test(ch.name)) || /\bthe\b|"/i.test(p.name || '');   // not rank-and-file 'Ashigaru'
    if (!named) return '';
    var full = displayName(p);
    if (p.leader && full === (D().CLASSES[p.cls] || {}).name) full = 'Leader';          // an unnamed leader is still the one to capture
    var w = full.replace(/^(the|a)\s+/i, '').split(/\s+/);
    var short = full.length <= 13 ? full : / the /i.test(full) ? w[0] : w[w.length - 1].charAt(0).toUpperCase() + w[w.length - 1].slice(1);
    return '<b class="tk-plate' + (p.leader ? ' lead' : '') + '" title="' + full.replace(/"/g, '&quot;') + '">' + (p.leader && p.cls !== 'K' ? icon('i-crown') : '') + '<span>' + short.replace(/</g, '&lt;') + '</span></b>';
  }
  function updateToken(t, p) {
    var key = [p.cls, p.hp, p.maxHp, p.stars, p.armour, p.promoted, p.turncoat, p.side, p.status.stun, p.status.pacified, p.guard, p.lastStand, p.exhausted].join('|');
    if (t._k === key) return;
    t._k = key;
    t.dataset.cls = p.cls; t.dataset.side = p.side;
    var badge = t.querySelector('.tk-badge use');
    if (badge) badge.setAttribute('href', '#g-' + p.cls);
    t.classList.toggle('legend', p.stars >= D().STAR_CAP);
    t.classList.toggle('promoted', !!p.promoted);
    t.classList.toggle('armoured', !!p.armour);
    t.classList.toggle('exhausted', !!(p.status.stun || p.status.pacified || p.exhausted));
    t.classList.toggle('wounded', p.hp < p.maxHp);
    // hearts / stars: pips on arcs (D ≥ 48) and pills (D < 48) — both rendered, CSS picks by [data-small]
    var hh = '', n = p.maxHp, sp = n > 4 ? 17 : 21;
    for (var k = 0; k < n; k++) hh += '<i class="pip heart' + (k < p.hp ? '' : ' lost') + '" style="--a:' + ((k - (n - 1) / 2) * -sp) + 'deg">' + icon('i-heart') + '</i>';
    hh += '<b class="pill hp-pill">' + icon('i-heart') + p.hp + '</b>';
    t.querySelector('.tk-hearts').innerHTML = hh;
    var sh = '';
    for (var j = 0; j < p.stars; j++) sh += '<i class="pip star" style="--a:' + ((j - (p.stars - 1) / 2) * 20) + 'deg">' + icon('i-star') + '</i>';
    if (p.stars) sh += '<b class="pill st-pill">' + icon('i-star') + p.stars + '</b>';
    t.querySelector('.tk-stars').innerHTML = sh;
    var st = '';
    if (p.turncoat) st = icon('i-swap', 'st-turncoat');
    else if (p.status.stun) st = icon('i-lotus', 'st-stun');
    else if (p.status.pacified) st = icon('i-wheel', 'st-pacified');
    else if (p.guard > 0) st = icon('i-shield', 'st-guard');
    else if (p.lastStand) st = icon('i-flag', 'st-last');
    t.querySelector('.tk-status').innerHTML = st;
    t.querySelector('.tk-status').classList.toggle('on', !!st);
    t.setAttribute('aria-hidden', 'true');
  }

  // ------------------------------------------------------------------ board view
  function Board(host, opts) {
    this.host = host; this.opts = opts || {};
    this.N = 0; this.flip = false; this.tokens = {}; this.sqEls = []; this.sqByName = {};
    this.root = el('div', 'board-frame');
    this.root.innerHTML = '<div class="board-cap tl"></div><div class="board-cap tr"></div><div class="board-cap bl"></div><div class="board-cap br"></div>' +
      '<div class="coords coords-files"></div><div class="coords coords-ranks"></div>';
    this.board = el('div', 'board');
    this.board.setAttribute('role', 'grid');
    this.board.setAttribute('tabindex', '0');
    this.board.setAttribute('aria-label', 'Battle board');
    this.grid = el('div', 'squares');
    this.trail = document.createElementNS(SVGNS, 'svg'); this.trail.setAttribute('class', 'trail'); this.trail.setAttribute('aria-hidden', 'true');
    this.layerTokens = el('div', 'tokens');
    this.layerMarks = el('div', 'marks');
    this.layerFx = el('div', 'fx-layer');
    this.drag = el('div', 'drag-layer');
    this.board.appendChild(this.grid); this.board.appendChild(this.trail); this.board.appendChild(this.layerTokens);
    this.board.appendChild(this.layerMarks); this.board.appendChild(this.layerFx); this.board.appendChild(this.drag);
    this.root.appendChild(this.board);
    host.appendChild(this.root);
  }
  Board.prototype.build = function (state, flip) {
    var N = state.size;
    if (this.N === N && this.flip === flip && this.sqEls.length) return;
    this.N = N; this.flip = flip;
    this.root.style.setProperty('--n', N);
    this.root.closest && this.root.closest('.match') && this.root.closest('.match').style.setProperty('--n', N);
    this.grid.innerHTML = ''; this.sqEls = []; this.sqByName = {};
    var forts = D().BOARDS[state.cfg.board].forts || [];
    var terr = (state.cfg.skirmish && state.cfg.skirmish.terrain) || {};
    for (var vr = 0; vr < N; vr++) {
      var row = el('div', 'row'); row.setAttribute('role', 'row');
      for (var vc = 0; vc < N; vc++) {
        var rc = this.toModel(vc, vr), sq = BC.util.crToSq(rc.c, rc.r);
        var s = el('div', 'sq ' + (((rc.c + rc.r) % 2 === 0) ? 'dark' : 'light'));
        s.setAttribute('role', 'gridcell'); s.id = 'sq-' + sq; s.dataset.sq = sq;
        if (forts.indexOf(sq) >= 0) s.classList.add('fort');
        Object.keys(terr).forEach(function (k) { if ((terr[k] || []).indexOf(sq) >= 0) s.classList.add('t-' + k); });
        s.innerHTML = '<i class="sq-fill"></i>' + (forts.indexOf(sq) >= 0 ? '<svg class="fort-glyph" aria-hidden="true"><use href="#i-fort"/></svg>' : '');
        if (vc === 0) s.insertAdjacentHTML('beforeend', '<b class="c-rank">' + (rc.r + 1) + '</b>');
        if (vr === N - 1) s.insertAdjacentHTML('beforeend', '<b class="c-file">' + BC.util.FILES[rc.c] + '</b>');
        row.appendChild(s); this.sqEls.push(s); this.sqByName[sq] = s;
      }
      this.grid.appendChild(row);
    }
    var files = '', ranks = '';
    for (var i = 0; i < N; i++) {
      files += '<b>' + BC.util.FILES[flip ? N - 1 - i : i] + '</b>';
      ranks += '<b>' + (flip ? i + 1 : N - i) + '</b>';
    }
    this.root.querySelector('.coords-files').innerHTML = files;
    this.root.querySelector('.coords-ranks').innerHTML = ranks;
    this.layerTokens.innerHTML = ''; this.tokens = {};
  };
  /** view (col,row from top-left) → model {c, r} */
  Board.prototype.toModel = function (vc, vr) {
    var N = this.N;
    return this.flip ? { c: N - 1 - vc, r: vr } : { c: vc, r: N - 1 - vr };
  };
  Board.prototype.toView = function (sq) {
    var cr = BC.util.sqToCR(sq), N = this.N;
    return this.flip ? { vc: N - 1 - cr.c, vr: cr.r } : { vc: cr.c, vr: N - 1 - cr.r };
  };
  Board.prototype.sqPx = function () { return this.board.clientWidth / (this.N || 8); };
  Board.prototype.center = function (sq) {
    var v = this.toView(sq), s = this.sqPx();
    return { x: (v.vc + 0.5) * s, y: (v.vr + 0.5) * s, size: s };
  };
  Board.prototype.sqAt = function (clientX, clientY) {
    var r = this.board.getBoundingClientRect(), s = r.width / this.N;
    var vc = Math.floor((clientX - r.left) / s), vr = Math.floor((clientY - r.top) / s);
    if (vc < 0 || vr < 0 || vc >= this.N || vr >= this.N) return null;
    var m = this.toModel(vc, vr);
    return BC.util.crToSq(m.c, m.r);
  };
  Board.prototype.tokenEl = function (id) { return this.tokens[id] || null; };
  Board.prototype.placeToken = function (t, sq) {
    var v = this.toView(sq);
    t.style.setProperty('--c', v.vc); t.style.setProperty('--r', v.vr);
    t.dataset.sq = sq;
  };

  /** full reconcile from state + ui (ui-app freshUI shape) */
  Board.prototype.render = function (state, ui, ctx) {
    ctx = ctx || {};
    this.build(state, !!ctx.flip);
    var self = this, N = state.size, seen = {};
    var D_ = this.sqPx() * 0.88;
    this.board.toggleAttribute('data-small', D_ < 48);
    this.board.style.setProperty('--tokpx', D_.toFixed(1) + 'px');
    // tokens
    state.board.forEach(function (p, i) {
      if (!p) return;
      var sq = BC.util.idxToSq(i, N);
      var t = self.tokens[p.id];
      if (!t || t.dataset.army !== p.army) {
        if (t && t.parentNode) t.parentNode.removeChild(t);
        t = tokenNode(p); self.tokens[p.id] = t; self.layerTokens.appendChild(t);
      } else updateToken(t, p);
      if (t.dataset.sq !== sq) self.placeToken(t, sq);
      t.classList.remove('dying');
      seen[p.id] = true;
    });
    Object.keys(this.tokens).forEach(function (id) {
      if (!seen[id]) { var t = self.tokens[id]; if (t.parentNode) t.parentNode.removeChild(t); delete self.tokens[id]; }
    });
    this.renderHints(state, ui, ctx);
  };

  Board.prototype.renderHints = function (state, ui, ctx) {
    var self = this, N = state.size, me = ctx.me || state.turn;
    var sel = ui.sel, marks = '';
    var dots = {}, targets = {}, cands = {}, picked = {}, threatSq = {}, threatCount = {};
    // selection + legal moves
    if (sel && ui.moves) {
      var sc = BC.util.sqToCR(sel);
      ui.moves.forEach(function (m) {
        var cr = BC.util.sqToCR(m.to), dist = Math.max(Math.abs(cr.c - sc.c), Math.abs(cr.r - sc.r));
        if (m.type === 'attack') targets[m.to] = m; else dots[m.to] = { m: m, d: dist };
      });
    }
    (ui.cands || []).forEach(function (q) { cands[q] = true; });
    (ui.picksShown || ui.picks || []).forEach(function (q) { picked[q] = true; });
    // threat view
    if (ui.threat && !state.over) {
      var th = threatMap(state, me);
      threatSq = th.squares; threatCount = th.counts;
    }
    var last = ctx.lastMove, blots = ctx.blots || [], ply = state.ply;
    var peril = ctx.peril || {};
    this.sqEls.forEach(function (s) {
      var q = s.dataset.sq, cls = s.className.split(' ').filter(function (c) { return /^(sq|dark|light|fort|t-\w+)$/.test(c); });
      if (q === sel) cls.push('sel');
      if (last && (q === last.from || q === last.to)) cls.push('last');
      if (threatSq[q]) cls.push('threat');
      if (cands[q]) cls.push('cand');
      if (picked[q]) cls.push('picked');
      if (ui.block && ui.block.indexOf(q) >= 0) cls.push('block');
      if (ui.cursor === q) cls.push('cursor');
      if (ui.target === q) cls.push('targeted');
      var cn = cls.join(' ');
      if (s.className !== cn) s.className = cn;
      // dynamic children
      var dyn = '';
      if (dots[q]) {
        var m = dots[q].m;
        dyn += '<i class="dot' + (m.type === 'castle' ? ' castle' : '') + (m.promo ? ' promo' : '') + '" style="--dd:' + (dots[q].d * 12) + 'ms">' +
          (m.type === 'castle' ? icon('g-R') : m.promo ? icon('i-crown') : '') + '</i>';
      }
      var b = blots.find(function (x) { return x.sq === q && ply - x.ply <= 4; });
      if (b) dyn += '<i class="blot" style="--age:' + Math.max(0, ply - b.ply) + '"></i>';
      if (s._dyn !== dyn) {
        var old = s.querySelectorAll('.dot,.blot'); for (var k = 0; k < old.length; k++) old[k].remove();
        if (dyn) s.insertAdjacentHTML('beforeend', dyn);
        s._dyn = dyn;
      }
      // aria
      var p = pieceAt(state, q);
      var label = q + (p ? ', ' + D().ARMIES[p.army].short + ' ' + D().CLASSES[p.cls].name + ' ' + displayName(p) + ', ' + p.hp + ' of ' + p.maxHp + ' hearts' + (p.stars ? ', ' + p.stars + ' star' + (p.stars > 1 ? 's' : '') : '') : '');
      if (targets[q] && ctx.odds && ctx.odds[q]) { var o = ctx.odds[q]; label += ', attack: ' + o.headline.kind + ' ' + o.headline.value + ' percent'; }
      else if (dots[q]) label += ', legal move';
      if (s.getAttribute('aria-label') !== label) s.setAttribute('aria-label', label);
    });
    if (ui.cursor) this.board.setAttribute('aria-activedescendant', 'sq-' + ui.cursor); else this.board.removeAttribute('aria-activedescendant');
    // token states
    Object.keys(this.tokens).forEach(function (id) {
      var t = self.tokens[id], q = t.dataset.sq;
      t.classList.toggle('sel', q === sel);
      t.classList.toggle('peril', !!peril[id]);
      t.classList.toggle('warded', !!(ctx.warded && ctx.warded[id]));
      t.classList.toggle('ai-ring', ui.aiRing === q);
      var c = threatCount[q];
      var badge = t.querySelector('.tk-threat');
      if (c) { if (!badge) { badge = el('b', 'tk-threat'); t.querySelector('.tk-body').appendChild(badge); } badge.textContent = c; }
      else if (badge) badge.remove();
    });
    // odds rings + pills (marks layer, above tokens)
    Object.keys(targets).forEach(function (q) {
      var o = ctx.odds && ctx.odds[q]; if (!o) return;
      marks += markHTML(self, q, o, ui.target === q);
    });
    if (ui.aiPill && ui.aiPill.odds) marks += markHTML(self, ui.aiPill.sq, ui.aiPill.odds, true, true);
    if (ui.promo) {
      var v = this.toView(ui.promo.to);
      marks += '<div class="promo-chip" style="--c:' + v.vc + ';--r:' + v.vr + '">' +
        '<button class="pc-btn" data-promo="Q" aria-label="Promote to Queen">' + icon('g-Q') + '</button>' +
        '<button class="pc-btn" data-promo="N" aria-label="Promote to Knight">' + icon('g-N') + '</button></div>';
    }
    if (this.layerMarks._m !== marks) { this.layerMarks.innerHTML = marks; this.layerMarks._m = marks; this.rollPills(); }
    this.drawTrail(last);
  };
  /** juice 3: pills count up from 0 on select; when a Strike / Fate preview changes a value, the digits roll to it (200 ms) */
  Board.prototype.rollPills = function () {
    var prev = this._pills || {}, next = {};
    var reduced = typeof document !== 'undefined' && document.documentElement.getAttribute('data-motion') === 'reduced';
    Array.prototype.forEach.call(this.layerMarks.querySelectorAll('.mark[data-sq]'), function (m) {
      var q = m.getAttribute('data-sq') + (m.classList.contains('ai') ? '!' : ''), n = m.querySelector('.odds-pill .num'); if (!n) return;
      var v = +n.textContent, from = prev[q] != null ? prev[q] : 0;
      next[q] = v;
      if (m.classList.contains('ai')) return;          // the AI's pill appears at its final value (no count-up)
      if (from === v || reduced || typeof requestAnimationFrame !== 'function') return;
      if (prev[q] != null) m.classList.add('changed');
      var t0 = performance.now();
      n.textContent = from;
      var step = function (t) { var k = Math.min(1, (t - t0) / 200); n.textContent = Math.round(from + (v - from) * k); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    this._pills = next;
  };
  function markHTML(self, q, o, active, ai) {
    var v = self.toView(q), hl = o.headline, hitPct = Math.round(o.hit * 100);
    var grade = hitPct >= 70 ? 'good' : hitPct >= 55 ? 'mid' : 'bad';
    var ic = hl.kind === 'kill' ? 'i-skull' : 'i-heart';
    return '<div class="mark ' + grade + (active ? ' active' : '') + (ai ? ' ai' : '') + '" data-sq="' + q + '" style="--c:' + v.vc + ';--r:' + v.vr + '">' +
      '<i class="ring"></i><b class="odds-pill" data-v="' + hl.value + '">' + icon(ic) + '<span class="num">' + hl.value + '</span></b></div>';
  }
  Board.prototype.drawTrail = function (last) {
    var key = last ? last.from + last.to + (last.combat ? 'x' : '') + this.flip + this.N : '';
    if (this.trail._k === key) return;
    this.trail._k = key;
    if (!last || last.from === last.to) { this.trail.innerHTML = ''; return; }
    var N = this.N, a = this.toView(last.from), b = this.toView(last.to);
    this.trail.setAttribute('viewBox', '0 0 ' + N * 100 + ' ' + N * 100);
    var x1 = a.vc * 100 + 50, y1 = a.vr * 100 + 50, x2 = b.vc * 100 + 50, y2 = b.vr * 100 + 50;
    var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
    var sx = x1 + ux * 30, sy = y1 + uy * 30, ex = x2 - ux * 34, ey = y2 - uy * 34;
    var mx = (sx + ex) / 2 - uy * 14, my = (sy + ey) / 2 + ux * 14;
    var h1x = ex - ux * 26 - uy * 15, h1y = ey - uy * 26 + ux * 15, h2x = ex - ux * 26 + uy * 15, h2y = ey - uy * 26 - ux * 15;
    var d = 'M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);
    this.trail.innerHTML = '<path class="brush" pathLength="100" d="' + d + '"/>' +
      '<path class="brush head" d="M' + h1x.toFixed(1) + ' ' + h1y.toFixed(1) + ' L' + ex.toFixed(1) + ' ' + ey.toFixed(1) + ' L' + h2x.toFixed(1) + ' ' + h2y.toFixed(1) + '"/>';
    this.trail.classList.remove('fresh'); void this.trail.getBoundingClientRect(); this.trail.classList.add('fresh');
  };

  function pieceAt(state, sq) { var i = BC.util.sqToIdx(sq, state.size); return state.board[i] || null; }
  /** squares the enemy of `me` controls next turn (attack targets + slider/knight reach + pawn diagonals) and per-piece attacker counts */
  function threatMap(state, me) {
    var N = state.size, squares = {}, counts = {};
    var foe = me === 'p1' ? 'p2' : 'p1';
    state.board.forEach(function (p, i) {
      if (!p || p.side !== foe) return;
      var sq = BC.util.idxToSq(i, N), ms;
      try { ms = E().legalMoves(state, sq); } catch (e) { ms = []; }
      ms.forEach(function (m) {
        if (m.type === 'attack') { squares[m.to] = true; counts[m.to] = (counts[m.to] || 0) + 1; }
        else if (p.cls !== 'P' && m.type === 'move') squares[m.to] = true;
      });
      if (p.cls === 'P' && !(p.status.stun || p.status.pacified)) {
        var cr = BC.util.sqToCR(sq), dir = p.side === 'p1' ? 1 : -1;
        [-1, 1].forEach(function (dc) {
          var c = cr.c + dc, r = cr.r + dir;
          if (c >= 0 && c < N && r >= 0 && r < N) squares[BC.util.crToSq(c, r)] = true;
        });
      }
    });
    return { squares: squares, counts: counts };
  }

  /** campaign places: the data's emoji fallback (BUILD_SPEC §5) drawn as the matching ink glyph from the index.html sprite */
  var PLACE_GLYPH = { '⛺': 'p-tent', '🏯': 'p-castle', '🔫': 'p-gun', '🌿': 'p-herb', '🔥': 'p-kiln', '🍑': 'p-peach', '🚧': 'p-barrier',
    '🍶': 'p-lantern', '🐴': 'p-horse', '⛏': 'p-pick', '🌾': 'p-rice', '⛩': 'p-torii', '🏚': 'p-ruin', '⛰': 'p-peak', '⛵': 'p-ferry',
    '⇧': 'p-arrow', '⇦': 'p-arrow', '⇩': 'p-arrow', '⇨': 'p-arrow' };
  var ARROW_ROT = { '⇧': 0, '⇨': 90, '⇩': 180, '⇦': 270 };
  function placeGlyph(emoji, cls) {
    var id = PLACE_GLYPH[emoji];
    if (!id) return '<svg class="pg ' + (cls || '') + '" aria-hidden="true"><use href="#p-castle"/></svg>';
    var rot = ARROW_ROT[emoji];
    return '<svg class="pg ' + (cls || '') + (rot != null ? ' pg-exit' : '') + '" aria-hidden="true"' + (rot ? ' style="transform:rotate(' + rot + 'deg)"' : '') + '><use href="#' + id + '"/></svg>';
  }
  function create(host, opts) { return new Board(host, opts); }
  return { board: { create: create, placeGlyph: placeGlyph, tokenNode: tokenNode, updateToken: updateToken, portraitHTML: portraitHTML, artFor: artFor,
    displayName: displayName, charOf: charOf, CROPS: CROPS, CLASS_ART: CLASS_ART, icon: icon, threatMap: threatMap, pieceAt: pieceAt } };
});
