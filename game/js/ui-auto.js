/* ui-auto.js — Hybrid Auto («Автобитва»): the player's autopilot on V3 "Brawl" rules (settings.play = 'auto', Quick vs AI).
   The command row (AUTO pill with the countdown ring · ⚔ Charge / ⚖ Steady / 🛡 Guard · 🎯 Focus), the dashed ghost move the
   autopilot is about to play, the focus / rally / enemy-target markers, the enemy's stance on its banner, the 🎯 Target button on an
   enemy's character card, the queued spell and LAST CHANCE marks, two coach bubbles. Pure parts (node-testable): windowFor (board
   fight or full window), previewQuick, chipState, ghostFor. The timers and the orders live in BC.match (ui-app.js); the brain is
   BC.ai plan3 + orderBias3 (ai.js); the numbers are D.AUTO_M3 (data.js). Nothing here runs in a Classic match. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  if (!BC.engine && typeof global !== 'undefined' && global.BC) BC = global.BC;     // node tests: the shared namespace
  function M() { return BC.match; }
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function T(k, v) { return BC.ui ? BC.ui.T(k, v) : k; }
  function h() { return BC.ui.h.apply(null, arguments); }
  function AU() { return (BC.data && BC.data.AUTO_M3) || { window: { gapMs: 20000 }, AI: { orders: true, toastGapMs: 10000 }, lastChanceMs: 30000 }; }
  function reduced() { try { return !!A().reducedMotion(); } catch (e) { return false; } }
  function sound(c, o) { try { A().sound(c, o); } catch (e) { /* audio is optional */ } }
  function toast(t) { try { A().toast(t); } catch (e) { /* no toasts */ } }
  var STANCES = ['charge', 'steady', 'guard'];
  var ST_ICON = { charge: '⚔', steady: '⚖', guard: '🛡' };

  // ================================================================ pure parts
  function pieceById(s, id) {
    if (!s || !id) return null;
    for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.id === id) return { p: p, i: i, sq: BC.util ? BC.util.idxToSq(i, s.size) : null }; }
    return null;
  }
  function clsOf(s, id) { var x = pieceById(s, id); return x ? x.p.cls : null; }
  function sideOf(s, id) { var x = pieceById(s, id); return x ? x.p.side : null; }
  /** how the fights of one ply are shown in a Hybrid Auto match → {window:'board'|'full', quick, superFull, why} (null: no fight).
   *  FULL: a fight the player made by hand (normal pace) · any King fight · a super, at most one per window.gapMs of match time
   *  (quick 2.8 s pace) · with view 'all' every fight of a human piece (quick). Everything else: on the board with two d20 chips.
   *  AUTO off: the classic full window (the caller keeps the classic path). o = {manual}. */
  function windowFor(prev, events, action, meta, nowMs, o) {
    var combats = (events || []).filter(function (e) { return e && e.t === 'combat'; });
    if (!combats.length) return null;
    var a = meta && meta.auto;
    if (!a || a.on === false) return { window: 'full', quick: false, why: 'off' };
    o = o || {};
    if (o.manual) return { window: 'full', quick: false, why: 'manual' };
    var hum = (prev && prev.cfg && prev.cfg.human) || ['p1'];
    var view = (prev && prev.cfg && prev.cfg.auto && prev.cfg.auto.view) || a.view || 'key';
    var king = combats.some(function (ev) { return ev.attCls === 'K' || ev.defCls === 'K' || clsOf(prev, ev.attId) === 'K' || clsOf(prev, ev.defId) === 'K'; });
    if (king) return { window: 'full', quick: true, why: 'king' };
    var sup = combats.some(function (ev) { return !!(ev.m3 && ev.m3.super) || !!ev.super; }) || !!(action && action.super);
    var gap = (AU().window && AU().window.gapMs) || 20000, last = a.lastFullMs == null ? -1e9 : a.lastFullMs;
    if (sup && (nowMs || 0) - last >= gap) return { window: 'full', quick: true, superFull: true, why: 'super' };
    if (view === 'all' && combats.some(function (ev) { return hum.indexOf(ev.side) >= 0 || hum.indexOf(sideOf(prev, ev.attId)) >= 0 || hum.indexOf(sideOf(prev, ev.defId)) >= 0; }))
      return { window: 'full', quick: true, why: 'all' };
    return { window: 'board', quick: false, why: sup ? 'gap' : 'board' };
  }
  /** before the AI's action is applied: will its fight be shown on the board (→ the short 420 ms preview)? */
  function previewQuick(s, action, meta, nowMs) {
    if (!s || !action || action.type !== 'attack' || !meta || !meta.auto || meta.auto.on === false) return false;
    var I = function (sq) { return BC.util.sqToIdx(sq, s.size); };
    var pa = s.board[I(action.from)], pd = s.board[I(action.to)];
    if (!pa || !pd) return false;
    var ev = { t: 'combat', side: pa.side, attId: pa.id, defId: pd.id, attCls: pa.cls, defCls: pd.cls, m3: { super: !!action.super } };
    var r = windowFor(s, [ev], action, meta, nowMs, {});
    return !!(r && r.window === 'board');
  }
  /** the command row's state from meta.auto (tests + render) */
  function chipState(meta) {
    var a = (meta && meta.auto) || {};
    var on = a.on !== false, st = STANCES.indexOf(a.stance) >= 0 ? a.stance : 'steady';
    return { on: on, stance: st, icon: on ? ST_ICON[st] : '✋', label: on ? 'auto.on' : 'auto.hand', focus: !!a.focusId, rally: a.rally || null,
      rallyLeft: a.rally ? (a.rallyLeft || 0) : 0, spellQ: !!a.spellQ, order: a.focusId ? 'focus' : (a.rally ? 'rally' : null) };
  }
  /** a Spell tap while the autopilot is on and it is not your ply to act (the enemy's ply, or your own still animating) →
   *  'used' | 'empty' | 'queue'. info = BC.engine.m3.spell(s, mySide): its .ready needs your turn, so a banked charge is
   *  charges > 0 and not used (a queued spell can always be unqueued). */
  function queueVerdict(info, queued) {
    if (!info || info.used) return 'used';
    if (!(info.charges > 0) && !queued) return 'empty';
    return 'queue';
  }
  /** what the ghost of an action draws: {kind:'move'|'attack'|'drop'|'promo'|'spell'|'pass', from, to, cls, id} */
  function ghostFor(action) {
    if (!action || !action.type) return { kind: 'pass' };
    var t = action.type;
    if (t === 'move') return { kind: 'move', from: action.from, to: action.to, promo: action.promo || null };
    if (t === 'attack' || t === 'recruit' || t === 'hire') return { kind: 'attack', from: action.from, to: action.to, super: !!action.super, deceit: t !== 'attack' };
    if (t === 'drop') return { kind: 'drop', to: action.to, cls: action.cls };
    if (t === 'promo3') return { kind: 'promo', id: action.id, cls: action.cls };
    if (t === 'spell') return { kind: 'spell' };
    return { kind: 'pass' };
  }

  // ================================================================ the mounted screen
  var X = null;
  function S() { var m = M(); return m && m.state; }
  function meta() { var m = M(); return m && m.meta && m.meta.auto; }
  function B() { return X && X.ctx.board; }
  function mySide() { return M().bottomSide(); }
  function foeSide() { return mySide() === 'p1' ? 'p2' : 'p1'; }
  function pieceAt(s, sq) { return BC.input && sq ? BC.input.pieceAt(s, sq) : null; }
  function nameOf(p, s) { try { return ui().charOf(p, s).name || T('cls.' + p.cls); } catch (e) { return T('cls.' + p.cls); } }

  function mount(ctx) {
    unmount();
    if (typeof document === 'undefined') return;
    X = { ctx: ctx, focus: false, ghostKey: '', markKey: '', foe: { id: null, at: -1e9, key: null, orders: null }, raf: 0, coach1: false };
    ctx.root.classList.add('auto-on');
    X.layer = h('div.auto-layer', { 'aria-hidden': 'true' });
    ctx.board.el.appendChild(X.layer);
    buildRow();
    X.onAuto = function (e) { onAuto(e && e.detail ? e.detail : {}); };
    X.onClock = function () { lastChance(); };
    X.onDown = function () { var m = M(); if (m && m.autoTouch) m.autoTouch(); };
    X.onLang = function () { buildRow(); chrome(); };
    document.addEventListener('bc:auto', X.onAuto);
    document.addEventListener('bc:clock', X.onClock);
    document.addEventListener('bc:lang', X.onLang);
    document.addEventListener('pointerdown', X.onDown, true);
    var loop = function () { if (!X) return; ring(); X.raf = requestAnimationFrame(loop); };
    X.raf = requestAnimationFrame(loop);
  }
  function unmount() {
    if (!X) return;
    if (X.raf) cancelAnimationFrame(X.raf);
    document.removeEventListener('bc:auto', X.onAuto);
    document.removeEventListener('bc:clock', X.onClock);
    document.removeEventListener('bc:lang', X.onLang);
    document.removeEventListener('pointerdown', X.onDown, true);
    if (X.row && X.row.parentNode) X.row.parentNode.removeChild(X.row);
    if (X.layer && X.layer.parentNode) X.layer.parentNode.removeChild(X.layer);
    clearSrc();
    if (X.ctx && X.ctx.root) X.ctx.root.classList.remove('auto-on');
    X = null;
  }
  /** the size table with room for the 56 px command row (phone; desktop: the row sits in the left column) */
  function fit(z, W, H) {
    if (!z || z.desk) return z;
    var row = 56, bs = Math.max(240, Math.min(z.bs, H - (z.top + z.opp + z.you + 12) - row - z.gap - 10));
    return Object.assign({}, z, { bs: bs, auto: row });
  }

  // ---------------------------------------------------------------- the command row
  function buildRow() {
    if (!X) return;
    if (X.row && X.row.parentNode) X.row.parentNode.removeChild(X.row);
    var row = h('div.auto-row', { 'data-testid': 'auto-row', role: 'toolbar', 'aria-label': T('play.auto') });
    var pill = h('button.auto-pill', { type: 'button', 'data-testid': 'auto-pill', 'aria-label': T('a11y.autoBtn') },
      h('span.auto-ring', { 'aria-hidden': 'true' }), h('span.auto-ic', { 'aria-hidden': 'true' }), h('span.auto-tx', h('b.auto-l.stroke-sm'), h('i.auto-n')));
    pill.addEventListener('click', function (e) { e.stopPropagation(); sound('tap'); M().autoToggle(); });
    var sts = h('div.auto-sts', { role: 'group', 'aria-label': T('st.steady') });
    STANCES.forEach(function (st) {
      var b = h('button.auto-st', { type: 'button', 'data-st': st, 'data-testid': 'auto-st-' + st, 'aria-label': T('st.' + st) + ' · ' + T('st.' + st + '.d'), title: T('st.' + st) + ' · ' + T('st.' + st + '.d') },
        h('span.auto-st-i', { 'aria-hidden': 'true' }, ST_ICON[st]), h('small.auto-st-l', T('st.' + st)));
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var a = meta(); if (!a) return;
        sound('select');
        if (a.stance !== st) M().setOrders({ stance: st });
        toast(ST_ICON[st] + ' ' + T('st.' + st) + ' · ' + T('st.' + st + '.d'));
      });
      sts.appendChild(b);
    });
    var fb = h('button.auto-focus', { type: 'button', 'data-testid': 'auto-focus', 'aria-label': T('auto.focus') + ' · ' + T('auto.focus.pick'), title: T('auto.focus') },
      h('span.auto-fi', { 'aria-hidden': 'true' }, '🎯'), h('small.auto-fl', T('auto.focus')), h('i.auto-fb'));
    fb.addEventListener('click', function (e) { e.stopPropagation(); sound('tap'); if (X.focus) exitFocus(); else enterFocus(); });
    row.appendChild(pill); row.appendChild(sts); row.appendChild(fb);
    row.addEventListener('pointerdown', function (e) { e.stopPropagation(); var m = M(); if (m.autoTouch) m.autoTouch(); });
    X.row = row; X.pill = pill; X.sts = sts; X.fbtn = fb;
    var root = X.ctx.root, you = X.ctx.youBanner;
    if (you && you.parentNode === root) root.insertBefore(row, you); else root.appendChild(row);
    paintRow();
  }
  function paintRow() {
    if (!X || !X.row) return;
    var c = chipState(M().meta);
    X.pill.classList.toggle('off', !c.on);
    X.pill.setAttribute('aria-pressed', String(c.on));
    X.pill.querySelector('.auto-ic').textContent = c.icon;
    X.pill.querySelector('.auto-l').textContent = T(c.label);
    var s0 = S(), warn = !!(c.on && s0 && s0.m3 && !s0.over && c.stance !== 'guard' && kingDanger(s0));
    Array.prototype.forEach.call(X.sts.children, function (b) {
      var on = b.dataset.st === c.stance; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      if (b.dataset.st === 'guard') { b.classList.toggle('king-warn', warn); if (warn) b.setAttribute('data-warn', T('auto.kingHint')); else b.removeAttribute('data-warn'); }
    });
    X.fbtn.classList.toggle('on', !!X.focus);
    X.fbtn.classList.toggle('has', !!c.order);
    X.fbtn.querySelector('.auto-fb').textContent = c.order === 'rally' ? '🚩' + c.rallyLeft : (c.order === 'focus' ? '●' : '');
    X.row.dataset.on = c.on ? '1' : '0';
  }
  /** every frame: the pill's ring drains with the countdown; the ghost shows while a plan waits and nothing holds it */
  function ring() {
    var m = M(); if (!X || !m) return;
    var Xa = m._auto, held = Xa ? m.autoHeld().length > 0 : false;
    var frac = Xa && Xa.plan && Xa.ms ? Math.max(0, Math.min(1, Xa.left / Xa.ms)) : (Xa && Xa.plan ? 0 : 1);
    var waiting = !!(Xa && Xa.plan && m.myTurn && m.myTurn());
    X.pill.style.setProperty('--p', waiting ? (reduced() ? '1' : frac.toFixed(3)) : '0');   // reduced motion: a static ring, the number counts
    X.pill.classList.toggle('run', waiting && !held);
    X.pill.classList.toggle('held', waiting && held);
    var n = X.pill.querySelector('.auto-n'), txt = waiting && Xa.ms ? (Math.max(0, Xa.left) / 1000).toFixed(1) + 's' : '';
    if (n.textContent !== txt) n.textContent = txt;
    var key = waiting && !held ? JSON.stringify(Xa.plan) + '|' + (B() ? B().sq + ':' + B().flipped : '') : '';
    if (key !== X.ghostKey) { X.ghostKey = key; drawGhost(key ? Xa.plan : null); }
  }

  // ---------------------------------------------------------------- the ghost move
  function clearSrc() { Array.prototype.forEach.call(document.querySelectorAll('.sq.auto-src, .sq.auto-dst'), function (q) { q.classList.remove('auto-src', 'auto-dst'); }); }
  function drawGhost(action) {
    if (!X) return;
    var old = X.layer.querySelector('.auto-ghost'); if (old) old.remove();
    clearSrc();
    var Bd = B(); if (!action || !Bd) return;
    var g = ghostFor(action), s = S(), tm = ui().team(mySide(), s), q = Bd.sq;
    var box = h('div.auto-ghost', { 'data-testid': 'auto-ghost', 'data-kind': g.kind, 'data-team': tm });
    var NS = 'http://www.w3.org/2000/svg';
    if ((g.kind === 'move' || g.kind === 'attack') && g.from && g.to) {
      var a = Bd.xy(g.from), b = Bd.xy(g.to), x1 = a.x + q / 2, y1 = a.y + q / 2, x2 = b.x + q / 2, y2 = b.y + q / 2;
      var dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1, cut = q * 0.32;
      var ex = x2 - dx / L * cut, ey = y2 - dy / L * cut, sx = x1 + dx / L * q * 0.22, sy = y1 + dy / L * q * 0.22;
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'auto-arrow'); svg.setAttribute('width', String(Bd.N * q)); svg.setAttribute('height', String(Bd.N * q));
      var mk = document.createElementNS(NS, 'path'), hw = Math.max(7, q * 0.16), ux = dx / L, uy = dy / L;
      var line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', sx); line.setAttribute('y1', sy); line.setAttribute('x2', ex - ux * hw * 0.8); line.setAttribute('y2', ey - uy * hw * 0.8);
      line.setAttribute('class', 'aa-line' + (g.kind === 'attack' ? ' atk' : ''));
      var under = line.cloneNode(); under.setAttribute('class', 'aa-under');
      svg.appendChild(under);
      mk.setAttribute('d', 'M' + ex + ' ' + ey + ' L' + (ex - ux * hw * 1.6 - uy * hw) + ' ' + (ey - uy * hw * 1.6 + ux * hw) + ' L' + (ex - ux * hw * 1.6 + uy * hw) + ' ' + (ey - uy * hw * 1.6 - ux * hw) + ' Z');
      mk.setAttribute('class', 'aa-head' + (g.kind === 'attack' ? ' atk' : ''));
      svg.appendChild(line); svg.appendChild(mk);
      box.appendChild(svg);
      if (Bd.squares[g.from]) Bd.squares[g.from].classList.add('auto-src');
      if (Bd.squares[g.to]) Bd.squares[g.to].classList.add('auto-dst');
      if (g.promo || g.super) { var st = h('b.auto-gtag.stroke-sm', g.super ? '⚡' : '✦'); st.style.left = (b.x + q * 0.78) + 'px'; st.style.top = (b.y + q * 0.04) + 'px'; box.appendChild(st); }
      var am = meta(), why = am && am.focusId && pieceById(s, am.focusId) && pieceById(s, am.focusId).sq === g.to ? '🎯' : (am && am.stance && am.stance !== 'steady' ? ST_ICON[am.stance] : '');
      if (why && L > q * 1.2) { var wt = h('b.auto-gwhy', why); wt.style.left = ((x1 + x2) / 2) + 'px'; wt.style.top = ((y1 + y2) / 2) + 'px'; box.appendChild(wt); }   // why this move: your order
    } else if (g.kind === 'drop' && g.to) {
      var r = Bd.xy(g.to), gp = h('span.auto-gdrop');
      gp.style.left = r.x + 'px'; gp.style.top = r.y + 'px'; gp.style.width = gp.style.height = q + 'px';
      if (BC.glyphs) BC.glyphs.put(gp, BC.glyphs.svg(g.cls, tm)); else gp.textContent = g.cls;
      box.appendChild(gp);
      if (Bd.squares[g.to]) Bd.squares[g.to].classList.add('auto-dst');
    } else if (g.kind === 'promo') {
      var pc = pieceById(s, g.id);
      if (pc) { var rp = Bd.xy(pc.sq), tg = h('b.auto-gtag.big.stroke-sm', '✦ ' + T('cls.' + g.cls)); tg.style.left = (rp.x + q / 2) + 'px'; tg.style.top = (rp.y - q * 0.1) + 'px'; box.appendChild(tg); }
    } else if (g.kind === 'spell') {
      box.appendChild(h('b.auto-gspell.stroke', '✨'));
    } else return;
    X.layer.appendChild(box);
  }

  // ---------------------------------------------------------------- markers: my focus / rally, the enemy's focus
  function foeOrders(s) {
    if (!s || !s.m3 || !(AU().AI && AU().AI.orders)) return null;
    var lvl = (s.cfg.ai && s.cfg.ai[foeSide()]) || 'veteran', key = s.ply + ':' + (s.m3.t || 0) + ':' + lvl;
    if (X.foe.key === key) return X.foe.orders;
    var o = null;
    try { o = BC.ai && BC.ai._m3 && BC.ai._m3.autoOrders3 ? BC.ai._m3.autoOrders3(s, lvl, foeSide()) : null; } catch (e) { o = null; }
    X.foe.key = key; X.foe.orders = o;
    return o;
  }
  function markers() {
    if (!X) return;
    var s = S(), a = meta(), Bd = B(); if (!s || !a || !Bd) return;
    var fo = foeOrders(s), mine = a.focusId ? pieceById(s, a.focusId) : null, theirs = fo && fo.focusId ? pieceById(s, fo.focusId) : null;
    var key = [mine && mine.sq, a.rally, a.rallyLeft, theirs && theirs.sq, Bd.sq, Bd.flipped].join('|');
    if (key === X.markKey) return;
    X.markKey = key;
    Array.prototype.forEach.call(X.layer.querySelectorAll('.focus-badge, .rally-sq'), function (x) { x.remove(); });
    var q = Bd.sq;
    var put = function (sq, el) { var r = Bd.xy(sq); el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = el.style.height = q + 'px'; X.layer.appendChild(el); };
    if (mine) put(mine.sq, h('div.focus-badge', { 'data-testid': 'focus-badge' }, h('i.fb-x'), h('b.fb-t.stroke-sm', T('auto.target'))));
    if (a.rally) put(a.rally, h('div.rally-sq', { 'data-testid': 'rally-sq' }, h('span.rs-f', '🚩'), h('b.rs-n.stroke-sm', String(a.rallyLeft || 0))));
    if (theirs && theirs.p.side === mySide()) put(theirs.sq, h('div.focus-badge.foe', { 'data-testid': 'foe-focus' }, h('i.fb-x'), h('b.fb-t.stroke-sm', '!')));
  }
  function foeToast() {
    var s = S(); if (!X || !s) return;
    var fo = foeOrders(s), id = fo && fo.focusId;
    if (!id || id === X.foe.id) { X.foe.id = id || null; return; }
    X.foe.id = id;
    var p = pieceById(s, id); if (!p || p.p.side !== mySide()) return;
    var now = Date.now(); if (now - X.foe.at < ((AU().AI && AU().AI.toastGapMs) || 10000)) return;
    X.foe.at = now;
    toast('🎯 ' + T('auto.foe', { name: nameOf(p.p, s) }));
  }

  // ---------------------------------------------------------------- banners: enemy stance, queued spell, LAST CHANCE
  function chrome() {
    if (!X) return;
    var s = S(), a = meta(); if (!s || !a) return;
    var ob = X.ctx.oppBanner;
    if (ob) {
      var old = ob.querySelector('.auto-foe'); if (old) old.remove();
      var fo = foeOrders(s);
      if (fo) ob.appendChild(h('div.auto-foe.stroke-sm', { 'data-testid': 'foe-stance', 'data-st': fo.stance, title: T('st.' + fo.stance), 'aria-label': T('st.' + fo.stance) }, ST_ICON[fo.stance] || '⚖'));
    }
    var sp = X.ctx.youBanner && X.ctx.youBanner.querySelector('.m3-spell');
    if (sp) {
      sp.classList.toggle('spell-q', !!a.spellQ);
      var qb = sp.querySelector('.spell-qb');
      if (a.spellQ && !qb) sp.appendChild(h('i.spell-qb', { 'aria-hidden': 'true' }, '⏳'));
      else if (!a.spellQ && qb) qb.remove();
    }
    lastChance();
  }
  function lastChance() {
    if (!X) return;
    var m = M(), s = S(), sp = X.ctx.youBanner && X.ctx.youBanner.querySelector('.m3-spell'); if (!sp || !s) return;
    var left = null; try { left = m.clock && m.clock.live() ? m.clock.left() : null; } catch (e) { left = null; }
    var info = null; try { info = BC.engine.m3.spell(s, mySide()); } catch (e) { info = null; }
    var banked = !!(info && info.charges > 0 && !info.used);                 // .ready needs your turn: the glow must not blink off on the enemy's ply
    var on = !!(m.autoOn() && left != null && left <= (AU().lastChanceMs || 30000) && left > 0 && banked);
    var nudge = !on && m.autoOn() && banked && s.turn === mySide() && spellGood(s);   // the AI would cast it now: «Cast now!»
    sp.classList.toggle('last-chance', on || nudge);
    sp.classList.toggle('cast-now', nudge);
    if (on || nudge) sp.setAttribute('data-last', T(on ? 'auto.last' : 'auto.castNow')); else sp.removeAttribute('data-last');
    if (banked && m.autoOn() && !X.spellTold && !(left != null && left <= (AU().lastChanceMs || 30000))) {   // once per charge: how long it waits for you
      X.spellTold = true; toast('✨ ' + T('auto.spellWait', { s: Math.round((AU().spellGraceMs || 45000) / 1000) }));
    } else if (!banked) X.spellTold = false;
  }
  /** would the AI's spell pick cast now (ai.js spellPick3)? once per ply */
  function spellGood(s) {
    var key = s.ply + ':' + (s.m3.t || 0);
    if (X.spellKey === key) return X.spellOk;
    var ok = false; try { ok = !!(BC.ai && BC.ai._m3 && BC.ai._m3.spellPick3(s, meta().level || 'veteran')); } catch (e) { ok = false; }
    X.spellKey = key; X.spellOk = ok;
    return ok;
  }
  /** is my King in danger (down to 1 HP, struck at, or the enemy's focus)? once per ply → the Guard chip pulses «Protect the King!» */
  function kingDanger(s) {
    var key = s.ply + ':' + (s.m3.t || 0);
    if (X.kdKey === key) return X.kd;
    var me = mySide(), k = null, d = false;
    for (var i = 0; i < s.board.length; i++) { var q = s.board[i]; if (q && q.cls === 'K' && q.side === me && !q.npc) { k = q; break; } }
    if (k) {
      var fo = foeOrders(s);
      d = k.hp <= 1 || !!(fo && fo.focusId === k.id);
      if (!d && s.m3.phase !== 'chess') { try { d = BC.ai._m3.kingHits3(s, me) > 0; } catch (e) { d = false; } }   // a chess-minute check is answered by the rules
    }
    X.kdKey = key; X.kd = d;
    return d;
  }

  // ---------------------------------------------------------------- Focus mode, taps, the card button
  function enterFocus() {
    if (!X) return;
    X.focus = true; paintRow();
    var m = M(); if (m.ui && m.ui.sel) { m.ui.sel = null; if (m.view && m.view.clearSelection) m.view.clearSelection(); }
    X.ctx.root.classList.add('auto-focusing');
    if (X.ctx.hint) X.ctx.hint(T('auto.focus.pick'), 2600, 'top');
  }
  function exitFocus() {
    if (!X || !X.focus) return;
    X.focus = false; paintRow();
    X.ctx.root.classList.remove('auto-focusing');
    Array.prototype.forEach.call(X.ctx.boardWrap.querySelectorAll('.hint-bubble'), function (b) { b.remove(); });
  }
  function setFocus(p, s) {
    var a = meta(); if (!a) return;
    if (a.focusId === p.id) { M().setOrders({ focusId: null }); toast('🎯 ✕'); return; }
    M().setOrders({ focusId: p.id, rally: null });
    sound('select');
    toast('🎯 ' + T('auto.target') + ': ' + nameOf(p, s));
  }
  /** the board tap hook (ui-input.js) → true when consumed: a Focus pick, Go now on the ghost's square, a tap on the rally flag */
  function tap(sq) {
    if (!X) return false;
    var m = M(), s = S(), a = meta(); if (!s || !a || !m.autoActive()) return false;
    if (X.focus) {
      var p = pieceAt(s, sq);
      if (sq && p && !m.isHuman(p.side)) setFocus(p, s);
      else if (sq && !p) {
        if (a.rally === sq) { m.setOrders({ rally: null }); toast('🚩 ✕'); }
        else { m.setOrders({ rally: sq, focusId: null }); sound('select'); toast('🚩 ' + T('auto.rally')); }
      }
      exitFocus();
      if (X.ctx.refresh) X.ctx.refresh();
      return true;
    }
    if (!sq || !m.myTurn() || (m.ui && m.ui.sel)) return false;
    var Xa = m._auto;
    if (Xa && Xa.plan && m.autoOn() && !m.autoHeld().length) {
      var g = ghostFor(Xa.plan);
      if (g.to === sq && (g.kind === 'move' || g.kind === 'attack' || g.kind === 'drop')) { sound('select'); m.autoGo(); return true; }
    }
    if (a.rally === sq && !pieceAt(s, sq)) { m.setOrders({ rally: null }); toast('🚩 ✕'); return true; }
    return false;
  }
  /** 🎯 Target on an enemy's character card (it opens on a tap / long-press) */
  function onCard(sh, p) {
    if (!X || !sh || !p || M().isHuman(p.side)) return;
    var a = meta(), on = a && a.focusId === p.id;
    var b = ui().btn('orange', (on ? '✕ ' : '🎯 ') + T('auto.target'), function () { setFocus(p, S()); sh.close(); }, { class: 'auto-cardbtn wide', 'data-testid': 'auto-card-target' });
    var bar = sh.body.querySelector('.cc-closebar');
    if (bar) bar.insertBefore(b, bar.firstChild); else sh.body.appendChild(h('div.cc-closebar', b));
  }

  // ---------------------------------------------------------------- events from the controller (ui-app.js)
  function onAuto(d) {
    if (!X) return;
    var k = d.kind;
    if (k === 'orders' || k === 'toggle' || k === 'replan') { paintRow(); X.markKey = ''; markers(); chrome(); }
    if (k === 'arm') coach();
    if (k === 'replan' || k === 'cancel' || k === 'fire') { X.ghostKey = ''; drawGhost(null); }
    if (k === 'down') {
      paintRow(); X.markKey = ''; markers();
      sound('crown');
      try { if (BC.fx && BC.fx.stamp) BC.fx.stamp(X.ctx.boardWrap, '🎯 ' + T('auto.down'), 'turn', 1000); else toast(T('auto.down')); } catch (e) { toast(T('auto.down')); }
    }
  }
  function coach() {
    var pr = A().progress; if (!pr || !X) return;
    pr.hints = pr.hints || {};
    if (!pr.hints.autoCoach1 && X.ctx.hint) { pr.hints.autoCoach1 = true; A().saveProgress(); X.ctx.hint(T('auto.coach1'), 3600, 'top'); return; }
    var s = S();
    if (!pr.hints.autoCoach2 && s && s.m3 && s.m3.phase !== 'chess' && X.ctx.hint) {
      var r = null; try { r = BC.engine.m3.reserves(s, mySide()); } catch (e) { r = null; }
      if (r && !r.locked && r.slots && r.options.some(function (o) { return o.affordable; })) { pr.hints.autoCoach2 = true; A().saveProgress(); X.ctx.hint(T('auto.coach2'), 3200, 'top'); }
    }
  }
  /** ui-hud refresh hook */
  function refresh() {
    if (!X) return;
    paintRow(); markers(); foeToast();
    if (!M().myTurn()) { X.ghostKey = ''; drawGhost(null); }
  }

  return { autoui: {
    mount: mount, unmount: unmount, refresh: refresh, chrome: chrome, fit: fit, tap: tap, onCard: onCard,
    active: function () { return !!X; }, focusMode: function () { return !!(X && X.focus); }, enterFocus: enterFocus, exitFocus: exitFocus,
    // pure parts (tests)
    windowFor: windowFor, previewQuick: previewQuick, chipState: chipState, ghostFor: ghostFor, queueVerdict: queueVerdict, STANCES: STANCES, ST_ICON: ST_ICON
  } };
});
