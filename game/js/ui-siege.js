/* TIMURAJI · Battle Chess — ui-siege.js (BC.siegeui): the «Осада» / Siege screen (V7). Pure view + input on top of BC.siege
 * (js/siege.js, the engine; this file reads it only through its public API: create/step/surrender, elixir, elixirFrac, rate,
 * reserveOf, costOf, legalDeploySquares, deployWhy, king, score, leader, clock, turn, isStatic, ready, landing, locked, pilot).
 *
 * V7 rules (owner, 2026-12-07): the King on e1 and two plain rooks on a1 / h1 that move and fight like any piece.
 * Play is turn-based: in your turn you may deploy ONE unit from the reserve, then make ONE move (an order: tap a piece, then a
 * square). A unit deployed this turn moves from your next turn. «Готово» ends the turn after a deploy (or «Пропуск» without
 * one). Manual waits for you (a subtle 20 s timer; after 5 s your King says «Делай ход или выставляй фигуру» in a speech
 * bubble; at 20 s «Ход пропущен»); Auto plays the turn for you and the coach line says what it did. Win: kill the King, or at
 * the clock more King ❤, then more material eaten.
 *
 * Driver (as js/ui-rt.js): requestAnimationFrame, acc += min(dt, 250), at most 5 sim steps (100 ms each) per frame; paused while
 * the tab is hidden or a sheet is open. Every step's events go to boardField below → BC.field (js/ui-field.js): the two d20 over
 * the squares with the technique plates (BC.techniques), the attack lane and the dark-red target, drops, banners, the V7 speech
 * bubbles. Inputs are queued and fed to the next step, so the sim stays deterministic.
 *
 * Layout, top to bottom (one size table: sizes(W, H)): top bar (⚑ surrender · clock + phase chip · King ❤ and material eaten per
 * side · ☰) · enemy strip (its reserve + its elixir) · board side to side (own ranks 1–3 tinted, the lit deploy squares, HP pills
 * under the feet of the King and of every wounded piece) · Manual | Auto switch · coach line · the turn row («Твой ход» /
 * «Ход соперника» + the timer, why the cards rest, «Готово») · your reserve (cards: portrait, cost, ×count, a return timer; a
 * rook card only while a rook is off the board) · elixir bar. Desktop: the score and the enemy strip left of the board, the turn
 * row, the reserve and the elixir right of it. Input: tap a reserve card, then a lit square (or drag the card onto it); tap your
 * piece, then a square for an order; press and hold a piece to keep it in place. */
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
  function G() { return BC.siege; }
  function D() { return BC.data; }
  function U() { return BC.util; }
  function h() { return BC.ui.h.apply(null, arguments); }
  var ME = 'p1', FOE = 'p2';
  var GLYPH = { P: '♟', N: '♞', B: '♝', Q: '♛', R: '♜', K: '♚' };
  var COST0 = { P: 1, N: 3, B: 3, R: 5, Q: 6 };
  var MAT0 = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  function cost0(cls) { var S6 = D() && D().SIEGE_V6; return (S6 && S6.COST && S6.COST[cls]) || COST0[cls]; }
  function matOf(cls) { var S6 = D() && D().SIEGE_V6; return (S6 && S6.MATERIAL && S6.MATERIAL[cls] != null) ? S6.MATERIAL[cls] : (MAT0[cls] || 0); }
  function tick() { var R = D() && D().RT_V5; return (R && R.TICK) || 100; }
  function lockMs() { var R = D() && D().RT_V5; return (R && R.FIGHT && R.FIGHT.ms) || 2400; }
  function turnMaxMs() { var S6 = D() && D().SIEGE_V6; return (S6 && S6.TURN && S6.TURN.maxMs) || 20000; }
  function other(side) { return side === 'p1' ? 'p2' : 'p1'; }
  function lang() { try { return BC.ui.lang(); } catch (e) { return 'en'; } }

  // ---------------------------------------------------------------- the technique plates of one fight (BC.techniques)
  /** platesFor(e, rs, lang) → {att, def} | null: each fighter's plate «Название · сила N» by its army, class and total */
  function platesFor(e, rs, lg) {
    var Tq = BC.techniques; if (!Tq || !e || !e.totals || !rs || !rs.s || !rs.s.players) return null;
    var defSide = other(e.side), pa = rs.s.players[e.side], pd = rs.s.players[defSide];
    if (!pa || !pd) return null;
    var L = lg || lang(), seed = String(e.fightId == null ? '' : e.fightId);
    return { att: Tq.plate(pa.army, e.attCls || 'P', e.totals.att, L, { seed: seed + 'a' }),
      def: Tq.plate(pd.army, e.defCls || 'P', e.totals.def, L, { seed: seed + 'd' }) };
  }

  // ---------------------------------------------------------------- the beat tracker (pure; tests/v6-siege-ui.test.js)
  /* One action at a time (the engine's beat queue): beatStart opens a slot (cue, then the action), rtFight dims the board
     around its two fighters, beatEnd releases every emphasis; waitOrder is a Manual side's "your turn"; pass moves the marker
     on. The tracker only keeps that state — the screen paints it (applyCalm) and the tests read it. st = {side (whose slot),
     n, kind, actor, target, focus: [ids emphasised], veil (a fight is on), veilUntil (sim ms safety net), wait: {until, ms, at} |
     null, beat (the beatStart event)}. */
  function beatTracker() {
    var st = { side: null, n: null, kind: null, actor: null, target: null, focus: [], veil: false, veilUntil: 0, wait: null, beat: null };
    function clear() { st.side = null; st.n = null; st.kind = null; st.actor = null; st.target = null; st.focus = []; st.veil = false; st.veilUntil = 0; st.wait = null; st.beat = null; }
    return {
      st: st,
      clear: clear,
      on: function (e) {
        switch (e && e.t) {
          case 'beatStart':
            clear();
            st.side = e.side; st.n = e.n; st.kind = e.kind; st.actor = e.actor || null; st.target = e.targetId || null; st.beat = e;
            st.focus = st.actor ? [st.actor] : [];
            if (st.target && e.kind === 'fight') st.focus.push(st.target);
            return 'start';
          case 'rtFight':
            st.veil = true; st.veilUntil = (e.at || 0) + (e.lockMs || lockMs()) + 1000;
            st.focus = [e.attId, e.defId].filter(Boolean);
            if (!st.actor) st.actor = e.attId;
            return 'fight';
          case 'beatEnd':
            clear();
            return 'end';
          case 'waitOrder':
            clear();
            st.side = e.side; st.n = e.n; st.wait = { until: e.until, ms: e.ms, at: e.at };
            return 'wait';
          case 'pass':
            if (st.side === e.side || st.wait) clear();
            return 'pass';
          case 'sgEnd':
            st.wait = null;
            return 'over';
        }
        return null;
      },
      /** sim-time safety net: a veil never outlives its fight (an end in the middle of a slot sends no beatEnd) */
      tick: function (t) { if (st.veil && st.veilUntil && t > st.veilUntil) { st.veil = false; st.focus = st.actor ? [st.actor] : []; return true; } return false; }
    };
  }

  // ---------------------------------------------------------------- the turn view (pure; tests/v7-siege-turn-ui.test.js)
  /** turnUI(t, me, o) → what the turn row, the cards and the board show for the engine's turn(rs) t (o = {over, count, maxMs}):
   *  {side (whose turn it reads as: in the short gap after a turn, the next side), mine, open (your deploy / move window),
   *   cards: {on, why (the short reason when off)}, end: 'done' (after a deploy) | 'pass' (none yet) | null (Manual only),
   *   born: the id of the unit deployed this turn (it moves next turn), timer: {left, frac, secs} (Manual, your turn), chip} */
  function turnUI(t, me, o) {
    o = o || {}; me = me || ME;
    var out = { side: null, mine: false, open: false, cards: { on: false, why: '' }, end: null, born: null, timer: null, chip: '' };
    if (!t || o.over || o.count || !t.side || t.phase === 'none') return out;
    var live = t.phase === 'turn' || t.phase === 'move';
    out.side = live ? t.side : t.phase === 'done' ? other(t.side) : null;
    out.mine = out.side === me;
    out.chip = out.side ? (out.mine ? 'sg.turn.mine' : 'sg.turn.them') : '';
    var own = t.side === me;
    out.open = own && t.phase === 'turn';
    if (out.open && !t.deployed) out.cards = { on: true, why: '' };
    else out.cards = { on: false, why: !own || !live ? 'sg.card.wait' : t.deployed ? 'sg.card.one' : 'sg.card.next' };
    if (out.open && t.manual) out.end = t.deployed ? 'done' : 'pass';
    if (out.open && t.deployed && t.deployed.id) out.born = t.deployed.id;
    if (out.open && t.manual && t.left != null) {
      var max = o.maxMs || turnMaxMs();
      out.timer = { left: t.left, frac: Math.max(0, Math.min(1, t.left / max)), secs: Math.max(0, Math.ceil(t.left / 1000)) };
    }
    return out;
  }
  /** turnNote(e, me, o) → what one engine event means for the turn row / coach (pure; o = {auto: your pilot is on, mine: the
   *  deploy was yours}): {say} the King's speech bubble, {flash} the turn chip for a moment, {note, v} the coach line, {sound};
   *  null when the event says nothing to the player */
  var AUTO_TAGS = { kingStrike: 1, king: 1, save: 1, win: 1, free: 1, trade: 1, quiet: 1 };
  function turnNote(e, me, o) {
    o = o || {}; me = me || ME;
    if (!e || e.side !== me) return null;
    switch (e.t) {
      case 'turnStart':
        if (e.truce) return { note: 'sg.turn.truce', ms: 3200, sound: e.manual ? 'tapReady' : null };
        return e.manual ? { sound: 'tapReady' } : null;
      case 'turnIdle': return { say: 'sg.turn.idle', who: 'king', k: e.k };
      case 'pass':
        if (e.why === 'timeout') return { flash: 'sg.turn.skipped', note: 'sg.turn.timeout', ms: 2600 };
        if (e.why === 'noMove') return { note: 'sg.turn.noMove', ms: 2200 };
        return null;
      case 'sgDeploy': return o.auto && !o.mine ? { note: 'sg.auto.deploy', cls: e.cls, ms: 2200 } : null;
      case 'beatStart': return o.auto && e.by === 'brain' ? { note: 'sg.auto.' + (AUTO_TAGS[e.chess] ? e.chess : 'quiet'), actor: e.actor, ms: 2400 } : null;
    }
    return null;
  }
  /** the King's line (V7 bubbles, BC.field.quip: never over a face, a die, a plate or another bubble) → true when it shows */
  function kingSay(field, kingId, text) {
    if (!field || !field.quip || !kingId || !text) return false;
    try { return !!field.quip(kingId, text, { talk: true, kind: 'idle', pri: 3, ms: 2600 }); } catch (e) { return false; }
  }

  // ---------------------------------------------------------------- the field: Siege events → BC.field + BC.anim (fights on the board)
  /* Every event goes through here, in order, before the board takes the new state (a fight registers its two ids at once and
     V.setState(state, {hold: BC.field.busyIds()}) keeps those sprites put until the fight lets go). lateMs = how far the sim is
     already past the event. Without BC.field (no DOM, the late scripts not loaded) the field calls are no-ops; without BC.anim
     the figures simply do not move. Figures are moved by BC.anim only (fight(…, {figs:false})), on the field's own
     timeline (BC.field._.timeline('rt', reduced, false, e.lockMs)): the lunge connects at tl.impact, a K.O. starts at tl.result.
     ctx = {view, rs(), side, T, layer() (fx layer, board px), hooks: {pend(side, ms, value), pips(id, hpBefore, ms),
     wound(id, dmg, ms), alarm(kind), flashFoe(cls), pulseCard(cls)}}. */
  var EMOTE_KEY = { wp: 'gg', haha: 'haha', whoa: 'wow', bring: 'bring' };
  var RESULT_MS = 1320, IMPACT_MS = 1240;                          // the field's rt beats at the 2400 ms lock (RT_T.impact / .result)
  function boardField(ctx) {
    var Fd = BC.field, V = ctx.view, hk = ctx.hooks || {};
    var none = function () {};
    var calm = ctx.calm || beatTracker();
    var hasFd = !!(Fd && Fd.attach), air = {};                     // air[id] = until when a dropped unit is still landing (ms)
    if (hasFd) Fd.attach(V, { mode: 'rt', bottom: ME, crown: function (side) { return ctx.crown ? ctx.crown(side) : null; } });
    function call(name) { var f = hk[name]; if (typeof f === 'function') { try { f.apply(null, Array.prototype.slice.call(arguments, 1)); } catch (x) { /* a hook */ } } }
    function An() { return BC.anim || null; }
    function reducedNow() { try { return !!(BC.app && BC.app.reducedMotion && BC.app.reducedMotion()); } catch (x) { return false; } }
    function tl(e) {
      var sc = ((e && e.lockMs) || lockMs()) / 2400;
      try { if (Fd && Fd._ && Fd._.timeline) { var t = Fd._.timeline('rt', reducedNow(), false, (e && e.lockMs) || lockMs()); if (t && t.impact != null) return t; } } catch (x) { /* field */ }
      return { impact: Math.round(IMPACT_MS * sc), result: Math.round(RESULT_MS * sc), end: Math.round(2400 * sc) };
    }
    function resultIn(e, lateMs) { return Math.max(0, tl(e).result - (lateMs || 0)); }
    function T2(k, v) { return ctx.T ? ctx.T(k, v) : k; }
    function unitOf(id) { return V && V.units && id ? V.units[id] || null : null; }
    function figOf(id) { var u = unitOf(id); return u ? u.fig : null; }
    function sqPx() { return (V && V.sq) || 48; }
    function xyOf(sq) { try { return V && V.xy && sq ? V.xy(sq) : null; } catch (x) { return null; } }
    function centre(sq) { var p = xyOf(sq), s = sqPx(); return p ? { x: p.x + s / 2, y: p.y + s * 0.62 } : null; }
    function feet(sq) { var p = xyOf(sq), s = sqPx(); return p ? { x: p.x + s / 2, y: p.y + s * 0.86 } : null; }
    function vec(a, b) { var pa = xyOf(a), pb = xyOf(b); if (!pa || !pb) return { x: 0, y: -1 }; var dx = pb.x - pa.x, dy = pb.y - pa.y, L = Math.sqrt(dx * dx + dy * dy) || 1; return { x: dx / L, y: dy / L }; }
    function layer() { return ctx.layer ? ctx.layer() : (V && V.fxLayer) || null; }
    function sqOfId(id) { var u = unitOf(id); return u ? u.sqName : null; }
    /** pathPx(from, path, to) → px offsets of every crossed square relative to the destination (first = the old square, last 0,0) */
    function pathPx(from, path, to) {
      var t = xyOf(to); if (!t) return null;
      var sqs = [from].concat((path || []).filter(function (q) { return q !== to; })).concat([to]), out = [];
      sqs.forEach(function (q) { var p = xyOf(q); if (p) out.push({ x: p.x - t.x, y: p.y - t.y }); });
      return out.length >= 2 ? out : null;
    }
    function walkUnit(id, from, path, to, ms) {
      var u = unitOf(id), a = An(); if (!u || !a || !(ms > 60)) return;
      var px = pathPx(from, path, to); if (!px) return;
      try { a.walk(u.fig, px, { ms: ms, facing: u.el && u.el.classList && u.el.classList.contains('face-l') ? -1 : 1, sq: sqPx(), with: [u.shadow] }); } catch (x) { /* anim */ }
    }
    var api = {
      calm: calm,
      busy: function () { return hasFd ? Fd.busyIds() : []; },
      /** the board just took the new state: FLIP walks for this batch's moves, the drops of new pieces */
      after: function (moved, drops, lateOf) {
        (moved || []).forEach(function (m) {
          var b = m.beat, late = lateOf(m.e), dur = b && b.durMs ? b.durMs : 1200, tail = (An() && An().T.walk.tailMs) || 100;
          walkUnit(m.e.id, m.e.from, b && b.actor === m.e.id ? b.path : null, m.e.to, dur - tail - late);
        });
        if (hasFd && Fd.plateDodge) {                                  // a unit landing / arriving under a technique plate: the plate goes
          (drops || []).forEach(function (e) { try { Fd.plateDodge(e.id, { air: true }); } catch (x) { /* field */ } });
          (moved || []).forEach(function (m) { try { Fd.plateDodge(m.e.id); } catch (x) { /* field */ } });
        }
        (drops || []).forEach(function (e) {
          air[e.id] = Date.now() + Math.max(200, (e.landMs || 1200) - lateOf(e)) + 150;
          var u = unitOf(e.id), a = An(); if (!u || !a) return;
          var ms = Math.max(200, (e.landMs || 1200) - lateOf(e));
          try { a.deploy(u.fig, { ms: ms, sq: sqPx(), layer: layer(), at: feet(e.to) }); } catch (x) { /* anim */ }
        });
        // V7 talk: a newcomer sometimes calls out once it has landed, the nearest enemy answers (BC.field.talkDeploy)
        if (hasFd && Fd.talkDeploy) (drops || []).forEach(function (e) { try { Fd.talkDeploy(e.id, { delay: Math.max(200, (e.landMs || 1200) - lateOf(e)) + 250 }); } catch (x) { /* field */ } });
      },
      event: function (e, lateMs) {
        var rs = ctx.rs ? ctx.rs() : null, a = An(), late = lateMs || 0;
        calm.on(e);
        switch (e.t) {
          case 'beatStart': {
            var cueMs = Math.max(0, (e.cueMs || 0) - late);
            if (a && cueMs > 40) { try { a.cue(figOf(e.actor), cueMs); } catch (x) { /* anim */ } }
            break;
          }
          case 'beatEnd': {
            var fa = figOf(e.actor);
            if (a && fa) { try { a.settle(fa); } catch (x) { /* anim */ } }
            break;
          }
          case 'rtFight': {
            if (hasFd) {
              var pr = Fd.fight(e, { mode: 'rt', lateMs: late, state: rs && rs.s, plates: platesFor(e, rs), figs: false,
                air: function () { var t = Date.now(); return Object.keys(air).filter(function (id) { if (air[id] > t) return true; delete air[id]; return false; }); } });
              if (pr && pr.then) pr.then(function (f) {
                // a melee K.O. moved the attacker in: the field let go and the board snapped it; a short FLIP hop finishes the step
                if (e.movedIn && e.kind === 'ko' && !e.ranged && f && sqOfId(e.attId) === e.to) walkUnit(e.attId, e.from, null, e.to, 380);
              });
            }
            if (a) fightAnim(e, late);
            // V7: every piece can be wounded — its HP pill keeps the old count until the fight's result lands (the King: rtKingHit)
            if (e.dmgDef > 0 && !e.killedDef && e.defCls !== 'K') call('wound', e.defId, e.dmgDef, resultIn(e, late));
            if (e.dmgAtt > 0 && !e.killedAtt && e.attCls !== 'K') call('wound', e.attId, e.dmgAtt, resultIn(e, late));
            if (e.killedDef && e.defCls !== 'K') call('pend', e.side, Math.max(300, 1450 - late), matOf(e.defCls));
            if (e.killedAtt && e.attCls !== 'K') call('pend', other(e.side), Math.max(300, 1450 - late), matOf(e.attCls));
            break;
          }
          case 'rtDrop': try { BC.app.sound('dust'); } catch (x) { /* audio */ } break;   // the drop itself: after() → BC.anim.deploy
          case 'rtOrder': if (e.state === 'fail' && e.side === ME && hasFd) Fd.float(e.id, '?', 'miss'); break;
          case 'rtStreak': if (hasFd) Fd.streak(e.side, e.n); break;
          case 'rtEmote':
            if (e.side === FOE && BC.app && BC.app.settings && BC.app.settings.rtEnemyEmotes === false) break;
            if (hasFd) Fd.emote(e.side, EMOTE_KEY[e.key] || e.key);
            break;
          case 'rtKingHit': {
            var kg = rs && G() ? safe(function () { return G().king(rs, e.side); }, null) : null, kid = kg && kg.id, imp = Math.max(0, tl(e).impact - late);
            call('pips', kid, (e.hp || 0) + 1, resultIn(e, late));
            if (a && kid) {
              var away = { x: 0, y: e.side === ME ? 1 : -1 };
              try { a.king(figOf(kid), 'flinch', { delay: imp, away: away, sq: sqPx() }); } catch (x) { /* anim */ }
              if ((e.hp || 0) <= 0) { try { a.king(figOf(kid), 'fall', { delay: resultIn(e, late), away: away, sq: sqPx() }); } catch (x) { /* anim */ } }
            }
            if (e.side === ME) call('alarm', 'king');
            else if (hasFd) setTimeout(function () { Fd.banner('kingHit', null, { text: T2('sg.b.kingHit'), cls: 'time', pri: 4, ms: 1000 }); }, resultIn(e, late));
            break;
          }
          case 'sgFall':                                              // V7: a fallen rook goes back to the reserve like any unit
            if (e.cls === 'R' && e.side === ME && hasFd) setTimeout(function () { Fd.banner('rookLost', null, { text: T2('sg.b.rookLost'), cls: 'time', pri: 3, ms: 1300 }); }, Math.max(0, 1500 - late));
            break;
          case 'sgPhase':
            if (!hasFd) break;
            if (e.phase === 'rush') Fd.banner('rush', null, { text: T2('sg.b.rush'), cls: 'double', pri: 4, ms: 1300, cue: 'phaseMayhem' });
            else if (e.phase === 'ot') Fd.banner('ot', null, { text: T2('sg.b.ot'), pri: 5, ms: 1500 });
            break;
          case 'sgDeploy': if (e.side === FOE) call('flashFoe', e.cls); break;
          case 'sgReturn': if (e.side === ME) call('pulseCard', e.cls); break;
          case 'sgEnd': {
            call('pend', null, 0);
            var hold = Math.max(0, (e.holdMs || 0) - late);
            if (!hasFd) break;
            setTimeout(function () {
              if (e.reason === 'regicide') Fd.banner('kingFalls');
              else if (e.reason === 'timeKing' || e.reason === 'timeEaten') Fd.banner('time');
              else if (e.reason === 'draw') Fd.banner('draw', null, { text: T2('sg.b.draw'), cls: 'time', pri: 5, ms: 1100, cue: 'timeUp' });
            }, hold);
            break;
          }
        }
      },
      countdown: function () { return hasFd ? Fd.countdown(3) : null; },
      tick: function (n) { return hasFd ? Fd.tick(n) : null; },
      frame: none,
      destroy: function () { if (hasFd) Fd.detach(); }
    };
    /** the figures of one fight on the field's clock: attack (lunge / recoil + streak) → hit / stumble at the impact → K.O. at the
     *  result; the King reacts through rtKingHit (flinch / fall) */
    function fightAnim(e, late) {
      var a = An(), t = tl(e), imp = t.impact - late, res = Math.max(0, t.result - late), s = sqPx();
      var att = figOf(e.attId), def = figOf(e.defId), v = vec(e.from, e.to);
      var kind = e.ranged ? 'ranged' : 'melee';
      var ca = centre(e.from), cb = centre(e.to);
      var defStatic = e.defCls === 'K', attStatic = e.attCls === 'K';
      var back = { x: -v.x, y: -v.y };
      try {
        if (imp > 0) a.attack(att, def, kind, { contactAt: imp, vec: v, lane: ca && cb ? [ca, cb] : null, sq: s, layer: layer(), at: cb });
        if (e.kind === 'ko' && !defStatic) {
          a.hit(def, { from: v, tone: 'red', delay: Math.max(0, imp), sq: s });
          a.ko(def, { away: v, delay: res, sq: s, layer: layer(), at: feet(e.to) });
        } else if (e.kind === 'wound' && !defStatic) a.hit(def, { from: v, tone: 'white', delay: Math.max(0, imp), sq: s });
        else if (e.kind === 'miss' && !attStatic) a.stumble(att, { away: back, delay: res, sq: s });
        else if (e.kind === 'backfire' && !attStatic) {
          a.hit(att, { from: back, tone: e.killedAtt ? 'red' : 'white', delay: Math.max(0, imp), sq: s });
          if (e.killedAtt) a.ko(att, { away: back, delay: res, sq: s, layer: layer(), at: feet(e.from) });
          else a.stumble(att, { away: back, delay: res, sq: s });
        }
      } catch (x) { /* anim */ }
    }
    return api;
  }

  // ---------------------------------------------------------------- the size table (pure; tests/v6-siege-ui.test.js)
  /** sizes(W, H) → {desk, bp, board, top, foe, pilot, coach, turn, reserve, elix, gap, pad, side}. Phones: the board side to side
   *  (W − 8, the Classic rule) unless the height cannot hold it; rows in px (7 gaps between the 8 rows); spare height first grows
   *  the reserve cards (≤ +36), the rest centres the column. Desktop: min(720, H − 150, W − 2·300 − 40) with the score and enemy
   *  strip left, the turn row, the reserve and the elixir right. */
  function sizes(W, H) {
    if (W >= 900 && H >= 560) {
      var bsD = Math.max(240, Math.min(720, H - 150, W - 2 * 300 - 40));
      return { desk: true, bp: 'd', board: bsD, top: 48, foe: 0, pilot: 40, coach: 20, turn: 40, reserve: 0, elix: 34, gap: 8, pad: 8, side: 300 };
    }
    var bp = H <= 700 ? 's' : (H <= 760 ? 'm' : 'l');
    var t = { s: { top: 40, foe: 26, pilot: 32, coach: 16, turn: 28, reserve: 72, elix: 26, gap: 4, pad: 8 },
      m: { top: 44, foe: 28, pilot: 34, coach: 18, turn: 30, reserve: 84, elix: 28, gap: 5, pad: 10 },
      l: { top: 44, foe: 30, pilot: 38, coach: 20, turn: 34, reserve: 96, elix: 32, gap: 8, pad: 12 } }[bp];
    var used = t.top + t.foe + t.pilot + t.coach + t.turn + t.reserve + t.elix + 7 * t.gap + t.pad;
    var bs = Math.max(240, Math.min(W - 8, H - used));
    var spare = Math.max(0, H - used - Math.floor(bs / 8) * 8);
    return { desk: false, bp: bp, board: bs, top: t.top, foe: t.foe, pilot: t.pilot, coach: t.coach, turn: t.turn, reserve: t.reserve + Math.min(36, Math.floor(spare / 2)),
      elix: t.elix, gap: t.gap, pad: t.pad, side: 0 };
  }

  // ---------------------------------------------------------------- the screen
  var S = null;
  var screen = {};
  screen.mount = function (el, p) {
    p = p || {};
    if (!G() || !p.rs) { A().go('hub', {}, { replace: true }); return; }
    var rs = p.rs;
    S = { el: el, rs: rs, meta: p.meta || {}, queue: [], seq: 0, acc: 0, last: 0, raf: 0, selCls: null, selPiece: null, drag: null, done: false,
      coachAt: 0, tipAt: -1e9, tipCheck: -1e9, tipSeen: {}, tip: null, coachLast: 0, kingAlarmAt: -1e9, toastAt: 0, marks: {}, pend: { p1: 0, p2: 0 }, counted: false, lastTick: null,
      pips: {}, lag: {}, cards: {}, foeChips: {}, deployed: 0, staticAt: 0, idles: {}, focusIds: [], animPaused: false, calmKey: '',
      tu: null, note: null, flash: null, myDeployN: null, endSent: null, bornId: null, bornToast: null, boardVer: 0, eligKey: '', chipKey: '', endKey: '',
      pilotLocal: A().settings.rtPilot !== false, pilotWant: null, pilotTries: 0, pilotSentTick: -1 };
    var root = h('div.sg.match', { 'data-testid': 'siege' });
    S.root = root;
    el.appendChild(root);
    // top bar: ⚑ · clock + phase · the score (King ❤ + material eaten per side) · ☰
    var flag = h('button.ibtn.sg-flag', { type: 'button', 'aria-label': T('rt.flag'), title: T('rt.flag'), 'data-testid': 'sg-flag' }, '⚑');
    flag.addEventListener('click', function () { A().sound('tap'); confirmSurrender(); });
    S.clock = h('div.sg-clock', { 'data-testid': 'sg-clock' }, '4:00');
    S.phase = h('div.sg-phase', { 'data-testid': 'sg-phase' });
    var menuB = ui().menuButton ? ui().menuButton(function () { return { kind: 'siege', onQuit: quit, onHowto: function () { howto(false); } }; }) : null;
    if (menuB) menuB.classList.add('sg-menu');
    S.score = scoreRow();
    root.appendChild(h('div.sg-top', h('div.sg-tl', flag, h('div.sg-mid', S.clock, S.phase)), S.score.el, h('div.sg-tr', menuB)));
    var sideL = h('div.sg-side.sg-side-l'), center = h('div.sg-center'), sideR = h('div.sg-side.sg-side-r');
    root.appendChild(sideL); root.appendChild(center); root.appendChild(sideR);
    // enemy strip: its reserve (counts, return timers) + its elixir
    sideL.appendChild(foeStrip());
    // board
    S.wrap = h('div.sg-board', { 'data-testid': 'sg-board' });
    center.appendChild(S.wrap);
    S.view = BC.board.create(S.wrap, {});
    S.view.setState(rs.s);
    S.own = h('div.sg-own', { 'aria-hidden': 'true' });             // own ranks 1–3, under the troops
    try { S.view.ringLayer().appendChild(S.own); } catch (e) { S.view.el.appendChild(S.own); }
    S.veil = h('div.sg-veil', { 'aria-hidden': 'true' });            // visual calm: the board dims 15 % around a live fight
    S.view.el.appendChild(S.veil);
    S.over = h('div.sg-over', { 'aria-hidden': 'true' });
    S.view.el.appendChild(S.over);
    S.edge = h('div.sg-edge', { 'aria-hidden': 'true' });            // the turn marker: a soft glow on the side to move
    S.view.el.appendChild(S.edge);
    S.calm = beatTracker();
    S.alarm = h('div.sg-alarm');
    S.wrap.appendChild(S.alarm);
    S.banner = h('div.sg-banner');
    S.wrap.appendChild(S.banner);
    center.appendChild(pilotRow());
    S.coach = h('div.sg-coach', { 'aria-live': 'polite', 'data-testid': 'sg-coach' });
    center.appendChild(S.coach);
    // the turn row (your turn / theirs + the timer · why the cards rest · «Готово»), your reserve + elixir
    sideR.appendChild(turnRow());
    S.reserve = h('div.sg-reserve', { 'data-testid': 'sg-reserve', role: 'group', 'aria-label': T('sg.reserve') });
    sideR.appendChild(S.reserve);
    S.elixFill = h('div.sg-elix-fill'); S.elixN = h('b.sg-elix-n', '5');
    S.elixX2 = h('span.sg-elix-x2', '×2'); S.elixCu = h('span.sg-elix-cu', { title: T('sg.catchUp') }, '▲');
    S.elixRow = h('div.sg-elix', { 'data-testid': 'sg-elixir', title: T('sg.elixir') }, S.elixN, h('div.sg-elix-bar', S.elixFill, segs()), S.elixX2, S.elixCu);
    sideR.appendChild(S.elixRow);
    if (!S.pilotLocal && !(hasPilot() && S.rs.pilot[ME] === false)) { S.pilotWant = false; sendPilot(false); }
    S.field = boardField({ view: S.view, rs: function () { return S && S.rs; }, side: ME, T: T, calm: S.calm, crown: function (side) { return S ? S.score.n[side] : null; },
      layer: function () { return S && S.view ? S.view.fxLayer : null; },
      hooks: { pend: pend, pips: lagPips, wound: woundPips, alarm: alarm, flashFoe: flashFoe, pulseCard: pulseCard } });
    if (BC.anim) { try { BC.anim.bind(S.view.el); } catch (e) { /* anim */ } }
    idles();
    bindBoard();
    renderReserve(true);
    layout();
    S.onResize = function () { layout(); };
    window.addEventListener('resize', S.onResize);
    S.onVis = function () { S.last = 0; };
    document.addEventListener('visibilitychange', S.onVis);
    S.raf = requestAnimationFrame(frame);
    var pr = A().progress;
    if (pr && !(pr.hints && pr.hints.siegeHowto)) { pr.hints = pr.hints || {}; pr.hints.siegeHowto = true; try { A().saveProgress(); } catch (e) { /* storage */ } howto(true); }
  };
  screen.unmount = function () {
    if (!S) return;
    cancelAnimationFrame(S.raf);
    window.removeEventListener('resize', S.onResize);
    document.removeEventListener('visibilitychange', S.onVis);
    if (S.drag && S.drag.ghost && S.drag.ghost.parentNode) S.drag.ghost.parentNode.removeChild(S.drag.ghost);
    Object.keys(S.idles).forEach(function (id) { try { S.idles[id].stop(); } catch (e) { /* gone */ } });
    if (BC.anim) { try { BC.anim.clear(); } catch (e) { /* anim */ } }
    try { S.field && S.field.destroy && S.field.destroy(); } catch (e) { /* field */ }
    try { S.view && S.view.destroy(); } catch (e) { /* view */ }
    S = null;
  };
  screen.onLang = function () { if (!S) return; renderReserve(true); paintPilot(true); renderFoe(true); S.coach.textContent = ''; S.chipKey = ''; S.endKey = ''; };

  function segs() { var w = h('div.sg-elix-segs'); for (var k = 0; k < 10; k++) w.appendChild(h('i')); return w; }
  function layout() {
    if (!S) return;
    var z = sizes(window.innerWidth, window.innerHeight), st = S.root.style;
    S.root.classList.toggle('desk', z.desk);
    ['s', 'm', 'l', 'd'].forEach(function (b) { S.root.classList.toggle('sg-' + b, z.bp === b); });
    ['top', 'foe', 'pilot', 'coach', 'turn', 'reserve', 'elix', 'gap', 'pad', 'side'].forEach(function (k) { st.setProperty('--sg-' + k, z[k] + 'px'); });
    S.view.layout(z.board);
    st.setProperty('--sg-bs', S.view.bsPx + 'px');
    S.el.style.setProperty('--sg-bs', S.view.bsPx + 'px');
    var sq = S.view.sq || S.view.bsPx / 8;
    S.own.style.top = (5 * sq) + 'px'; S.own.style.height = (3 * sq) + 'px';
  }

  // ---------------------------------------------------------------- the score row: King ❤ + material eaten, per side
  function scoreRow() {
    var o = { el: null, n: {}, hp: {} };
    function side(sd) {
      o.n[sd] = h('b.sg-sc-n', { 'data-testid': 'sg-eaten-' + sd }, '0');
      o.hp[sd] = h('span.sg-sc-hp', { 'data-testid': 'sg-kinghp-' + sd }, h('i', '❤'), h('i', '❤'));
      return h('div.sg-sc.' + (sd === ME ? 'me' : 'foe'), sd === ME ? [o.hp[sd], o.n[sd]] : [o.n[sd], o.hp[sd]]);
    }
    o.el = h('div.sg-score', { 'data-testid': 'sg-score', title: T('sg.score') }, side(ME), h('span.sg-sc-sep', ':'), side(FOE));
    return o;
  }
  function pend(side, ms, v) {                                       // the eaten value waits for its K.O. to land
    if (!S) return;
    if (side == null) { S.pend = { p1: 0, p2: 0 }; return; }
    var add = v != null ? v : 1;
    S.pend[side] += add;
    var rs = S.rs;
    setTimeout(function () { if (S && S.rs === rs) S.pend[side] = Math.max(0, S.pend[side] - add); }, ms);
  }

  // ---------------------------------------------------------------- the enemy strip: its reserve (visible) + elixir
  /** a reserve row to show: a rook only while one is off the board (in the reserve or on its way back) */
  function shownRow(r) { return r && (r.cls !== 'R' || r.n > 0 || (r.back && r.back.length > 0)); }
  function foeStrip() {
    S.foeRow = h('div.sg-foe-res');
    S.foeElixN = h('b.sg-foe-n', '5'); S.foeElixFill = h('i.sg-foe-fill');
    S.foeEl = h('div.sg-foe', { 'data-testid': 'sg-foe', title: T('sg.foeReserve') },
      h('span.sg-foe-l', T('sg.foe')), S.foeRow, h('div.sg-foe-elix', { title: T('sg.elixir') }, S.foeElixN, h('span.sg-foe-bar', S.foeElixFill)));
    renderFoe(true);
    return S.foeEl;
  }
  function renderFoe(force) {
    if (!S || !S.foeRow) return;
    var rows = safe(function () { return G().reserveOf(S.rs, FOE); }, []).filter(shownRow);
    var key = rows.map(function (r) { return r.cls + r.n + ':' + backSecs(r); }).join('|') + '|' + lang();
    if (!force && key === S.foeKey) return;
    S.foeKey = key; S.foeRow.innerHTML = ''; S.foeChips = {};
    rows.forEach(function (r) {
      var bs = backSecs(r);
      var c = h('span.sg-fchip' + (r.n ? '' : '.out'), { 'data-cls': r.cls, title: T('cls.' + r.cls) + ' ×' + r.n },
        h('span.sg-fg', GLYPH[r.cls]), h('b', '×' + r.n), bs != null ? h('small.sg-fback', T('sg.backIn', { n: bs })) : null);
      S.foeChips[r.cls] = c; S.foeRow.appendChild(c);
    });
  }
  function flashFoe(cls) {
    var c = S && S.foeChips[cls]; if (!c || !c.animate) return;
    c.animate([{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.18)', filter: 'brightness(1.8)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 420 });
  }
  function backSecs(r) {
    var back = S && r && r.back ? r.back.filter(function (b) { return b.at > 0 && b.at > S.rs.t; }) : [];   // backAt 0 = ready
    if (!back.length) return null;
    var at = Math.min.apply(null, back.map(function (b) { return b.at; }));
    return Math.max(1, Math.ceil((at - S.rs.t) / 1000));
  }
  function safe(fn, dflt) { try { var v = fn(); return v == null ? dflt : v; } catch (e) { return dflt; } }

  // ---------------------------------------------------------------- the Manual | Auto switch (V5b, the same BC input {kind:'pilot'})
  function pilotRow() {
    S.pilotBtns = {};
    var seg = h('div.seg.sg-pilot-seg', { role: 'group', 'aria-label': T('rt.pilot') });
    ['manual', 'auto'].forEach(function (v) {
      var b = h('button.seg-b', { type: 'button', 'data-v': v, 'data-testid': 'sg-pilot-' + v, 'aria-pressed': 'false' }, h('span.sg-pilot-l'));
      b.addEventListener('click', function () { setPilot(v === 'auto'); });
      S.pilotBtns[v] = b; seg.appendChild(b);
    });
    S.pilotEl = h('div.sg-pilot', { 'data-testid': 'sg-pilot', 'data-mode': '' }, seg);
    paintPilot(true);
    return S.pilotEl;
  }
  function hasPilot() { var p = S.rs.pilot; return !!(p && typeof p[ME] === 'boolean'); }
  function pilotOn() { if (S.pilotWant != null) return S.pilotWant; return hasPilot() ? S.rs.pilot[ME] : S.pilotLocal; }
  function sendPilot(on) {
    S.queue = S.queue.filter(function (x) { return x.kind !== 'pilot'; });
    send({ kind: 'pilot', on: !!on });
    S.pilotTries++; S.pilotSentTick = S.rs.tick;
  }
  function setPilot(on) {
    if (!S || S.rs.over) return;
    on = !!on;
    A().sound('tap');
    S.pilotLocal = on;
    try { A().settings.rtPilot = on; A().saveSettings(); } catch (e) { /* storage */ }
    if (S.pilotWant == null && hasPilot() && S.rs.pilot[ME] === on) { paintPilot(); return; }
    S.pilotWant = on; S.pilotTries = 0;
    sendPilot(on);
    if (on && S.selPiece) clearSel();
    paintPilot();
    try { A().toast(T(on ? 'rt.pilot.toastAuto' : 'rt.pilot.toastManual')); } catch (e) { /* no toast box */ }
  }
  function syncPilot() {
    if (S.pilotWant != null && hasPilot()) {
      var queued = S.queue.some(function (x) { return x.kind === 'pilot'; });
      if (S.rs.pilot[ME] === S.pilotWant) S.pilotWant = null;
      else if (!queued && S.rs.tick > S.pilotSentTick && S.rs.phase !== 'count') { if (S.pilotTries < 3) sendPilot(S.pilotWant); else S.pilotWant = null; }
    } else if (S.pilotWant != null && !hasPilot() && S.rs.tick > S.pilotSentTick) S.pilotWant = null;
    paintPilot();
  }
  function paintPilot(force) {
    if (!S || !S.pilotEl) return;
    var mode = pilotOn() ? 'auto' : 'manual';
    if (force) {
      S.pilotEl.querySelector('.sg-pilot-seg').setAttribute('aria-label', T('rt.pilot'));
      ['manual', 'auto'].forEach(function (v) { var b = S.pilotBtns[v]; b.querySelector('.sg-pilot-l').textContent = T('rt.pilot.' + v); b.setAttribute('title', T('rt.pilot.' + v + '.d')); });
    }
    if (!force && S.pilotEl.dataset.mode === mode) return;
    S.pilotEl.dataset.mode = mode;
    S.root.classList.toggle('manual', mode === 'manual');
    ['manual', 'auto'].forEach(function (v) { S.pilotBtns[v].setAttribute('aria-pressed', String(v === mode)); });
  }

  // ---------------------------------------------------------------- the turn row: whose turn (+ the timer) · why the cards rest · «Готово»
  function turnRow() {
    S.tLab = h('span.sg-tlab'); S.tSec = h('b.sg-tsec'); S.tBar = h('i');
    S.tChip = h('div.sg-tchip', { 'data-testid': 'sg-turn', role: 'status' }, h('i.sg-tdot', { 'aria-hidden': 'true' }), S.tLab, S.tSec, h('span.sg-tbar', { 'aria-hidden': 'true' }, S.tBar));
    S.tWhy = h('span.sg-twhy', { 'data-testid': 'sg-turn-why' });
    S.endBtn = h('button.sg-end', { type: 'button', 'data-testid': 'sg-end', disabled: 'disabled' });
    S.endBtn.addEventListener('click', function () { endTurn(); });
    S.turnEl = h('div.sg-turnrow', { 'data-testid': 'sg-turnrow' }, S.tChip, S.tWhy, S.endBtn);
    return S.turnEl;
  }
  function turnNow() {
    var t = safe(function () { return G().turn(S.rs); }, null);
    return turnUI(t, ME, { over: !!S.rs.over, count: S.rs.phase === 'count', maxMs: turnMaxMs() });
  }
  /** «Готово» / «Пропуск»: ends your turn now (after a deploy, or with nothing done) → {kind:'endTurn'} */
  function endTurn() {
    if (!S || S.rs.over) return false;
    var t = safe(function () { return G().turn(S.rs); }, null), u = turnNow();
    if (!u.end) { reject('turn'); return false; }
    if (S.queue.some(function (x) { return x.kind === 'endTurn'; })) return false;
    send({ kind: 'endTurn' });
    S.endSent = t ? t.n : null;
    try { A().sound('tap'); } catch (e) { /* audio */ }
    if (S.selCls || S.selPiece) clearSel();
    paintTurn(performance.now());
    return true;
  }
  function paintTurn(now) {
    if (!S || !S.tChip) return;
    var t = safe(function () { return G().turn(S.rs); }, null), u = S.tu = turnNow();
    if (S.endSent != null && t && S.endSent === t.n && u.end) u.end = null;           // the click is on its way
    var fl = S.flash && now < S.flash.until ? S.flash : null;
    var lab = fl ? T(fl.k) : u.chip ? T(u.chip) : '';
    var secs = u.timer && u.timer.secs <= 10 ? u.timer.secs : null;
    var key = [lab, u.mine ? 1 : 0, fl ? 1 : 0, secs, u.side, u.open ? 1 : 0, lang()].join('|');
    if (key !== S.chipKey) {
      S.chipKey = key;
      S.tLab.textContent = lab;
      S.tSec.textContent = secs != null ? T('sg.backIn', { n: secs }) : '';
      S.tChip.classList.toggle('on', !!lab);
      S.tChip.classList.toggle('mine', !fl && u.mine);
      S.tChip.classList.toggle('foe', !fl && !!u.side && !u.mine);
      S.tChip.classList.toggle('flash', !!fl);
      S.tChip.classList.toggle('low', secs != null && secs <= 5);
      S.tChip.classList.toggle('timed', !!u.timer);
      S.tChip.setAttribute('title', u.timer ? T('sg.turn.left', { n: u.timer.secs }) : lab);
      S.root.classList.toggle('sg-turn-p1', u.side === 'p1');
      S.root.classList.toggle('sg-turn-p2', u.side === 'p2');
      S.root.classList.toggle('sg-myturn', u.open);
    }
    var w = u.timer ? u.timer.frac.toFixed(3) : '0';
    if (S.tBar.dataset.w !== w) { S.tBar.dataset.w = w; S.tBar.style.transform = 'scaleX(' + w + ')'; }
    var why = u.cards.why && !S.rs.over ? T(u.cards.why) : '';
    if (S.tWhy.textContent !== why) S.tWhy.textContent = why;
    var ek = (u.end || '') + '|' + lang();
    if (ek !== S.endKey) {
      S.endKey = ek;
      S.endBtn.textContent = u.end ? T(u.end === 'done' ? 'sg.done' : 'sg.pass') : '';
      S.endBtn.classList.toggle('on', !!u.end);
      S.endBtn.classList.toggle('go', u.end === 'done');
      S.endBtn.disabled = !u.end;
      var tt = T('sg.endTurn') + (u.end === 'pass' ? ': ' + T('sg.endTurn.hint') : '');
      S.endBtn.setAttribute('title', tt); S.endBtn.setAttribute('aria-label', tt);
    }
    S.root.classList.toggle('sg-deployed', !!u.born);
    // the unit deployed this turn: it moves from your next turn (a quiet dashed ring, a desaturated figure)
    if (S.bornId !== u.born) {
      var V = S.view;
      if (S.bornId && V.units[S.bornId]) V.units[S.bornId].el.classList.remove('sg-born');
      S.bornId = u.born;
    }
    if (u.born && S.view.units[u.born] && !S.view.units[u.born].el.classList.contains('sg-born')) S.view.units[u.born].el.classList.add('sg-born');
    // your movable pieces, while your Manual turn is open
    var ek2 = [u.open && t && t.manual ? 1 : 0, t && t.n, u.born, S.boardVer].join('|');
    if (ek2 !== S.eligKey) { S.eligKey = ek2; eligible(!!(u.open && t && t.manual)); }
  }

  // ---------------------------------------------------------------- driver
  function paused() { return document.hidden || !!document.querySelector('.layer:not(.out)'); }
  function frame(now) {
    if (!S) return;
    S.raf = requestAnimationFrame(frame);
    if (!S.last) S.last = now;
    var dt = Math.min(now - S.last, 250); S.last = now;
    var rs = S.rs, TK = tick(), pz = paused();
    if (pz !== S.animPaused && BC.anim) { S.animPaused = pz; try { if (pz) BC.anim.pause(); else BC.anim.resume(); } catch (e) { /* anim */ } }
    if (!pz && !rs.over) {
      S.acc += dt;
      if (rs.phase === 'count' && !S.counted) { S.counted = true; S.field.countdown && S.field.countdown(); }
      var n = 0, evs = [];
      while (S.acc >= TK && n < 5 && !rs.over) {
        var inputs = S.queue.splice(0, S.queue.length).map(function (x) { x.tick = rs.tick + 1; return x; });
        var r = G().step(rs, inputs);
        if (r && r.rs && r.rs !== rs) { rs = S.rs = r.rs; }
        for (var k = 0; k < (r && r.events ? r.events.length : 0); k++) evs.push(r.events[k]);
        S.acc -= TK; n++;
      }
      if (n) onEvents(evs);
    }
    if (rs.over && !S.done) end(rs.over);
    try { S.field.frame && S.field.frame(now); } catch (e) { /* field */ }
    hud(now);
  }
  function send(inp) { inp.side = ME; inp.seq = ++S.seq; S.queue.push(inp); }

  function onEvents(evs) {
    var V = S.view, moved = [], drops = [], sync = false, now = S.rs.t;
    function lateOf(e) { return Math.max(0, now - (e.at != null ? e.at : now)); }
    evs.forEach(function (e) {
      var beat = S.calm.st.beat;                                      // the slot this event belongs to (before the tracker moves on)
      try { S.field.event(e, lateOf(e)); } catch (x) { console.warn('field', x); }
      var mine = e.t === 'sgDeploy' && e.side === ME && S.myDeployN === e.n;
      applyNote(turnNote(e, ME, { auto: pilotOn(), mine: mine }), e);
      switch (e.t) {
        case 'rtMove': moved.push({ e: e, beat: beat }); sync = true; break;
        case 'rtDrop': drops.push(e); sync = true; break;
        case 'rtFight': case 'rtPromo': case 'rtStatus': sync = true; break;
        case 'rtReject': if (e.side === ME && e.kind !== 'pilot') reject(e.why); break;
        case 'rtPilot': if (e.side === ME) { S.pilotLocal = !!e.on; if (S.pilotWant === !!e.on) S.pilotWant = null; paintPilot(); } break;
        case 'sgDeploy': if (e.side === ME) { S.deployed++; if (S.selCls) clearSel(); } renderReserve(); renderFoe(); break;
        case 'sgReturn': case 'sgFall': case 'sgElixir': renderReserve(); renderFoe(); break;
        case 'turnStart': case 'turnEnd': S.endSent = null; S.bornToast = null; renderReserve(); break;
        case 'sgEnd': end(e); break;
      }
    });
    if (sync) {
      V.setState(S.rs.s, { hold: S.field.busy() });
      try { S.field.after(moved, drops, lateOf); } catch (x) { console.warn('anim', x); }   // FLIP walks + drops (the units sit on their new squares now)
      idles();
      S.boardVer++;
      if (S.selPiece && !pieceById(S.selPiece)) clearSel();
      else if (S.selCls) decorate();                                  // the lit squares follow the board
    }
    applyCalm();
  }
  /** a turnNote on screen: the King's bubble (its line stays on the coach only when the bubble found no room), the chip flash,
   *  the coach note, a soft cue */
  function applyNote(n, e) {
    if (!n || !S) return;
    var t = performance.now();
    if (n.say) {
      var kg = safe(function () { return G().king(S.rs, ME); }, null), ok = kingSay(BC.field, kg && kg.id, T(n.say));
      if (!ok) S.note = { k: n.say, until: t + 3000 };
    }
    if (n.flash) S.flash = { k: n.flash, until: t + (n.ms || 2200) };
    if (n.note) S.note = { k: n.note, v: n.cls ? { name: T('cls.' + n.cls) } : n.actor ? { name: nameOf(n.actor) } : null, until: t + (n.ms || 2400) };
    if (n.sound) { try { A().sound(n.sound); } catch (x) { /* audio */ } }
  }
  function nameOf(id) { var x = pieceById(id); return x ? T('cls.' + x.p.cls) : ''; }
  /** idle breathing for every figure on the board; stopped when the unit leaves */
  function idles() {
    var V = S.view, seen = {};
    if (!BC.anim || !V || !V.units) return;
    Object.keys(V.units).forEach(function (id) {
      var u = V.units[id]; seen[id] = true;
      if (S.idles[id] || !u.img) return;
      S.idles[id] = BC.anim.idle(u.img, { id: id });
    });
    Object.keys(S.idles).forEach(function (id) { if (!seen[id]) { try { S.idles[id].stop(); } catch (e) { /* gone */ } delete S.idles[id]; } });
  }
  /* ---- visual calm: one focus, the 15 % veil during a fight; the turn marker and the timer live in paintTurn */
  function applyCalm() {
    if (!S) return;
    var st = S.calm.st, V = S.view, root = S.root;
    S.calm.tick(S.rs.t);                                              // a veil never outlives its fight
    var key = [st.side, st.n, st.veil ? 1 : 0, st.focus.join(',')].join('|');
    if (key === S.calmKey) return;
    S.calmKey = key;
    root.classList.toggle('sg-dim', !!st.veil);
    // focus: only the slot's actor (+ its target in a fight)
    var tgt = st.target && st.kind === 'fight' ? st.target : null;
    S.focusIds.forEach(function (id) { var u = V.units[id]; if (u && st.focus.indexOf(id) < 0) { u.el.classList.remove('sg-focus'); u.st.classList.remove('sg-focus'); } if (u && id !== tgt) u.el.classList.remove('sg-target'); });
    st.focus.forEach(function (id) { var u = V.units[id]; if (u) { u.el.classList.add('sg-focus'); u.st.classList.add('sg-focus'); u.el.classList.toggle('sg-target', id === tgt); } });
    S.focusIds = st.focus.slice();
  }
  /** your pieces that can move now (Manual, your open turn): a soft ring under their feet; the unit deployed this turn is not one */
  function eligible(on) {
    var V = S.view, rs = S.rs, Gs = G();
    Object.keys(V.units).forEach(function (id) {
      var u = V.units[id], p = u.piece, ok = false;
      if (on && p && p.side === ME && !isStatic(id)) ok = safe(function () { return Gs.ready(rs, id); }, 0) >= 1 && !safe(function () { return Gs.landing(rs, id); }, false) && !safe(function () { return Gs.locked(rs, id); }, false);
      u.el.classList.toggle('sg-elig', !!ok);
    });
  }
  function pieceById(id) { var s = S.rs.s; for (var i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].id === id) return { p: s.board[i], i: i, sq: U().idxToSq(i, s.size) }; return null; }

  // ---------------------------------------------------------------- HUD per frame
  function fmt(ms) { ms = Math.max(0, ms); var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function hud(now) {
    var rs = S.rs, ck = safe(function () { return G().clock(rs); }, { phase: rs.phase, left: 0, otLeft: null });
    var txt = ck.phase === 'ot' || ck.otLeft != null ? '+' + fmt(ck.otLeft || 0) : fmt(ck.left);
    if (S.clock.textContent !== txt) S.clock.textContent = txt;
    var left = ck.phase === 'ot' ? (ck.otLeft || 0) : ck.left;
    S.clock.classList.toggle('low', ck.phase !== 'count' && left <= 10000);
    S.clock.classList.toggle('ot', ck.phase === 'ot');
    var ph = ck.phase === 'rush' ? T('sg.rush') : ck.phase === 'ot' ? T('sg.ot') : '';
    if (S.phase.textContent !== ph) { S.phase.textContent = ph; S.phase.classList.toggle('on', !!ph); S.phase.classList.toggle('ot', ck.phase === 'ot'); }
    var tn = ck.phase !== 'count' && !rs.over && left <= 10000 && left > 0 ? Math.ceil(left / 1000) : null;
    if (tn !== S.lastTick) { S.lastTick = tn; if (tn != null && S.field.tick) S.field.tick(tn); }
    scores();
    elixir();
    paintTurn(now);
    renderReserve();
    renderFoe();
    S.alarm.classList.toggle('on', now - S.kingAlarmAt < 1600);
    syncPilot();
    marks();
    pips(now);
    applyCalm();                                                      // safety net: the veil / focus follow the clock even with no events
    coach(now);
  }
  function scores() {
    var sc = safe(function () { return G().score(S.rs); }, null); if (!sc) return;
    var ld = safe(function () { return G().leader(S.rs); }, null);
    [ME, FOE].forEach(function (sd) {
      var n = String(Math.max(0, (sc[sd].eatenValue || 0) - S.pend[sd]));
      if (S.score.n[sd].textContent !== n) S.score.n[sd].textContent = n;
      var hp = sc[sd].kingHp || 0, ic = S.score.hp[sd].children;
      for (var k = 0; k < ic.length; k++) ic[k].classList.toggle('down', k >= hp);
      S.score.n[sd].classList.toggle('lead', !!(ld && ld.side === sd && ld.by === 'eaten'));
      S.score.hp[sd].classList.toggle('lead', !!(ld && ld.side === sd && ld.by === 'king'));
    });
    var tt = T('sg.score') + (ld ? ' · ' + T(ld.by === 'king' ? 'sg.lead.king' : 'sg.lead.eaten') + ' (' + T(ld.side === ME ? 'sg.you' : 'sg.foe') + ')' : '');
    if (S.score.el.getAttribute('title') !== tt) S.score.el.setAttribute('title', tt);
  }
  function elixir() {
    var rs = S.rs, el = safe(function () { return G().elixir(rs, ME); }, 0), fr = safe(function () { return G().elixirFrac(rs, ME); }, 0);
    var max = (D().SIEGE_V6 && D().SIEGE_V6.ELIXIR && D().SIEGE_V6.ELIXIR.max) || 10;
    var w = (Math.min(max, el + (el >= max ? 0 : fr)) / max * 100).toFixed(1) + '%';
    if (S.elixFill.style.width !== w) S.elixFill.style.width = w;
    if (S.elixN.textContent !== String(el)) S.elixN.textContent = el;
    var rt = safe(function () { return G().rate(rs, ME); }, {});
    S.elixRow.classList.toggle('fast', !!rt.fast); S.elixRow.classList.toggle('cu', !!rt.catchUp); S.elixRow.classList.toggle('full', el >= max);
    var fe = safe(function () { return G().elixir(rs, FOE); }, 0);
    if (S.foeElixN.textContent !== String(fe)) { S.foeElixN.textContent = fe; S.foeElixFill.style.width = (fe / max * 100) + '%'; }
  }
  function alarm(kind) {
    if (!S) return;
    if (kind === 'king') { S.kingAlarmAt = performance.now(); S.alarm.textContent = T('rt.kingAlarm'); try { A().haptic && A().haptic('heavy'); } catch (e) { /* no vibration */ } }
  }
  /** minimal marks (visual calm): a small dot on own pieces holding an order, the selection, a faint tint on the wounded; no rings, no badges */
  function marks() {
    var rs = S.rs, s = rs.s, V = S.view, seen = {}, Gs = G();
    for (var i = 0; i < s.board.length; i++) {
      var p = s.board[i]; if (!p) continue;
      if (safe(function () { return Gs.isStatic(rs, p.id); }, p.cls === 'K')) continue;
      var u = V.units[p.id]; if (!u) continue;
      seen[p.id] = true;
      var ord = p.side === ME && !!(rs.orders && rs.orders[p.id]), sel = S.selPiece === p.id, hurt = !!(p.wounded || (p.hp != null && p.maxHp != null && p.hp < p.maxHp));
      var key = (ord ? 'o' : '') + (sel ? 's' : '') + (hurt ? 'h' : '');
      var m = S.marks[p.id];
      if (m && m.key === key && m.el.parentNode === u.st) continue;
      if (!m) m = S.marks[p.id] = { el: h('i.sg-odot', { 'aria-hidden': 'true' }), key: '' };
      m.key = key;
      if (ord) { if (m.el.parentNode !== u.st) u.st.appendChild(m.el); } else if (m.el.parentNode) m.el.parentNode.removeChild(m.el);
      u.el.classList.toggle('sg-sel', sel);
      u.el.classList.toggle('sg-hurt', hurt);
    }
    Object.keys(S.marks).forEach(function (id) { if (!seen[id]) { var m = S.marks[id]; if (m.el.parentNode) m.el.parentNode.removeChild(m.el); delete S.marks[id]; } });
  }
  /** pipBox(s, n, shield, front) → {left, top, w, h, d} (px in the unit's own square box, pure): the HP pill docked on the square's
   *  bottom edge under the feet, centred — n dots of d px (+ an optional shield mark). V7 (owner: «значки жизни не пиши поверх
   *  игроков»): it lives inside the unit (z = its row), so the row in front paints over it and it never paints over any figure;
   *  the figure's head and upper body end above 0.45 of the square (css/board.css .u-fig: feet at 0.88, height ≤ 1.32 squares),
   *  the pill starts below 0.85. front = a piece stands on the square in front (it would hide the pill's middle behind its head):
   *  the pill slides to the square's left edge, beside that head. */
  function pipBox(s, n, shield, front) {
    s = s || 44; n = Math.max(1, n || 1);
    var d = Math.round(Math.max(5, Math.min(8, s * 0.13))), gap = 2, h = d + 4;
    var w = n * d + (n - 1) * gap + 6 + (shield ? d + 4 : 0);
    return { left: front ? Math.min(2, Math.max(0, s - w)) : Math.round((s - w) / 2), top: Math.round(s - h * 0.62), w: w, h: h, d: d, front: !!front };
  }
  /** a piece on the square right in front of sq (one view row lower, the row that paints over its feet) */
  function pieceInFront(sq) {
    var V = S.view, s = S.rs.s;
    return !!safe(function () { var v = V.vc(sq), q = v ? V.sqAt(v.c, v.r + 1) : null; return q ? s.board[U().sqToIdx(q, s.size)] : null; }, null);
  }
  /** pipList(s, kings) → the HP pills to show (pure): each King (always) and every other piece that is wounded (hp < maxHp),
   *  as {id, sq, hp, max, side, kind: 'king' | 'unit'}. kings = {p1, p2} from BC.siege.king (grace) — optional */
  function pipList(s, kings) {
    var out = [];
    if (!s || !s.board) return out;
    for (var i = 0; i < s.board.length; i++) {
      var p = s.board[i]; if (!p || (p.side !== 'p1' && p.side !== 'p2')) continue;
      var sq = U().idxToSq(i, s.size), k = p.cls === 'K';
      if (k) { var kg = kings && kings[p.side]; out.push({ id: p.id, sq: sq, hp: p.hp != null ? p.hp : (kg ? kg.hp : 2), max: p.maxHp || (kg && kg.maxHp) || 2, side: p.side, kind: 'king', grace: !!(kg && kg.grace) }); continue; }
      if (p.hp != null && p.maxHp != null && p.hp > 0 && p.hp < p.maxHp) out.push({ id: p.id, sq: sq, hp: p.hp, max: p.maxHp, side: p.side, kind: 'unit', grace: false });
    }
    return out;
  }
  /** a fresh blow: the pill keeps hpBefore until the fight's result (ms), then cracks */
  function lagPips(id, hpBefore, ms) {
    if (!S || !id) return;
    S.lag[id] = { hp: hpBefore, until: performance.now() + (ms || 0) };
    setTimeout(function () { if (!S || !S.pips[id]) return; var el = S.pips[id].el; el.classList.remove('crack'); void el.offsetWidth; el.classList.add('crack'); }, ms || 0);
  }
  function woundPips(id, dmg, ms) {
    if (!S || !id) return;
    var x = pieceById(id); if (!x || x.p.hp == null) return;
    lagPips(id, x.p.hp + (dmg || 1), ms);
  }
  function pips(now) {
    var rs = S.rs, V = S.view;
    var kings = { p1: safe(function () { return G().king(rs, 'p1'); }, null), p2: safe(function () { return G().king(rs, 'p2'); }, null) };
    var list = pipList(rs.s, kings), seen = {};
    list.forEach(function (x) {
      var lg = S.lag[x.id], hp = lg && now < lg.until ? Math.max(x.hp, lg.hp) : x.hp;
      if (lg && now >= lg.until) delete S.lag[x.id];
      var r = S.pips[x.id], u = V.units && V.units[x.id];
      if (x.kind === 'unit' && hp >= x.max) { if (r && r.el.parentNode) r.el.parentNode.removeChild(r.el); if (r) r.key = ''; seen[x.id] = true; return; }   // the blow has not landed yet
      seen[x.id] = true;
      if (!r) r = S.pips[x.id] = { el: h('div.sg-pips.' + x.kind + (x.side === ME ? '.mine' : '.theirs'), { 'data-testid': 'sg-pips-' + x.kind }), key: '' };
      if (!u || !u.el) { if (r.el.parentNode) r.el.parentNode.removeChild(r.el); r.key = ''; return; }
      if (r.el.parentNode !== u.el) { u.el.appendChild(r.el); r.key = ''; }   // inside the unit, after its figure: z = its row
      var front = pieceInFront(x.sq);
      var key = hp + '/' + x.max + '|' + (x.grace ? 'g' : '') + '|' + V.sq + '|' + (front ? 'f' : '') + '|' + lang();
      if (key === r.key) return;
      r.key = key;
      var bx = pipBox(V.sq, x.max, false, front);
      r.el.style.left = bx.left + 'px'; r.el.style.top = bx.top + 'px'; r.el.style.width = bx.w + 'px'; r.el.style.height = bx.h + 'px';
      r.el.style.setProperty('--pd', bx.d + 'px');
      r.el.innerHTML = '';
      for (var k = 0; k < x.max; k++) r.el.appendChild(h('i' + (k < hp ? '.on' : '')));
      r.el.classList.toggle('grace', !!x.grace);
      var who = x.kind === 'king' ? T('sg.king') : (function () { var q = pieceById(x.id); return q ? T('cls.' + q.p.cls) : ''; })();
      r.el.setAttribute('title', who + ' · ' + T('sg.hp', { hp: hp, max: x.max }));
    });
    Object.keys(S.pips).forEach(function (id) { if (!seen[id]) { var r = S.pips[id]; if (r.el.parentNode) r.el.parentNode.removeChild(r.el); delete S.pips[id]; } });
  }
  /* ---- the coach's contextual tips (V7: the new game — a piece under attack, deploy + move in one turn, the King's guard, a
     full elixir bar): at most one every TIP.gap, never while a fight is on (a tip on screen waits it out), each once a match.
     coachTip(rs, seen, me) → the tip key due now, or null (pure). */
  var TIP = { gap: 20000, ms: 5000, every: 400, order: ['king', 'hang', 'one', 'full'] };
  function coachTip(rs, seen, me) {
    var Gs = G(); if (!Gs || !rs || rs.over || rs.phase === 'count' || !rs.s) return null;
    me = me || ME; seen = seen || {};
    var foe = other(me), s = rs.s, N = s.size;
    var t = safe(function () { return Gs.turn(rs); }, null);
    var hit = null, cover = null;
    function maps() { if (!hit) { hit = safe(function () { return Gs.attacked(rs, foe); }, null) || []; cover = safe(function () { return Gs.attacked(rs, me); }, null) || []; } }
    var due = {
      // your King stands with no own piece next to him while an enemy piece is within 3 squares
      king: function () {
        var kg = safe(function () { return Gs.king(rs, me); }, null); if (!kg || !kg.sq) return false;
        var cr = U().sqToCR(kg.sq), guard = false, near = false;
        for (var i = 0; i < s.board.length; i++) {
          var p = s.board[i]; if (!p || p.cls === 'K' || (p.side !== 'p1' && p.side !== 'p2')) continue;
          var q = U().sqToCR(U().idxToSq(i, N)), d = Math.max(Math.abs(q.c - cr.c), Math.abs(q.r - cr.r));
          if (p.side === me && d === 1) guard = true;
          if (p.side === foe && d <= 3) near = true;
        }
        return near && !guard;
      },
      // one of your pieces (not the King) stands on a square the enemy strikes and you do not cover (not in the opening truce)
      hang: function () {
        if (t && t.truce) return false;
        maps();
        for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.side === me && p.cls !== 'K' && hit[i] && !cover[i]) return true; }
        return false;
      },
      // your turn is open, you can deploy and one of your pieces can move: both, in this one turn
      one: function () {
        if (!t || t.side !== me || t.phase !== 'turn' || t.deployed || !t.canDeploy || !(t.n >= 3)) return false;
        for (var i = 0; i < s.board.length; i++) { var p = s.board[i]; if (p && p.side === me && p.cls !== 'K' && safe(function () { return Gs.ready(rs, p.id); }, 0) >= 1) return true; }
        return false;
      },
      full: function () { var max = (D().SIEGE_V6 && D().SIEGE_V6.ELIXIR && D().SIEGE_V6.ELIXIR.max) || 10; return safe(function () { return Gs.elixir(rs, me); }, 0) >= max; }
    };
    for (var i = 0; i < TIP.order.length; i++) { var k = TIP.order[i]; if (!seen[k] && due[k]()) return 'sg.tip.' + k; }
    return null;
  }
  /** the tip on the coach line now ('' = none): a due tip starts only after TIP.gap and outside a fight; a fight pauses it */
  function tipNow(now, dt) {
    var fight = !!(S.calm && S.calm.st.veil);
    var tp = S.tip;
    if (tp) {
      if (fight) { tp.until += dt; return ''; }
      if (now < tp.until) return tp.k;
      S.tip = null;
    }
    if (fight || now - S.tipCheck < TIP.every) return '';
    S.tipCheck = now;
    if (now - S.tipAt < TIP.gap) return '';
    var k = coachTip(S.rs, S.tipSeen, ME);
    if (!k) return '';
    S.tipSeen[k.slice(7)] = true; S.tipAt = now; S.tip = { k: k, until: now + TIP.ms };
    return k;
  }
  function coach(now) {
    if (!S.coachAt) S.coachAt = now;
    var rs = S.rs, k = '', v = null, dt = S.coachLast ? Math.min(250, now - S.coachLast) : 0;
    S.coachLast = now;
    var u = S.tu || {}, manual = !pilotOn(), tip = tipNow(now, dt), note = S.note && now < S.note.until ? S.note : null;
    if (S.selCls) {
      var c = safe(function () { return G().costOf(rs, ME, S.selCls); }, null), el = safe(function () { return G().elixir(rs, ME); }, 0);
      if (c != null && c > el) { k = 'sg.coach.poor'; v = { n: c }; } else k = 'sg.coach.pick';
    } else if (S.selPiece) k = S.selPiece === u.born ? 'sg.hint.born' : u.open ? 'sg.coach.move' : 'sg.coach.order';
    else if (note) { k = note.k; v = note.v || null; }                                      // the King's line (no bubble room), a skipped turn, what Auto did, the truce
    else if (u.open && u.born && manual) k = 'sg.turn.deployed';                             // deployed: now the move (or «Готово»)
    else if (tip) k = tip;                                                                   // a contextual tip
    else if (u.open && manual) k = S.deployed === 0 ? 'sg.coach.first' : 'sg.turn.wait';     // Manual: the engine waits for you
    if (rs.phase === 'count' && !S.selCls) k = '';
    if (rs.over) k = '';
    var txt = k ? T(k, v) : '';
    if (S.coach.textContent !== txt) { S.coach.textContent = txt; S.coach.classList.toggle('on', !!txt); S.coach.classList.toggle('tip', k.indexOf('sg.tip.') === 0); S.coach.dataset.k = k; }
  }
  function reject(why) {
    var now = performance.now(); if (now - S.toastAt < 700) return; S.toastAt = now;
    var k = 'sg.reject.' + why;
    A().toast(BC.i18n && BC.i18n.has && BC.i18n.has(k) ? T(k) : T('sg.reject.other'));
    try { A().sound('illegal'); } catch (e) { /* audio */ }
  }

  // ---------------------------------------------------------------- your reserve: cards (portrait, cost, ×count, return timer)
  /** cardArt(cls) → the portrait of the army's fighter for that class (owner 2026-12-07: a hero picture with its
   *  rank caption, not a chess glyph). A probe piece on the class's standard starting square resolves the roster slot. */
  var START_SQ = { P: 'e2', N: 'b1', B: 'c1', Q: 'd1', R: 'a1', K: 'e1' };
  function cardArt(cls) {
    if (!S) return null;
    if (S.artCache && S.artCache[cls] !== undefined) return S.artCache[cls];
    S.artCache = S.artCache || {};
    var art = safe(function () {
      var st = S.rs.s, king = null;
      st.board.forEach(function (p) { if (p && p.side === ME && p.cls === 'K') king = p; });
      var sq = START_SQ[cls] || 'e2';
      if (ME === 'p2') sq = sq.charAt(0) + (sq.charAt(1) === '1' ? st.size || 8 : (st.size || 8) - 1);
      var probe = { id: ME + '-' + sq, side: ME, cls: cls, army: king ? king.army : undefined };
      var ch = BC.ui && BC.ui.charOf ? BC.ui.charOf(probe, st) : null;
      return ch && ch.art ? { src: ch.art, mirror: !!ch.mirror } : null;
    }, null);
    S.artCache[cls] = art;
    return art;
  }
  function cardPic(cls) {
    var a = cardArt(cls);
    if (!a) return h('span.sg-ic', { 'aria-hidden': 'true' }, GLYPH[cls]);
    return h('span.sg-pic', { 'aria-hidden': 'true' }, h('img' + (a.mirror ? '.mirror' : ''), { src: a.src, alt: '', draggable: 'false', decoding: 'async' }));
  }
  function cardsOn() { var u = S && (S.tu || turnNow()); return !!(u && u.cards.on); }
  function renderReserve(force) {
    if (!S) return;
    var rs = S.rs, all = safe(function () { return G().reserveOf(rs, ME); }, []), el = safe(function () { return G().elixir(rs, ME); }, 0);
    var u = S.tu || turnNow(), on = u.cards.on, rows = all.filter(shownRow);
    var key = rows.map(function (r) { return r.cls + r.n + ':' + r.cost + ':' + backSecs(r); }).join('|') + '|' + el + '|' + S.selCls + '|' + lang() + '|' + (on ? 1 : 0) + u.cards.why;
    if (!force && key === S.resKey) return;
    if (S.drag && S.drag.on) { S.resKey = null; return; }             // never swap the card buttons under a finger
    S.resKey = key;
    var ids = {};
    rows.forEach(function (r) {
      ids[r.cls] = true;
      var cost = r.cost != null ? r.cost : (r.back && r.back.length ? r.back[0].cost : cost0(r.cls));
      var can = r.n > 0 && cost <= el, bs = backSecs(r), b = S.cards[r.cls];
      if (!b) { b = S.cards[r.cls] = h('button.sg-card', { type: 'button', 'data-cls': r.cls, 'data-testid': 'sg-card-' + r.cls }); bindCard(b, r.cls); }
      b.className = 'sg-card' + (can ? '' : ' dim') + (r.n ? '' : ' out') + (on ? '' : ' lock') + (S.selCls === r.cls ? ' sel' : '');
      b.dataset.n = String(r.n); b.dataset.cost = String(cost);
      b.setAttribute('aria-pressed', String(S.selCls === r.cls));
      b.setAttribute('aria-disabled', String(!on));
      var tt = T('sg.card.title', { name: T('cls.' + r.cls), cost: cost, n: r.n }) + (!on && u.cards.why ? ' · ' + T(u.cards.why) : '');
      b.setAttribute('title', tt); b.setAttribute('aria-label', tt);
      b.innerHTML = '';
      b.appendChild(h('span.sg-card-in', cardPic(r.cls), h('b.sg-cost', String(cost)), h('span.sg-nm', T('cls.' + r.cls)),
        h('b.sg-cnt', '×' + r.n), bs != null ? h('span.sg-back', { 'data-testid': 'sg-back-' + r.cls }, '⟲ ' + T('sg.backIn', { n: bs })) : null));
    });
    // the cards in reserve order (P N B R Q); a rook card only while a rook is off the board
    var order = all.map(function (r) { return r.cls; });
    order.forEach(function (cls) { var b = S.cards[cls]; if (!b) return; if (ids[cls]) S.reserve.appendChild(b); else if (b.parentNode) b.parentNode.removeChild(b); });
    S.reserve.style.setProperty('--sg-ncard', String(Math.max(1, rows.length)));
    S.reserve.classList.toggle('lock', !on);
  }
  function pulseCard(cls) { var b = S && S.cards[cls]; if (b && b.animate) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 360 }); }
  function legal(cls) { return safe(function () { return G().legalDeploySquares(S.rs, ME, cls); }, []); }
  /** a card tapped: in your open turn it lifts (the lit squares show); otherwise a short reason (count / not your turn / one deploy) */
  function pickCard(cls) {
    if (!S || S.rs.over) return;
    if (S.rs.phase === 'count') { reject('count'); return; }
    var u = turnNow();
    if (!u.cards.on) { if (S.selCls) clearSel(); reject(u.cards.why === 'sg.card.one' ? 'deployed' : 'turn'); return; }
    var rows = safe(function () { return G().reserveOf(S.rs, ME); }, []), r = rows.filter(function (x) { return x.cls === cls; })[0];
    if (r && !r.n) { reject('none'); return; }
    S.selCls = S.selCls === cls ? null : cls; S.selPiece = null;
    A().sound(S.selCls ? 'cardLift' : 'tap');
    if (S.selCls && !legal(cls).length) reject('noSquare');
    decorate(); renderReserve(true);
  }
  function deployAt(cls, sq) {
    var why = safe(function () { return G().deployWhy(S.rs, ME, cls, sq); }, null);
    if (why) { reject(why); return false; }
    var t = safe(function () { return G().turn(S.rs); }, null);
    send({ kind: 'deploy', cls: cls, sq: sq }); A().sound('tap');
    S.myDeployN = t ? t.n : null;
    clearSel();
    return true;
  }
  function bindCard(b, cls) {
    b.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      S.drag = { cls: cls, x0: e.clientX, y0: e.clientY, on: false, ghost: null, pid: e.pointerId };
      try { b.setPointerCapture(e.pointerId); } catch (x) { /* capture */ }
    });
    b.addEventListener('pointermove', function (e) {
      var d = S && S.drag; if (!d || d.cls !== cls || d.pid !== e.pointerId) return;
      if (!d.on && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) {
        if (!cardsOn()) return;                                       // a resting card does not lift (the tap says why)
        d.on = true; S.selCls = cls; S.selPiece = null; decorate();
        d.ghost = h('div.sg-ghost', cardPic(cls)); document.body.appendChild(d.ghost);
      }
      if (d.on) { d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px'; hover(S.view.sqFromPoint(e.clientX, e.clientY)); }
    });
    function up(e) {
      var d = S && S.drag; if (!d || d.cls !== cls) return;
      S.drag = null;
      if (d.ghost && d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
      hover(null);
      if (!d.on) { if (e.type === 'pointerup') pickCard(cls); else renderReserve(true); return; }
      var sq = e.type === 'pointerup' ? S.view.sqFromPoint(e.clientX, e.clientY) : null;
      if (!sq || !deployAt(cls, sq)) clearSel();
      renderReserve(true);
    }
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', function (e) { if (S && S.drag && S.drag.cls === cls) up({ type: 'pointercancel', clientX: e.clientX, clientY: e.clientY }); });
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickCard(cls); } });
    b.addEventListener('click', function (e) { if (e.detail === 0) pickCard(cls); });
  }
  function hover(sq) {
    if (S.hoverSq === sq) return;
    if (S.hoverSq && S.view.squares[S.hoverSq]) S.view.squares[S.hoverSq].classList.remove('sg-hover');
    S.hoverSq = sq;
    if (sq && S.view.squares[sq]) S.view.squares[sq].classList.add('sg-hover');
  }

  // ---------------------------------------------------------------- board input: deploys, orders, hold
  function decorate() {
    var V = S.view, s = S.rs.s;
    if (S.selCls) { V.decorate({ hint: legal(S.selCls) }); S.root.classList.add('picking'); return; }
    S.root.classList.remove('picking');
    if (S.selPiece) {
      var x = pieceById(S.selPiece);
      if (!x) { V.decorate({}); return; }
      var mv = safe(function () { return BC.engine.rt.targets(s, x.i); }, []);
      V.decorate({ sel: x.sq, dots: mv.filter(function (m) { return m.type !== 'attack'; }).map(function (m) { return m.to; }),
        picks: mv.filter(function (m) { return m.type === 'attack'; }).map(function (m) { return m.to; }) });
      return;
    }
    V.decorate({});
  }
  function clearSel() { if (!S) return; S.selCls = null; S.selPiece = null; decorate(); renderReserve(true); }
  function isStatic(id) { return !!safe(function () { return G().isStatic(S.rs, id); }, false); }
  function bindBoard() {
    var V = S.view, lp = null;
    V.el.addEventListener('pointerdown', function (e) {
      var sq = V.sqFromPoint(e.clientX, e.clientY); if (!sq) return;
      var s = S.rs.s, q = s.board[U().sqToIdx(sq, s.size)];
      lp = { sq: sq, x: e.clientX, y: e.clientY, fired: false, t: 0 };
      if (q && q.side === ME && !S.selCls && !isStatic(q.id)) {
        lp.t = setTimeout(function () { lp.fired = true; send({ kind: 'hold', id: q.id }); A().sound('tap'); A().haptic && A().haptic('light'); }, 480);
      }
    });
    V.el.addEventListener('pointermove', function (e) { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 12) clearTimeout(lp.t); });
    V.el.addEventListener('pointerup', function (e) {
      if (!lp) return;
      clearTimeout(lp.t);
      var fired = lp.fired, sq = V.sqFromPoint(e.clientX, e.clientY) || lp.sq; lp = null;
      if (fired) return;
      tap(sq);
    });
    V.el.addEventListener('pointercancel', function () { if (lp) clearTimeout(lp.t); lp = null; });
  }
  /** a piece of yours selected: the one deployed this turn says it moves next turn (once a turn) */
  function selectPiece(id) {
    S.selCls = null; S.selPiece = id; decorate(); renderReserve(true);
    var u = S.tu || turnNow();
    if (id === u.born && S.bornToast !== id) { S.bornToast = id; try { A().toast(T('sg.hint.born')); } catch (e) { /* no toast box */ } }
  }
  function tap(sq) {
    if (!S || S.rs.over) return;
    var s = S.rs.s, q = s.board[U().sqToIdx(sq, s.size)];
    if (S.selCls) {
      if (legal(S.selCls).indexOf(sq) >= 0) { deployAt(S.selCls, sq); return; }
      if (q && q.side === ME && !isStatic(q.id) && S.rs.phase !== 'count') { selectPiece(q.id); return; }
      var why = safe(function () { return G().deployWhy(S.rs, ME, S.selCls, sq); }, 'other');
      reject(why || 'other');
      return;
    }
    if (S.rs.phase === 'count') return;
    if (S.selPiece) {
      var x = pieceById(S.selPiece);
      if (q && q.side === ME && !isStatic(q.id)) { if (q.id === S.selPiece) { S.selPiece = null; decorate(); } else selectPiece(q.id); return; }
      if (x) { send({ kind: 'order', id: S.selPiece, to: sq }); A().sound('tap'); }
      S.selPiece = null; decorate();
      return;
    }
    if (q && q.side === ME) {
      if (isStatic(q.id)) { var t = performance.now(); if (t - S.staticAt > 1500) { S.staticAt = t; A().toast(T('sg.static')); } return; }
      selectPiece(q.id);
    }
  }

  // ---------------------------------------------------------------- sheets: surrender, how to play
  function confirmSurrender() {
    if (!S || S.rs.over) return;
    var sh = ui().sheet({ cls: 'rt-sheet.sg-sheet', testid: 'sg-surrender' });
    sh.body.appendChild(h('h2.sheet-title.stroke', T('rt.surrender')));
    sh.body.appendChild(h('div.rt-sheet-row',
      ui().btn('dark', T('rt.surrenderNo'), function () { sh.close(); }),
      ui().btn('orange', T('rt.surrenderYes'), function () { sh.close(); if (!S) return; var evs = G().surrender(S.rs, ME); onEvents(evs || []); }, { 'data-testid': 'sg-surrender-yes' })));
  }
  /** «Как играть в Осаду»: 4 lines + a mini diagram (your three ranks, the King on e1, the rooks on a1 / h1 lit — no square
   *  names in the text); first entry and the ☰ */
  function howtoNode() {
    var grid = h('div.sg-mini', { 'aria-hidden': 'true' });
    for (var r = 3; r >= 0; r--) for (var c = 0; c < 8; c++) {
      var rook = r === 0 && (c === 0 || c === 7), king = r === 0 && c === 4;
      grid.appendChild(h('i' + ((r + c) % 2 ? '.lt' : '.dk') + (r <= 2 ? '.own' : '') + (rook ? '.rk' : '') + (king ? '.kg' : ''), rook ? '♜' : king ? '♚' : ''));
    }
    return h('div.sg-howto', { 'data-testid': 'sg-howto' },
      h('div.sg-mini-wrap', grid, h('div.sg-mini-caps', h('span.sg-mini-cap', T('sg.howto.d1')), h('span.sg-mini-cap.rk', T('sg.howto.d2v7')))),
      h('ol.sg-howto-l', [1, 2, 3, 4].map(function (k) { return h('li', T('sg.howto.' + k)); })));
  }
  function howto(first) {
    if (typeof document === 'undefined' || !ui() || !ui().sheet) return null;
    var sh = ui().sheet({ cls: 'rt-sheet.sg-sheet.sg-howto-sheet', testid: 'sg-howto-sheet' });
    sh.body.appendChild(h('h2.sheet-title.stroke', T('sg.howto.title')));
    sh.body.appendChild(howtoNode());
    sh.body.appendChild(h('div.rt-sheet-row', ui().btn('orange', T(first ? 'sg.howto.ok' : 'btn.resume'), function () { sh.close(); }, { 'data-testid': 'sg-howto-ok' })));
    return sh;
  }

  // ---------------------------------------------------------------- «Выйти из боя» (☰ → confirm): a loss, straight to the hub
  function quit() {
    if (!S) return;
    var rs = S.rs, meta = S.meta;
    S.done = true;
    if (!rs.over && G()) G().surrender(rs, ME);
    if (BC.match && BC.match.finishSiege) BC.match.finishSiege(rs, meta, { toHub: true });
    else A().go('hub', {}, { replace: true });
  }

  // ---------------------------------------------------------------- the end: the end line, then the one-screen results
  function end(e) {
    if (S.done) return; S.done = true;
    var rs = S.rs, fast = A().speed && A().speed() === 'instant', r = e.reason;
    // the deciding action plays out first (sgEnd.holdMs: its fight / fall), then the end line, the winners cheer, the results
    var hold = r === 'surrender' ? 0 : Math.max(0, e.holdMs != null ? e.holdMs : (rs.over && rs.over.holdMs) || 0);
    var lead = hold + (r === 'surrender' ? 0 : r === 'ot' ? 400 : 700);
    clearSel();
    setTimeout(function () {
      if (!S || S.rs !== rs) return;
      S.banner.textContent = (e.winner === ME ? '♛ ' : '') + T('sg.reason.' + r);
      S.banner.classList.add('on', e.draw ? 'draw' : e.winner === ME ? 'win' : 'loss');
      if (BC.anim && !e.draw && e.winner) {
        var figs = [], V = S.view;
        Object.keys(V.units).forEach(function (id) { var u = V.units[id], p = u.piece; if (p && p.side === e.winner) figs.push(u.fig); });
        try { BC.anim.cheer(figs, {}); } catch (x) { /* anim */ }
      }
    }, fast ? 0 : lead);
    setTimeout(function () {
      if (!S || S.rs !== rs) return;
      if (BC.match && BC.match.finishSiege) BC.match.finishSiege(rs, S.meta);
      else A().go('results', { state: rs.s, human: ME, win: e.winner === ME, draw: !!e.draw, stats: { kos: {} }, meta: S.meta, kind: 'quick' }, { replace: true });
    }, fast ? 0 : lead + 1700);
  }

  return { siegeui: { screen: screen, howto: howto, _: { boardField: boardField, beatTracker: beatTracker, platesFor: platesFor, sizes: sizes, pipBox: pipBox, pipList: pipList, GLYPH: GLYPH,
    coachTip: coachTip, TIP: TIP, turnUI: turnUI, turnNote: turnNote, kingSay: kingSay, shownRow: shownRow,
    S: function () { return S; }, setS: function (x) { S = x; }, quit: function () { quit(); }, setPilot: function (on) { setPilot(on); }, pilotOn: function () { return pilotOn(); },
    tap: function (sq) { tap(sq); }, pickCard: function (cls) { pickCard(cls); }, endTurn: function () { return endTurn(); }, howtoNode: howtoNode } } };
});
