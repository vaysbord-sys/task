/* TIMURAJI · Battle Chess — ui-siege.js (BC.siegeui): the «Осада» / Siege screen (V6). Pure view + input on top of BC.siege
 * (js/siege.js, the engine; this file reads it only through its public API: create/step/surrender, elixir, elixirFrac, rate,
 * reserveOf, costOf, legalDeploySquares, deployWhy, towers, king, score, clock, isStatic, ready, landing, locked, pilot).
 *
 * Driver (as js/ui-rt.js): requestAnimationFrame, acc += min(dt, 250), at most 5 sim steps (100 ms each) per frame; paused while
 * the tab is hidden or a sheet is open. Every step's events go to boardField below → BC.field (js/ui-field.js): the two d20 over
 * the squares with the technique plates (BC.techniques), the attack lane and the dark-red target (a tower's shot lights its range:
 * the ring around it + its rook lines), drops, banners. Inputs are queued and fed to the next step, so the sim stays deterministic.
 *
 * Layout, top to bottom (one size table: sizes(W, H)): top bar (⚑ surrender · clock + phase chip · towers ♜♜ and pieces eaten per
 * side · ☰) · enemy strip (its whole reserve + its elixir) · board side to side (own ranks 1–3 tinted, the lit deploy squares,
 * tower and King HP pips, the tower range hint) · Manual | Auto switch · coach line · your reserve (4 cards: glyph, cost, ×count,
 * greyed when unaffordable, a return timer) · elixir bar. Desktop: the score and the enemy strip left of the board, the reserve and
 * the elixir right of it. Input: tap a reserve card, then a lit square (or drag the card onto it); tap your piece, then a square
 * for an order; press and hold a piece to keep it in place. */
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
  var CLS = ['P', 'N', 'B', 'Q'];
  var GLYPH = { P: '♟', N: '♞', B: '♝', Q: '♛', R: '♜', K: '♚' };
  var COST0 = { P: 1, N: 3, B: 3, Q: 6 };
  function cost0(cls) { var S6 = D() && D().SIEGE_V6; return (S6 && S6.COST && S6.COST[cls]) || COST0[cls]; }
  function tick() { var R = D() && D().RT_V5; return (R && R.TICK) || 100; }
  function lockMs() { var R = D() && D().RT_V5; return (R && R.FIGHT && R.FIGHT.ms) || 2400; }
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
  /* One action at a time (the engine's beat queue, contract §2.7): beatStart opens a slot (cue, then the action), rtFight dims
     the board around its two fighters, beatEnd releases every emphasis; waitOrder is a Manual side's "your turn"; pass moves the
     marker on. The tracker only keeps that state — the screen paints it (applyCalm) and the tests read it. st = {side (whose slot,
     the turn marker), n, kind, actor, target, focus: [ids emphasised], veil (a fight is on), veilUntil (sim ms safety net), wait:
     {until, ms, at} | null, beat (the beatStart event)}. */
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
            if (st.target && (e.kind === 'fight' || e.kind === 'shot')) st.focus.push(st.target);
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

  // ---------------------------------------------------------------- the field: Siege events → BC.field + BC.anim (fights on the board)
  /* Every event goes through here, in order, before the board takes the new state (a fight registers its two ids at once and
     V.setState(state, {hold: BC.field.busyIds()}) keeps those sprites put until the fight lets go). lateMs = how far the sim is
     already past the event. Without BC.field (no DOM, the late scripts not loaded) the field calls are no-ops; without BC.anim
     the figures simply do not move. Figures are moved by BC.anim only (fight(…, {figs:false})), on the field's own
     timeline (BC.field._.timeline('rt', reduced, false, e.lockMs)): the lunge connects at tl.impact, a K.O. starts at tl.result.
     ctx = {view, rs(), side, T, layer() (fx layer, board px), hooks: {pend(side, ms), pips(id, hpBefore, ms), alarm(kind),
     elixFloat(n), flashFoe(cls), pulseCard(cls), towerDown(e, delayMs), rangeOn(towerId | null)}}. */
  var EMOTE_KEY = { wp: 'gg', haha: 'haha', whoa: 'wow', bring: 'bring' };
  /** fallGain(ev) → the elixir a fallen tower really gave (pure): sgElixir {reason: 'towerFall'}'s gained (the engine's own
   *  count, 0 when the bar was already full), else its delta, else the knob (3) */
  function fallGain(ev) {
    if (ev && typeof ev.gained === 'number' && isFinite(ev.gained)) return Math.max(0, Math.round(ev.gained));
    if (ev && typeof ev.delta === 'number' && isFinite(ev.delta)) return Math.max(0, Math.round(ev.delta));
    var S6 = D() && D().SIEGE_V6; return (S6 && S6.TOWER && S6.TOWER.fallElixir) || 3;
  }
  var RESULT_MS = 1320, IMPACT_MS = 1240;                          // the field's rt beats at the 2400 ms lock (RT_T.impact / .result)
  function boardField(ctx) {
    var Fd = BC.field, V = ctx.view, hk = ctx.hooks || {};
    var none = function () {};
    var calm = ctx.calm || beatTracker();
    var hasFd = !!(Fd && Fd.attach), gain = {}, air = {};           // air[id] = until when a dropped unit is still landing (ms)                      // gain[side] = the last tower fall's real elixir (sgElixir)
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
    function isTowerCls(cls) { return cls === 'R'; }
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
            if (e.kind === 'shot') call('rangeOn', e.actor, e.targetId);
            break;
          }
          case 'beatEnd': {
            var fa = figOf(e.actor);
            if (a && fa) { try { a.settle(fa); } catch (x) { /* anim */ } }
            call('rangeOn', null);
            break;
          }
          case 'rtFight': {
            call('rangeOn', null);
            if (hasFd) {
              var pr = Fd.fight(e, { mode: 'rt', lateMs: late, state: rs && rs.s, plates: platesFor(e, rs), figs: false,
                air: function () { var t = Date.now(); return Object.keys(air).filter(function (id) { if (air[id] > t) return true; delete air[id]; return false; }); } });
              if (pr && pr.then) pr.then(function (f) {
                // a melee K.O. moved the attacker in: the field let go and the board snapped it; a short FLIP hop finishes the step
                if (e.movedIn && e.kind === 'ko' && !e.ranged && f && sqOfId(e.attId) === e.to) walkUnit(e.attId, e.from, null, e.to, 380);
              });
            }
            if (a) fightAnim(e, late);
            if (e.killedDef && !isTowerCls(e.defCls) && e.defCls !== 'K') call('pend', e.side, Math.max(300, 1450 - late));
            if (e.killedAtt && !isTowerCls(e.attCls) && e.attCls !== 'K') call('pend', other(e.side), Math.max(300, 1450 - late));
            break;
          }
          case 'rtDrop': try { BC.app.sound('dust'); } catch (x) { /* audio */ } break;   // the drop itself: after() → BC.anim.deploy
          case 'rtOrder': if (e.state === 'fail' && e.side === ME && hasFd) Fd.float(e.id, '?', 'miss'); break;
          case 'rtStreak': if (hasFd) Fd.streak(e.side, e.n); break;
          case 'rtEmote':
            if (e.side === FOE && BC.app && BC.app.settings && BC.app.settings.rtEnemyEmotes === false) break;
            if (hasFd) Fd.emote(e.side, EMOTE_KEY[e.key] || e.key);
            break;
          case 'sgTowerHit': {
            var rin = resultIn(e, late);
            call('pips', e.id, (e.hp || 0) + 1, rin);
            if (a) { try { a.tower(figOf(e.id), 'hit', { delay: rin, sq: sqPx() }); } catch (x) { /* anim */ } }
            setTimeout(function () { try { BC.app.sound('shield'); } catch (x) { /* audio */ } }, rin);
            if (e.side === ME) call('alarm', 'tower');
            break;
          }
          case 'sgTowerDown': {
            var dms = resultIn(e, late), crumble = 0;
            call('pips', e.id, 1, dms);
            if (a) {
              crumble = reducedNow() ? 300 : (a.T.tower.shakeMs + a.T.tower.sinkMs);
              try { a.tower(figOf(e.id), 'down', { delay: dms, sq: sqPx(), layer: layer(), at: centre(e.sq) }); } catch (x) { /* anim */ }
            }
            delete gain[e.side];
            call('towerDown', e, dms + crumble);
            setTimeout(function () {
              var n = gain[e.side] != null ? gain[e.side] : fallGain(e);   // the sgElixir of this fall came right after it
              if (hasFd) {
                Fd.shake(6, 320);
                var txt = e.side !== ME ? T2('sg.b.towerDown') : n > 0 ? T2('sg.b.towerLost', { n: n }) : T2('sg.b.towerLostFull');
                Fd.banner(e.side === ME ? 'towerLost' : 'towerDown', null, { text: txt, cls: 'kingFalls sg-tower', pri: 6, ms: 1400, cue: 'banner' });
              }
              try { BC.app.sound('wxQuake'); BC.app.haptic && BC.app.haptic([60, 40, 90]); } catch (x) { /* audio */ }
              if (e.side === ME) call('elixFloat', n);
            }, dms + Math.round(crumble * 0.5));
            break;
          }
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
          case 'sgPhase':
            if (!hasFd) break;
            if (e.phase === 'rush') Fd.banner('rush', null, { text: T2('sg.b.rush'), cls: 'double', pri: 4, ms: 1300, cue: 'phaseMayhem' });
            else if (e.phase === 'ot') Fd.banner('ot', null, { text: T2('sg.b.ot'), pri: 5, ms: 1500 });
            break;
          case 'sgElixir': if (e.reason === 'towerFall') gain[e.side] = fallGain(e); break;
          case 'sgShot': break;                                       // the shot itself: rtFight's 'tower' attack (same fightId)
          case 'sgDeploy': if (e.side === FOE) call('flashFoe', e.cls); break;
          case 'sgReturn': if (e.side === ME) call('pulseCard', e.cls); break;
          case 'sgEnd': {
            call('pend', null, 0);
            var hold = Math.max(0, (e.holdMs || 0) - late);
            if (!hasFd) break;
            setTimeout(function () {
              if (e.reason === 'regicide') Fd.banner('kingFalls');
              else if (e.reason === 'towers') Fd.banner('towers', null, { text: T2('sg.b.towers'), cls: 'kingFalls', pri: 6, ms: 1100, cue: 'banner' });
              else if (e.reason === 'timeTowers' || e.reason === 'timeKing' || e.reason === 'timeEaten') Fd.banner('time');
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
     *  result; towers and Kings react through their own events (sgTowerHit / sgTowerDown / rtKingHit) */
    function fightAnim(e, late) {
      var a = An(), t = tl(e), imp = t.impact - late, res = Math.max(0, t.result - late), s = sqPx();
      var att = figOf(e.attId), def = figOf(e.defId), v = vec(e.from, e.to);
      var kind = isTowerCls(e.attCls) ? 'tower' : e.ranged ? 'ranged' : 'melee';
      var ca = centre(e.from), cb = centre(e.to);
      var defStatic = isTowerCls(e.defCls) || e.defCls === 'K', attStatic = isTowerCls(e.attCls) || e.attCls === 'K';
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
  /** sizes(W, H) → {desk, bp, board, top, foe, pilot, coach, reserve, elix, gap, pad, side}. Phones: the board side to side
   *  (W − 8, the Classic rule) unless the height cannot hold it; rows in px; spare height first grows the reserve cards (≤ +36),
   *  the rest centres the column. Desktop: min(720, H − 150, W − 2·300 − 40) with the score and enemy strip left, the reserve
   *  right. */
  function sizes(W, H) {
    if (W >= 900 && H >= 560) {
      var bsD = Math.max(240, Math.min(720, H - 150, W - 2 * 300 - 40));
      return { desk: true, bp: 'd', board: bsD, top: 48, foe: 0, pilot: 40, coach: 20, reserve: 0, elix: 34, gap: 8, pad: 8, side: 300 };
    }
    var bp = H <= 700 ? 's' : (H <= 760 ? 'm' : 'l');
    var t = { s: { top: 40, foe: 26, pilot: 32, coach: 16, reserve: 72, elix: 26, gap: 4, pad: 8 },
      m: { top: 44, foe: 28, pilot: 34, coach: 18, reserve: 84, elix: 28, gap: 5, pad: 10 },
      l: { top: 44, foe: 30, pilot: 38, coach: 20, reserve: 96, elix: 32, gap: 8, pad: 12 } }[bp];
    var used = t.top + t.foe + t.pilot + t.coach + t.reserve + t.elix + 6 * t.gap + t.pad;
    var bs = Math.max(240, Math.min(W - 8, H - used));
    var spare = Math.max(0, H - used - Math.floor(bs / 8) * 8);
    return { desk: false, bp: bp, board: bs, top: t.top, foe: t.foe, pilot: t.pilot, coach: t.coach, reserve: t.reserve + Math.min(36, Math.floor(spare / 2)),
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
      coachAt: 0, tipAt: -1e9, tipCheck: -1e9, tipSeen: {}, tip: null, coachLast: 0, rangeT: 0, kingAlarmAt: -1e9, towerAlarmAt: -1e9, toastAt: 0, marks: {}, pend: { p1: 0, p2: 0 }, counted: false, lastTick: null,
      pips: {}, lag: {}, cards: {}, foeChips: {}, deployed: 0, staticAt: 0, idles: {}, focusIds: [], rubble: [], animPaused: false, calmKey: '', waitN: null, hurtKey: '',
      pilotLocal: A().settings.rtPilot !== false, pilotWant: null, pilotTries: 0, pilotSentTick: -1 };
    var root = h('div.sg.match', { 'data-testid': 'siege' });
    S.root = root;
    el.appendChild(root);
    // top bar: ⚑ · clock + phase · ☰ ; the score row sits in the bar on phones (towers ♜♜ · eaten : eaten · ♜♜)
    var flag = h('button.ibtn.sg-flag', { type: 'button', 'aria-label': T('rt.flag'), title: T('rt.flag'), 'data-testid': 'sg-flag' }, '⚑');
    flag.addEventListener('click', function () { A().sound('tap'); confirmSurrender(); });
    S.clock = h('div.sg-clock', { 'data-testid': 'sg-clock' }, '3:00');
    S.phase = h('div.sg-phase', { 'data-testid': 'sg-phase' });
    var menuB = ui().menuButton ? ui().menuButton(function () { return { kind: 'siege', onQuit: quit, onHowto: function () { howto(false); } }; }) : null;
    if (menuB) menuB.classList.add('sg-menu');
    S.score = scoreRow();
    root.appendChild(h('div.sg-top', h('div.sg-tl', flag, h('div.sg-mid', S.clock, S.phase)), S.score.el, h('div.sg-tr', menuB)));
    var sideL = h('div.sg-side.sg-side-l'), center = h('div.sg-center'), sideR = h('div.sg-side.sg-side-r');
    root.appendChild(sideL); root.appendChild(center); root.appendChild(sideR);
    // enemy strip: its whole reserve (counts, return timers) + its elixir
    sideL.appendChild(foeStrip());
    // board
    S.wrap = h('div.sg-board', { 'data-testid': 'sg-board' });
    center.appendChild(S.wrap);
    S.view = BC.board.create(S.wrap, {});
    S.view.setState(rs.s);
    S.own = h('div.sg-own', { 'aria-hidden': 'true' });             // own ranks 1–3, under the troops
    try { S.view.ringLayer().appendChild(S.own); } catch (e) { S.view.el.appendChild(S.own); }
    S.rangeEl = h('div.sg-ranges', { 'aria-hidden': 'true' });       // a tower's line during the cue of its shot (one at a time)
    try { S.view.ringLayer().appendChild(S.rangeEl); } catch (e) { S.view.el.appendChild(S.rangeEl); }
    S.rubbleEl = h('div.sg-rubble', { 'aria-hidden': 'true' });      // a fallen tower's rubble, under the troops
    try { S.view.ringLayer().appendChild(S.rubbleEl); } catch (e) { S.view.el.appendChild(S.rubbleEl); }
    S.veil = h('div.sg-veil', { 'aria-hidden': 'true' });            // visual calm: the board dims 15 % around a live fight
    S.view.el.appendChild(S.veil);
    S.over = h('div.sg-over', { 'aria-hidden': 'true' });
    S.view.el.appendChild(S.over);
    S.edge = h('div.sg-edge', { 'aria-hidden': 'true' });            // the turn marker: a soft glow on the acting side's edge
    S.view.el.appendChild(S.edge);
    S.waitBar = h('div.sg-wait', { 'aria-hidden': 'true' }, h('i'));  // Manual: your turn, a thin countdown along the bottom edge
    S.view.el.appendChild(S.waitBar);
    S.calm = beatTracker();
    S.alarm = h('div.sg-alarm');
    S.wrap.appendChild(S.alarm);
    S.banner = h('div.sg-banner');
    S.wrap.appendChild(S.banner);
    center.appendChild(pilotRow());
    S.coach = h('div.sg-coach', { 'aria-live': 'polite' });
    center.appendChild(S.coach);
    // your reserve + elixir
    S.reserve = h('div.sg-reserve', { 'data-testid': 'sg-reserve', role: 'group', 'aria-label': T('sg.reserve') });
    sideR.appendChild(S.reserve);
    S.elixFill = h('div.sg-elix-fill'); S.elixN = h('b.sg-elix-n', '5');
    S.elixX2 = h('span.sg-elix-x2', '×2'); S.elixCu = h('span.sg-elix-cu', { title: T('sg.catchUp') }, '▲');
    S.elixRow = h('div.sg-elix', { 'data-testid': 'sg-elixir', title: T('sg.elixir') }, S.elixN, h('div.sg-elix-bar', S.elixFill, segs()), S.elixX2, S.elixCu);
    sideR.appendChild(S.elixRow);
    if (!S.pilotLocal && !(hasPilot() && S.rs.pilot[ME] === false)) { S.pilotWant = false; sendPilot(false); }
    S.field = boardField({ view: S.view, rs: function () { return S && S.rs; }, side: ME, T: T, calm: S.calm, crown: function (side) { return S ? S.score.n[side] : null; },
      layer: function () { return S && S.view ? S.view.fxLayer : null; },
      hooks: { pend: pend, pips: lagPips, alarm: alarm, elixFloat: elixFloat, flashFoe: flashFoe, pulseCard: pulseCard, towerDown: towerRubble, rangeOn: rangeOn } });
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
  screen.onLang = function () { if (!S) return; renderReserve(true); paintPilot(true); renderFoe(true); S.coach.textContent = ''; };

  function segs() { var w = h('div.sg-elix-segs'); for (var k = 0; k < 10; k++) w.appendChild(h('i')); return w; }
  function layout() {
    if (!S) return;
    var z = sizes(window.innerWidth, window.innerHeight), st = S.root.style;
    S.root.classList.toggle('desk', z.desk);
    ['s', 'm', 'l', 'd'].forEach(function (b) { S.root.classList.toggle('sg-' + b, z.bp === b); });
    ['top', 'foe', 'pilot', 'coach', 'reserve', 'elix', 'gap', 'pad', 'side'].forEach(function (k) { st.setProperty('--sg-' + k, z[k] + 'px'); });
    S.view.layout(z.board);
    st.setProperty('--sg-bs', S.view.bsPx + 'px');
    S.el.style.setProperty('--sg-bs', S.view.bsPx + 'px');
    var sq = S.view.sq || S.view.bsPx / 8;
    S.own.style.top = (5 * sq) + 'px'; S.own.style.height = (3 * sq) + 'px';
    S.pipKey = null; S.rangeKey = null;
    S.rubble.forEach(function (r) { var xy = S.view.xy(r.sq); r.el.style.transform = 'translate(' + xy.x + 'px,' + xy.y + 'px)'; r.el.style.width = r.el.style.height = sq + 'px'; });
  }

  // ---------------------------------------------------------------- the score row: towers ♜♜ + pieces eaten, per side
  function scoreRow() {
    var o = { el: null, n: {}, tw: {} };
    function side(sd) {
      o.n[sd] = h('b.sg-sc-n', '0');
      o.tw[sd] = h('span.sg-sc-tw', h('i', '♜'), h('i', '♜'));
      return h('div.sg-sc.' + (sd === ME ? 'me' : 'foe'), sd === ME ? [o.tw[sd], o.n[sd]] : [o.n[sd], o.tw[sd]]);
    }
    o.el = h('div.sg-score', { 'data-testid': 'sg-score', title: T('sg.score') }, side(ME), h('span.sg-sc-sep', ':'), side(FOE));
    return o;
  }
  function pend(side, ms) {                                          // the eaten count waits for its "+1" to land
    if (!S) return;
    if (side == null) { S.pend = { p1: 0, p2: 0 }; return; }
    S.pend[side]++;
    var rs = S.rs;
    setTimeout(function () { if (S && S.rs === rs) S.pend[side] = Math.max(0, S.pend[side] - 1); }, ms);
  }

  // ---------------------------------------------------------------- the enemy strip: its reserve (visible) + elixir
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
    var rows = safe(function () { return G().reserveOf(S.rs, FOE); }, []);
    var key = rows.map(function (r) { return r.cls + r.n + ':' + backSecs(r); }).join('|');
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
    var back = S && r && r.back ? r.back.filter(function (b) { return b.at > 0 && b.at > S.rs.t; }) : [];   // backAt 0 = ready (§2.2)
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
      switch (e.t) {
        case 'rtMove': moved.push({ e: e, beat: beat }); sync = true; break;
        case 'rtDrop': drops.push(e); sync = true; break;
        case 'rtFight': case 'rtPromo': case 'rtStatus': case 'sgTowerDown': sync = true; break;
        case 'rtReject': if (e.side === ME && e.kind !== 'pilot') reject(e.why); break;
        case 'rtPilot': if (e.side === ME) { S.pilotLocal = !!e.on; if (S.pilotWant === !!e.on) S.pilotWant = null; paintPilot(); } break;
        case 'sgDeploy': if (e.side === ME) S.deployed++; renderReserve(); renderFoe(); break;
        case 'sgReturn': case 'sgFall': case 'sgElixir': renderReserve(); renderFoe(); break;
        case 'sgEnd': end(e); break;
      }
    });
    if (sync) {
      V.setState(S.rs.s, { hold: S.field.busy() });
      try { S.field.after(moved, drops, lateOf); } catch (x) { console.warn('anim', x); }   // FLIP walks + drops (the units sit on their new squares now)
      idles();
      if (S.selPiece && !pieceById(S.selPiece)) clearSel();
      else if (S.selCls) decorate();                                  // the lit squares follow the board
    }
    applyCalm();
  }
  /** idle breathing for every figure on the board (not the towers: stone does not breathe); stopped when the unit leaves */
  function idles() {
    var V = S.view, seen = {};
    if (!BC.anim || !V || !V.units) return;
    Object.keys(V.units).forEach(function (id) {
      var u = V.units[id], p = u.piece; seen[id] = true;
      if (S.idles[id] || !u.img || (p && (p.tower || p.cls === 'R'))) return;
      S.idles[id] = BC.anim.idle(u.img, { id: id });
    });
    Object.keys(S.idles).forEach(function (id) { if (!seen[id]) { try { S.idles[id].stop(); } catch (e) { /* gone */ } delete S.idles[id]; } });
  }
  /* ---- visual calm (contract §8): one focus, the 15 % veil during a fight, the turn marker, the Manual wait */
  function applyCalm() {
    if (!S) return;
    var st = S.calm.st, V = S.view, root = S.root;
    S.calm.tick(S.rs.t);                                              // a veil never outlives its fight
    var key = [st.side, st.n, st.veil ? 1 : 0, st.focus.join(','), st.wait ? st.wait.until : 0].join('|');
    if (key === S.calmKey) return;
    S.calmKey = key;
    root.classList.toggle('sg-turn-p1', st.side === 'p1');
    root.classList.toggle('sg-turn-p2', st.side === 'p2');
    root.classList.toggle('sg-dim', !!st.veil);
    // focus: only the slot's actor (+ its target in a fight / shot)
    var tgt = st.target && (st.kind === 'fight' || st.kind === 'shot') ? st.target : null;
    S.focusIds.forEach(function (id) { var u = V.units[id]; if (u && st.focus.indexOf(id) < 0) { u.el.classList.remove('sg-focus'); u.st.classList.remove('sg-focus'); } if (u && id !== tgt) u.el.classList.remove('sg-target'); });
    st.focus.forEach(function (id) { var u = V.units[id]; if (u) { u.el.classList.add('sg-focus'); u.st.classList.add('sg-focus'); u.el.classList.toggle('sg-target', id === tgt); } });
    S.focusIds = st.focus.slice();
    // Manual: the bottom-edge countdown + a faint outline on own eligible pieces
    var myWait = !!(st.wait && st.side === ME);
    root.classList.toggle('sg-yourturn', myWait);
    if (myWait && S.waitN !== st.n) {
      S.waitN = st.n;
      var bar = S.waitBar.firstChild, ms = Math.max(0, (st.wait.until || 0) - S.rs.t);
      if (bar && bar.animate) { try { if (S.waitAnim) S.waitAnim.cancel(); S.waitAnim = bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: Math.max(1, ms), fill: 'forwards' }); } catch (e) { /* old */ } }
    } else if (!myWait && S.waitN != null) { S.waitN = null; if (S.waitAnim) { try { S.waitAnim.cancel(); } catch (e) { /* gone */ } S.waitAnim = null; } }
    eligible(myWait);
  }
  function eligible(on) {
    var V = S.view, rs = S.rs, Gs = G();
    Object.keys(V.units).forEach(function (id) {
      var u = V.units[id], p = u.piece, ok = false;
      if (on && p && p.side === ME && !isStatic(id)) ok = safe(function () { return Gs.ready(rs, id); }, 0) >= 1 && !safe(function () { return Gs.landing(rs, id); }, false) && !safe(function () { return Gs.locked(rs, id); }, false);
      u.el.classList.toggle('sg-elig', !!ok);
    });
  }
  /** a tower about to fire (the cue of its shot), or your tower tapped: its range lights up — the 8 squares around it and its
   *  rook lines; null clears */
  function rangeOn(towerId) {
    if (!S) return;
    S.rangeEl.innerHTML = '';
    clearTimeout(S.rangeT);
    if (!towerId) return;
    var x = pieceById(towerId); if (!x) return;
    var range = (D().SIEGE_V6 && D().SIEGE_V6.TOWER && D().SIEGE_V6.TOWER.range) || 3, L = towerLines(S.rs.s, x.sq, x.p.side, range), V = S.view;
    L.sqs.map(function (q) { return [q, 'line']; }).concat(L.ring.map(function (q) { return [q, 'ring']; })).forEach(function (qq) {
      var q = qq[0], xy = V.xy(q), t = h('i.sg-range.' + qq[1] + '.' + (x.p.side === ME ? 'mine' : 'theirs'), { 'data-testid': 'sg-range' });
      t.style.left = xy.x + 'px'; t.style.top = xy.y + 'px'; t.style.width = t.style.height = V.sq + 'px';
      S.rangeEl.appendChild(t);
    });
  }
  /** the rubble a fallen tower leaves on its square (after the crumble) */
  function towerRubble(e, ms) {
    var rs = S && S.rs;
    setTimeout(function () {
      if (!S || S.rs !== rs || !e || !e.sq || S.rubble.some(function (r) { return r.sq === e.sq; })) return;
      var V = S.view, xy = V.xy(e.sq);
      if (BC.anim) BC.anim.tower(null, 'rubble', { layer: S.rubbleEl, at: xy, sq: V.sq }).then(function (el) { if (el && S) S.rubble.push({ sq: e.sq, el: el }); });
    }, Math.max(0, ms || 0));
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
    renderReserve();
    renderFoe();
    S.alarm.classList.toggle('on', now - Math.max(S.kingAlarmAt, S.towerAlarmAt) < 1600);
    syncPilot();
    marks();
    pips(now);
    applyCalm();                                                      // safety net: the veil / focus follow the clock even with no events
    coach(now);
  }
  function scores() {
    var sc = safe(function () { return G().score(S.rs); }, null); if (!sc) return;
    [ME, FOE].forEach(function (sd) {
      var n = String(Math.max(0, (sc[sd].eaten || 0) - S.pend[sd]));
      if (S.score.n[sd].textContent !== n) S.score.n[sd].textContent = n;
      var tw = sc[sd].towers, ic = S.score.tw[sd].children;
      for (var k = 0; k < ic.length; k++) ic[k].classList.toggle('down', k >= tw);
    });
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
  /** elixFloatText(n) → «+3», or «Эликсир полон» / "Elixir full" when a tower fall found the bar already full (n = 0) */
  function elixFloatText(n) { return n > 0 ? '+' + n : T('sg.elixFull'); }
  function elixFloat(n) {
    if (!S) return;
    var full = !(n > 0), f = h('span.sg-elix-float.stroke-sm' + (full ? '.full' : ''), { 'data-testid': 'sg-elix-float' }, elixFloatText(n));
    S.elixRow.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1500);
    if (!full) { try { A().sound('elixir', { k: 4 }); } catch (e) { /* audio */ } }
  }
  function alarm(kind) {
    if (!S) return;
    if (kind === 'king') { S.kingAlarmAt = performance.now(); S.alarm.textContent = T('rt.kingAlarm'); try { A().haptic && A().haptic('heavy'); } catch (e) { /* no vibration */ } }
    else if (performance.now() - S.kingAlarmAt > 1600) { S.towerAlarmAt = performance.now(); S.alarm.textContent = T('sg.towerAlarm'); }
  }
  /** minimal marks (visual calm): a small dot on own pieces holding an order, the selection, a faint tint on the wounded; no rings, no badges */
  function marks() {
    var rs = S.rs, s = rs.s, V = S.view, seen = {}, Gs = G();
    for (var i = 0; i < s.board.length; i++) {
      var p = s.board[i]; if (!p) continue;
      if (safe(function () { return Gs.isStatic(rs, p.id); }, p.cls === 'K' || p.cls === 'R')) continue;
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
  /** pipBox(s, n, shield) → {left, top, w, h, d} (px in the unit's own square box, pure): the HP pill docked on the square's bottom
   *  edge under the feet, centred — n dots of d px (+ the keep shield). V7 (owner: «значки жизни не пиши поверх игроков»): it
   *  lives inside the unit (z = its row), so the row in front paints over it and it never paints over any figure; the figure's
   *  head and upper body end above 0.45 of the square (css/board.css .u-fig: feet at 0.88, height ≤ 1.32 squares), the pill
   *  starts below 0.85. front = a piece stands on the square in front (it would hide the pill's middle behind its head): the pill
   *  slides to the square's left edge, beside that head. */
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
  /** HP pips: on each standing tower and each King (+ a keep shield while a tower stands); a fresh blow waits for its fight */
  function lagPips(id, hpBefore, ms) {
    if (!S || !id) return;
    S.lag[id] = { hp: hpBefore, until: performance.now() + (ms || 0) };
    setTimeout(function () { if (!S || !S.pips[id]) return; var el = S.pips[id].el; el.classList.remove('crack'); void el.offsetWidth; el.classList.add('crack'); }, ms || 0);
  }
  function pips(now) {
    var rs = S.rs, V = S.view, list = [];
    [ME, FOE].forEach(function (sd) {
      safe(function () { return G().towers(rs, sd); }, []).forEach(function (t) { if (t.alive) list.push({ id: t.id, sq: t.sq, hp: t.hp, max: t.maxHp || (D().SIEGE_V6 && D().SIEGE_V6.TOWER && D().SIEGE_V6.TOWER.hp) || 3, side: sd, kind: 'tower' }); });
      var k = safe(function () { return G().king(rs, sd); }, null);
      if (k && k.sq) list.push({ id: k.id, sq: k.sq, hp: k.hp, max: k.maxHp || 2, side: sd, kind: 'king', keep: !!k.keep, grace: !!k.grace });
    });
    var seen = {};
    list.forEach(function (x) {
      seen[x.id] = true;
      var lg = S.lag[x.id], hp = lg && now < lg.until ? Math.max(x.hp, lg.hp) : x.hp;
      if (lg && now >= lg.until) delete S.lag[x.id];
      var r = S.pips[x.id], u = V.units && V.units[x.id];
      if (!r) r = S.pips[x.id] = { el: h('div.sg-pips.' + x.kind + (x.side === ME ? '.mine' : '.theirs'), { 'data-testid': 'sg-pips-' + x.kind }), key: '' };
      if (!u || !u.el) { if (r.el.parentNode) r.el.parentNode.removeChild(r.el); r.key = ''; return; }
      if (r.el.parentNode !== u.el) { u.el.appendChild(r.el); r.key = ''; }   // inside the unit, after its figure: z = its row
      var front = pieceInFront(x.sq);
      var key = hp + '/' + x.max + '|' + (x.keep ? 'k' : '') + (x.grace ? 'g' : '') + '|' + V.sq + '|' + (front ? 'f' : '');
      if (key === r.key) return;
      r.key = key;
      var bx = pipBox(V.sq, x.max, x.kind === 'king' && x.keep, front);
      r.el.style.left = bx.left + 'px'; r.el.style.top = bx.top + 'px'; r.el.style.width = bx.w + 'px'; r.el.style.height = bx.h + 'px';
      r.el.style.setProperty('--pd', bx.d + 'px');
      r.el.innerHTML = '';
      for (var k = 0; k < x.max; k++) r.el.appendChild(h('i' + (k < hp ? '.on' : '')));          // the dots first: beside a head in front, they stay in view
      if (x.kind === 'king' && x.keep) r.el.appendChild(h('span.sg-keep', { title: T('sg.keep') }, '🛡'));
      r.el.classList.toggle('grace', !!x.grace);
      r.el.setAttribute('title', (x.kind === 'king' ? T('sg.king') : T('sg.tower')) + ' ' + hp + '/' + x.max);
    });
    Object.keys(S.pips).forEach(function (id) { if (!seen[id]) { var r = S.pips[id]; if (r.el.parentNode) r.el.parentNode.removeChild(r.el); delete S.pips[id]; } });
  }
  /** the tower range hint (pure): a tower strikes every enemy on the 8 squares around it (ring) and along its rook lines (≤ range,
   *  line of sight, the first piece stops a line). towerLines(s, sq, side, range) → {sqs: the line squares, ring: the ring squares
   *  that are not on a line, all: both, hit: an enemy (not the King) stands in range} */
  function towerLines(s, sq, side, range) {
    var N = s.size, cr = U().sqToCR(sq), out = [], ring = [], hit = false, seen = {};
    function enemy(p) { return p && p.side !== side && p.cls !== 'K'; }
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      for (var k = 1; k <= range; k++) {
        var c = cr.c + d[0] * k, r = cr.r + d[1] * k; if (c < 0 || r < 0 || c >= N || r >= N) break;
        var q = U().crToSq(c, r), p = s.board[U().sqToIdx(q, N)];
        out.push(q); seen[q] = true;
        if (p) { if (enemy(p)) hit = true; break; }
      }
    });
    var RG = (BC.data.SIEGE_V6 && BC.data.SIEGE_V6.TOWER.ring) || 1;
    for (var dc = -RG; dc <= RG; dc++) for (var dr = -RG; dr <= RG; dr++) {
      var c2 = cr.c + dc, r2 = cr.r + dr; if ((!dc && !dr) || c2 < 0 || r2 < 0 || c2 >= N || r2 >= N) continue;
      if (Math.max(Math.abs(dc), Math.abs(dr)) > 1 && (!dc || !dr)) continue;   // beyond the ring's first step the orthogonals belong to the lines (line of sight)
      var q2 = U().crToSq(c2, r2);
      if (enemy(s.board[U().sqToIdx(q2, N)])) hit = true;
      if (!seen[q2]) ring.push(q2);
    }
    return { sqs: out, ring: ring, all: out.concat(ring), hit: hit };
  }
  /* ---- the coach's contextual tips (after the first hints the coach still explains the towers): at most one every TIP.gap,
     never while a fight is on (a tip on screen waits it out), each once a match, in both Auto and Manual (all four concern
     what you do with your reserve and orders either way). coachTip(rs, seen, me) → the tip key due now, or null (pure). */
  var TIP = { gap: 20000, ms: 5000, every: 400, order: ['low', 'ring', 'last', 'full'] };
  function coachTip(rs, seen, me) {
    var Gs = G(); if (!Gs || !rs || rs.over || rs.phase === 'count') return null;
    me = me || ME; seen = seen || {};
    var foe = other(me), mine = safe(function () { return Gs.towers(rs, me); }, []).filter(function (t) { return t.alive; });
    var due = {
      low: function () { return mine.some(function (t) { return t.hp === 1; }); },
      ring: function () {
        var s = rs.s, N = s.size;
        return mine.some(function (t) {
          if (!t.sq) return false;
          var cr = U().sqToCR(t.sq);
          for (var dc = -1; dc <= 1; dc++) for (var dr = -1; dr <= 1; dr++) {
            var c = cr.c + dc, r = cr.r + dr; if ((!dc && !dr) || c < 0 || r < 0 || c >= N || r >= N) continue;
            var p = s.board[U().sqToIdx(U().crToSq(c, r), N)];
            if (p && p.side === foe && p.cls !== 'K' && !p.tower) return true;
          }
          return false;
        });
      },
      last: function () { return safe(function () { return Gs.towers(rs, foe); }, []).filter(function (t) { return t.alive; }).length === 1; },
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
    var cw = S.calm && S.calm.st.wait, tip = tipNow(now, dt);
    if (cw && S.calm.st.side === ME && !S.selCls && !S.selPiece) k = 'sg.turn.wait';     // Manual: the engine waits for your order (≤ 3 s)
    else if (tip && !S.selCls) k = tip;                                                   // a contextual tip (towers, elixir)
    else if (S.selCls) {
      var c = safe(function () { return G().costOf(rs, ME, S.selCls); }, null), el = safe(function () { return G().elixir(rs, ME); }, 0);
      if (c != null && c > el) { k = 'sg.coach.poor'; v = { n: c }; } else k = 'sg.coach.pick';
    } else if (S.deployed === 0) k = 'sg.coach.first';
    else if (!pilotOn()) k = 'rt.pilot.coach';
    else if ((rs.stats && rs.stats[ME] && rs.stats[ME].orders) === 0 && now - S.coachAt < 60000) k = 'sg.coach.order';
    if (rs.phase === 'count' && !S.selCls) k = '';
    if (rs.over) k = '';
    var txt = k ? T(k, v) : '';
    if (S.coach.textContent !== txt) { S.coach.textContent = txt; S.coach.classList.toggle('on', !!txt); S.coach.classList.toggle('tip', k.indexOf('sg.tip.') === 0); }
  }
  function reject(why) {
    var now = performance.now(); if (now - S.toastAt < 700) return; S.toastAt = now;
    var k = 'sg.reject.' + why;
    A().toast(BC.i18n && BC.i18n.has && BC.i18n.has(k) ? T(k) : T('sg.reject.other'));
    try { A().sound('illegal'); } catch (e) { /* audio */ }
  }

  // ---------------------------------------------------------------- your reserve: 4 cards (glyph, cost, ×count, return timer)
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
  function renderReserve(force) {
    if (!S) return;
    var rs = S.rs, rows = safe(function () { return G().reserveOf(rs, ME); }, []), el = safe(function () { return G().elixir(rs, ME); }, 0);
    var key = rows.map(function (r) { return r.cls + r.n + ':' + r.cost + ':' + backSecs(r); }).join('|') + '|' + el + '|' + S.selCls + '|' + lang();
    if (!force && key === S.resKey) return;
    if (S.drag && S.drag.on) { S.resKey = null; return; }             // never swap the card buttons under a finger
    S.resKey = key;
    var ids = {};
    rows.forEach(function (r) {
      ids[r.cls] = true;
      var cost = r.cost != null ? r.cost : (r.back && r.back.length ? r.back[0].cost : cost0(r.cls));
      var can = r.n > 0 && cost <= el, bs = backSecs(r), b = S.cards[r.cls];
      if (!b) { b = S.cards[r.cls] = h('button.sg-card', { type: 'button', 'data-cls': r.cls, 'data-testid': 'sg-card-' + r.cls }); bindCard(b, r.cls); S.reserve.appendChild(b); }
      b.className = 'sg-card' + (can ? '' : ' dim') + (r.n ? '' : ' out') + (S.selCls === r.cls ? ' sel' : '');
      b.dataset.n = String(r.n); b.dataset.cost = String(cost);
      b.setAttribute('aria-pressed', String(S.selCls === r.cls));
      b.setAttribute('title', T('sg.card.title', { name: T('cls.' + r.cls), cost: cost, n: r.n }));
      b.setAttribute('aria-label', T('sg.card.title', { name: T('cls.' + r.cls), cost: cost, n: r.n }));
      b.innerHTML = '';
      b.appendChild(h('span.sg-card-in', cardPic(r.cls), h('b.sg-cost', String(cost)), h('span.sg-nm', T('cls.' + r.cls)),
        h('b.sg-cnt', '×' + r.n), bs != null ? h('span.sg-back', { 'data-testid': 'sg-back-' + r.cls }, '⟲ ' + T('sg.backIn', { n: bs })) : null));
    });
  }
  function pulseCard(cls) { var b = S && S.cards[cls]; if (b && b.animate) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 360 }); }
  function legal(cls) { return safe(function () { return G().legalDeploySquares(S.rs, ME, cls); }, []); }
  function pickCard(cls) {
    if (!S || S.rs.over) return;
    var rows = safe(function () { return G().reserveOf(S.rs, ME); }, []), r = rows.filter(function (x) { return x.cls === cls; })[0];
    if (r && !r.n) { reject('none'); return; }
    S.selCls = S.selCls === cls ? null : cls; S.selPiece = null;
    A().sound(S.selCls ? 'cardLift' : 'tap');
    if (S.selCls && !legal(cls).length) reject('noSquare');
    decorate(); renderReserve(true);
  }
  function deployAt(cls, sq) {
    var why = safe(function () { return G().deployWhy(S.rs, ME, cls, sq); }, null);
    if (why && why !== 'count') { reject(why); return false; }
    if (why === 'count') { reject('count'); return false; }
    send({ kind: 'deploy', cls: cls, sq: sq }); A().sound('tap');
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
  function tap(sq) {
    if (!S || S.rs.over) return;
    var s = S.rs.s, q = s.board[U().sqToIdx(sq, s.size)];
    if (S.selCls) {
      if (legal(S.selCls).indexOf(sq) >= 0) { deployAt(S.selCls, sq); return; }
      if (q && q.side === ME && !isStatic(q.id) && S.rs.phase !== 'count') { S.selCls = null; S.selPiece = q.id; decorate(); renderReserve(true); return; }
      var why = safe(function () { return G().deployWhy(S.rs, ME, S.selCls, sq); }, 'other');
      reject(why || 'other');
      return;
    }
    if (S.rs.phase === 'count') return;
    if (S.selPiece) {
      var x = pieceById(S.selPiece);
      if (q && q.side === ME && !isStatic(q.id)) { S.selPiece = q.id === S.selPiece ? null : q.id; decorate(); return; }
      if (x) { send({ kind: 'order', id: S.selPiece, to: sq }); A().sound('tap'); }
      S.selPiece = null; decorate();
      return;
    }
    if (q && q.side === ME) {
      if (isStatic(q.id)) {
        var t = performance.now(); if (t - S.staticAt > 1500) { S.staticAt = t; A().toast(T('sg.static')); }
        if (q.tower && !(S.calm && S.calm.st.kind === 'shot')) { rangeOn(q.id); S.rangeT = setTimeout(function () { if (S && !(S.calm && S.calm.st.kind === 'shot')) rangeOn(null); }, 1600); }
        return;
      }
      S.selPiece = q.id; decorate();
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
  /** «Как играть в Осаду»: 4 lines + a mini diagram (your three ranks, the King between two towers); first entry and the ☰ */
  function howtoNode() {
    var grid = h('div.sg-mini', { 'aria-hidden': 'true' });
    for (var r = 3; r >= 0; r--) for (var c = 0; c < 8; c++) {
      var g = r === 0 && (c === 2 || c === 6) ? '♜' : r === 0 && c === 4 ? '♚' : '';
      // the g-tower's range: the 8 squares around it (ring) + its line up the file (3 squares)
      var ring = Math.abs(c - 6) <= 1 && r <= 1 && !(r === 0 && c === 6), line = c === 6 && r >= 2;
      grid.appendChild(h('i' + ((r + c) % 2 ? '.lt' : '.dk') + (r <= 2 ? '.own' : '') + (r === 0 && (c === 2 || c === 6) ? '.tw' : '') + (ring ? '.rg' : '') + (line ? '.rl' : ''), g));
    }
    return h('div.sg-howto', { 'data-testid': 'sg-howto' },
      h('div.sg-mini-wrap', grid, h('div.sg-mini-cap', T('sg.howto.d1')), h('div.sg-mini-cap.rg', T('sg.howto.d2'))),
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
        Object.keys(V.units).forEach(function (id) { var u = V.units[id], p = u.piece; if (p && p.side === e.winner && p.cls !== 'R' && !p.tower) figs.push(u.fig); });
        try { BC.anim.cheer(figs, {}); } catch (x) { /* anim */ }
      }
    }, fast ? 0 : lead);
    setTimeout(function () {
      if (!S || S.rs !== rs) return;
      if (BC.match && BC.match.finishSiege) BC.match.finishSiege(rs, S.meta);
      else A().go('results', { state: rs.s, human: ME, win: e.winner === ME, draw: !!e.draw, stats: { kos: {} }, meta: S.meta, kind: 'quick' }, { replace: true });
    }, fast ? 0 : lead + 1700);
  }

  return { siegeui: { screen: screen, howto: howto, _: { boardField: boardField, beatTracker: beatTracker, platesFor: platesFor, sizes: sizes, towerLines: towerLines, pipBox: pipBox, GLYPH: GLYPH, fallGain: fallGain, coachTip: coachTip, TIP: TIP,
    elixFloatText: function (n) { return elixFloatText(n); },
    S: function () { return S; }, setS: function (x) { S = x; }, quit: function () { quit(); }, setPilot: function (on) { setPilot(on); }, pilotOn: function () { return pilotOn(); },
    tap: function (sq) { tap(sq); }, pickCard: function (cls) { pickCard(cls); }, howtoNode: howtoNode } } };
});
