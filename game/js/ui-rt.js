/* TIMURAJI · Battle Chess — ui-rt.js (BC.rtui): the real-time «Автобитва» screen (V5). Pure view + input on top of BC.rt.
 *
 * Driver: requestAnimationFrame, acc += min(dt, 250), at most 5 sim steps (100 ms each) per frame; paused while the tab is
 * hidden or a sheet is open. Every step's events go to the field renderer: BC.field.create(ctx) when Workstream B's
 * ui-field.js is loaded, else stubField below (on-board d20 chips with totals, "−1 ❤", K.O.). ctx = {view, host, rs(),
 * side, T}. A field gets event(e) for every rt event and frame(now) once per animation frame; destroy() on unmount.
 *
 * HUD (top to bottom): top bar (surrender flag, clock, phase chip, emotes) · crown score row (eaten pieces) · enemy strip
 * (last card played; never the enemy hand) · board (BC.board.create) with my own overlay layer (readiness rings, threat «!»,
 * order arrows, spell areas) · hand (4 cards + next) · elixir bar with command pips.
 * Input: drag a card onto the board, or tap a card then a target; tap a piece then a square for an order; press and hold a
 * piece to make it stand still. Inputs are queued and fed to the next step, so the sim stays deterministic. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function T(k, v) { return BC.ui.T(k, v); }
  function RT() { return BC.rt; }
  function D() { return BC.data; }
  function U() { return BC.util; }
  function h() { return BC.ui.h.apply(null, arguments); }
  var ME = 'p1', FOE = 'p2';

  // ---------------------------------------------------------------- fallback field (until ui-field.js lands)
  function stubField(ctx) {
    var V = ctx.view, layer = h('div.rt-field', { 'aria-hidden': 'true' });
    V.el.appendChild(layer);
    var live = [];
    function chip(sq, cls, html, ms) {
      var xy = V.xy(sq), c = h('div.rt-chip.' + cls);
      c.innerHTML = html;
      c.style.left = (xy.x + V.sq / 2) + 'px'; c.style.top = (xy.y + V.sq * 0.1) + 'px';
      layer.appendChild(c);
      live.push({ el: c, until: performance.now() + (ms || 1200) });
      return c;
    }
    function outcome(e) {
      if (e.killedDef) return '<b class="ko">' + T('rt.ko') + '</b>';
      if (e.kind === 'backfire' || e.dmgAtt > 0) return '<b class="bf">' + T('rt.backfire') + '</b>';
      if (e.dmgDef > 0) return '<b class="wd">' + T('rt.wound') + '</b>';
      return '<b class="ms">' + T('rt.miss') + '</b>';
    }
    return {
      event: function (e) {
        if (e.t === 'rtFight') {
          var f = e.faces || [0, 0], tt = e.totals || { att: f[0], def: f[1] };
          chip(e.to, 'fight' + (e.side === ME ? '.mine' : '.theirs'),
            '<span class="d20">' + f[0] + '</span><i>' + tt.att + ' : ' + tt.def + '</i><span class="d20 def">' + f[1] + '</span>' + outcome(e), e.lockMs || 1200);
          var u = V.unitEl(e.defId); if (u && e.dmgDef > 0 && u.animate) u.animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], { duration: 260 });
        } else if (e.t === 'rtCast') {
          (e.tiles || []).forEach(function (sq) { var c = chip(sq, 'tile.' + e.card, '', 700); c.style.top = V.xy(sq).y + 'px'; c.style.left = V.xy(sq).x + 'px'; });
          (e.hits || []).forEach(function (x) {
            if (x.effect === 'dmg') chip(x.sq, 'spell', x.killed ? '<b class="ko">' + T('rt.ko') + '</b>' : '<b class="wd">' + T('rt.wound') + '</b>', 1000);
            else if (x.effect === 'heal') chip(x.sq, 'spell', '<b class="hl">+❤</b>', 900);
            else if (x.effect === 'bind') chip(x.sq, 'spell', '<b class="bd">⛓</b>', 900);
          });
        } else if (e.t === 'rtKingHit') {
          var k = V.el; if (k.animate) k.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 220 });
        } else if (e.t === 'rtStreak' && e.side === ME && e.n >= 2) {
          var c2 = h('div.rt-streak', T('rt.streak', { n: e.n })); layer.appendChild(c2); live.push({ el: c2, until: performance.now() + 1400 });
        }
      },
      frame: function (now) {
        live = live.filter(function (x) { if (now < x.until) return true; if (x.el.parentNode) x.el.parentNode.removeChild(x.el); return false; });
      },
      destroy: function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }
    };
  }

  // ---------------------------------------------------------------- the screen
  var S = null;
  var screen = {};
  screen.mount = function (el, p) {
    p = p || {};
    if (!RT() || !p.rs) { A().go('hub', {}, { replace: true }); return; }
    var rs = p.rs, X = D().RT_V5;
    S = { el: el, rs: rs, meta: p.meta || {}, queue: [], seq: 0, acc: 0, last: 0, raf: 0, selCard: null, selPiece: null, drag: null,
      lastFoeCard: null, done: false, coachAt: 0, coachK: 0, kingAlarmAt: -1e9, threats: {}, toastAt: 0, rings: {} };
    var root = h('div.rt.match', { 'data-testid': 'rt' });
    el.appendChild(root);
    // top bar
    var flag = h('button.ibtn.rt-flag', { type: 'button', 'aria-label': T('rt.flag'), title: T('rt.flag'), 'data-testid': 'rt-flag' }, '⚑');
    flag.addEventListener('click', function () { A().sound('tap'); confirmSurrender(); });
    S.clock = h('div.rt-clock', { 'data-testid': 'rt-clock' }, '3:00');
    S.phase = h('div.rt-phase', { 'data-testid': 'rt-phase' });
    var emo = h('button.ibtn.rt-emo', { type: 'button', 'aria-label': T('rt.emotes'), title: T('rt.emotes') }, '💬');
    emo.addEventListener('click', function () { A().sound('tap'); emotes(); });
    root.appendChild(h('div.rt-top', flag, h('div.rt-mid', S.clock, S.phase), emo));
    // crown score row
    S.scMe = h('b.rt-sc-n', '0'); S.scFoe = h('b.rt-sc-n', '0');
    var army = function (side) { try { return ui().armyLabel(rs.s.players[side].army); } catch (e) { return side; } };
    root.appendChild(h('div.rt-score', { 'data-testid': 'rt-score', title: T('rt.score') },
      h('div.rt-sc.me', h('span.rt-crown', '♛'), h('span.rt-sc-l', T('rt.you')), S.scMe),
      h('span.rt-sc-sep', ':'),
      h('div.rt-sc.foe', S.scFoe, h('span.rt-sc-l', army(FOE)), h('span.rt-crown', '♛'))));
    // enemy strip
    S.foeCard = h('span.rt-foe-card');
    S.foeEmote = h('span.rt-bubble.foe');
    root.appendChild(h('div.rt-foe', h('span.rt-foe-l', T('rt.foe')), S.foeCard, S.foeEmote));
    // board
    S.wrap = h('div.rt-board');
    root.appendChild(S.wrap);
    S.view = BC.board.create(S.wrap, {});
    S.view.setState(rs.s);
    S.over = h('div.rt-over', { 'aria-hidden': 'true' });
    S.view.el.appendChild(S.over);
    S.alarm = h('div.rt-alarm', T('rt.kingAlarm'));
    S.wrap.appendChild(S.alarm);
    S.banner = h('div.rt-banner', T('rt.count'));
    S.wrap.appendChild(S.banner);
    S.myEmote = h('span.rt-bubble.me');
    S.wrap.appendChild(S.myEmote);
    // hand + elixir
    S.hand = h('div.rt-hand', { 'data-testid': 'rt-hand' });
    S.nextEl = h('div.rt-next');
    root.appendChild(h('div.rt-handrow', S.hand, S.nextEl));
    S.elixFill = h('div.rt-elix-fill');
    S.elixN = h('b.rt-elix-n', '5');
    S.pips = h('div.rt-pips', { title: T('rt.tokens') });
    root.appendChild(h('div.rt-elix', { 'data-testid': 'rt-elixir', title: T('rt.elixir') }, S.elixN, h('div.rt-elix-bar', S.elixFill, segs()), S.pips));
    S.coach = h('div.rt-coach');
    root.appendChild(S.coach);
    var mk = BC.field && BC.field.create ? BC.field.create : stubField;
    try { S.field = mk({ view: S.view, host: S.wrap, rs: function () { return S && S.rs; }, side: ME, T: T }); }
    catch (e) { console.warn('field', e); S.field = stubField({ view: S.view, host: S.wrap, rs: function () { return S && S.rs; }, side: ME, T: T }); }
    bindBoard();
    renderHand(true);
    layout();
    S.onResize = function () { layout(); };
    window.addEventListener('resize', S.onResize);
    S.onVis = function () { S.last = 0; };
    document.addEventListener('visibilitychange', S.onVis);
    S.raf = requestAnimationFrame(frame);
    void X;
  };
  screen.unmount = function () {
    if (!S) return;
    cancelAnimationFrame(S.raf);
    window.removeEventListener('resize', S.onResize);
    document.removeEventListener('visibilitychange', S.onVis);
    try { S.field && S.field.destroy && S.field.destroy(); } catch (e) { /* field */ }
    try { S.view && S.view.destroy(); } catch (e) { /* view */ }
    S = null;
  };
  screen.onLang = function () { if (!S) return; renderHand(true); };

  function segs() { var w = h('div.rt-elix-segs'); for (var k = 0; k < 10; k++) w.appendChild(h('i')); return w; }
  function layout() {
    if (!S) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    var desk = vw >= 900;
    var used = desk ? 44 + 34 + 26 + 104 + 34 + 28 : 44 + 34 + 26 + 100 + 34 + 30;
    var px = Math.max(240, Math.min(vw - 32, vh - used, desk ? 560 : 640));
    S.view.layout(px);
    S.el.style.setProperty('--rt-bs', S.view.bsPx + 'px');
  }

  // ---------------------------------------------------------------- driver
  function paused() { return document.hidden || !!document.querySelector('.layer:not(.out)'); }
  function frame(now) {
    if (!S) return;
    S.raf = requestAnimationFrame(frame);
    if (!S.last) S.last = now;
    var dt = Math.min(now - S.last, 250); S.last = now;
    var rs = S.rs, X = D().RT_V5;
    if (!paused() && !rs.over) {
      S.acc += dt;
      var n = 0, evs = [];
      while (S.acc >= X.TICK && n < 5 && !rs.over) {
        var inputs = S.queue.splice(0, S.queue.length).map(function (x) { x.tick = rs.tick + 1; return x; });
        var r = RT().step(rs, inputs);
        for (var k = 0; k < r.events.length; k++) evs.push(r.events[k]);
        S.acc -= X.TICK; n++;
      }
      if (n) onEvents(evs);
    }
    try { S.field.frame && S.field.frame(now); } catch (e) { /* field */ }
    hud(now);
  }
  function send(inp) { inp.side = ME; inp.seq = ++S.seq; S.queue.push(inp); }

  function onEvents(evs) {
    var V = S.view, moved = [], sync = false;
    evs.forEach(function (e) {
      try { S.field.event(e); } catch (x) { console.warn('field', x); }
      switch (e.t) {
        case 'rtMove': moved.push(e); sync = true; break;
        case 'rtFight': if (e.movedIn) moved.push({ id: e.attId, from: e.from, to: e.to }); sync = true; A().sound(e.killedDef ? 'ko' : 'hit'); break;
        case 'rtDrop': sync = true; setTimeout(function () { if (S) V.pop(e.id); }, 0); break;
        case 'rtCast': case 'rtPromo': case 'rtStatus': case 'rtBuff': sync = true; break;
        case 'rtCard': if (e.side === FOE) { S.lastFoeCard = e.card; renderFoeCard(); } else renderHand(); break;
        case 'rtReject': if (e.side === ME) reject(e.why); break;
        case 'rtKingHit': if (e.side === ME) { S.kingAlarmAt = performance.now(); A().haptic && A().haptic('heavy'); } break;
        case 'rtThreat': if (e.on) S.threats[e.targetId] = e.attId; else delete S.threats[e.targetId]; break;
        case 'rtPhase': phaseBanner(e.phase); break;
        case 'rtEmote': bubble(e.side === ME ? S.myEmote : S.foeEmote, T('rt.emote.' + e.key), e.side); break;
        case 'rtEnd': end(e); break;
      }
    });
    if (sync) {
      V.setState(S.rs.s);
      moved.forEach(function (m) { V.hop(m.id, m.from, m.to, { sound: false }); });
      if (S.selPiece && !pieceById(S.selPiece)) clearSel();
    }
  }
  function pieceById(id) { var s = S.rs.s; for (var i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].id === id) return { p: s.board[i], i: i, sq: U().idxToSq(i, s.size) }; return null; }

  // ---------------------------------------------------------------- HUD per frame
  function fmt(ms) { ms = Math.max(0, ms); var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function hud(now) {
    var rs = S.rs, X = D().RT_V5;
    var left = rs.phase === 'ot' ? X.CLOCK.ms + X.CLOCK.otMs - rs.t : rs.phase === 'count' ? X.CLOCK.ms : X.CLOCK.ms - rs.t;
    var txt = fmt(left);
    if (S.clock.textContent !== txt) S.clock.textContent = txt;
    S.clock.classList.toggle('low', rs.t > X.CLOCK.ms - 10000 && rs.phase !== 'count');
    var ph = rs.phase === 'double' ? T('rt.double') : rs.phase === 'ot' ? T('rt.ot') : '';
    if (S.phase.textContent !== ph) { S.phase.textContent = ph; S.phase.classList.toggle('on', !!ph); }
    if (S.scMe.textContent !== String(rs.score[ME])) S.scMe.textContent = rs.score[ME];
    if (S.scFoe.textContent !== String(rs.score[FOE])) S.scFoe.textContent = rs.score[FOE];
    // elixir
    var ex = rs.elix[ME] / X.ELIXIR.regenMs, el = Math.min(X.ELIXIR.max, Math.floor(ex));
    S.elixFill.style.width = (Math.min(X.ELIXIR.max, ex) / X.ELIXIR.max * 100).toFixed(1) + '%';
    if (S.elixN.textContent !== String(el)) { S.elixN.textContent = el; renderHand(); }
    var tk = Math.floor(rs.tokens[ME] + 1e-6), pipKey = tk + '/' + X.TOKENS.cap;
    if (S.pips.dataset.k !== pipKey) {
      S.pips.dataset.k = pipKey; S.pips.innerHTML = '';
      for (var k = 0; k < X.TOKENS.cap; k++) S.pips.appendChild(h('i' + (k < tk ? '.on' : '')));
    }
    // banner during the countdown
    if (rs.phase === 'count') { S.banner.textContent = T('rt.count'); S.banner.classList.add('on'); }
    else if (S.bannerUntil && now > S.bannerUntil) { S.banner.classList.remove('on'); S.bannerUntil = 0; }
    else if (!S.bannerUntil && S.banner.classList.contains('on') && !rs.over) { S.banner.textContent = T('rt.fight'); S.bannerUntil = now + 700; }
    S.alarm.classList.toggle('on', now - S.kingAlarmAt < 1600);
    rings();
    coach(now);
  }
  /** readiness rings on my pieces, the threat «!» on mine, landing / bound marks — all in my own overlay layer */
  function rings() {
    var rs = S.rs, s = rs.s, V = S.view, seen = {};
    for (var i = 0; i < s.board.length; i++) {
      var p = s.board[i]; if (!p) continue;
      var sq = U().idxToSq(i, s.size), r = S.rings[p.id];
      if (!r) { r = S.rings[p.id] = { el: h('div.rt-ring' + (p.side === ME ? '.mine' : '.theirs')), key: '' }; S.over.appendChild(r.el); }
      seen[p.id] = true;
      var xy = V.xy(sq), f = RT().ready(rs, p.id), lk = RT().locked(rs, p.id), bd = RT().bound(rs, p.id), ld = RT().landing(rs, p.id);
      var thr = !!S.threats[p.id] && p.side === ME, hold = !!rs.hold[p.id], ord = !!rs.orders[p.id], sel = S.selPiece === p.id;
      var key = sq + '|' + Math.round(f * 20) + '|' + lk + bd + ld + thr + hold + ord + sel + '|' + V.sq;
      if (key === r.key) continue;
      r.key = key;
      r.el.style.transform = 'translate(' + xy.x + 'px,' + xy.y + 'px)';
      r.el.style.width = r.el.style.height = V.sq + 'px';
      r.el.style.setProperty('--f', (f * 360).toFixed(0) + 'deg');
      r.el.className = 'rt-ring ' + (p.side === ME ? 'mine' : 'theirs') + (f >= 1 ? ' full' : '') + (lk ? ' lock' : '') + (bd ? ' bound' : '') + (ld ? ' land' : '') +
        (thr ? ' threat' : '') + (hold ? ' hold' : '') + (ord ? ' order' : '') + (sel ? ' sel' : '');
    }
    Object.keys(S.rings).forEach(function (id) { if (!seen[id]) { var r = S.rings[id]; if (r.el.parentNode) r.el.parentNode.removeChild(r.el); delete S.rings[id]; } });
  }
  function coach(now) {
    if (!S.coachAt) S.coachAt = now;
    var k = S.rs.stats[ME].cards === 0 ? 'rt.coach1' : S.rs.stats[ME].orders === 0 ? 'rt.coach2' : (now - S.coachAt < 45000 ? 'rt.coach3' : '');
    if (S.rs.phase === 'count' || S.rs.over) k = '';
    var txt = k ? T(k) : '';
    if (S.coach.textContent !== txt) { S.coach.textContent = txt; S.coach.classList.toggle('on', !!txt); }
  }
  function phaseBanner(ph) {
    if (ph === 'normal') return;
    S.banner.textContent = ph === 'double' ? T('rt.double') : ph === 'ot' ? T('rt.ot') : T('rt.duel');
    S.banner.classList.add('on'); S.bannerUntil = performance.now() + 1600;
  }
  function bubble(el, text, side) {
    if (side === FOE && A().settings.rtEnemyEmotes === false) return;
    el.textContent = text; el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('on'); }, 1800);
  }
  function reject(why) {
    var now = performance.now(); if (now - S.toastAt < 700) return; S.toastAt = now;
    var k = 'rt.reject.' + why;
    A().toast(BC.i18n && BC.i18n.has && BC.i18n.has(k) ? T(k) : T('rt.reject.other'));
  }

  // ---------------------------------------------------------------- hand
  function cardNode(id, small) {
    var C = D().RT_CARDS[id];
    return h('span.rt-card-in', h('b.rt-cost', String(C.cost)), h('span.rt-ic', { 'aria-hidden': 'true' }, C.icon || '?'), small ? null : h('span.rt-nm', T('rtc.' + id)));
  }
  function renderHand(force) {
    if (!S) return;
    var rs = S.rs, hd = RT().hand(rs, ME), el = RT().elixir(rs, ME);
    var key = hd.cards.join() + '|' + hd.next + '|' + el + '|' + S.selCard + '|' + BC.ui.lang();
    if (!force && key === S.handKey) return;
    S.handKey = key;
    S.hand.innerHTML = '';
    hd.cards.forEach(function (id, k) {
      var C = D().RT_CARDS[id], can = C.cost <= el;
      var b = h('button.rt-card' + (can ? '' : '.dim') + (S.selCard === id ? '.sel' : '') + '.t-' + C.type, { type: 'button', 'data-card': id, 'data-testid': 'rt-card-' + k,
        title: T('rtc.' + id) + ' (' + C.cost + '): ' + T('rtc.' + id + '.d'), 'aria-label': T('rtc.' + id) + ', ' + C.cost + ' ' + T('rt.elixir') }, cardNode(id));
      bindCard(b, id);
      S.hand.appendChild(b);
    });
    S.nextEl.innerHTML = '';
    if (hd.next) S.nextEl.appendChild(h('div.rt-next-in', h('span.rt-next-l', T('rt.next')), h('div.rt-card.mini', cardNode(hd.next, true))));
  }
  function renderFoeCard() {
    S.foeCard.innerHTML = '';
    if (S.lastFoeCard) S.foeCard.appendChild(h('span.rt-card.mini.foe', cardNode(S.lastFoeCard, true), h('span.rt-nm', T('rtc.' + S.lastFoeCard))));
  }
  function targetsOf(id) { return RT().cardTargets(S.rs, ME, id); }
  function pickCard(id) {
    var C = D().RT_CARDS[id];
    if (RT().elixir(S.rs, ME) < C.cost) { reject('elixir'); return; }
    var tg = targetsOf(id);
    if (tg.reason) { reject(tg.reason); return; }
    if (tg.kind === 'none') { send({ kind: 'card', card: id }); clearSel(); A().sound('tap'); return; }
    S.selCard = S.selCard === id ? null : id; S.selPiece = null;
    decorate(); renderHand(true);
  }
  function playAt(id, sq) {
    var tg = targetsOf(id), inp = { kind: 'card', card: id };
    if (tg.kind === 'squares') { if (tg.list.indexOf(sq) < 0) { reject(tg.reason || 'target'); return false; } inp.sq = sq; }
    else if (tg.kind === 'pieces') {
      var s = S.rs.s, q = s.board[U().sqToIdx(sq, s.size)];
      if (!q || tg.list.indexOf(q.id) < 0) { reject(tg.reason || 'target'); return false; }
      inp.targetId = q.id;
    }
    send(inp); A().sound('tap');
    clearSel();
    return true;
  }
  function bindCard(b, id) {
    b.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      var d = { id: id, x0: e.clientX, y0: e.clientY, on: false, ghost: null, pid: e.pointerId };
      S.drag = d;
      try { b.setPointerCapture(e.pointerId); } catch (x) { /* capture */ }
    });
    b.addEventListener('pointermove', function (e) {
      var d = S && S.drag; if (!d || d.id !== id || d.pid !== e.pointerId) return;
      if (!d.on && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) {
        d.on = true;
        S.selCard = id; decorate();
        d.ghost = h('div.rt-ghost', cardNode(id, true)); document.body.appendChild(d.ghost);
      }
      if (d.on) { d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px'; var sq = S.view.sqFromPoint(e.clientX, e.clientY); hover(sq); }
    });
    function up(e) {
      var d = S && S.drag; if (!d || d.id !== id) return;
      S.drag = null;
      if (d.ghost && d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
      hover(null);
      if (!d.on) { if (e.type === 'pointerup') pickCard(id); return; }
      var sq = e.type === 'pointerup' ? S.view.sqFromPoint(e.clientX, e.clientY) : null;
      if (sq) playAt(id, sq); else clearSel();
    }
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickCard(id); } });
    b.addEventListener('click', function (e) { if (e.detail === 0) pickCard(id); });   // keyboard / assistive click
  }
  function hover(sq) {
    if (S.hoverSq === sq) return;
    if (S.hoverSq && S.view.squares[S.hoverSq]) S.view.squares[S.hoverSq].classList.remove('rt-hover');
    S.hoverSq = sq;
    if (sq && S.view.squares[sq]) S.view.squares[sq].classList.add('rt-hover');
  }

  // ---------------------------------------------------------------- board input: orders, hold, card targets
  function decorate() {
    var V = S.view, s = S.rs.s;
    if (S.selCard) {
      var tg = targetsOf(S.selCard);
      if (tg.kind === 'squares') V.decorate({ hint: tg.list });
      else if (tg.kind === 'pieces') V.decorate({ picks: tg.list.map(function (id) { var x = pieceById(id); return x ? x.sq : null; }).filter(Boolean) });
      else V.decorate({});
      return;
    }
    if (S.selPiece) {
      var x = pieceById(S.selPiece);
      if (!x) { V.decorate({}); return; }
      var mv = BC.engine.rt.targets(s, x.i);
      V.decorate({ sel: x.sq, dots: mv.filter(function (m) { return m.type !== 'attack'; }).map(function (m) { return m.to; }),
        picks: mv.filter(function (m) { return m.type === 'attack'; }).map(function (m) { return m.to; }) });
      return;
    }
    V.decorate({});
  }
  function clearSel() { if (!S) return; S.selCard = null; S.selPiece = null; decorate(); renderHand(true); }
  function bindBoard() {
    var V = S.view, lp = null;
    V.el.addEventListener('pointerdown', function (e) {
      var sq = V.sqFromPoint(e.clientX, e.clientY); if (!sq) return;
      var s = S.rs.s, q = s.board[U().sqToIdx(sq, s.size)];
      lp = { sq: sq, x: e.clientX, y: e.clientY, fired: false, t: 0 };
      if (q && q.side === ME && !S.selCard) {
        lp.t = setTimeout(function () { lp.fired = true; send({ kind: 'hold', id: q.id }); A().sound('tap'); A().haptic && A().haptic('light'); }, 480);
      }
    });
    V.el.addEventListener('pointermove', function (e) { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 12) { clearTimeout(lp.t); } });
    V.el.addEventListener('pointerup', function (e) {
      if (!lp) return;
      clearTimeout(lp.t);
      var fired = lp.fired, sq = V.sqFromPoint(e.clientX, e.clientY) || lp.sq; lp = null;
      if (fired) return;
      tap(sq);
    });
    V.el.addEventListener('pointercancel', function () { if (lp) clearTimeout(lp.t); lp = null; });
  }
  function tap(sq) {
    if (!S || S.rs.over || S.rs.phase === 'count') return;
    var s = S.rs.s, q = s.board[U().sqToIdx(sq, s.size)];
    if (S.selCard) { playAt(S.selCard, sq); return; }
    if (S.selPiece) {
      var x = pieceById(S.selPiece);
      if (q && q.side === ME) { S.selPiece = q.id === S.selPiece ? null : q.id; decorate(); return; }
      if (x) { send({ kind: 'order', id: S.selPiece, to: sq }); A().sound('tap'); }
      S.selPiece = null; decorate();
      return;
    }
    if (q && q.side === ME) { S.selPiece = q.id; decorate(); }
  }

  // ---------------------------------------------------------------- sheets: surrender, emotes
  function confirmSurrender() {
    if (!S || S.rs.over) return;
    var sh = ui().sheet({ cls: 'rt-sheet', testid: 'rt-surrender' });
    sh.body.appendChild(h('h2.sheet-title.stroke', T('rt.surrender')));
    sh.body.appendChild(h('div.rt-sheet-row',
      ui().btn('dark', T('rt.surrenderNo'), function () { sh.close(); }),
      ui().btn('orange', T('rt.surrenderYes'), function () { sh.close(); if (!S) return; var evs = RT().surrender(S.rs, ME); onEvents(evs); }, { 'data-testid': 'rt-surrender-yes' })));
  }
  function emotes() {
    var sh = ui().sheet({ cls: 'rt-sheet' });
    sh.body.appendChild(h('h2.sheet-title.stroke', T('rt.emotes')));
    var row = h('div.rt-sheet-row.wrap');
    ['wp', 'haha', 'whoa', 'bring'].forEach(function (k) { row.appendChild(ui().btn('purple', T('rt.emote.' + k), function () { sh.close(); send({ kind: 'emote', key: k }); })); });
    sh.body.appendChild(row);
  }

  // ---------------------------------------------------------------- the end
  function end(e) {
    if (S.done) return; S.done = true;
    S.banner.textContent = (e.winner === ME ? '♛ ' : '') + T('rt.reason.' + e.reason);
    S.banner.classList.add('on', e.winner === ME ? 'win' : 'loss'); S.bannerUntil = 0;
    var rs = S.rs;
    setTimeout(function () {
      if (!S || S.rs !== rs) return;
      if (BC.match && BC.match.finishRT) BC.match.finishRT(rs, S.meta);
      else A().go('results', { state: rs.s, human: ME, win: e.winner === ME, draw: false, stats: { kos: {} }, meta: S.meta, kind: 'quick' }, { replace: true });
    }, A().speed && A().speed() === 'instant' ? 0 : 1600);
  }

  // ---------------------------------------------------------------- the deck sheet (hub chip): pick 8 of the 12 cards
  function deckSheet() {
    var st = A().settings, pick = D().rtDeck(st.rtDeck || D().RT_DECKS.default).slice();
    var sh = ui().sheet({ cls: 'rt-sheet', testid: 'rt-deck-sheet' });
    var title = h('h2.sheet-title.stroke'), grid = h('div.rt-deck-grid'), done;
    function save() { if (pick.length === D().RT_V5.DECK) { st.rtDeck = pick.slice(); A().saveSettings(); } }
    function draw() {
      title.textContent = T('rt.deck.pick') + ' · ' + pick.length + '/' + D().RT_V5.DECK;
      grid.innerHTML = '';
      D().RT_CARD_IDS.forEach(function (id) {
        var on = pick.indexOf(id) >= 0, C = D().RT_CARDS[id];
        var b = h('button.rt-card.t-' + C.type + (on ? '' : '.off'), { type: 'button', 'aria-pressed': String(on), title: T('rtc.' + id + '.d'), 'data-card': id }, cardNode(id));
        b.addEventListener('click', function () {
          A().sound('tap');
          var k = pick.indexOf(id);
          if (k >= 0) pick.splice(k, 1); else if (pick.length < D().RT_V5.DECK) pick.push(id);
          save(); draw();
        });
        grid.appendChild(b);
      });
      if (done) done.disabled = pick.length !== D().RT_V5.DECK;
    }
    function toggle(key, label) {
      var cb = h('input', { type: 'checkbox' }); cb.checked = st[key] !== false;
      cb.addEventListener('change', function () { st[key] = cb.checked; A().saveSettings(); });
      return h('label.rt-toggle', cb, h('span', ' ' + label));
    }
    sh.body.appendChild(title); sh.body.appendChild(grid);
    sh.body.appendChild(h('div.rt-sheet-row.wrap', toggle('rtAutoCards', T('rt.autoCards')), toggle('rtEnemyEmotes', T('rt.enemyEmotes'))));
    done = ui().btn('orange', T('rt.deck.done'), function () { save(); sh.close(); });
    sh.body.appendChild(h('div.rt-sheet-row', ui().btn('dark', T('rt.deck.reset'), function () { pick = D().RT_DECKS.default.slice(); save(); draw(); }), done));
    draw();
    return sh;
  }

  return { rtui: { screen: screen, stubField: stubField, deckSheet: deckSheet } };
});
