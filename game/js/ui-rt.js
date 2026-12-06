/* TIMURAJI · Battle Chess — ui-rt.js (BC.rtui): the real-time «Автобитва» screen (V5). Pure view + input on top of BC.rt.
 *
 * Driver: requestAnimationFrame, acc += min(dt, 250), at most 5 sim steps (100 ms each) per frame; paused while the tab is
 * hidden or a sheet is open. Every step's events go to boardField below, which maps them onto BC.field (js/ui-field.js):
 * the two d20 over the squares, totals, lunge, K.O. dust and "+1" into the crown, cast footprints, drops, banners, emote
 * bubbles. Fights are fire-and-forget; the board takes each new state with {hold: BC.field.busyIds()}.
 *
 * HUD (top to bottom): top bar (surrender flag, clock, phase chip, four inline emote buttons: they never pause) · crown score row (eaten pieces) · enemy strip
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
  if (!BC.engine && typeof global !== 'undefined' && global.BC) BC = global.BC;     // node tests: the shared namespace
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function T(k, v) { return BC.ui.T(k, v); }
  function RT() { return BC.rt; }
  function D() { return BC.data; }
  function U() { return BC.util; }
  function h() { return BC.ui.h.apply(null, arguments); }
  var ME = 'p1', FOE = 'p2';

  // ---------------------------------------------------------------- the field: rt events → BC.field (fights on the board)
  /* Every rt event goes through here, in order, before the board takes the new state (so a fight registers its two ids and
     V.setState(state, {hold: BC.field.busyIds()}) keeps those sprites put until the fight lets go). lateMs = how far the sim
     already is past the event (a frame that ran several ticks), so the visuals never trail the sim. Without BC.field (the
     late scripts not loaded yet) every call is skipped and the board just snaps to the state. */
  var EMOTE_KEY = { wp: 'gg', haha: 'haha', whoa: 'wow', bring: 'bring' };
  var EMOTES = ['wp', 'haha', 'whoa', 'bring'], EMOTE_ICON = { wp: '👍', haha: '😂', whoa: '😮', bring: '😤' };
  var BUFF_ICON = { charge: '⚔', hunt: '🎯', wall: '🛡', super: '⚡' };
  var BUFF_CUE = { charge: 'charge', hunt: 'select', wall: 'shield', super: 'superArm' };
  function boardField(ctx) {
    var Fd = BC.field, V = ctx.view;
    if (!Fd || !Fd.attach) return { event: function () {}, frame: function () {}, destroy: function () {}, busy: function () { return []; } };
    Fd.attach(V, { mode: 'rt', bottom: ME, crown: function (side) { return S ? (side === ME ? S.scMe : S.scFoe) : null; } });
    function pend(side, ms) {   // the crown count waits for its "+1" to land
      if (!S || (side !== ME && side !== FOE)) return;
      S.pend[side]++;
      var rs = S.rs;
      setTimeout(function () { if (S && S.rs === rs) S.pend[side] = Math.max(0, S.pend[side] - 1); }, ms);
    }
    function piecesOf(side, cls) { var out = []; ctx.rs().s.board.forEach(function (p) { if (p && p.side === side && (!cls || p.cls === cls)) out.push(p.id); }); return out; }
    return {
      busy: function () { return Fd.busyIds(); },
      event: function (e, lateMs) {
        switch (e.t) {
          case 'rtFight':
            Fd.fight(e, { mode: 'rt', lateMs: lateMs || 0, state: ctx.rs().s });
            if (e.killedDef) pend(e.side, Math.max(300, 1450 - (lateMs || 0)));
            if (e.killedAtt) pend(e.side === ME ? FOE : ME, Math.max(300, 1450 - (lateMs || 0)));
            break;
          case 'rtCast':
            Fd.cast(e);
            (e.hits || []).forEach(function (x) { if (x.killed) pend(e.side, 900); });
            break;
          case 'rtDrop':
            Fd.drop(e);
            if (e.wave && S && S.waveAt !== e.at) { S.waveAt = e.at; Fd.banner('wave'); }   // one banner per reinforcement wave
            break;
          case 'rtBuff': {
            try { A().sound(BUFF_CUE[e.kind] || 'tap'); } catch (x) { /* audio */ }
            var ids = e.targetId ? [e.targetId] : e.kind === 'charge' ? piecesOf(e.side, 'P').slice(0, 6) : piecesOf(e.side, 'K');
            ids.forEach(function (id) { Fd.float(id, BUFF_ICON[e.kind] || '✦', e.kind === 'hunt' ? 'dmg' : 'info'); });
            if (e.kind === 'super' && e.side === ME) Fd.banner('super', { name: ctx.T('rtc.super') }, { cue: 'superArm' });
            break;
          }
          case 'rtThreat':   // the ring keeps the «!» on the piece; the field draws the faint 300 ms tether
            if (e.on) { Fd.threat(e.targetId, e.attId, true); Fd.threat(e.targetId, null, false); }
            break;
          case 'rtOrder': if (e.state === 'fail' && e.side === ME) Fd.float(e.id, '?', 'miss'); break;
          case 'rtPhase':
            if (e.phase === 'double') Fd.banner('double');
            else if (e.phase === 'ot') Fd.banner('ot');
            break;
          case 'rtStreak': Fd.streak(e.side, e.n); break;
          case 'rtEmote':
            if (e.side === FOE && A().settings.rtEnemyEmotes === false) break;
            Fd.emote(e.side, EMOTE_KEY[e.key] || e.key);
            break;
          case 'rtEnd':
            if (S) S.pend = { p1: 0, p2: 0 };                           // the crown shows the final count at once
            if (e.reason === 'regicide') Fd.banner('kingFalls');
            else if (e.reason === 'value') Fd.banner('value');          // level on kills, decided by the value eaten
            else if (e.reason === 'duel' && e.duel) Fd.banner('time').then(function () { return Fd.duel(e.duel, { state: ctx.rs().s }); });   // two dice over the Kings
            else if (e.reason === 'time') Fd.banner('time');            // overtime / surrender: the end line says it
            break;
        }
      },
      countdown: function () { return Fd.countdown(3); },
      tick: function (n) { return Fd.tick(n); },
      frame: function () {},
      destroy: function () { Fd.detach(); }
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
      lastFoeCard: null, done: false, coachAt: 0, coachK: 0, kingAlarmAt: -1e9, threats: {}, toastAt: 0, rings: {}, pend: { p1: 0, p2: 0 }, counted: false, lastTick: null };
    var root = h('div.rt.match', { 'data-testid': 'rt' });
    el.appendChild(root);
    // top bar
    var flag = h('button.ibtn.rt-flag', { type: 'button', 'aria-label': T('rt.flag'), title: T('rt.flag'), 'data-testid': 'rt-flag' }, '⚑');
    flag.addEventListener('click', function () { A().sound('tap'); confirmSurrender(); });
    S.clock = h('div.rt-clock', { 'data-testid': 'rt-clock' }, '3:00');
    S.phase = h('div.rt-phase', { 'data-testid': 'rt-phase' });
    // four emote buttons right in the bar: one tap, no sheet, the match never pauses
    var emo = h('div.rt-emos', { role: 'group', 'aria-label': T('rt.emotes') });
    EMOTES.forEach(function (k) {
      var b = h('button.rt-emo', { type: 'button', 'data-emote': k, 'aria-label': T('rt.emote.' + k), title: T('rt.emote.' + k) }, EMOTE_ICON[k]);
      b.addEventListener('click', function () {
        if (!S || S.rs.over || S.rs.phase === 'count' || performance.now() - (S.emoAt || 0) < 1500) return;
        S.emoAt = performance.now(); A().sound('tap');
        send({ kind: 'emote', key: k });
        emo.classList.add('cool'); setTimeout(function () { emo.classList.remove('cool'); }, 1500);
      });
      emo.appendChild(b);
    });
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
    root.appendChild(h('div.rt-foe', h('span.rt-foe-l', T('rt.foe')), S.foeCard));
    // board
    S.wrap = h('div.rt-board');
    root.appendChild(S.wrap);
    S.view = BC.board.create(S.wrap, {});
    S.view.setState(rs.s);
    S.over = h('div.rt-over', { 'aria-hidden': 'true' });
    S.view.el.appendChild(S.over);
    S.alarm = h('div.rt-alarm', T('rt.kingAlarm'));
    S.wrap.appendChild(S.alarm);
    S.banner = h('div.rt-banner');             // the end line only (the countdown and phase banners are the field's)
    S.wrap.appendChild(S.banner);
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
    S.field = boardField({ view: S.view, host: S.wrap, rs: function () { return S && S.rs; }, side: ME, T: T });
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
      if (rs.phase === 'count' && !S.counted) { S.counted = true; S.field.countdown && S.field.countdown(); }
      var n = 0, evs = [];
      while (S.acc >= X.TICK && n < 5 && !rs.over) {
        var inputs = S.queue.splice(0, S.queue.length).map(function (x) { x.tick = rs.tick + 1; return x; });
        var r = RT().step(rs, inputs);
        for (var k = 0; k < r.events.length; k++) evs.push(r.events[k]);
        S.acc -= X.TICK; n++;
      }
      if (n) onEvents(evs);
    }
    if (rs.over && !S.done) end(rs.over);   // never strand the screen on a finished match (the end event is the usual path)
    try { S.field.frame && S.field.frame(now); } catch (e) { /* field */ }
    hud(now);
  }
  function send(inp) { inp.side = ME; inp.seq = ++S.seq; S.queue.push(inp); }

  function onEvents(evs) {
    var V = S.view, moved = [], sync = false, now = S.rs.t;
    evs.forEach(function (e) {
      try { S.field.event(e, Math.max(0, now - (e.at || now))); } catch (x) { console.warn('field', x); }
      switch (e.t) {
        case 'rtMove': moved.push(e); sync = true; break;
        case 'rtFight': sync = true; break;                    // the field plays the dice, the result and the move-in hop
        case 'rtDrop': case 'rtCast': case 'rtPromo': case 'rtStatus': case 'rtBuff': sync = true; break;
        case 'rtCard': if (e.side === FOE) { S.lastFoeCard = e.card; renderFoeCard(); } else renderHand(); break;
        case 'rtReject': if (e.side === ME) reject(e.why); break;
        case 'rtKingHit': if (e.side === ME) { S.kingAlarmAt = performance.now(); A().haptic && A().haptic('heavy'); } break;
        case 'rtThreat': if (e.on) S.threats[e.targetId] = e.attId; else delete S.threats[e.targetId]; break;
        case 'rtEnd': end(e); break;
      }
    });
    if (sync) {
      V.setState(S.rs.s, { hold: S.field.busy() });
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
    var scM = String(Math.max(0, rs.score[ME] - S.pend[ME])), scF = String(Math.max(0, rs.score[FOE] - S.pend[FOE]));
    if (S.scMe.textContent !== scM) S.scMe.textContent = scM;
    if (S.scFoe.textContent !== scF) S.scFoe.textContent = scF;
    var lead = +scM > +scF ? 'me' : +scF > +scM ? 'foe' : '';
    if (S.lead !== lead) { S.lead = lead; S.scMe.parentNode.classList.toggle('lead', lead === 'me'); S.scFoe.parentNode.classList.toggle('lead', lead === 'foe'); }
    // the last 10 s of normal time and of overtime: a faint centre tick
    var tn = rs.phase !== 'count' && !rs.over && left <= 10000 && left > 0 ? Math.ceil(left / 1000) : null;
    if (tn !== S.lastTick) { S.lastTick = tn; if (tn != null && S.field.tick) S.field.tick(tn); }
    // elixir
    var ex = rs.elix[ME] / X.ELIXIR.regenMs, el = Math.min(X.ELIXIR.max, Math.floor(ex));
    S.elixFill.style.width = (Math.min(X.ELIXIR.max, ex) / X.ELIXIR.max * 100).toFixed(1) + '%';
    if (S.elixN.textContent !== String(el)) { S.elixN.textContent = el; renderHand(); }
    var tk = Math.floor(rs.tokens[ME] + 1e-6), pipKey = tk + '/' + X.TOKENS.cap;
    if (S.pips.dataset.k !== pipKey) {
      S.pips.dataset.k = pipKey; S.pips.innerHTML = '';
      for (var k = 0; k < X.TOKENS.cap; k++) S.pips.appendChild(h('i' + (k < tk ? '.on' : '')));
    }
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
        (thr ? ' threat' : '') + (hold ? ' hold' : '') + (ord ? ' order' : '') + (sel ? ' sel' : '') + (f >= 1 && !lk && !bd && !ld && !thr && !hold && !ord && !sel ? ' idle' : '');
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
    if (S.drag) { S.handKey = null; return; }       // never swap the card buttons under a finger (the drag would lose its pointer)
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
      if (!d.on) { if (e.type === 'pointerup') pickCard(id); else renderHand(); return; }
      var sq = e.type === 'pointerup' ? S.view.sqFromPoint(e.clientX, e.clientY) : null;
      if (!sq || !playAt(id, sq)) clearSel();          // a drop off target lets go of the card (tap-tap keeps it lifted)
      renderHand();
    }
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', function (e) { if (S && S.drag && S.drag.id === id && e.type) up({ type: 'pointercancel', clientX: e.clientX, clientY: e.clientY }); });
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

  // ---------------------------------------------------------------- the surrender sheet
  function confirmSurrender() {
    if (!S || S.rs.over) return;
    var sh = ui().sheet({ cls: 'rt-sheet', testid: 'rt-surrender' });
    sh.body.appendChild(h('h2.sheet-title.stroke', T('rt.surrender')));
    sh.body.appendChild(h('div.rt-sheet-row',
      ui().btn('dark', T('rt.surrenderNo'), function () { sh.close(); }),
      ui().btn('orange', T('rt.surrenderYes'), function () { sh.close(); if (!S) return; var evs = RT().surrender(S.rs, ME); onEvents(evs); }, { 'data-testid': 'rt-surrender-yes' })));
  }

  // ---------------------------------------------------------------- the end
  function end(e) {
    if (S.done) return; S.done = true;
    var rs = S.rs, fast = A().speed && A().speed() === 'instant', lead = e.reason === 'surrender' ? 0 : e.reason === 'ot' ? 700 : e.reason === 'duel' && e.duel ? 2700 : e.reason === 'value' ? 1400 : 1100;   // after the field's King-falls / Time banner
    setTimeout(function () {
      if (!S || S.rs !== rs) return;
      S.banner.textContent = (e.winner === ME ? '♛ ' : '') + T('rt.reason.' + e.reason);
      S.banner.classList.add('on', e.winner === ME ? 'win' : 'loss');
    }, fast ? 0 : lead);
    setTimeout(function () {
      if (!S || S.rs !== rs) return;
      if (BC.match && BC.match.finishRT) BC.match.finishRT(rs, S.meta);
      else A().go('results', { state: rs.s, human: ME, win: e.winner === ME, draw: false, stats: { kos: {} }, meta: S.meta, kind: 'quick' }, { replace: true });
    }, fast ? 0 : lead + 1600);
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

  return { rtui: { screen: screen, deckSheet: deckSheet, _: { boardField: boardField, EMOTE_KEY: EMOTE_KEY, EMOTES: EMOTES } } };
});
