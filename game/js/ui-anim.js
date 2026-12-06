/* TIMURAJI · Battle Chess — ui-anim.js (BC.anim): small, lively movements for the hero cut-outs (V6, used by the «Осада» /
 * Siege screen only in this build; Classic and Auto Battle neither load nor call it — their visuals are unchanged).
 *
 * Code only: CSS keyframes (css/anim.css: the idle breathing, the cue ring, dust, rubble) + the Web Animations API for every
 * action. No new images: it moves the existing cut-outs (assets/cut/*.webp). Generic: it knows nothing about Siege — the caller
 * hands it elements and pixel geometry.
 *
 * Elements (ui-board.js unit record, read only): u.el and u.st are positioned by the board (inline translate) and are NEVER
 * animated here; idle runs on u.img through a class; actions run on u.fig through WAAPI (they compose with idle because they sit
 * on different elements). A walk is FLIP: the caller lets the board move the unit to its new square first, then walk() plays the
 * figure in from the old square (path = px offsets of each crossed square relative to the destination, last = {x:0, y:0}).
 *
 * API (every call accepts a null element / no DOM and resolves; Promises resolve on the end or duration + 400 ms):
 *   T · idle(img, {id}) → {stop()} · cue(fig, ms, o) · walk(fig, path, {ms, face, facing, sq, with}) ·
 *   attack(fig, targetFig, 'melee'|'ranged'|'tower', {contactAt, result, sq, vec, lane, layer}) · hit(fig, {from, tone, sq, delay}) ·
 *   stumble(fig, {away, sq, delay}) · ko(fig, {away, sq, delay, layer, at}) · deploy(fig, {ms, sq, layer, at}) ·
 *   tower(el, 'shot'|'hit'|'down'|'rubble', o) · king(fig, 'flinch'|'fall', o) · cheer(figs, {sq}) · settle(el) · bind(root) ·
 *   pause() · resume() · clear() · reduced() · _: {plan(kind, o), heavy, phaseOf(id), live()}
 * o.delay (ms, every call) starts the animation later on the same WAAPI clock (pause() holds it too).
 * Only transform and opacity animate (no layout properties); reduced motion (prefers-reduced-motion or the in-game setting,
 * BC.app.reducedMotion()) swaps every plan for opacity-only fades. At most ONE heavy animation (dust, debris, crumble, win
 * hop) runs at a time; a second heavy request plays its light version. Live heavy fx carry .an-heavy. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  if (!BC.app && typeof global !== 'undefined' && global.BC) BC = global.BC;

  /* ---------------------------------------------------------------- the one timing table (synced with the engine beat:
     move slot durMs 1200, fight lock 2400 + settle 600; the field's rt timeline puts the impact at 1240 and the result at 1320) */
  var T = {
    idle: { minMs: 2400, maxMs: 3200, scaleY: 1.025, swayDeg: 1 },
    cue: { ms: 300, scale: 1.06, ring: 0.6 },
    walk: { hopK: 0.22, squash: [1.08, 0.92], squashMs: 90, lastMs: 120, tailMs: 100 },
    melee: { leanDeg: 6, leanMs: 150, lungeK: 0.35, lungeMs: 180, flashMs: 90, backMs: 250 },
    ranged: { recoilK: 0.08, recoilMs: 160, streakMs: 180 },
    hit: { recoilK: 0.12, shakePx: 3, ms: 220, flashMs: 140 },
    stumble: { deg: 8, backK: 0.06, ms: 360 },
    ko: { tipDeg: 70, tipMs: 450, dropK: 0.1, fadeMs: 350, dustMs: 500 },
    deploy: { ms: 1200, fromK: 1.2, fallAt: 0.55, dustMs: 520 },
    tower: { shotPx: 3, shotMs: 220, hitMs: 300, hitPx: 2, shakeMs: 300, sinkK: 0.35, sinkMs: 600 },
    king: { flinchDeg: 4, flinchK: 0.08, flinchMs: 320, fallDeg: 80, fallMs: 1100 },
    cheer: { k: 0.25, ms: 360, gapMs: 120, max: 8 },
    reduced: { fadeMs: 200, flashMs: 220, koMs: 300 },
    base: { lockMs: 2400, impact: 1240, result: 1320, settleMs: 600 }
  };
  var HEAVY = { ko: 1, deploy: 1, towerDown: 1, cheer: 1 };
  var EASE_OUT = 'cubic-bezier(.22,1,.36,1)', EASE_IN = 'cubic-bezier(.55,0,1,.45)';

  function dom() { return typeof document !== 'undefined' && !!document.createElement; }
  function reduced() { try { return !!(BC.app && BC.app.reducedMotion && BC.app.reducedMotion()); } catch (e) { return false; } }
  function hash(s) { s = String(s == null ? '' : s); var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x >>> 0; }
  /** phaseOf(id) → {dur, delay}: the breathing period 2400–3200 ms and a negative delay (a phase), both from the id (no Math.random) */
  function phaseOf(id) {
    var x = hash('an:' + id), span = T.idle.maxMs - T.idle.minMs;
    var dur = T.idle.minMs + (x % (span + 1));
    return { dur: dur, delay: -((x >>> 11) % dur) };
  }
  function r1(v) { return Math.round(v * 10) / 10; }
  function unit(v) { var L = Math.sqrt(v.x * v.x + v.y * v.y); return L > 0 ? { x: v.x / L, y: v.y / L } : { x: 0, y: 0 }; }
  function tr(x, y, rot, sx, sy) {
    var s = 'translate(' + r1(x || 0) + 'px,' + r1(y || 0) + 'px)';
    if (rot) s += ' rotate(' + r1(rot) + 'deg)';
    if ((sx != null && sx !== 1) || (sy != null && sy !== 1)) s += ' scale(' + (sx == null ? 1 : Math.round(sx * 1000) / 1000) + ',' + (sy == null ? 1 : Math.round(sy * 1000) / 1000) + ')';
    return s;
  }
  function step(el, kf, dur, delay, extra) {
    var o = { duration: Math.max(1, Math.round(dur)), delay: Math.max(0, Math.round(delay || 0)), easing: 'linear', fill: 'none' };
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return { el: el, keyframes: kf, opts: o };
  }
  function endOf(p) { var m = 0; (p || []).forEach(function (s) { m = Math.max(m, (s.opts.delay || 0) + (s.opts.duration || 0)); }); return m; }

  // ---------------------------------------------------------------- the plans (pure; tests/v6-anim.test.js)
  /** plan(kind, o) → [{el, keyframes, opts}]. el names the element: 'fig' (the actor's figure), 'target' (the other figure),
   *  'with' (carried along a walk), 'ring' (the cue ring), 'flash' (a light overlay on the figure), 'fx:dust' | 'fx:dring' |
   *  'fx:streak' | 'fx:spark' | 'fx:debris' (one-shot effect elements in o.layer). o.sq = the square in px (default 48),
   *  o.reduced forces the reduced plan, o.light the light (no heavy fx) version, o.delay shifts every step. */
  function plan(kind, o) {
    o = o || {};
    var sq = o.sq || 48, rd = o.reduced != null ? !!o.reduced : reduced(), d0 = o.delay || 0, out = [];
    function push(s) { s.opts.delay += d0; out.push(s); return s; }
    var R = T.reduced;
    switch (kind) {
      case 'idle': break;                                             // a CSS animation (.an-idle), no WAAPI steps
      case 'cue': {
        var cms = o.ms != null ? o.ms : T.cue.ms;
        if (!rd) push(step('fig', [{ transform: tr(0, 0, 0, 1, 1) }, { transform: tr(0, 0, 0, T.cue.scale, T.cue.scale), offset: 0.5 }, { transform: tr(0, 0, 0, 1, 1) }], cms, 0, { easing: 'ease-in-out' }));
        push(step('ring', [{ opacity: 0 }, { opacity: T.cue.ring, offset: 0.5 }, { opacity: 0 }], cms, 0));
        break;
      }
      case 'walk': {
        var path = (o.path && o.path.length) ? o.path : [{ x: 0, y: 0 }];
        if (path.length < 2) path = [path[0], { x: 0, y: 0 }];
        var ms = Math.max(120, o.ms != null ? o.ms : 1100);
        if (rd) { push(step('fig', [{ opacity: 0 }, { opacity: 1 }], Math.min(ms, R.fadeMs), 0)); break; }
        var segs = path.length - 1, dx = path[segs].x - path[0].x;
        var mir = o.face === 1 || o.face === -1 ? o.face : (o.facing && Math.abs(dx) > 1 && Math.sign(dx) !== Math.sign(o.facing) ? -1 : 1);
        var land = T.walk.squashMs, last = T.walk.lastMs, hop = T.walk.hopK * sq, kf = [], wk = [];
        var segMs = (ms - last + land) / segs;                        // the last landing squash is a little longer
        var t = 0;
        function at(ms0) { return Math.max(0, Math.min(1, ms0 / ms)); }
        kf.push({ transform: tr(path[0].x, path[0].y, 0, mir, 1), offset: 0 }); wk.push({ transform: tr(path[0].x, path[0].y), offset: 0 });
        for (var i = 0; i < segs; i++) {
          var a = path[i], b = path[i + 1], fly = segMs - land, isLast = i === segs - 1;
          var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - hop;
          kf.push({ transform: tr(mx, my, 0, mir * 0.98, 1.03), offset: at(t + fly / 2), easing: 'ease-in' });
          wk.push({ transform: tr(mx, (a.y + b.y) / 2), offset: at(t + fly / 2) });
          kf.push({ transform: tr(b.x, b.y, 0, mir * T.walk.squash[0], T.walk.squash[1]), offset: at(t + fly), easing: 'ease-out' });
          wk.push({ transform: tr(b.x, b.y), offset: at(t + fly) });
          var lm = isLast ? last : land;
          if (!isLast) kf.push({ transform: tr(b.x, b.y, 0, mir, 1), offset: at(t + fly + lm) });
          t += fly + lm;
        }
        kf.push({ transform: tr(0, 0, 0, 1, 1), offset: 1 }); wk.push({ transform: tr(0, 0), offset: 1 });
        // offsets must rise: squeeze any rounding tie
        [kf, wk].forEach(function (L) { for (var k = 1; k < L.length; k++) if (L[k].offset < L[k - 1].offset) L[k].offset = L[k - 1].offset; });
        push(step('fig', kf, ms, 0));
        push(step('with', wk, ms, 0));
        break;
      }
      case 'attack': {
        var kd = o.kind || 'melee', contact = o.contactAt != null ? o.contactAt : T.base.impact, v = unit(o.vec || { x: 0, y: -1 });
        if (rd) { push(step('target', [{ opacity: 1 }, { opacity: 0.45, offset: 0.5 }, { opacity: 1 }], R.flashMs, Math.max(0, contact - R.flashMs / 2))); break; }
        if (kd === 'melee') {
          var M = T.melee, start = Math.max(0, contact - M.leanMs - M.lungeMs), dur = M.leanMs + M.lungeMs + M.backMs, L2 = M.lungeK * sq, lean = -M.leanDeg * (v.x >= 0 ? 1 : -1);
          push(step('fig', [{ transform: tr(0, 0), offset: 0 },
            { transform: tr(-v.x * sq * 0.04, -v.y * sq * 0.04, lean), offset: M.leanMs / dur, easing: EASE_OUT },
            { transform: tr(v.x * L2, v.y * L2, -lean * 0.5), offset: (M.leanMs + M.lungeMs) / dur, easing: 'ease-in-out' },
            { transform: tr(0, 0), offset: 1 }], dur, start));
          if (o.layer || o.fx) push(step('fx:spark', [{ opacity: 0, transform: tr(0, 0, 0, 0.4, 0.4) }, { opacity: 1, transform: tr(0, 0, 45, 1.2, 1.2), offset: 0.35 }, { opacity: 0, transform: tr(0, 0, 90, 1.5, 1.5) }], M.flashMs * 2, contact));
        } else {
          var Rg = T.ranged, s0 = Math.max(0, contact - Rg.streakMs), rk = (kd === 'tower' ? T.tower.shotPx / sq : Rg.recoilK) * sq;
          push(step('fig', [{ transform: tr(0, 0) }, { transform: tr(-v.x * rk, -v.y * rk), offset: 0.3, easing: EASE_OUT }, { transform: tr(0, 0) }], Math.max(Rg.recoilMs, kd === 'tower' ? T.tower.shotMs : 0), s0));
          var ln = o.lane && o.lane.length >= 2 ? o.lane : null;
          if (ln) {
            var a0 = ln[0], b0 = ln[ln.length - 1], ang = Math.atan2(b0.y - a0.y, b0.x - a0.x) * 180 / Math.PI;
            push(step('fx:streak', [{ opacity: 0, transform: tr(a0.x, a0.y, ang, 0.3, 1) }, { opacity: 1, transform: tr((a0.x * 2 + b0.x) / 3, (a0.y * 2 + b0.y) / 3, ang, 1, 1), offset: 0.3 },
              { opacity: 1, transform: tr(b0.x, b0.y, ang, 0.8, 1), offset: 0.92 }, { opacity: 0, transform: tr(b0.x, b0.y, ang, 0.4, 1) }], Rg.streakMs, s0, { easing: 'ease-in' }));
          }
        }
        break;
      }
      case 'hit': {
        var H = T.hit, f = unit(o.from || { x: 0, y: -1 }), rk2 = H.recoilK * sq, sp = Math.min(3, Math.max(2, H.shakePx)), red = o.tone === 'red';
        if (rd) { push(step('fig', [{ opacity: 1 }, { opacity: 0.45, offset: 0.5 }, { opacity: 1 }], R.flashMs, 0)); break; }
        // f = the direction from the attacker to this piece: recoil along it, then three small shakes
        push(step('fig', [{ transform: tr(0, 0) }, { transform: tr(f.x * rk2, f.y * rk2), offset: 0.3, easing: EASE_OUT },
          { transform: tr(f.x * rk2 + sp, f.y * rk2), offset: 0.45 }, { transform: tr(f.x * rk2 * 0.6 - sp, f.y * rk2 * 0.6), offset: 0.6 },
          { transform: tr(f.x * rk2 * 0.3 + sp * 0.6, f.y * rk2 * 0.3), offset: 0.75 }, { transform: tr(0, 0) }], H.ms, 0));
        push(step('flash', [{ opacity: 0 }, { opacity: red ? 0.75 : 0.6, offset: 0.25 }, { opacity: 0 }], H.flashMs, 0, { tone: red ? 'red' : 'white' }));
        break;
      }
      case 'stumble': {
        var Sb = T.stumble, aw = unit(o.away || { x: 0, y: 1 }), bk = Sb.backK * sq, sg = aw.x >= 0 ? 1 : -1;
        if (rd) { push(step('fig', [{ opacity: 1 }, { opacity: 0.6, offset: 0.5 }, { opacity: 1 }], R.flashMs, 0)); break; }
        push(step('fig', [{ transform: tr(0, 0) }, { transform: tr(aw.x * bk, aw.y * bk, Sb.deg * sg), offset: 0.35, easing: EASE_OUT },
          { transform: tr(aw.x * bk * 0.5, aw.y * bk * 0.5, -Sb.deg * 0.3 * sg), offset: 0.7 }, { transform: tr(0, 0) }], Sb.ms, 0));
        break;
      }
      case 'ko': {
        var K = T.ko, aw2 = unit(o.away || { x: 1, y: 0 }), dir = aw2.x !== 0 ? (aw2.x > 0 ? 1 : -1) : (o.side === 'top' ? -1 : 1);
        if (rd) { push(step('fig', [{ opacity: 1 }, { opacity: 0 }], R.koMs, 0, { fill: 'forwards' })); break; }
        var kms = K.tipMs + K.fadeMs, dr = K.dropK * sq;
        push(step('fig', [{ transform: tr(0, 0), opacity: 1, offset: 0 },
          { transform: tr(aw2.x * sq * 0.06, dr, K.tipDeg * dir), opacity: 1, offset: K.tipMs / kms, easing: 'linear' },
          { transform: tr(aw2.x * sq * 0.08, dr * 1.2, K.tipDeg * dir), opacity: 0, offset: 1 }], kms, 0, { easing: EASE_IN, fill: 'forwards' }));
        if (!o.light) push(step('fx:dust', [{ opacity: 0, transform: tr(0, 0, 0, 0.4, 0.4) }, { opacity: 0.85, transform: tr(0, -sq * 0.04, 0, 1, 0.8), offset: 0.3 },
          { opacity: 0, transform: tr(0, -sq * 0.12, 0, 1.6, 1) }], K.dustMs, K.tipMs * 0.7, { easing: 'ease-out' }));
        break;
      }
      case 'deploy': {
        var Dp = T.deploy, dms = o.ms != null ? o.ms : Dp.ms;
        if (rd || o.light) { push(step('fig', [{ opacity: 0 }, { opacity: 1 }], rd ? Math.min(dms, R.fadeMs * 1.5) : Math.min(dms, 360), 0)); break; }
        var fa = Dp.fallAt, top = -Dp.fromK * sq;
        push(step('fig', [{ transform: tr(0, top), opacity: 0, offset: 0 }, { transform: tr(0, top * 0.6), opacity: 1, offset: fa * 0.25, easing: EASE_IN },
          { transform: tr(0, 0, 0, 1.1, 0.9), opacity: 1, offset: fa }, { transform: tr(0, -sq * 0.06, 0, 0.97, 1.03), opacity: 1, offset: fa + (1 - fa) * 0.4, easing: 'ease-out' },
          { transform: tr(0, 0, 0, 1, 1), opacity: 1, offset: 1 }], dms, 0));
        push(step('fx:dring', [{ opacity: 0.9, transform: tr(0, 0, 0, 0.3, 0.3) }, { opacity: 0, transform: tr(0, 0, 0, 1.5, 1.5) }], Dp.dustMs, dms * fa, { easing: 'ease-out' }));
        break;
      }
      case 'tower': {
        var Tw = T.tower, what = o.what || 'shot', aw3 = unit(o.away || { x: 0, y: 1 });
        if (what === 'rubble') break;                                 // a static mark (towerRubble), no animation
        if (rd) {
          if (what === 'down') push(step('fig', [{ opacity: 1 }, { opacity: 0 }], R.koMs, 0, { fill: 'forwards' }));
          else if (what === 'hit') push(step('fig', [{ opacity: 1 }, { opacity: 0.5, offset: 0.5 }, { opacity: 1 }], R.flashMs, 0));
          break;
        }
        if (what === 'shot') push(step('fig', [{ transform: tr(0, 0) }, { transform: tr(aw3.x * Tw.shotPx, aw3.y * Tw.shotPx), offset: 0.3, easing: EASE_OUT }, { transform: tr(0, 0) }], Tw.shotMs, 0));
        else if (what === 'hit') {
          var hp = Tw.hitPx;
          push(step('fig', [{ transform: tr(0, 0) }, { transform: tr(hp, 0) }, { transform: tr(-hp, 0) }, { transform: tr(hp * 0.5, 0) }, { transform: tr(0, 0) }], Tw.hitMs, 0));
          push(step('flash', [{ opacity: 0 }, { opacity: 0.7, offset: 0.2 }, { opacity: 0 }], Tw.hitMs, 0, { tone: 'crack' }));
        } else if (what === 'down') {
          var tot = Tw.shakeMs + Tw.sinkMs, sk = Tw.sinkK * sq, sh = 3;
          push(step('fig', [{ transform: tr(0, 0), opacity: 1, offset: 0 }, { transform: tr(sh, 0), offset: 0.08 }, { transform: tr(-sh, 0), offset: 0.16 }, { transform: tr(sh, 0), offset: 0.24 },
            { transform: tr(0, 0), opacity: 1, offset: Tw.shakeMs / tot }, { transform: tr(0, sk * 0.6, 3), opacity: 0.8, offset: (Tw.shakeMs + Tw.sinkMs * 0.6) / tot, easing: EASE_IN },
            { transform: tr(0, sk, 6, 1.04, 0.7), opacity: 0, offset: 1 }], tot, 0, { fill: 'forwards' }));
          if (!o.light) push(step('fx:debris', [{ opacity: 0, transform: tr(0, 0, 0, 0.5, 0.5) }, { opacity: 0.95, transform: tr(0, -sq * 0.12, 20, 1.1, 1.1), offset: 0.35 },
            { opacity: 0, transform: tr(0, sq * 0.05, 40, 1.5, 1.3) }], Tw.sinkMs, Tw.shakeMs, { easing: 'ease-out' }));
        }
        break;
      }
      case 'king': {
        var Kg = T.king, aw4 = unit(o.away || { x: 0, y: 1 }), w4 = o.what || 'flinch', sg4 = aw4.x >= 0 ? 1 : -1;
        if (rd) {
          if (w4 === 'fall') push(step('fig', [{ opacity: 1 }, { opacity: 0.5 }], Kg.fallMs * 0.4, 0, { fill: 'forwards' }));
          else push(step('fig', [{ opacity: 1 }, { opacity: 0.55, offset: 0.5 }, { opacity: 1 }], R.flashMs, 0));
          break;
        }
        if (w4 === 'fall') push(step('fig', [{ transform: tr(0, 0), opacity: 1 }, { transform: tr(aw4.x * sq * 0.05, sq * 0.04, Kg.fallDeg * 0.25 * sg4), opacity: 1, offset: 0.35, easing: 'ease-in' },
          { transform: tr(aw4.x * sq * 0.1, sq * 0.1, Kg.fallDeg * sg4), opacity: 0.85 }], Kg.fallMs, 0, { easing: EASE_IN, fill: 'forwards' }));
        else push(step('fig', [{ transform: tr(0, 0) }, { transform: tr(aw4.x * sq * Kg.flinchK, aw4.y * sq * Kg.flinchK, Kg.flinchDeg * sg4), offset: 0.3, easing: EASE_OUT }, { transform: tr(0, 0) }], Kg.flinchMs, 0));
        break;
      }
      case 'cheer': {
        var C = T.cheer, n = Math.min(C.max, o.n != null ? o.n : 1);
        if (rd) break;                                                // no win hop with reduced motion
        for (var j = 0; j < n; j++) push(step('fig:' + j, [{ transform: tr(0, 0, 0, 1, 1) }, { transform: tr(0, -C.k * sq, 0, 0.97, 1.04), offset: 0.45, easing: 'ease-out' },
          { transform: tr(0, 0, 0, 1.06, 0.94), offset: 0.85, easing: 'ease-in' }, { transform: tr(0, 0, 0, 1, 1) }], C.ms, j * C.gapMs));
        break;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- the runtime (WAAPI): live animations, the heavy gate, pause
  var LIVE = [];                                                      // {a: Animation, el, heavy}
  var ST = { heavy: 0, paused: false, root: null };
  function track(a, el) { if (!a) return a; var rec = { a: a, el: el }; LIVE.push(rec); var drop = function () { LIVE = LIVE.filter(function (x) { return x !== rec; }); }; try { a.addEventListener('finish', drop); a.addEventListener('cancel', drop); } catch (e) { /* old */ } if (ST.paused) { try { a.pause(); } catch (e2) { /* done */ } } return a; }
  function heavyTake() { if (ST.heavy > 0) return false; ST.heavy++; return true; }
  function heavyGive() { ST.heavy = Math.max(0, ST.heavy - 1); }
  function fxEl(layer, cls, at) {
    if (!layer || !dom()) return null;
    var e = document.createElement('div');
    e.className = 'an-fx ' + cls;
    e.style.left = Math.round(at ? at.x : 0) + 'px'; e.style.top = Math.round(at ? at.y : 0) + 'px';
    layer.appendChild(e);
    return e;
  }
  function flashOf(fig) {
    if (!fig || !dom()) return null;
    var f = fig.querySelector ? fig.querySelector(':scope > .an-flash') : null;
    if (!f) { f = document.createElement('div'); f.className = 'an-flash'; fig.appendChild(f); }
    return f;
  }
  function ringOf(fig) {
    if (!fig || !dom()) return null;
    var r = fig.querySelector ? fig.querySelector(':scope > .an-ring') : null;
    if (!r) { r = document.createElement('div'); r.className = 'an-ring'; fig.appendChild(r); }
    return r;
  }
  /** run(steps, els, o) → Promise: plays each step on its element (a missing element skips the step); resolves at the last end
   *  or at that end + 400 ms (a hidden tab, a cancelled animation) */
  function run(steps, els, o) {
    o = o || {};
    if (!dom() || !steps.length) return Promise.resolve(false);
    var made = [], total = endOf(steps), anims = [];
    steps.forEach(function (s) {
      var name = s.el, el = els[name], base = '';
      if (name === 'with') { (els.withList || []).forEach(function (w) { if (!w || !w.animate) return; var b = w.style.transform || ''; var kf = s.keyframes.map(function (k) { var c = Object.assign({}, k); if (c.transform) c.transform = (b ? b + ' ' : '') + c.transform; return c; }); w.style.willChange = 'transform'; anims.push(track(w.animate(kf, s.opts), w)); made.push({ el: w, wc: true }); }); return; }
      if (name.indexOf('fx:') === 0) {
        el = fxEl(o.layer, 'an-' + name.slice(3) + (o.heavyNow && (name === 'fx:dust' || name === 'fx:debris' || name === 'fx:dring') ? ' an-heavy' : '') + (o.tone ? ' t-' + o.tone : ''), name === 'fx:streak' ? { x: 0, y: 0 } : o.at);
        if (el) { el.style.setProperty('--an-sq', (o.sq || 48) + 'px'); made.push({ el: el, rm: true }); }
      }
      if (name === 'flash') { el = flashOf(els.fig); if (el) el.dataset.tone = s.opts.tone || 'white'; }
      if (name === 'ring') el = ringOf(els.fig);
      if (!el || !el.animate) return;
      var opts = Object.assign({}, s.opts); delete opts.tone;
      if (base) void base;
      if (name === 'fig' || name === 'target' || name.indexOf('fig:') === 0) { el.style.willChange = 'transform, opacity'; made.push({ el: el, wc: true }); }
      try { anims.push(track(el.animate(s.keyframes, opts), el)); } catch (e) { /* a browser without WAAPI keyframe offsets */ }
    });
    return new Promise(function (res) {
      var done = false, tm = 0;
      function fin() {
        if (done) return; done = true; clearTimeout(tm);
        made.forEach(function (m) { if (m.rm && m.el.parentNode) m.el.parentNode.removeChild(m.el); else if (m.wc) m.el.style.willChange = ''; });
        if (o.onEnd) { try { o.onEnd(); } catch (e) { /* caller */ } }
        res(true);
      }
      tm = setTimeout(fin, total + 400);
      var pend = anims.filter(Boolean).map(function (a) { return a.finished ? a.finished.catch(function () { /* cancelled */ }) : null; }).filter(Boolean);
      if (pend.length) Promise.all(pend).then(fin); else setTimeout(fin, total);
    });
  }
  function figSq(fig, o) {
    if (o && o.sq) return o.sq;
    try { var u = fig && fig.closest && fig.closest('.unit'); if (u && u.offsetWidth) return u.offsetWidth; } catch (e) { /* no layout */ }
    return 48;
  }

  // ---------------------------------------------------------------- the API
  /** idle(img, {id}): the gentle breathing (scaleY 1 → 1.025) + a ±1° sway, period and phase by the piece id; .stop() ends it */
  function idle(img, o) {
    o = o || {};
    var none = { stop: function () {} };
    if (!img || !dom() || !img.classList) return none;
    if (reduced()) { img.classList.remove('an-idle'); return none; }
    var ph = phaseOf(o.id != null ? o.id : '');
    img.style.setProperty('--an-dur', ph.dur + 'ms'); img.style.setProperty('--an-delay', ph.delay + 'ms');
    img.classList.add('an-idle');
    return { stop: function () { img.classList.remove('an-idle'); } };
  }
  function cue(fig, ms, o) { if (!fig) return Promise.resolve(false); o = o || {}; return run(plan('cue', { ms: ms, delay: o.delay }), { fig: fig }); }
  function walk(fig, path, o) {
    o = o || {};
    if (!fig) return Promise.resolve(false);
    return run(plan('walk', { path: path, ms: o.ms, face: o.face, facing: o.facing, sq: figSq(fig, o), delay: o.delay }), { fig: fig, withList: o.with || [] });
  }
  function attack(fig, targetFig, kind, o) {
    o = o || {};
    if (!fig && !targetFig) return Promise.resolve(false);
    var sq = figSq(fig || targetFig, o);
    return run(plan('attack', { kind: kind || 'melee', contactAt: o.contactAt, vec: o.vec, lane: o.lane, sq: sq, delay: o.delay, layer: o.layer }), { fig: fig, target: targetFig },
      { layer: o.layer, at: o.at, sq: sq, tone: kind === 'tower' ? 'tower' : kind === 'ranged' ? 'ranged' : null });
  }
  function hit(fig, o) { o = o || {}; if (!fig) return Promise.resolve(false); return run(plan('hit', { from: o.from, tone: o.tone, sq: figSq(fig, o), delay: o.delay }), { fig: fig }); }
  function stumble(fig, o) { o = o || {}; if (!fig) return Promise.resolve(false); return run(plan('stumble', { away: o.away, sq: figSq(fig, o), delay: o.delay }), { fig: fig }); }
  function heavyRun(kind, fig, o, mk) {
    var heavy = !reduced() && heavyTake();
    var p = plan(kind, mk(!heavy));
    return run(p, { fig: fig }, { layer: o.layer, at: o.at, sq: figSq(fig, o), heavyNow: heavy, onEnd: heavy ? heavyGive : null });
  }
  function ko(fig, o) {
    o = o || {};
    if (!fig) return Promise.resolve(false);
    return heavyRun('ko', fig, o, function (light) { return { away: o.away, side: o.side, sq: figSq(fig, o), delay: o.delay, light: light || !o.layer }; });
  }
  function deploy(fig, o) {
    o = o || {};
    if (!fig) return Promise.resolve(false);
    return heavyRun('deploy', fig, o, function (light) { return { ms: o.ms, sq: figSq(fig, o), delay: o.delay, light: light }; });
  }
  /** tower(el, what, o): 'shot' a short recoil · 'hit' a crack flash + shake · 'down' shake, sink, debris (heavy) · 'rubble' the
   *  static mark on the square (o.layer, o.at = the square's top-left in layer px, o.sq) — returns the rubble element */
  function tower(el, what, o) {
    o = o || {};
    if (what === 'rubble') {
      if (!o.layer || !dom()) return Promise.resolve(null);
      var r = document.createElement('div');
      r.className = 'an-rubble';
      r.style.transform = 'translate(' + Math.round(o.at ? o.at.x : 0) + 'px,' + Math.round(o.at ? o.at.y : 0) + 'px)';
      r.style.width = r.style.height = (o.sq || 48) + 'px';
      o.layer.appendChild(r);
      if (!reduced() && r.animate) r.animate([{ opacity: 0, transform: r.style.transform + ' scale(.6)' }, { opacity: 1, transform: r.style.transform }], { duration: 260, easing: 'ease-out' });
      return Promise.resolve(r);
    }
    if (!el) return Promise.resolve(false);
    if (what === 'down') return heavyRun('tower', el, o, function (light) { return { what: 'down', sq: figSq(el, o), delay: o.delay, light: light || !o.layer }; });
    return run(plan('tower', { what: what, away: o.away, sq: figSq(el, o), delay: o.delay }), { fig: el });
  }
  function king(fig, what, o) { o = o || {}; if (!fig) return Promise.resolve(false); return run(plan('king', { what: what, away: o.away, sq: figSq(fig, o), delay: o.delay }), { fig: fig }); }
  /** cheer(figs, o): the winner side's pieces hop one after another (≤ 8; heavy; nothing with reduced motion) */
  function cheer(figs, o) {
    o = o || {};
    var list = (figs || []).filter(Boolean).slice(0, T.cheer.max);
    if (!list.length || reduced() || !heavyTake()) return Promise.resolve(false);
    var els = {}; list.forEach(function (f, i) { els['fig:' + i] = f; f.classList && f.classList.add('an-heavy'); });
    return run(plan('cheer', { n: list.length, sq: o.sq || figSq(list[0], o), delay: o.delay }), els, { onEnd: function () { heavyGive(); list.forEach(function (f) { f.classList && f.classList.remove('an-heavy'); }); } });
  }
  /** settle(el): finish every running BC.anim animation of el (and of its children) now — the beat ended, the screen leaves */
  function settle(el) {
    if (!el) return;
    LIVE.slice().forEach(function (x) {
      if (x.el === el || (el.contains && x.el && el.contains(x.el))) { try { x.a.finish(); } catch (e) { try { x.a.cancel(); } catch (e2) { /* gone */ } } }
    });
  }
  function bind(rootEl) { ST.root = rootEl || null; if (ST.root && ST.paused) ST.root.classList.add('an-paused'); }
  function pause() { ST.paused = true; LIVE.forEach(function (x) { try { x.a.pause(); } catch (e) { /* done */ } }); if (ST.root) ST.root.classList.add('an-paused'); }
  function resume() { ST.paused = false; LIVE.forEach(function (x) { try { x.a.play(); } catch (e) { /* done */ } }); if (ST.root) ST.root.classList.remove('an-paused'); }
  function clear() {
    LIVE.slice().forEach(function (x) { try { x.a.cancel(); } catch (e) { /* gone */ } });
    LIVE = []; ST.heavy = 0; ST.paused = false;
    if (dom()) Array.prototype.forEach.call(document.querySelectorAll('.an-fx'), function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
    if (ST.root) ST.root.classList.remove('an-paused');
    ST.root = null;
  }

  var API = { T: T, HEAVY: HEAVY, idle: idle, cue: cue, walk: walk, attack: attack, hit: hit, stumble: stumble, ko: ko, deploy: deploy, tower: tower, king: king,
    cheer: cheer, settle: settle, bind: bind, pause: pause, resume: resume, clear: clear, reduced: reduced,
    _: { plan: plan, phaseOf: phaseOf, endOf: endOf, heavyTake: heavyTake, heavyGive: heavyGive, live: function () { return LIVE.length; }, ST: ST } };
  Object.defineProperty(API._, 'heavy', { get: function () { return ST.heavy; }, enumerable: true });
  if (typeof BC === 'object' && BC) BC.anim = API;
  return { anim: API };
});
