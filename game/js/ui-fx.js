/* ui-fx.js — event playback and the V3 battle screen (docs/V3.md §3; REDESIGN.md §5).
   A human attack has a pre-roll half (intro + ATTACK / ⚡ SPECIAL chooser + HOLD) before engine.apply, then a roll/result
   half that is a pure function of the combat event; an AI attack is applied first and plays both halves with an
   automatic hold. The die only animates towards the engine's face, so skipping never desyncs, and every % shown is
   the engine's own odds() (V3 §2.4).
   Exports BC.fx.preRoll(ctx) → {special, power}, BC.fx.play(events, ctx), BC.fx.timeUp(events, ctx), BC.fx.winner(sq, kind),
   plus the shared scale helpers (buildScale, scaleRoll, hopPlan) and small effects (stamp, burst, shake, flyer). */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  if (!BC.engine && typeof global !== 'undefined' && global.BC) BC = global.BC;     // node tests: the shared namespace (V5:field)
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function T(k, v) { return BC.ui.T(k, v); }
  function E() { return BC.engine; }
  function D() { return BC.data; }
  var ZONE_OF = { riposte: 'miss', repelled: 'miss', clash: 'clash', hit: 'hit', cut: 'crit' };
  var WORD = { miss: 'fx.miss', clash: 'fx.clash', hit: 'fx.hit', crit: 'fx.crit' };
  var OUT_CUE = { miss: 'miss', clash: 'clash', hit: 'hit', crit: 'crit' };
  var HAPTIC = { miss: 10, clash: [40, 30, 40], hit: 35, crit: [30, 30, 60] };
  var PERIOD = 2000, ARC = [0.72, 0.88];

  function reduced() { return A().reducedMotion(); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); }); }
  var DESK_C = null;                                    // V52:speed — cached (innerWidth forces a layout); reset on resize
  if (typeof window !== 'undefined' && window.addEventListener) ['resize', 'orientationchange'].forEach(function (t) { window.addEventListener(t, function () { DESK_C = null; }); });
  function isDesk() { if (typeof window === 'undefined') return false; if (DESK_C === null) DESK_C = window.innerWidth >= 1000 && window.innerHeight >= 600; return DESK_C; }
  function h() { return ui().h.apply(null, arguments); }

  // ================================================================== small effects
  function burst(parent, x, y, n, cls) {
    if (reduced() || !parent) return;
    for (var i = 0; i < n; i++) {
      var s = document.createElement('i');
      s.className = 'spark' + (cls ? ' ' + cls : '');
      s.style.left = x + 'px'; s.style.top = y + 'px';
      parent.appendChild(s);
      var ang = (Math.PI * 2 * i) / n + Math.random() * 0.6, dist = 40 + Math.random() * 50;
      var an = s.animate([
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + Math.cos(ang) * dist + 'px), calc(-50% + ' + Math.sin(ang) * dist + 'px)) scale(.2)', opacity: 0 }
      ], { duration: 300 + Math.random() * 200, easing: 'cubic-bezier(.22,1,.36,1)' });
      an.onfinish = (function (el) { return function () { if (el.parentNode) el.parentNode.removeChild(el); }; })(s);
    }
  }
  function shake(el, px, ms) {
    if (reduced() || !el || !el.animate) return;
    px = px || 6;
    el.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + px + 'px,' + (-px / 2) + 'px)' }, { transform: 'translate(' + (-px) + 'px,' + (px / 2) + 'px)' },
      { transform: 'translate(' + (px / 2) + 'px,0)' }, { transform: 'translate(0,0)' }], { duration: ms || 220 });
  }
  /** a chunky stroked stamp in the middle of host (YOUR TURN, SPECIAL!, PERFECT!, TIME!) */
  function stamp(host, text, cls, ms) {
    if (!host) return Promise.resolve();
    var k = A().speedK();
    if (k === 0) return Promise.resolve();
    var el = h('div.stamp.stroke' + (cls ? '.' + String(cls).split(' ').join('.') : ''), text);
    host.appendChild(el);
    var D0 = Math.round((ms || 900) * (k || 1));
    if (reduced()) {
      var a0 = el.animate([{ opacity: 0, transform: 'translate(-50%,-50%)' }, { opacity: 1, transform: 'translate(-50%,-50%)', offset: 0.15 }, { opacity: 1, transform: 'translate(-50%,-50%)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,-50%)' }], { duration: D0 });
      return a0.finished.catch(function () {}).then(function () { if (el.parentNode) el.parentNode.removeChild(el); });
    }
    var an = el.animate([
      { transform: 'translate(-50%,-50%) scale(1.8)', opacity: 0, easing: 'cubic-bezier(.17,.89,.32,1.49)' },
      { transform: 'translate(-50%,-50%) scale(.92)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.26 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.8, easing: 'ease-in' },
      { transform: 'translate(-50%,-62%) scale(1)', opacity: 0 }
    ], { duration: D0, easing: 'linear' });
    return an.finished.catch(function () {}).then(function () { if (el.parentNode) el.parentNode.removeChild(el); });
  }
  /** "+5 pts" style flyer from one client point to another */
  function flyer(text, from, to, ms, cls) {
    if (reduced() || !from || !to) return Promise.resolve();
    var el = h('div.flyer.stroke' + (cls ? '.' + cls : ''), text);
    document.body.appendChild(el);
    var dx = to.x - from.x, dy = to.y - from.y, lift = cls && cls.indexOf('ground') >= 0 ? 16 : 60;
    var an = el.animate([
      { transform: 'translate(' + from.x + 'px,' + from.y + 'px) translate(-50%,-50%) scale(.6)', opacity: 0 },
      { transform: 'translate(' + (from.x + dx * 0.3) + 'px,' + (from.y + dy * 0.3 - lift) + 'px) translate(-50%,-50%) scale(1.2)', opacity: 1, offset: 0.3 },
      { transform: 'translate(' + to.x + 'px,' + to.y + 'px) translate(-50%,-50%) scale(.7)', opacity: 0.9 }
    ], { duration: ms || 420, easing: 'cubic-bezier(.45,0,.55,1)' });
    return an.finished.catch(function () {}).then(function () { if (el.parentNode) el.parentNode.removeChild(el); });
  }
  /** a point just under a fighter's feet (V41 N5: flyers start/end there) */
  function feetOf(fig) { var r = (fig._img || fig).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - Math.min(14, r.height * 0.03) }; }
  function centerOf(el) {
    if (!el) return null;
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : el;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function badgeEl(kind, n, cls) {
    var s = h('span.ri' + (cls ? '.' + cls : ''));
    if (BC.glyphs) BC.glyphs.put(s, BC.glyphs.badge(kind, n || 0));   // V52:speed (round 3) — parsed once, cloned
    return s;
  }
  function glyphEl(cls, team, size) {
    var s = h('span.pl-gly');
    if (BC.glyphs) BC.glyphs.put(s, BC.glyphs.svg(cls, team, size));
    return s;
  }
  function cries() { return !(A().settings && A().settings.cries === false); }

  // ================================================================== the scale (shared with How to Win, the carousel, CHOICE rolls)
  function buildScale(zones, o) {
    o = o || {};
    var wrap = h('div.scale-wrap' + (o.cls ? '.' + o.cls : ''));
    var gemRow = h('div.gem-row');
    var gem = h('div.gem' + (o.team ? '.team-' + o.team : ''), h('b', ''));
    gemRow.appendChild(gem);
    var words = h('div.zone-words'), nums = h('div.cell-nums');
    var row = h('div.scale', { 'data-testid': 'scale' });
    var cells = [];
    for (var f = 1; f <= 20; f++) {
      var c = h('i.cell.z-' + zones[f - 1], { 'data-face': f });
      cells.push(c); row.appendChild(c);
    }
    /** zone words + the "N+" first-hit marker; redrawn whenever the zones change (special, PERFECT) so labels never lie */
    function labels(zones) {
      words.innerHTML = '';
      Array.prototype.forEach.call(nums.querySelectorAll('.cn.first'), function (x) { x.remove(); });
      var runs = [], cur = null;
      zones.forEach(function (z, i) { if (!cur || cur.z !== z) { cur = { z: z, a: i, b: i }; runs.push(cur); } else cur.b = i; });
      var PRI = { clash: 3, hit: 2, miss: 1, crit: 4 };
      var cellPx = (o.widthPx || 340) / 20;
      var labs = runs.map(function (r) {
        var width = r.b - r.a + 1, lbl = r.z === 'crit' ? '★' : T('zone.' + r.z);
        var half = (lbl.length * 8.9 + 6) / cellPx / 2, mid = r.a + width / 2;
        return { r: r, lbl: lbl, a: mid - half, b: mid + half, mid: mid, keep: r.z === 'crit' || width >= 2 || (r.z === 'miss' && r.a === 0) };
      });
      labs.forEach(function (L, i) {
        var N = labs[i + 1];
        if (!N || !L.keep || !N.keep || L.b <= N.a) return;
        if (PRI[L.r.z] >= PRI[N.r.z]) N.keep = false; else L.keep = false;
      });
      labs.forEach(function (L) {
        if (!L.keep) return;
        var w = h('span.zw.zw-' + L.r.z, L.lbl);
        var half = L.mid - L.a;
        w.style.left = (Math.min(20 - half, Math.max(half, L.mid)) / 20 * 100) + '%';
        w.dataset.a = L.r.a + 1; w.dataset.b = L.r.b + 1;
        words.appendChild(w);
      });
      var firstHit = zones.indexOf('hit');
      if (firstHit >= 0) {
        var n = h('span.cn.first', (firstHit + 1) + '+');
        n.style.left = ((firstHit + 0.5) / 20 * 100) + '%';
        nums.appendChild(n);
      }
    }
    if (!o.plain) {
      labels(zones);
    } else {
      [1, 10, 20].forEach(function (f) { var n = h('span.cn', String(f)); n.style.left = ((f - 0.5) / 20 * 100) + '%'; nums.appendChild(n); });
    }
    wrap.appendChild(gemRow); wrap.appendChild(words); wrap.appendChild(row); wrap.appendChild(nums);
    var S = { el: wrap, cells: cells, gem: gem, row: row, nums: nums, words: words };
    S.place = function (face, hopAnim) {
      gem.style.left = ((face - 0.5) / 20 * 100) + '%';
      gem.firstChild.textContent = String(face);
      gem.classList.add('on');
      if (hopAnim && !reduced() && gem.animate) gem.animate([{ transform: 'translate(-50%,0)' }, { transform: 'translate(-50%,-34%)' }, { transform: 'translate(-50%,0)' }], { duration: 90 });
    };
    /** the die's current front face lifts its cell (V3 §3.2) */
    S.lift = function (face, alt) {
      cells.forEach(function (c, i) { c.classList.toggle('up', i === face - 1); if (!alt) c.classList.remove('alt'); });
      if (alt && cells[alt - 1]) cells[alt - 1].classList.add('alt');
    };
    S.land = function (face) {
      gem.style.left = ((face - 0.5) / 20 * 100) + '%';
      gem.firstChild.textContent = String(face);
      gem.classList.add('landed');
      cells.forEach(function (c, i) { c.classList.remove('up', 'alt'); c.classList.toggle('dim', i !== face - 1); c.classList.toggle('landed', i === face - 1); });
      if (!nums.querySelector('.cn.land') && !o.plain) {
        var n = h('span.cn.land', String(face));
        n.style.left = ((face - 0.5) / 20 * 100) + '%';
        var first = nums.querySelector('.cn.first');
        if (first && Math.abs(parseInt(first.textContent, 10) - face) <= 1) first.style.display = 'none';
        nums.appendChild(n);
      }
    };
    S.setZones = function (z) {
      cells.forEach(function (c, i) { c.className = 'cell z-' + z[i]; });
      if (!o.plain) labels(z);
    };
    return S;
  }
  /** the legacy 18-hop gem plan (How to Win demo, campaign CHOICE rolls) */
  function hopPlan(face, total) {
    var path = [];
    var sweep = function (from, to, n) { for (var j = 0; j < n; j++) path.push(Math.round(from + (to - from) * (j / (n - 1)))); };
    sweep(1, 20, 6); sweep(2, 19, 6); sweep(1, face, 6);
    path[path.length - 1] = face;
    var iv = [], sum = 0;
    for (var i = 0; i < 18; i++) { var v = 25 + (60 * i) / 17; iv.push(v); sum += v; }
    var k = (total || 800) / sum, t = 0, out = [];
    for (var q = 0; q < 18; q++) { out.push({ t: t, face: path[q] }); t += iv[q] * k; }
    return out;
  }
  function Timeline(k) {
    var items = [], timers = [], done = false, endCb = null, self = {};
    self.at = function (ms, fn, skippable) { items.push({ t: ms * k, fn: fn, skippable: !!skippable, ran: false }); return self; };
    self.run = function (endMs) {
      return new Promise(function (resolve) {
        endCb = resolve;
        items.sort(function (a, b) { return a.t - b.t; });
        items.forEach(function (it) { timers.push(setTimeout(function () { exec(it); }, it.t)); });
        timers.push(setTimeout(function () { finish(true); }, endMs * k));
      });
    };
    function exec(it) { if (it.ran) return; it.ran = true; try { it.fn(false); } catch (e) { console.error(e); } }
    /* V52:speed — a natural end (endMs) resolves but lets the beats scheduled after it play on (the K.O. flyers may finish
       under the TAP / the auto-close); a skip runs every pending beat at once; kill() drops what is left (the screen closed) */
    function finish(natural) { if (done) return; done = true; if (!natural) timers.forEach(clearTimeout); if (endCb) endCb(); }
    self.skip = function () {
      if (self.flushed) return;
      self.flushed = true;
      timers.forEach(clearTimeout);
      items.forEach(function (it) { if (!it.ran) { it.ran = true; if (!it.skippable) { try { it.fn(true); } catch (e) { console.error(e); } } } });
      finish(false);
    };
    self.kill = function () { self.flushed = true; timers.forEach(clearTimeout); items.forEach(function (it) { it.ran = true; }); finish(false); };
    return self;
  }
  /* V52:speed (round 2) — a skip's measurements wait for the next frame. A tap that fast-forwards a battle runs every pending
     beat in one task (dice snaps, both strips, the compare, the result word, the hearts, the closing quips); each beat wrote the
     DOM and then READ it (the sum's fit, the word's fit and place, the quip's size) — 4–6 forced style + layout passes of the
     whole screen in that task (a 100–180 ms frame at CPU ×4). While FIT.on, those reads queue here and run together at the next
     frame: the first forces the one pass the frame needed anyway, the rest are small. FIT.on lasts to the end of the skip's task
     (its promise reactions too). */
  var FIT = { on: 0, q: [], raf: 0 };
  function later(fn) {
    if (!FIT.on) { fn(); return; }
    FIT.q.push(fn);
    if (!FIT.raf) FIT.raf = typeof requestAnimationFrame === 'function' && !document.hidden ? requestAnimationFrame(flushFit) : setTimeout(flushFit, 16);
  }
  function flushFit() { FIT.raf = 0; var q = FIT.q; FIT.q = []; q.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); }
  function batchReads(run) { FIT.on++; try { run(); } finally { setTimeout(function () { FIT.on = Math.max(0, FIT.on - 1); }, 0); } }
  /** zones (20 entries) from an odds() result */
  function zonesOf(o) {
    var zones = [];
    if (o && o.faces) {
      var byFace = {};
      Object.keys(o.faces).forEach(function (b) { (o.faces[b] || []).forEach(function (f) { byFace[f] = ZONE_OF[b] || 'miss'; }); });
      for (var f = 1; f <= 20; f++) zones.push(byFace[f] || 'miss');
    } else for (var g = 1; g <= 20; g++) zones.push(g === 1 ? 'miss' : g === 20 ? 'crit' : g <= 4 ? 'miss' : g <= 6 ? 'clash' : 'hit');
    return zones;
  }
  function zonesFor(prev, ev) {
    var o = null;
    try { o = E().odds(prev, ev.from, ev.to, { special: !!ev.special, power: !!ev.power }); } catch (e) { o = null; }
    return { zones: zonesOf(o), hit: o ? Math.round(o.hit * 100) : 70, odds: o };
  }

  // ================================================================== campaign CHOICE roll (legacy helper, unchanged API)
  function scaleRoll(el, opts) {
    opts = opts || {};
    var need = opts.need || 11, face = opts.face || 10;
    var k = opts.speed === 'instant' || A().speed() === 'instant' ? 0 : (opts.speed === 'fast' || A().speed() === 'fast' ? 0.6 : 1);
    var zones = [];
    for (var f = 1; f <= 20; f++) zones.push(f === 20 ? 'crit' : (f === 1 || f < need) ? 'miss' : 'hit');
    var team = opts.army === 'maurya' || opts.army === 'mr' ? 'mr' : 'tk';
    var S = buildScale(zones, { team: team });
    var ok = face === 20 || (face !== 1 && face >= need);
    var word = h('div.roll-word.stroke.z-' + (ok ? 'hit' : 'miss'), T(ok ? 'fx.success' : 'fx.failed'));
    var box = h('div.scale-roll', S.el, word);
    el.appendChild(box);
    if (k === 0) { S.land(face); word.classList.add('on'); return Promise.resolve({ ok: ok }); }
    var TL = Timeline(reduced() ? 1 : k);
    if (reduced()) {
      TL.at(100, function () { S.place(face); S.land(face); A().sound('land'); });
      TL.at(300, function () { word.classList.add('on'); A().sound(ok ? 'hit' : 'miss', { army: opts.army }); });
      box.addEventListener('pointerdown', function () { TL.skip(); });
      return TL.run(1000).then(function () { return { ok: ok }; });
    }
    hopPlan(face, 800).forEach(function (hp, i, arr) {
      TL.at(hp.t, function () { S.place(hp.face, true); A().sound('tick', { army: opts.army }); }, i < arr.length - 1);
    });
    TL.at(800, function () { S.place(face); S.land(face); A().sound('land'); A().haptic(25); });
    TL.at(880, function () { word.classList.add('on'); A().sound(ok ? 'hit' : 'miss', { army: opts.army }); });
    box.addEventListener('pointerdown', function () { TL.skip(); });
    return TL.run(1700).then(function () { return { ok: ok }; });
  }

  // ================================================================== the battle screen (V3 §3)
  var CUR = null;                 // the open battle screen (pre-roll → play)
  var TEST = {                    // test hooks: holdF(), release(f); V4: phase(), toTap(), cont(), last(), timeline()
    phase: function () { return CUR ? CUR.phase : null; },
    toTap: function () { if (CUR && CUR.skipToTap) CUR.skipToTap(); },
    timeline: function (g) { return timeline(g || 'minor', speedName()); },
    last: function () { return LAST; }
  };
  var LAST = null;

  // ================================================================== V51:debug — battle-screen bookkeeping
  /* Owner: "battles lag, sometimes don't show, stutter". Three things live here:
     1. html classes instead of body:has(.cine…) selectors: html.cine-on (a battle screen is in the DOM), html.cine-up (one is
        showing, not fading out). A body:has() rule re-matches the whole document whenever ANY element toggles a class the
        argument names (.out is toggled by quips, banners, bubbles, sheets…) — a full-page style recalc many times a battle.
     2. the cover: once the opaque v4 scrim is fully in, the board under it is not rendered (content-visibility) and the match
        HUD's idle CSS animations pause — 32 breathing units and their layers no longer cost style/paint/composite every frame.
        V51:fix: it is held through the TAP read and lifts on out / teardown (see scrState).
     3. closeAll(): tear down every battle screen (the shell's watchdog and refused-action paths). */
  var SCR = { mo: null, coverT: 0 };
  function scrState() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    var all = document.querySelectorAll('.cine'), up = null;
    for (var i = 0; i < all.length; i++) if (!all[i].classList.contains('out')) up = all[i];
    var de = document.documentElement;
    de.classList.toggle('cine-on', all.length > 0);
    de.classList.toggle('cine-up', !!up);
    /* V51:fix — the cover now also holds through the TAP read (it lifts only on out / teardown): the long read no longer
       lays out and paints the board under the opaque scrim, and the cover is lifted once, where the screen fades out anyway. */
    var coverable = !!(up && up.classList.contains('in') && (up.classList.contains('cine-v4') || up.classList.contains('timeup')) && up.dataset.phase !== 'out');
    /* V51:fix — a battle skipped before its cover went on is a short one (straight to the TAP, often gone a second later): covering
       it now would only add the cover's own toggle and the board's reveal at out, two heavy frames in a few dozen. It stays as it is. */
    if (coverable && up.classList.contains('skipped') && !de.classList.contains('cine-cover')) coverable = false;
    if (!coverable) { clearTimeout(SCR.coverT); SCR.coverT = 0; de.classList.remove('cine-cover'); return; }
    if (!de.classList.contains('cine-cover') && !SCR.coverT) scrArm(up);
  }
  /* V51:fix — cover the moment the scrim is opaque: on its opacity transitionend (no transition, e.g. reduced motion: the next
     frame), with a timer as the safety net. The fixed 280 ms after .in left ~5 extra frames of the fade compositing the whole
     board under it, and on a slow phone the fade itself can start late (after the mount frame), which a fixed timer ignores. */
  function scrArm(up) {
    var scrim = up.querySelector('.cine-scrim'), dur = 0.2;
    // V52:speed — read once per page (getComputedStyle forced a whole-page style pass at every battle's intro, ~13 ms at CPU ×4)
    if (SCR.dur != null && !reduced()) dur = SCR.dur;
    else { try { dur = scrim ? parseFloat(getComputedStyle(scrim).transitionDuration) || 0 : 0; } catch (e) { dur = 0.2; } if (!reduced()) SCR.dur = dur; }
    var done = false, tid = 0;
    function go() {
      if (done) return; done = true;
      if (SCR.coverT === tid) { clearTimeout(tid); SCR.coverT = 0; }              // only its own timer (never a later battle's)
      if (scrim) scrim.removeEventListener('transitionend', onEnd);
      scrCover();                                                                 // re-checks the live screen (skipped / out / gone)
    }
    function onEnd(e) { if (e.target === scrim && e.propertyName === 'opacity') go(); }
    if (scrim && dur > 0) scrim.addEventListener('transitionend', onEnd);
    tid = SCR.coverT = setTimeout(go, dur > 0 ? Math.round(dur * 1000) + 250 : 34);
    /* V51:fix (round 3) — and sooner: the fade is a strong ease-out (--ease-out, 99 % opaque at 65 % of its time); from there to its
       transitionend (a frame or two late on a loaded phone) ~5 more frames laid out, painted and composited the board under a
       scrim that no longer showed it. Timed from the transition's own start (transitionstart: however late the fade began), and
       checked once against its clock (Animation.currentTime) before covering, so a fade that is still running is never cut. */
    var early = 0.65 * dur * 1000;
    function check() {
      if (done) return;
      var a = null;
      try { a = scrim.getAnimations ? scrim.getAnimations().filter(function (x) { return x.transitionProperty === 'opacity'; })[0] : null; } catch (e) { a = null; }
      if (!a) { go(); return; }                                               // finished already
      var t = a.currentTime;
      if (t == null || t >= early) { if (t != null) go(); return; }           // not started on its clock yet: transitionend / the timer decide
      setTimeout(check, Math.ceil(early - t) + 4);
    }
    function onStart(e) {
      if (e.target !== scrim || e.propertyName !== 'opacity') return;
      scrim.removeEventListener('transitionstart', onStart);
      setTimeout(check, Math.max(0, Math.round(early - (performance.now() - e.timeStamp))));
    }
    if (scrim && dur > 0) scrim.addEventListener('transitionstart', onStart);
  }
  function scrCover() {
    var c = null, all = document.querySelectorAll('.cine');
    for (var i = 0; i < all.length; i++) if (!all[i].classList.contains('out')) c = all[i];
    if (c && c.classList.contains('in') && !c.classList.contains('skipped') && c.dataset.phase !== 'out') document.documentElement.classList.add('cine-cover');
  }
  /** watch a battle-screen host: .cine added / removed, its class and data-phase (one observer, childList on hosts only) */
  /* V52:speed — lazy: the html.cine-* classes go on after the battle screen's own layout read (measure), not before it:
     toggled first, they invalidated the style of the whole page and measure()'s forced layout restyled the board, the HUD and
     the screen inside the tap's task (~95 ms at CPU ×4). The scrim starts transparent: the chips they hide sit under nothing
     visible for that one task. */
  function scrWatch(root, lazy) {
    if (typeof MutationObserver === 'undefined' || !root) return;
    if (!SCR.mo) SCR.mo = new MutationObserver(function (recs) {
      var hit = false;
      recs.forEach(function (r) {
        if (r.type === 'attributes') { if (!r.target._scrLazy) hit = true; return; }   // V52:speed — a lazy mount syncs on its own (below)
        Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.classList && n.classList.contains('cine')) { hit = true; SCR.mo.observe(n, { attributes: true, attributeFilter: ['class', 'data-phase'] }); } });
        Array.prototype.forEach.call(r.removedNodes, function (n) { if (n.classList && n.classList.contains('cine')) hit = true; });
      });
      if (hit) scrState();
    });
    var host = root.parentNode;
    if (host && !host._v51mo) { host._v51mo = true; SCR.mo.observe(host, { childList: true }); }
    SCR.mo.observe(root, { attributes: true, attributeFilter: ['class', 'data-phase'] });
    if (lazy) {                                                 // V52:speed — after the screen's first frame (its own frame for the page restyle)
      root._scrLazy = true;
      var go = function () { root._scrLazy = false; scrState(); };
      if (typeof requestAnimationFrame === 'function' && !document.hidden) requestAnimationFrame(function () { setTimeout(go, 0); });
      else setTimeout(go, 0);
    } else scrState();
  }
  /* V51:fix (round 3) — the battle screen's removal and what follows it (the board takes the applied ply, the HUD refresh, the
     winner moment, the save, the next turn) ran in one task: a 100-130 ms frame at CPU ×4 exactly where the board comes back.
     The follow-up now runs after the frame that shows the board again (rAF, then a task); a hidden tab, where rAF waits, goes
     on by the timer. Same order, one frame apart. */
  function afterFrame() {
    return new Promise(function (r) {
      var d = false;
      function go() { if (d) return; d = true; setTimeout(r, 0); }
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
      setTimeout(go, 120);
    });
  }
  function closeAll() {
    closeCur();
    if (typeof document !== 'undefined') Array.prototype.forEach.call(document.querySelectorAll('.cine'), function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
    TEST.cont = null; TEST.stopAt = null; TEST.release = null; TEST.arm = null;
    scrState();
  }

  function pieceAtSq(s, sq) { try { return s.board[E()._.I(s, sq)] || null; } catch (e) { return null; } }
  function infoOf(s, p) { try { return D().pieceInfo(s, p, ui().lang()); } catch (e) { return null; } }
  function cryOf(s, p) {
    var inf = infoOf(s, p), L = ui().lang();
    if (inf && inf.cry) return { text: inf.cry, voice: inf.voice || ('class.' + p.cls) };
    var c = (D().CRY_CLASS || {})[p.cls];
    return { text: c ? (c.cry[L] || c.cry.en) : '', voice: 'class.' + p.cls };
  }
  function guardPct(o) {
    var g = 0;
    ((o && o.breakdown) || []).forEach(function (b) { if (b.kind === 'grd' || b.kind === 'guard' || b.kind === 'def') g += b.value; });
    return Math.abs(Math.min(0, g)) * 5;
  }
  function roleLine(p) {
    var v = (D().MATERIAL || {})[p.cls], role = T('cls.' + p.cls);
    var k = BC.match && BC.match.kind ? BC.match.kind() : 'quick';
    if (k === 'mission' || k === 'campaign') return role;
    // V3 / V4: the score is the number of enemy pieces taken — no per-piece points on the plate (owner: «не случайные числа»)
    var m3s = false; try { m3s = !!(BC.match && BC.match.state && E().m3 && E().m3.on(BC.match.state)); } catch (e) { m3s = false; }
    if (m3s) return role;
    return p.cls === 'K' ? T('role.duel') : (v != null ? T(v === 1 ? 'role.value1' : 'role.value', { role: role, n: v }) : role);
  }
  function plate(s, p, ch, team, isAtt, o) {
    var C = D().CLASSES[p.cls] || D().CLASSES.P;
    var pl = h('div.plate' + (isAtt ? '.p-att' : '.p-def'), { 'data-team': team });
    pl.appendChild(h('div.pl-name.stroke', glyphEl(p.cls, team, 24), h('span', ch.name)));
    pl.appendChild(h('div.pl-role', glyphEl(p.cls, team, 14), h('span', roleLine(p))));
    pl.appendChild(h('div.pl-hp', ui().hearts(p.hp, p.maxHp, 'pl-hearts'), h('b.pl-hpn', p.hp + '/' + p.maxHp)));
    var chips = h('div.pl-chips');
    if (isAtt) {
      pl._dmg = h('span.pc-dmg', '⚔ ' + (o && o.dmgDef != null ? o.dmgDef : C.str));
      pl._acc = h('b.pc-acc', '🎯 ' + Math.round((o ? o.hit : 0.7) * 100) + '%');
      chips.appendChild(h('span.pchip.att', { 'data-testid': 'plate-hit' }, pl._dmg, h('i', '·'), pl._acc));
    } else {
      var g = guardPct(o);
      chips.appendChild(h('span.pchip.def', '⚔ ' + C.str, g ? h('i', '·') : null, g ? h('b', '🛡 ' + T('plate.guard', { p: g })) : null));
    }
    pl.appendChild(chips);
    pl._hp = pl.querySelector('.pl-hpn');
    pl._p = p;
    return pl;
  }
  function fighter(ch, piece, cls, team) {
    var f = h('div.fighter.' + cls, { 'data-team': team, 'data-cls': piece.cls });
    f.appendChild(h('div.f-shadow'));
    var body = h('div.f-body');
    var bob = h('div.f-bob');
    var img = h('img.f-img', { src: ch.art, alt: '' });
    bob.appendChild(img);
    body.appendChild(bob);
    f.appendChild(body);
    f._img = img; f._body = body; f._bob = bob;
    if (ch.shade) f.classList.add('shade');
    if (ch.rival) f.classList.add('rival');
    return f;
  }
  function legendChips(o) {
    var row = h('div.cine-legend');
    var dmg = o && o.dmgDef != null ? o.dmgDef : 1, safe = o && o.dmgAtt === 0;
    var cf = o && o.critFrom && o.critFrom < 20 ? o.critFrom : 0;
    row.appendChild(h('span.lg.z-miss', T('fx.legend.miss')));
    row.appendChild(h('span.lg.z-clash', T(safe ? 'fx.legend.clashSafe' : 'fx.legend.clash')));
    row.appendChild(h('span.lg.z-hit', T('fx.legend.hit', { n: dmg })));
    row.appendChild(h('span.lg.z-crit', cf ? T('fx.legend.critFrom', { n: cf }) : T('fx.legend.crit')));
    return row;
  }

  /** build the battle screen DOM for attacker on `from` vs defender on `to` in state s */
  function build(s, from, to, view, opts) {
    opts = opts || {};
    var att = pieceAtSq(s, from), def = pieceAtSq(s, to);
    if (!att || !def) return null;
    var M = BC.match, bottom = M.bottomSide();
    var you = att.side === bottom ? att : def, foe = you === att ? def : att, youIsAtt = you === att;
    var chAtt = ui().charOf(att, s), chDef = ui().charOf(def, s);
    var tmAtt = ui().team(att.side, s), tmDef = ui().team(def.side, s);
    var tmYou = youIsAtt ? tmAtt : tmDef, tmFoe = youIsAtt ? tmDef : tmAtt;
    var o0 = null, oS = null;
    try { o0 = E().odds(s, from, to, {}); } catch (e) { o0 = null; }
    var canSp = !!opts.chooser;
    if (canSp || opts.special) { try { oS = E().odds(s, from, to, { special: true }); } catch (e) { oS = null; canSp = false; } }
    var C = { s: s, from: from, to: to, att: att, def: def, youIsAtt: youIsAtt, o0: o0, oS: oS, special: !!opts.special, power: false, view: view };
    var rootEl = h('div.cine.cine-v3', { 'data-testid': 'cinematic', 'data-phase': 'intro', role: 'dialog', 'aria-label': chAtt.name + ' — ' + chDef.name });
    rootEl.classList.add(youIsAtt ? 'you-att' : 'foe-att');
    rootEl.dataset.you = tmYou; rootEl.dataset.foe = tmFoe;
    if (reduced()) rootEl.classList.add('rm');
    var scrim = h('div.cine-scrim');
    var fAtt = fighter(chAtt, att, youIsAtt ? 'f-you' : 'f-foe', tmAtt), fDef = fighter(chDef, def, youIsAtt ? 'f-foe' : 'f-you', tmDef);
    fAtt.classList.add('f-att'); fDef.classList.add('f-def');
    var pAtt = plate(s, att, chAtt, tmAtt, true, C.special && oS ? oS : o0), pDef = plate(s, def, chDef, tmDef, false, o0);
    pAtt.classList.add(youIsAtt ? 'p-you' : 'p-foe'); pDef.classList.add(youIsAtt ? 'p-foe' : 'p-you');
    var cry = cryOf(s, att);
    var bubble = h('div.cry-bubble.stroke-sm', { 'data-team': tmAtt, 'data-testid': 'cry' }, cry.text || '');
    bubble.classList.add(youIsAtt ? 'at-you' : 'at-foe');
    var word = h('div.cine-word.stroke', '');
    var sub = h('div.cine-sub.stroke', '');
    var cap = h('div.cine-cap.stroke-sm', '');
    var desk = isDesk(), vw = window.innerWidth;
    var oNow = C.special && oS ? oS : o0;
    var SC = buildScale(zonesOf(oNow), { team: tmAtt, widthPx: desk ? 800 : Math.min(360, vw - 30) });
    var label = h('div.cine-hit.stroke', { 'data-testid': 'hit-label' }, T('fx.hitChance', { p: Math.round((oNow ? oNow.hit : 0.7) * 100) }));
    var ghost = h('span.hit-ghost', '');
    label.appendChild(ghost);
    var reason = h('div.cine-reason');
    var legend = legendChips(oNow);
    var dieSize = desk ? 96 : (window.innerHeight <= 700 ? 56 : 64);
    var die = BC.d20 ? BC.d20.create({ size: dieSize, team: tmAtt }) : null;
    var lane = h('div.die-lane');
    var dock = h('div.cine-dock', lane, reason, SC.el, label, legend);
    // hold zone: chooser + HOLD button (the die sits inside it until the throw)
    var hz = h('div.hold-zone');
    var chooser = null, bN = null, bS = null;
    var sp = canSp || opts.special ? (infoOf(s, att) || {}).special : null;
    if (canSp) {
      bN = h('button.ch-b.ch-normal', { type: 'button', 'data-testid': 'choose-normal' }, h('span.stroke-sm', T('fx.choose.normal', { p: Math.round(o0.hit * 100) })));
      bS = h('button.ch-b.ch-special', { type: 'button', 'data-testid': 'choose-special' }, h('span.stroke-sm', T('fx.choose.special', { p: Math.round(oS.hit * 100) })),
        h('small', (sp ? sp.name + ' · ' : '') + (sp ? shortFx(sp) : '')));
      chooser = h('div.chooser', bN, bS);
      hz.appendChild(chooser);
      rootEl.classList.add('has-chooser');
    }
    var ring = ringEl();
    var hold = h('button.hold-btn', { type: 'button', 'data-testid': 'hold', 'aria-label': T('fx.hold') }, ring.el, h('span.hold-die'), h('span.hold-txt.stroke-sm', T('fx.hold')));
    if (die) hold.querySelector('.hold-die').appendChild(die.el);
    hz.appendChild(hold);
    var hint = h('div.hold-hint', T('fx.holdHint'));
    hz.appendChild(hint);
    var x = h('button.cine-x', { type: 'button', 'data-testid': 'cine-cancel', 'aria-label': T('btn.close') }, ui().icon('close'));
    var skipHint = h('div.cine-skip', T('match.tapToSkip'));
    var icons = h('div.cine-icons');
    var stage = h('div.cine-stage', fDef, fAtt, pDef, pAtt, bubble, word, sub, cap, icons, dock, hz, skipHint);
    rootEl.appendChild(scrim); rootEl.appendChild(stage);
    if (opts.human) rootEl.appendChild(x);
    (view && view.root || document.body).appendChild(rootEl);
    scrWatch(rootEl);                                           // V51:debug
    Object.assign(C, { root: rootEl, stage: stage, fAtt: fAtt, fDef: fDef, pAtt: pAtt, pDef: pDef, bubble: bubble, word: word, sub: sub, cap: cap, icons: icons,
      SC: SC, label: label, ghost: ghost, reason: reason, legend: legend, die: die, lane: lane, dock: dock, hz: hz, hold: hold, ring: ring, hint: hint,
      chooser: chooser, bN: bN, bS: bS, sp: sp, x: x, cry: cry, tmAtt: tmAtt, tmDef: tmDef, chAtt: chAtt, chDef: chDef, skipHint: skipHint });
    C.setSpecial = function (on, quiet) {
      C.special = !!on && !!oS;
      var o = C.special ? oS : o0;
      if (bN) { bN.classList.toggle('on', !C.special); bS.classList.toggle('on', C.special); bN.setAttribute('aria-pressed', String(!C.special)); bS.setAttribute('aria-pressed', String(C.special)); }
      SC.setZones(zonesOf(o));
      var old = legend; legend = legendChips(o); old.parentNode.replaceChild(legend, old); C.legend = legend;
      setLabel(o ? o.hit : 0.7, !quiet);
      pAtt._acc.textContent = '🎯 ' + Math.round((o ? o.hit : 0.7) * 100) + '%';
      pAtt._dmg.textContent = '⚔ ' + (o && o.dmgDef != null ? o.dmgDef : (D().CLASSES[att.cls] || {}).str);
      reason.innerHTML = '';
      if (C.special && C.sp) reason.appendChild(h('span.rchip.good.on.sp', '⚡ ' + C.sp.name + ' +15%'));
      ring.setMax(maxed());
      if (C.special && !quiet) { A().sound('perfect'); stamp(stage, T('fx.special'), 'special', 400 / Math.max(0.01, kOf())); }
    };
    function setLabel(p, count) {
      var to = Math.round(p * 100);
      var node = label.firstChild;
      if (count && !reduced()) {
        var from = parseInt(String(node.textContent).replace(/\D+/g, ''), 10) || to, t0 = performance.now();
        (function step(t) { var k = Math.min(1, (t - t0) / 300); node.textContent = T('fx.hitChance', { p: Math.round(from + (to - from) * k) }); if (k < 1) requestAnimationFrame(step); })(t0);
      } else node.textContent = T('fx.hitChance', { p: to });
      label.dataset.p = String(to);
    }
    C.setLabel = setLabel;
    function maxed() {
      var o = C.special ? oS : o0, op = null;
      try { op = E().odds(s, from, to, { special: C.special, power: true }); } catch (e) { op = null; }
      return !op || !o || Math.round(op.hit * 100) <= Math.round(o.hit * 100);
    }
    C.maxed = maxed;
    C.oddsNow = function (power) { try { return E().odds(s, from, to, { special: C.special, power: !!power }); } catch (e) { return C.special ? oS : o0; } };
    ring.setMax(maxed());
    if (chooser || C.special) C.setSpecial(C.special, true);
    return C;
  }
  function shortFx(sp) {
    if (sp.perk === 'dmg' || sp.dmg) return T('sp.short.dmg');
    if (sp.perk === 'crit' || (sp.critFrom && sp.critFrom < 20)) return T('sp.short.crit');
    if (sp.perk === 'safe' || sp.safeClash) return T('sp.short.safe');
    return '';
  }
  /** the HOLD ring: an SVG arc with the gold PERFECT window [0.72, 0.88] and two notches */
  function ringEl() {
    var NS = 'http://www.w3.org/2000/svg', R = 54, Cc = 2 * Math.PI * R;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('class', 'hold-ring'); svg.setAttribute('aria-hidden', 'true');
    function circ(cls, dash, off) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', 60); c.setAttribute('cy', 60); c.setAttribute('r', R); c.setAttribute('class', cls);
      if (dash) c.setAttribute('stroke-dasharray', dash);
      if (off != null) c.setAttribute('stroke-dashoffset', off);
      svg.appendChild(c); return c;
    }
    circ('hr-track');
    var arcLen = (ARC[1] - ARC[0]) * Cc;
    var gold = circ('hr-gold', arcLen + ' ' + Cc, -ARC[0] * Cc);
    var fill = circ('hr-fill', '0 ' + Cc);
    [ARC[0], ARC[1]].forEach(function (a) {
      var ang = a * 2 * Math.PI - Math.PI / 2, l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', 60 + Math.cos(ang) * (R - 9)); l.setAttribute('y1', 60 + Math.sin(ang) * (R - 9));
      l.setAttribute('x2', 60 + Math.cos(ang) * (R + 9)); l.setAttribute('y2', 60 + Math.sin(ang) * (R + 9));
      l.setAttribute('class', 'hr-notch'); svg.appendChild(l);
    });
    var api = { el: svg, f: 0 };
    api.set = function (f) { api.f = f; fill.setAttribute('stroke-dasharray', (f * Cc) + ' ' + Cc); svg.classList.toggle('in-arc', f >= ARC[0] && f <= ARC[1]); };
    api.setMax = function (on) { svg.classList.toggle('max', !!on); gold.classList.toggle('max', !!on); };
    return api;
  }
  // ================================================================== V41 (owner N6): PERFECT STRIKE = the STOP dial
  /* A runner sweeps round the dial FAST (one lap = DIAL.lap ms at every speed setting: Fast does not make it easier); a gold
     arc (DIAL.gold of the circle, a random place each throw) is the "golden section". STOP inside the gold = PERFECT (+1 to
     the attacker's die, exactly the declared bonus — the die face itself is never touched). Idle → auto-STOP, no bonus. */
  var DIAL = { lap: 750, gold: 0.11, idle: 2000, idleSup: 3000 };   // V52:speed — Tap flow; the Auto flow / first STOP: stopIdle() (timing table)
  /** V52:speed — how long the dial waits before its auto-STOP (no bonus). Auto flow (settings.battleAuto on, the default) and
      nobody touched the screen yet: 0.65 s (0.7 s with the super row) — the battle plays itself; once the player engages
      (arms an option, touches the hold zone) or plays Tap flow: 2 s (3 s with the super row, was 6 s); the very first STOP
      of a profile (the tip is showing): 3 s. Pure: (sup, engaged, first, auto, table) → ms. */
  function stopIdle(sup, engaged, first, auto, tb) {
    var st = (tb && tb.stop) || { idleAuto: 650, idleAutoSup: 700, idle: DIAL.idle, idleSup: DIAL.idleSup, first: 3000 };
    if (first) return Math.max(st.first, sup ? st.idleSup : st.idle);
    if (auto && !engaged) return sup ? st.idleAutoSup : st.idleAuto;
    return sup ? st.idleSup : st.idle;
  }
  /** pure: where the runner stands (0..1 of the lap) t ms after the dial started */
  function dialPos(t, lap) { lap = lap || DIAL.lap; var f = (t % lap) / lap; return f < 0 ? f + 1 : f; }
  /** pure: is position f inside the gold arc that starts at g0 (wraps round 1) */
  function inGold(f, g0, w) { w = w == null ? DIAL.gold : w; var d = f - g0; if (d < 0) d += 1; return d <= w; }
  function dialEl(g0) {
    var NS = 'http://www.w3.org/2000/svg', R = 54, Cc = 2 * Math.PI * R;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('class', 'hold-ring stop-dial'); svg.setAttribute('aria-hidden', 'true');
    function circ(cls, dash, off) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', 60); c.setAttribute('cy', 60); c.setAttribute('r', R); c.setAttribute('class', cls);
      if (dash) c.setAttribute('stroke-dasharray', dash);
      if (off != null) c.setAttribute('stroke-dashoffset', off);
      svg.appendChild(c); return c;
    }
    circ('hr-track');
    var gold = circ('hr-gold', (DIAL.gold * Cc) + ' ' + Cc, -g0 * Cc);
    var g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'dl-run');
    var tail = document.createElementNS(NS, 'circle');                     // a short comet tail behind the runner
    tail.setAttribute('cx', 60); tail.setAttribute('cy', 60); tail.setAttribute('r', R); tail.setAttribute('class', 'dl-tail');
    tail.setAttribute('stroke-dasharray', (0.09 * Cc) + ' ' + Cc); tail.setAttribute('stroke-dashoffset', (0.09 * Cc));
    var arrow = document.createElementNS(NS, 'path');                       // the needle: an arrow head on the ring, pointing in
    arrow.setAttribute('d', 'M ' + (60 + R + 10) + ' 52 L ' + (60 + R - 9) + ' 60 L ' + (60 + R + 10) + ' 68 Z'); arrow.setAttribute('class', 'dl-arrow');
    var dot = document.createElementNS(NS, 'circle'); dot.setAttribute('cx', 60 + R); dot.setAttribute('cy', 60); dot.setAttribute('r', 6); dot.setAttribute('class', 'dl-dot');
    g.appendChild(tail); g.appendChild(dot); g.appendChild(arrow); svg.appendChild(g);
    var api = { el: svg, f: 0, g0: g0 };
    api.set = function (f) { api.f = f; g.setAttribute('transform', 'rotate(' + (f * 360).toFixed(1) + ' 60 60)'); svg.classList.toggle('in-arc', inGold(f, g0)); };
    api.setMax = function (on) { svg.classList.toggle('max', !!on); gold.classList.toggle('max', !!on); };
    api.result = function (ok) { svg.classList.add(ok ? 'hit-gold' : 'missed'); };
    api.set(0);
    return api;
  }
  // ================================================================== WHEEL OF FORTUNE (V3 strike pick · V4 "Wheels")
  /* The STOP ring became a wheel: coloured sectors (size ∝ weight), one per available strike type, «ЖМИ» in the hub and a
     pointer at 12 o'clock. A tap stops it (a short, fixed slide — the player can learn to aim); the sector under the pointer
     is the pick. V3: the sector arms that option (plain · super · class skill · Recruit), then the dice throw as before.
     V4: the attack wheel and the defence wheel ARE the battle (engine COMBAT_M4.MATRIX); their stops ride in the action. */
  /* V4 debug round (owner: «колесо работает неправильно»): every wheel starts at a random angle (cosmetic — the stop rides in the
     action), takes no tap before it has spun minSpin ms (an early tap is kept and stops it then), and a stop is a real
     wheel-of-fortune brake: it starts at the spin speed and coasts brakeMs (≈ ¼ turn, ±15 %) — the AI's stops brake the same way
     after a random wait, so no wheel ever jerks faster before it stops. A stop never lands within `edge` of a sector seam. */
  var WHEEL = { lap: 1500, slide: 0.06, slideMs: 380, aiMs: 1100, idle: 2600, minSpin: 700, brakeMs: 1100, edge: 0.03, defLap: 1250, aiWait: [650, 1300] };
  var WHEEL_W = { plain: 4, super: 2, hero: 2, skill: 2, charge: 2, recruit: 1.5, hire: 1.5 };
  var WHEEL_C = { plain: '#FF7A1A', super: '#FFC93C', hero: '#FFC93C', charge: '#FFC93C', skill: '#22B8CF', recruit: '#2FBF71', hire: '#2FBF71',
    crush: '#E8434F', slash: '#FF8A1F', feint: '#9B5CF6', special: '#FFC93C', block: '#3B82F6', dodge: '#14B8A6', parry: '#6366F1', open: '#8B93A7' };
  var WHEEL_I = { plain: '⚔', super: '⚡', hero: '⚡', charge: '⚡', skill: '✦', recruit: '🤝', hire: '🪙', crush: '🔨', slash: '🗡', feint: '🌀', special: '⚡',
    block: '🛡', dodge: '💨', parry: '⚔', open: '🎯' };
  /** pure: the fraction under the pointer for a wheel turned by `turns` (clockwise; sectors laid clockwise from 12 o'clock) */
  function wheelF(turns) { var f = (-turns) % 1; return f < 0 ? f + 1 : f; }
  /** pure: does a radial label at screen angle `t` turns (clockwise from 12 o'clock) read inward? Outward text reads along
      (sin θ, −cos θ); it is kept when that points right or (near the top) up — score sin θ + ½ cos θ > 0 — else flipped */
  /** pure: how far a stop coasts (turns) so the cubic ease-out starts at the spin speed 1/lap (r ∈ [0,1) → ±15 %) */
  function brakeDelta(ms, lap, r) { return (ms / (3 * lap)) * (0.85 + 0.3 * (r == null ? 0.5 : r)); }
  function wheelFlip(t) { var a = t * 2 * Math.PI; return Math.sin(a) + 0.5 * Math.cos(a) < 0; }
  /** pure: the sector of a laid-out list [{id, f0, f1}] at fraction f */
  function wheelAt(list, f) { for (var i = 0; i < list.length; i++) if (f < list[i].f1) return list[i]; return list[list.length - 1]; }
  /** pure: lay out [{id, w, label}] → adds f0 / f1 / mid */
  function wheelLay(sec) {
    var tot = 0; sec.forEach(function (x) { tot += x.w; });
    var acc = 0;
    return sec.map(function (x) { var o = Object.assign({}, x); o.f0 = acc / tot; acc += x.w; o.f1 = acc / tot; o.mid = (o.f0 + o.f1) / 2; return o; });
  }
  function wheelEl(sec, opts) {
    opts = opts || {};
    var NS = 'http://www.w3.org/2000/svg', R = 92, list = wheelLay(sec);
    function el(n, a) { var e = document.createElementNS(NS, n); Object.keys(a || {}).forEach(function (k) { e.setAttribute(k, a[k]); }); return e; }
    var svg = el('svg', { viewBox: '0 0 200 200', 'class': 'wheel', 'aria-hidden': 'true' });
    svg.appendChild(el('circle', { cx: 100, cy: 100, r: R + 6, 'class': 'wh-rim' }));
    var rot = el('g', { 'class': 'wh-rot' });
    function pt(f, r) { var a = f * 2 * Math.PI - Math.PI / 2; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; }
    list.forEach(function (x) {
      var p0 = pt(x.f0, R), p1 = pt(x.f1, R), big = x.f1 - x.f0 > 0.5 ? 1 : 0, d;
      if (list.length === 1) d = 'M 100 ' + (100 - R) + ' A ' + R + ' ' + R + ' 0 1 1 99.99 ' + (100 - R) + ' Z';
      else d = 'M 100 100 L ' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + ' A ' + R + ' ' + R + ' 0 ' + big + ' 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2) + ' Z';
      var path = el('path', { d: d, 'class': 'wh-sec', 'data-id': x.id, fill: WHEEL_C[x.id] || '#888' });
      rot.appendChild(path); x.path = path;
    });
    list.forEach(function (x) {                              // labels along the radius, icon outside, word inside
      var ang = x.mid * 360, g = el('g', { transform: 'rotate(' + ang.toFixed(1) + ' 100 100)' });
      var ic = el('text', { x: 100, y: 100 - 80, 'class': 'wh-ic', 'text-anchor': 'middle', 'dominant-baseline': 'central' }); ic.textContent = WHEEL_I[x.id] || '';
      g.appendChild(ic);
      var lb = el('text', { x: 100, y: 100 - 70, 'class': 'wh-lb', 'text-anchor': 'end', 'dominant-baseline': 'central', transform: 'rotate(-90 100 30)' });
      lb.textContent = x.label || '';
      var arc = (x.f1 - x.f0) * 2 * Math.PI * 52, fs = Math.max(9, Math.min(14, arc * 0.5));   // the room across the sector at mid radius
      lb.style.fontSize = fs + 'px';
      if ((x.label || '').length * fs * 0.62 > 40) { lb.setAttribute('textLength', 40); lb.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
      g.appendChild(lb);
      rot.appendChild(g);
      x.lb = lb; x.flip = false;
    });
    svg.appendChild(rot);
    svg.appendChild(el('circle', { cx: 100, cy: 100, r: 27, 'class': 'wh-hub' }));
    // the hub says «ЖМИ» only on a wheel a human must tap now (opts.hub / api.setHub); after the stop it shows the won sector's icon
    var hub = el('text', { x: 100, y: 100, 'class': 'wh-hubt', 'text-anchor': 'middle', 'dominant-baseline': 'central' }); hub.textContent = opts.hub != null ? opts.hub : '';
    svg.appendChild(hub);
    svg.appendChild(el('path', { d: 'M 89 0 L 111 0 L 100 20 Z', 'class': 'wh-ptr' }));
    var api = { el: svg, list: list, turns: 0, raf: 0, spinning: false, hub: hub, lap: WHEEL.lap, spunAt: 0 };
    api.setHub = function (t) { hub.textContent = t || ''; svg.classList.toggle('hub-tap', !!t && t === T('wh.tap')); };
    api.set = function (turns) {
      api.turns = turns; rot.setAttribute('transform', 'rotate(' + ((turns % 1) * 360).toFixed(2) + ' 100 100)');
      // every label reads left-to-right (or upward at the top): flipped to read inward when outward would be upside down
      list.forEach(function (x) { if (!x.lb) return; var fl = wheelFlip(x.mid + turns); if (fl !== x.flip) { x.flip = fl; x.lb.setAttribute('transform', fl ? 'rotate(90 100 30)' : 'rotate(-90 100 30)'); x.lb.setAttribute('text-anchor', fl ? 'start' : 'end'); } });
    };
    api.f = function () { return wheelF(api.turns); };
    api.at = function (f) { return wheelAt(list, f == null ? api.f() : f); };
    var lastId = null;
    function tick() { var id = api.at().id; if (id !== lastId) { if (lastId != null && opts.onTick) opts.onTick(id); lastId = id; } }
    /** spin freely (one lap = lap ms); returns the api */
    api.spin = function (lap) {
      lap = lap || WHEEL.lap; api.lap = lap; api.spinning = true; svg.classList.add('spinning'); svg.classList.remove('stopped');
      var t0 = performance.now(), base = api.turns; api.spunAt = t0;
      cancelAnimationFrame(api.raf);
      (function fr() { if (!api.spinning) return; api.set(base + (performance.now() - t0) / lap); tick(); api.raf = requestAnimationFrame(fr); })();
      return api;
    };
    /** ease to a stop so that fraction `f` ends under the pointer (extra full turns, `ms` long); resolves the sector */
    api.stopAt = function (f, ms, extra) {
      api.spinning = false; cancelAnimationFrame(api.raf);
      f = api.safe(f);
      var from = api.turns, want = -f, delta = want - from;
      delta = ((delta % 1) + 1) % 1 + (extra || 0);
      var t0 = performance.now(); ms = Math.max(1, ms || WHEEL.slideMs);
      return new Promise(function (res) {
        (function fr() {
          var p = Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - p, 3);
          api.set(from + delta * e); tick();
          if (p < 1 && svg.isConnected !== false) api.raf = requestAnimationFrame(fr);
          else { api.set(from + delta); api.land(); res(api.at()); }
        })();
      });
    };
    /** a fraction moved off the sector seams (the pointer tip is ~0.011 turn wide): what the wheel shows = what the engine reads */
    api.safe = function (f) { f = ((f % 1) + 1) % 1; var x = wheelAt(list, f), m = Math.min(WHEEL.edge, (x.f1 - x.f0) * 0.2); return Math.min(x.f1 - m, Math.max(x.f0 + m, f)); };
    /** a stop (human tap or AI): brake from the spin speed over `ms` — the cubic ease starts at 3·Δ/ms = 1/lap, so Δ = ms / (3·lap)
        (±15 %, so a stop cannot be aimed by tap timing); api.force (tests) picks the fraction */
    api.stopNow = function (ms) {
      ms = ms || WHEEL.brakeMs;
      var lap = api.lap || WHEEL.lap, dl = brakeDelta(ms, lap, Math.random());
      var f = api.force != null ? api.force : wheelF(api.turns + dl);
      api.force = null;
      return api.stopAt(f, ms, 0);
    };
    api.land = function () {
      svg.classList.remove('spinning'); svg.classList.add('stopped');
      var x = api.at(); list.forEach(function (y) { y.path.classList.toggle('win', y === x); });
      api.setHub(WHEEL_I[x.id] || '');                           // the hub shows what the wheel picked, never «ЖМИ» any more
      svg.dataset.pick = x.id;
    };
    api.set(opts.start != null ? opts.start : Math.random());     // cosmetic: a new angle every battle (the stop is in the action)
    return api;
  }
  /** V3: the strike sectors from the options the attacker can afford now (plain · super · class skill · Recruit) */
  function v3Sectors(sups, dRows) {
    var out = [];
    (sups || []).forEach(function (op) {
      if (!op.affordable && op.slot !== 'plain') return;
      if (op.slot === 'charge') return;
      if (BC.v2ui && BC.v2ui.skillGain && BC.v2ui.skillGain(op) === 'none') return;
      var lb = op.slot === 'plain' ? T('wh.strike') : (op.slot === 'skill' ? nameOf(op.name) : T('wh.special'));
      out.push({ id: op.slot, w: WHEEL_W[op.slot] || 2, label: lb, op: op });
    });
    (dRows || []).forEach(function (op) { if (op.affordable && op.available !== false) out.push({ id: op.slot, w: WHEEL_W[op.slot] || 1.5, label: T('m3.opt.' + op.slot), op: op }); });
    if (!out.length) out.push({ id: 'plain', w: 1, label: T('wh.strike') });
    return out;
  }
  /** V4: the engine's wheel (E.m3.wheels → {list:[{id, w}]}) as sectors */
  function m4Sectors(wh) { return (wh && wh.list || []).map(function (x) { return { id: x.id, w: x.w, label: T('wh.' + x.id) }; }); }
  /** pure: a stop fraction inside sector `id` (its middle ± a little, so an AI stop looks natural) */
  function fInside(list, id, r) { var x = list.filter(function (y) { return y.id === id; })[0] || list[0]; var span = x.f1 - x.f0; return x.f0 + span * (0.2 + 0.6 * (r == null ? Math.random() : r)); }
  /** the stop inside the sector under the pointer (never on a boundary, so the engine reads the same sector) */
  function safeF(w) { return w.safe(w.f()); }
  /** the defender's wheel spins; a human defender taps it (idle: it stops by itself), the AI's stops by itself → its stop.
      Owner (V4 debug round): it visibly spins ≥ minSpin before any stop — the AI's for a random 0.65–1.3 s, then the same
      brake as a tap (≈ 1.1 s), so ~2 s of spin; a human tap made early (even while the attack wheel still turned) is kept. */
  function defSpin(C, humanDef) {
    var w = C.wheelD, kk = wheelK();
    return new Promise(function (res) {
      var done = false, t = 0, t1 = 0;
      C.root.classList.add('def-turn');
      w.spin(WHEEL.defLap); A().sound('wheelSpin');
      function landed() { A().sound('wheelStop'); res(safeF(w)); }
      if (!humanDef) {
        var wt = (WHEEL.aiWait[0] + Math.random() * (WHEEL.aiWait[1] - WHEEL.aiWait[0])) * kk;
        setTimeout(function () { A().sound('tap'); w.stopNow(WHEEL.brakeMs * kk).then(landed); }, Math.max(WHEEL.minSpin * kk, wt));
        return;
      }
      C.hint.textContent = T('wh.defHint'); C.hint.classList.add('on');
      C.holdD.classList.add('your-turn'); w.setHub(T('wh.tap'));
      t = setTimeout(go, Math.max(1500, WHEEL.idle * kk));
      function go(e) {
        if (e && e.preventDefault) { e.preventDefault(); e.stopPropagation(); }
        if (done) return;
        var early = performance.now() - w.spunAt;
        if (early < WHEEL.minSpin * kk) {                       // too soon: kept, it stops once it has really spun
          if (!t1) { C.holdD.classList.add('armed'); t1 = setTimeout(go, WHEEL.minSpin * kk - early); }
          return;
        }
        done = true; clearTimeout(t); clearTimeout(t1);
        C.holdD.removeEventListener('pointerdown', go); document.removeEventListener('keydown', key, true);
        C.holdD.classList.add('down'); C.holdD.classList.remove('your-turn', 'armed'); C.hint.classList.remove('on');
        w.setHub('');
        A().sound('tap');                                       // the brake click; the stop sound plays when it lands
        w.stopNow(WHEEL.brakeMs * kk).then(landed);
      }
      function key(e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) go(); } }
      C.holdD.addEventListener('pointerdown', go); document.addEventListener('keydown', key, true);
      TEST.stopDef = function (f) { if (f != null) w.force = f; go(); };
      if (C.defEarly) go();                                     // tapped while the AI's wheel still turned
    });
  }
  /** wheel timing scale: the owner's pace holds at every speed (Fast trims it a little, never below 80 %) */
  function wheelK() { var k = kOf(); return Math.max(0.8, Math.min(1, k || 1)); }
  /** the human's wheel: tap → the sector under the pointer is the strike (V3: arms that option; V4: then the defence wheel) */
  function wheelPhase(C) {
    C.phase = 'hold'; C.root.dataset.phase = 'hold';
    return new Promise(function (resolve) {
      var done = false, idleT = 0, hintT = 0, minT = 0, kk = wheelK();
      C.wheel.spin(); A().sound('wheelSpin');
      C.fAtt.classList.add('crouch');
      hintT = setTimeout(function () { C.hint.classList.add('on'); }, 1200);
      idleT = setTimeout(function () { press(null); }, Math.max(1500, WHEEL.idle * kk));      // untouched: it stops by itself
      function cleanup() {
        clearTimeout(idleT); clearTimeout(hintT); clearTimeout(minT);
        C.hold.removeEventListener('pointerdown', press);
        document.removeEventListener('keydown', key, true);
        C.fAtt.classList.remove('crouch'); C.hint.classList.remove('on');
        TEST.stopAt = null; TEST.stopDef = null;
      }
      function press(e) {
        if (e && e.preventDefault) { e.preventDefault(); e.stopPropagation(); }
        if (done) return;
        var early = performance.now() - C.wheel.spunAt;
        if (early < WHEEL.minSpin * kk) {                       // the wheel has not really spun yet: the tap is kept, it brakes then
          if (!minT) { C.hold.classList.add('armed'); minT = setTimeout(press, WHEEL.minSpin * kk - early); }
          return;
        }
        done = true; cleanup();
        C.hold.classList.add('down'); C.hold.classList.remove('armed'); A().sound('tap');
        C.wheel.setHub('');
        C.wheel.stopNow(WHEEL.brakeMs * kk).then(function (x) {
          if (C._closed || CUR !== C) return;
          A().sound('wheelStop');
          if (!C.wheelD) {                                    // V3: the sector arms its option, a beat to read it, then the dice
            var slot = x.id;
            if (slot !== 'plain' && !(C.opOf && C.opOf(slot))) slot = 'plain';
            C.arm(slot, slot === 'plain');
            C.root.dataset.pick = slot;
            wait(240 * kk).then(function () {
              resolve({ special: !!C.special, power: false, super: !!C.super, skill2: C.skill2 || null, deceit: C.deceit ? C.deceit.slot : null, action: C.deceit ? Object.assign({}, C.deceit.action) : null });
            });
            return;
          }
          var fa = safeF(C.wheel);                            // V4: the defender's turn (a beat to read the attack first)
          wait(450 * kk).then(function () { return defSpin(C, !!C.hotseat); }).then(function (fd) { C.wheelsDoneAt = performance.now(); resolve({ wheel: { a: fa, d: fd } }); });
        });
      }
      function key(e) {
        if (done) return;
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) press(); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
      }
      function cancel() {
        if (done) return;
        done = true; cleanup(); C.wheel.spinning = false; closeCur();
        resolve({ cancel: true });
      }
      C.hold.addEventListener('pointerdown', press);
      document.addEventListener('keydown', key, true);
      C.abort = cancel;
      C.x.addEventListener('click', function (e) { e.stopPropagation(); A().sound('tap'); cancel(); });
      TEST.stopAt = function (f) { if (f != null) C.wheel.force = f; C.wheel.spunAt = -1e9; press(); return true; };
      C.wheel.setHub(T('wh.tap'));
    });
  }
  /** V3: the AI's wheel spins and stops on the strike type it chose (cosmetic: the engine already resolved the choice) */
  function aiWheelV3(C, slot) {
    var kk = Math.max(0.3, kOf() || 1), w = C.wheel;
    if (!w.list.some(function (x) { return x.id === slot; })) slot = slot === 'super' && w.list.some(function (x) { return x.id === 'hero'; }) ? 'hero' : 'plain';
    w.spin(); A().sound('wheelSpin');
    return wait(380 * kk).then(function () { return C.skipAll ? null : w.stopAt(fInside(w.list, slot), 620 * kk, 1); }).then(function () {
      if (C.skipAll) { w.set(-fInside(w.list, slot, 0.5)); w.land(); return null; }
      A().sound('wheelStop'); return wait(160 * kk);
    });
  }
  /** V4: the AI attacks — its wheel stops by itself, then the defender's (a human defender taps it). Resolves {a, d}. */
  function aiWheels(ctx) {
    var k = kOf();
    if (k === 0) return Promise.resolve(null);
    closeCur();
    var C = build4(ctx.state, ctx.from, ctx.to, ctx.view, { human: false });
    if (!C) return Promise.resolve(null);
    if (!C.wheel || !C.wheelD) { closeCur(); return Promise.resolve(null); }
    CUR = C; C.openedAt = performance.now(); C.aiWheels = true;
    var kk = wheelK();
    if (ctx.defHuman && C.holdD) {                              // a tap on my guard wheel before it spins is kept (no dead tap)
      var early = function (e) { if (e && e.preventDefault) e.preventDefault(); if (C.defEarly || C.root.classList.contains('def-turn')) return; C.defEarly = true; C.holdD.classList.add('armed'); };
      C.holdD.addEventListener('pointerdown', early);
      C._dropEarly = function () { C.holdD.removeEventListener('pointerdown', early); };
    }
    return intro(C, true).then(function () {
      C.setPhase('hold'); C.wheel.spin(); A().sound('wheelSpin');
      return wait((WHEEL.aiWait[0] + Math.random() * (WHEEL.aiWait[1] - WHEEL.aiWait[0])) * kk + 300 * kk);
    }).then(function () { A().sound('tap'); return C.wheel.stopNow(WHEEL.brakeMs * kk); }).then(function () {
      A().sound('wheelStop');
      var fa = safeF(C.wheel);
      return wait(450 * kk).then(function () { if (C._dropEarly) C._dropEarly(); return defSpin(C, !!ctx.defHuman); }).then(function (fd) { C.wheelsDoneAt = performance.now(); return { a: fa, d: fd }; });
    });
  }
  /** the human's STOP phase (v4): chooser + dial; resolves {special, power} (or {cancel:true}) at the STOP moment */
  function stopPhase(C) {
    if (C.wheel) return wheelPhase(C);
    C.phase = 'hold'; C.root.dataset.phase = 'hold';
    return new Promise(function (resolve) {
      var t0 = performance.now(), raf = 0, done = false, idleT = 0, hintT = 0, coachHand = null, ghostOn = null;
      function lessonPointer() {
        try {
          var st = BC.match.lessonCoach && BC.match.lessonCoach();
          if (st && st.target === 'special' && C.bS && !C.special) {
            coachHand = h('div.cine-hand', ui().icon('hand'));
            C.hz.appendChild(coachHand);
            C.hz.appendChild(h('div.cine-coach.stroke-sm', T('fx.tapSpecial')));
          }
        } catch (e) { /* no coach */ }
      }
      lessonPointer();
      var first = false; try { first = localStorage.getItem('bc41.tip.stop') !== '1'; localStorage.setItem('bc41.tip.stop', '1'); } catch (e) { first = false; }
      if (first) C.hint.classList.add('on');
      hintT = setTimeout(function () { C.hint.classList.add('on'); }, 1500);
      var engaged = false, autoFlow = !!(A().settings && A().settings.battleAuto) && !C.hotseat;
      function armIdle(eng) {
        if (eng) engaged = true;
        clearTimeout(idleT);
        var idleMs = stopIdle(!!C.supRow, engaged, first, autoFlow, TS());
        // V3 round 7 (owner: "battles too fast"): only with COMBAT_M3.UI.fastBattle — else the normal V5 idle / STOP pace.
        // V3 panel round: the window lasts 2.8 s — an untouched plain strike throws at once (like the AI, 0.15 s); with an option
        // row (super / skill / hire) the dial waits 0.9 s for a choice; touching the controls gives the normal time
        if (C.mechM3 && m3Battle() && autoFlow && !engaged && !first) idleMs = Math.round((C.supRow ? 900 : M3_T.aiThrow) * Math.max(0.5, kOf() || 1));
        if (!coachHand) idleT = setTimeout(function () { stop(C.ring.f, true); }, idleMs);
      }
      armIdle();
      C.hz.addEventListener('pointerdown', function () { if (!done && !engaged) armIdle(true); });   // touching the controls = engaged
      function ghost() {
        var on = !C.maxed();
        if (on !== ghostOn || on) { C.ghost.textContent = on ? T('fx.goldGhost', { t: headTxt(C.oddsNow(true)) }) : ''; C.ghost.classList.toggle('on', on); ghostOn = on; }
      }
      ghost();
      C.fAtt.classList.add('crouch');
      function frame() {
        if (done) return;
        C.ring.set(dialPos(performance.now() - t0));
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
      function stop(f, idle) {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf); clearTimeout(idleT); clearTimeout(hintT);
        C.ring.set(f);
        var power = !idle && inGold(f, C.ring.g0) && !C.maxed();
        C.ring.result(power);
        C.hold.classList.add('down');
        C.power = power; C.holdF = f; C.idleStop = !!idle;
        if (!idle && !power) A().sound('tap');
        cleanup();
        resolve({ special: !!C.special, power: power, super: !!C.super, skill2: C.skill2 || null, deceit: C.deceit ? C.deceit.slot : null, action: C.deceit ? Object.assign({}, C.deceit.action) : null });
      }
      function press(e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        stop(dialPos(performance.now() - t0), false);
      }
      // V5: the option row (radio) — arm before STOP; an unaffordable super wiggles and says what is missing
      var SLOTS = C.supRow ? ['plain', 'hero', 'skill', 'charge'].filter(function (x) { return C.supBtn[x]; }) : [];   // V2 §7: 'skill' = the class skill
      if (C.supRow && C.supBtn.super) SLOTS.splice(1, 0, 'super');      // V3 (QA #1): the elixir super's slot, after plain
      if (C.dRow) ['recruit', 'hire'].forEach(function (x) { if (C.supBtn[x]) SLOTS.push(x); });   // V3: the DECEPTION section (round 5: Recruit only)
      function tipPoor(b) {
        A().sound('illegal');
        if (!reduced() && b.animate) b.animate([{ translate: '0 0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 260 });
        if (C.supTip) { C.supTip.textContent = whyText(b._op); C.supTip.classList.add('on'); clearTimeout(C.supTip._t); C.supTip._t = setTimeout(function () { C.supTip.classList.remove('on'); }, 1600); }
      }
      function pick(slot) {
        var b = C.supBtn && C.supBtn[slot];
        if (done || !b) return false;
        if (!b._op.affordable) { tipPoor(b); return false; }
        if (C.armed === slot) return true;
        A().sound('tap'); C.arm(slot); ghost(); armIdle(true);
        if (slot === 'charge' && coachHand) { var cc = C.hz.querySelector('.cine-coach'); coachHand.remove(); coachHand = null; if (cc) cc.remove(); }
        return true;
      }
      SLOTS.forEach(function (slot) { C.supBtn[slot].addEventListener('click', function (e) { e.stopPropagation(); pick(slot); }); });
      TEST.arm = function (slot) { return pick(slot); };
      function key(e) {
        if (done) return;
        if (SLOTS.length && /^[1-6sS]$/.test(e.key)) {
          e.preventDefault(); e.stopPropagation();
          if (e.key === 's' || e.key === 'S') { var ok = SLOTS.filter(function (x) { return C.supBtn[x]._op.affordable; }); pick(ok[(ok.indexOf(C.armed) + 1) % ok.length]); }
          else pick(SLOTS[+e.key - 1]);
          return;
        }
        if ((e.key === 's' || e.key === 'S') && C.bS) { e.preventDefault(); e.stopPropagation(); C.setSpecial(!C.special); ghost(); armIdle(true); return; }
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) press(); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
      }
      function cancel() {
        if (done) return;
        done = true; cancelAnimationFrame(raf); clearTimeout(idleT); clearTimeout(hintT);
        cleanup(); closeCur();
        resolve({ cancel: true });
      }
      function cleanup() {
        C.hold.removeEventListener('pointerdown', press);
        document.removeEventListener('keydown', key, true);
        C.fAtt.classList.remove('tremble', 'crouch'); C.ghost.classList.remove('on'); C.hint.classList.remove('on');
        if (coachHand) { var cc = C.hz.querySelector('.cine-coach'); coachHand.remove(); if (cc) cc.remove(); coachHand = null; }
        TEST.release = null; TEST.holdF = null; TEST.stopAt = null; TEST.dial = null; TEST.arm = null;
      }
      C.hold.addEventListener('pointerdown', press);
      document.addEventListener('keydown', key, true);
      C.abort = cancel;                                   // V51:debug — a teardown (closeCur / closeAll) cancels this STOP: no idle STOP on a dead screen
      if (C.bN && !C.supRow) C.bN.addEventListener('click', function (e) { e.stopPropagation(); if (!done && C.special) { A().sound('tap'); C.setSpecial(false); ghost(); armIdle(true); } });
      if (C.bS && !C.supRow) C.bS.addEventListener('click', function (e) {
        e.stopPropagation();
        if (done || C.special) return;
        A().sound('tap'); C.setSpecial(true); ghost();
        if (coachHand) { var cc = C.hz.querySelector('.cine-coach'); coachHand.remove(); coachHand = null; if (cc) cc.remove(); }
        armIdle(true);
      });
      C.x.addEventListener('click', function (e) { e.stopPropagation(); A().sound('tap'); cancel(); });
      // test hooks: stopAt(pos) stops the runner at pos; release(f) keeps the V3 meaning (f in the old gold window → a gold STOP)
      TEST.stopAt = function (pos) { stop(pos, false); return { special: !!C.special, power: C.power, super: !!C.super, skill2: C.skill2 || null }; };
      TEST.release = function (f) { var g = C.ring.g0, pos = f >= ARC[0] && f <= ARC[1] ? (g + DIAL.gold / 2) % 1 : (g + 0.5) % 1; return TEST.stopAt(pos); };
      TEST.holdF = function () { return dialPos(performance.now() - t0); };
      TEST.dial = function () { return { pos: dialPos(performance.now() - t0), gold: [C.ring.g0, (C.ring.g0 + DIAL.gold) % 1], lap: DIAL.lap, idle: stopIdle(!!C.supRow, engaged, first, autoFlow, TS()) }; };
    });
  }
  function fOf(ms) { var p = (ms % PERIOD) / (PERIOD / 2); return p <= 1 ? p : 2 - p; }
  function kOf() { var k = A().speedK(); return k || 0; }

  /* ===== V5:field — every V3-rule fight plays on the board (js/ui-field.js) unless Battles: in window is chosen; real-time and
     Auto Battle matches always do. V4 "Wheels" (no dice faces) keeps its window. ctxOrState: a play() ctx or a state. ===== */
  function fieldOn(ctxOrState, ev) {
    var s = ctxOrState && ctxOrState.board ? ctxOrState : (ctxOrState && (ctxOrState.prev || ctxOrState.state));
    if (!BC.field || !s || !s.m3 || !s.cfg) return false;
    if (ev && (ev.m4 || !ev.faces)) return false;
    try { if (E().mech && E().mech(s) === 'v4') return false; } catch (e) { /* fine */ }
    if (s.cfg.rt || s.cfg.auto) return true;
    return A().boardFights ? !!A().boardFights(s) : A().settings && A().settings.battleView !== 'window';
  }
  /* ===== /V5:field ===== */
  /** V3 §9.2: the human's pre-roll half. Resolves {special, power} (or {cancel:true}); the battle screen stays open. */
  function preRoll(ctx) {
    if (fieldOn(ctx) && BC.m3ui && BC.m3ui.chipRow) { closeCur(); return BC.m3ui.chipRow(ctx); }   // V5:field — the chip row beside the target, no window
    var s = ctx.state, k = kOf();
    var P = s.players[ctx.side || s.turn];
    var canSp = !!(E().canSpecial ? E().canSpecial(s, ctx.side || s.turn) : (P.elixir >= 5));
    if (k === 0) return Promise.resolve({ special: false, power: false });
    closeCur();
    var C = (isV4(s) ? build4 : build)(s, ctx.from, ctx.to, ctx.view, { chooser: canSp, human: true });
    if (!C) return Promise.resolve({ special: false, power: false });
    CUR = C; C.human = true; C.openedAt = performance.now();
    /* V52:speed — in the page + measured now, in the tap's task (see build4). Round 2 tried both other places and measured
       them worse: a task of its own lets the browser render a frame of the board first (tap → popup 267/284 → 301/369 ms at
       CPU ×4); the next frame's rAF folds the measuring into the mount frame (battles over 100 ms: 6 → 11 across a/b/c/e). */
    if (C.mountNow) C.mountNow();
    return intro(C).then(function () { return C.v4 ? stopPhase(C) : holdPhase(C); });
  }
  /** intro: squash, scrim, fighters slide in, plates, cry bubble, strip rises; chooser + HOLD at 600 */
  function intro(C, auto) {
    if (C.v4 && !C.geo) { var sk0 = false; C.skipIntro = function () { sk0 = true; }; return geoSoon(C).then(function () { var r = intro0(C, auto); if (sk0 && C.skipIntro) C.skipIntro(); return r; }); }
    return intro0(C, auto);
  }
  function intro0(C, auto) {
    var k = kOf(), rm = reduced(), V = C.view;
    var att = C.att, army = ui().audioArmy(att);
    C.phase = 'intro'; C.root.dataset.phase = 'intro';
    A().sound('attack', { army: army, piece: att, cls: att.cls }); A().haptic(12);
    if (V && V.board) V.board.squash(att.id);
    var skipped = false;
    C.skipIntro = function () { skipped = true; };
    /* V52:speed — the intro is one short beat from the table (Normal: scrim at once, fighters 16 ms, plates 80, tray 110, the
       hold zone 150, done at 200 ms; the CSS transitions are cut to match, so «visible» really means faces + dice in place).
       Each step is an absolute time after mount (a late timer never stretches the steps after it). The pre-throw quips go up
       in the bottom lane on the first frame (V52: owner «диалоги — всегда снизу в одном месте»). */
    var IT = (TS() || {}).intro || { in: 0, f: 16, p: 80, s: 110, h: 150, done: 200 }, t0 = performance.now(), sc = rm ? 0.5 : 1;
    function at(ms) { if (skipped) return Promise.resolve(); var left = ms * sc - (performance.now() - t0); return left > 4 ? wait(left) : Promise.resolve(); }
    var cryDone = false;
    if (C.v4) { if (C.human || !(C.super || C.special)) preQuips(C, 0); }        // V5: the attacker's line and the defender's retort
    return at(IT.in).then(function () {
      C.root.classList.add('in');
      return at(IT.f);
    }).then(function () {
      C.root.classList.add('show-f'); A().sound('whoosh');
      return at(IT.p);
    }).then(function () {
      C.root.classList.add('show-p');
      if (!C.v4 && C.cry.text) C.bubble.classList.add('on');
      if (cries()) A().sound('cry', { voice: C.cry.voice, army: army });
      if (!C.v4) setTimeout(function () { C.bubble.classList.add('out'); cryDone = true; }, (rm ? 1200 : 1350) * (k || 1));
      if (C.special && !C.human) { stamp(C.stage, T('fx.special'), 'special', 700); A().sound('perfect'); }
      return at(IT.s);
    }).then(function () {
      C.root.classList.add('show-s');
      return at(IT.h);
    }).then(function () {
      C.root.classList.add('show-h');
      return at(IT.done);
    }).then(function () { void cryDone; });
  }
  /** HOLD: ring fill f(t) is a triangle wave (2 s period); release in the gold arc = PERFECT (+1 MOD, shown first) */
  function holdPhase(C) {
    C.phase = 'hold'; C.root.dataset.phase = 'hold';
    var rm = reduced();
    return new Promise(function (resolve) {
      var t0 = null, raf = 0, done = false, idleT = 0, hintT = 0, arcWas = false;
      var coachHand = null;
      function lessonPointer() {
        try {
          var st = BC.match.lessonCoach && BC.match.lessonCoach();
          if (st && st.target === 'special' && C.bS && !C.special) {
            coachHand = h('div.cine-hand', ui().icon('hand'));
            C.hz.appendChild(coachHand);
            C.hz.appendChild(h('div.cine-coach.stroke-sm', T('fx.tapSpecial')));
          }
        } catch (e) { /* no coach */ }
      }
      lessonPointer();
      var firstHold = false; try { firstHold = localStorage.getItem('bc3.tip.hold') !== '1'; localStorage.setItem('bc3.tip.hold', '1'); } catch (e) { firstHold = false; }
      if (firstHold) C.hint.classList.add('on');
      hintT = setTimeout(function () { C.hint.classList.add('on', 'bounce'); }, 2500);
      idleT = setTimeout(function () { if (t0 == null) release(0, true); }, 8000);
      function frame() {
        if (done || t0 == null) return;
        var f = fOf(performance.now() - t0);
        C.ring.set(f);
        var inArc = f >= ARC[0] && f <= ARC[1] && !C.maxed();
        if (inArc !== arcWas) {
          arcWas = inArc;
          C.ghost.textContent = inArc ? (C.ghostText ? C.ghostText() : '→ ' + Math.round(C.oddsNow(true).hit * 100) + '%') : '';
          C.ghost.classList.toggle('on', inArc);
        }
        if (C.youIsAtt || true) C.fAtt.classList.toggle('tremble', f > ARC[0]);
        raf = requestAnimationFrame(frame);
      }
      function press(e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (done || t0 != null) return;
        t0 = performance.now();
        C.hold.classList.add('down'); C.fAtt.classList.add('crouch');
        C.hint.classList.remove('on');
        clearTimeout(idleT);
        try { C.chargeSnd = BC.audio && BC.audio.play ? BC.audio.play('charge', { loop: true }) : null; } catch (er) { C.chargeSnd = null; }
        raf = requestAnimationFrame(frame);
      }
      function up(e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (done || t0 == null) return;
        var held = performance.now() - t0;
        release(held < 150 ? 0 : fOf(held), false, held);
      }
      function release(f, idle, held) {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf); clearTimeout(idleT); clearTimeout(hintT);
        try { if (C.chargeSnd && C.chargeSnd.stop) C.chargeSnd.stop(); } catch (er) { /* sound off */ }
        C.ring.set(f);
        var power = !idle && f >= ARC[0] && f <= ARC[1] && !C.maxed();
        C.power = power; C.holdF = f; C.heldMs = held || 0;
        cleanup();
        resolve({ special: !!C.special, power: power });
      }
      function key(e) {
        if (done) return;
        if ((e.key === 's' || e.key === 'S') && C.bS) { e.preventDefault(); e.stopPropagation(); C.setSpecial(!C.special); return; }
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown' && !e.repeat) press(); else if (e.type === 'keyup') up(); return; }
        if (e.key === 'Escape' && e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); cancel(); }
      }
      function cancel() {
        if (done) return;
        done = true; cancelAnimationFrame(raf); clearTimeout(idleT); clearTimeout(hintT);
        try { if (C.chargeSnd && C.chargeSnd.stop) C.chargeSnd.stop(); } catch (er) { /* sound off */ }
        cleanup(); closeCur();
        resolve({ cancel: true });
      }
      function cleanup() {
        C.hold.removeEventListener('pointerdown', press); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', up, true);
        document.removeEventListener('keydown', key, true); document.removeEventListener('keyup', key, true);
        C.fAtt.classList.remove('tremble'); C.ghost.classList.remove('on');
        if (coachHand) { var cc = C.hz.querySelector('.cine-coach'); coachHand.remove(); if (cc) cc.remove(); }
        TEST.release = null; TEST.holdF = null;
      }
      C.hold.addEventListener('pointerdown', press);
      document.addEventListener('pointerup', up, true);
      document.addEventListener('pointercancel', up, true);
      document.addEventListener('keydown', key, true);
      document.addEventListener('keyup', key, true);
      C.abort = cancel;                                   // V51:debug — torn down mid-HOLD: resolve as cancelled
      if (C.bN) C.bN.addEventListener('click', function (e) { e.stopPropagation(); if (!done && C.special) { A().sound('tap'); C.setSpecial(false); } });
      if (C.bS) C.bS.addEventListener('click', function (e) { e.stopPropagation(); if (!done && !C.special) { A().sound('tap'); C.setSpecial(true); if (coachHand) { var cc = C.hz.querySelector('.cine-coach'); coachHand.remove(); coachHand = null; if (cc) cc.remove(); } } });
      C.x.addEventListener('click', function (e) { e.stopPropagation(); A().sound('tap'); cancel(); });
      // test hooks (V3 A6): release as if the ring stood at f
      TEST.release = function (f) { if (t0 == null) { t0 = performance.now(); } release(f, false, 1000); return { special: !!C.special, power: C.power }; };
      TEST.holdF = function () { return t0 == null ? 0 : fOf(performance.now() - t0); };
      void rm;
    });
  }

  /** AI: the ring fills by itself for 600 ms and releases at 0.80 (PERFECT) or 0.45 */
  function autoHold(C, ev) {
    var k = kOf(), rm = reduced();
    C.phase = 'hold'; C.root.dataset.phase = 'hold';
    var target = ev.power ? 0.8 : 0.45, D0 = (rm ? 300 : 600) * k;
    C.hold.classList.add('down', 'auto');
    return new Promise(function (resolve) {
      var t0 = performance.now();
      (function step() {
        var p = Math.min(1, (performance.now() - t0) / Math.max(1, D0));
        C.ring.set(target * p);
        if (p < 1 && !C.skipNow) requestAnimationFrame(step); else { C.ring.set(target); resolve(); }
      })();
    });
  }

  /** shrink the big result word until it fits the battle screen (long RU words such as «ТЯЖКИЙ УДАР!») */
  function fitWord(el) { later(function () { fitWord0(el); }); }
  function fitWord0(el) {
    if (!el) return;
    el.style.fontSize = '';
    // V52:speed (round 2) — the box (the battle stage) does not change width within a battle: read once (a skip ran this read
    // between DOM writes — one more forced layout of the whole screen in the skip's task)
    var box = el.parentElement, bw = box ? (box._cw || (box._cw = box.clientWidth)) : innerWidth, max = bw * 0.92, w = el.scrollWidth;
    if (w > max && w > 0) el.style.fontSize = Math.floor(parseFloat(getComputedStyle(el).fontSize) * max / w) + 'px';
  }
  /** the K.O. word: «СРАЖЁН!» or, for a heroine, «СРАЖЕНА!» */
  function koWord(p, s) { var ch = null; try { ch = ui().charOf(p, s); } catch (e) { ch = null; } return ch && ch.fem ? 'fx.koF' : 'fx.ko'; }

  /** the roll/result half: a pure function of the combat event */
  function rollAndResult(C, ev, ctx, related) {
    var k = kOf(), rm = reduced(), V = ctx.view;
    var att = C.att, def = C.def, armyAtt = ui().audioArmy(att), armyDef = ui().audioArmy(def);
    var zone = ZONE_OF[ev.band] || 'miss';
    var deathDef = related.filter(function (x) { return x.t === 'death' && x.id === def.id; })[0];
    var deathAtt = related.filter(function (x) { return x.t === 'death' && x.id === att.id; })[0];
    var armourHit = related.some(function (x) { return x.t === 'armourCrack' && x.id === def.id; });
    var lethal = !!(deathDef || deathAtt);
    var C0 = C;
    // the engine's numbers for this exact attack (special / power applied)
    var o = null; try { o = E().odds(C.s, C.from, C.to, { special: !!ev.special, power: !!ev.power }); } catch (e) { o = null; }
    if (o) { C.SC.setZones(zonesOf(o)); }
    var phaseSkip = null;
    C.root.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('.hold-btn, .chooser, .cine-x')) return;
      e.stopPropagation(); e.preventDefault();
      if (phaseSkip) phaseSkip();
    });
    function onKey(e) { if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (phaseSkip) phaseSkip(); } }
    document.addEventListener('keydown', onKey, true);
    var skipped = false;
    function at(ms) { return skipped ? Promise.resolve() : new Promise(function (r) { var t = setTimeout(r, ms * k); C.pend = function () { clearTimeout(t); r(); }; }); }

    // ---------------- throw (+0..+250)
    C.phase = 'throw'; C.root.dataset.phase = 'throw';
    C.hz.classList.add('thrown');
    if (C.chooser) C.chooser.classList.add('gone');
    C.root.classList.add('rolling');
    if (ev.power) {
      stamp(C.stage, T('fx.perfect'), 'perfect', 400 / Math.max(0.01, k)); A().sound('perfect');
    } else A().sound('whoosh');
    C.setLabel(o ? o.hit : (ev.hit || 0.7), !!ev.power);
    if (C.pAtt._acc && o) C.pAtt._acc.textContent = '🎯 ' + Math.round(o.hit * 100) + '%';
    if (!rm) C.fAtt._body.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(' + (C.youIsAtt ? -14 : 14) + 'px,0) rotate(' + (C.youIsAtt ? -5 : 5) + 'deg)', offset: 0.55 }, { transform: 'translate(0,0) rotate(0)' }], { duration: 360 * k });
    C.fAtt.classList.remove('crouch');
    var strip = C.SC.row.getBoundingClientRect(), laneR = C.lane.getBoundingClientRect();
    var powerF = C.human ? Math.min(1, (C.heldMs || 0) / 1000) : (ev.power ? 0.8 : 0.45);
    var dieSize = C.die ? C.die.size : 64;
    // the die rolls across the strip and comes to rest over ITS face's cell (QA minor); a harder throw starts further back
    var cellC = strip.left - laneR.left + (ev.face - 0.5) / 20 * strip.width;
    var minL = strip.left - laneR.left + dieSize / 2, maxR = strip.right - laneR.left - dieSize / 2;
    var want = Math.max(60, strip.width * (0.35 + 0.4 * powerF));
    var startX = cellC - want >= minL ? cellC - want : Math.max(minL, Math.min(maxR, cellC - Math.max(60, cellC - minL)));
    if (cellC - startX < 60) startX = Math.min(maxR, cellC + want);        // near the left edge: roll in from the right
    var travel = cellC - startX;
    var hold = C.hold.querySelector('.hold-die');
    var from = hold.getBoundingClientRect();
    if (C.die) {
      C.lane.appendChild(C.die.el);
      C.die.el.style.left = (startX + travel / 2 - dieSize / 2) + 'px';
      if (!rm && C.die.el.animate) {
        var fx = from.left + from.width / 2 - (laneR.left + startX + travel / 2), fy = from.top + from.height / 2 - (laneR.top + laneR.height / 2);
        C.die.el.animate([{ transform: 'translate(' + fx + 'px,' + fy + 'px) scale(.8)' }, { transform: 'translate(' + (fx * 0.4 - travel * 0.3) + 'px,' + (fy * 0.4 - 80) + 'px) scale(1.1)', offset: 0.5 }, { transform: 'translate(' + (-travel / 2) + 'px,0) scale(1)' }],
          { duration: 250 * k, easing: 'cubic-bezier(.3,.7,.4,1)' });
      }
    }
    var rolled = false;
    phaseSkip = function () { skipped = true; if (C.pend) C.pend(); if (C.die && rolled) C.die.snap(); };
    return at(rm ? 0 : 250).then(function () {
      // ---------------- roll (+250..+3320)
      C.phase = 'roll'; C.root.dataset.phase = 'roll';
      C.root.classList.add('lean');
      rolled = true;
      if (!C.die) return wait(skipped ? 0 : 3070 * k);
      if (skipped) { C.die.show(ev.face, travel / 2); return null; }
      var seed = ((ctx.state.cfg.seed >>> 0) ^ (ctx.prev.ply * 2654435761) ^ 0xD20 ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;   // V41: a new tumble every throw (cosmetic)
      return C.die.roll({ face: ev.face, seed: seed, travel: travel, zones: o ? zonesOf(o) : null, k: k || 1, reduced: rm,
        onFace: function (f) { C.SC.lift(f); },
        onStep: function (i) { A().sound('dieTick', { i: i, army: armyAtt }); },
        onBounce: function (n) { A().sound('dieClack', { k: n }); },
        onPhase: function (p) {
          if (p === 'teeter') { C.root.classList.add('freeze'); A().sound('dieTeeter'); var tf = C.die.frontFace(); C.SC.lift(tf, ev.face); }
          if (p === 'tip') A().sound('dieTip');
        },
        onSnap: function () { }
      });
    }).then(function () {
      // ---------------- settle → R
      C.root.classList.remove('freeze', 'lean');
      C.SC.land(ev.face);
      C.root.dataset.face = String(ev.face);
      A().sound('dieSettle'); A().sound('land'); A().haptic(25);
      if (C.die && !rm && C.die.el.animate) C.die.el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 160 * k });
      skipped = false;
      C.phase = 'result'; C.root.dataset.phase = 'result';
      phaseSkip = function () { skipped = true; if (C.pend) C.pend(); };
      return at(60);
    }).then(function () {
      C.word.textContent = T(WORD[zone]);
      C.word.className = 'cine-word stroke z-' + zone + ' on';
      fitWord(C.word);
      A().sound(OUT_CUE[zone], { army: armyAtt, piece: att, victim: armyDef }); A().haptic(HAPTIC[zone]);
      C.resultAt = performance.now();
      return at(70);
    }).then(function () {
      if (!skipped) action(C, zone, ev, armourHit, rm, k);
      return at(150);
    }).then(function () {
      resultIcons(C, ev, zone, armourHit, lethal, deathDef, deathAtt);
      return at(50);
    }).then(function () {
      if (ev.dmgDef) dropHearts(C.pDef, ev.dmgDef, rm, k);
      if (ev.dmgAtt) dropHearts(C.pAtt, ev.dmgAtt, rm, k);
      if (armourHit) A().sound('armour', { army: armyDef });
      return at(100);
    }).then(function () {
      if (lethal) {
        var fk = deathDef ? C.fDef : C.fAtt, d = deathDef || deathAtt;
        C.sub.textContent = T(koWord(deathDef ? def : att, C.s)); C.sub.classList.add('on');
        fk.classList.add('ko');
        if (!rm) sparkAt(C, fk, 16, 'dust');
        A().sound('ko', { army: deathDef ? armyDef : armyAtt, victim: deathDef ? armyDef : armyAtt }); A().haptic([30, 30, 60]);
        var victor = d.side === 'p1' ? 'p2' : 'p1';
        var pts = d.pts != null ? d.pts : (d.wp || 0);
        var pl = victor === C.att.side ? C.pAtt : C.pDef;
        setTimeout(function () {
          if (!rm) flyer('⭐', centerOf(fk._img), centerOf(pl), 300 * (k || 1), 'star');
          pl.appendChild(badgeEl('star', 0, 'pl-star'));
          A().sound('star', { army: victor === C.att.side ? armyAtt : armyDef });
        }, 100 * (k || 1));
        if (pts && V && V.scoreTarget) setTimeout(function () {
          flyer(T('score.plus', { n: pts }), centerOf(fk._img), centerOf(V.scoreTarget(victor)), 400 * (k || 1), 'pts');
          A().sound('crown');
        }, 400 * (k || 1));
      }
      return at(270);
    }).then(function () {
      // victor pose + mini cry
      var vf = deathAtt && !deathDef ? C.fDef : (deathDef ? C.fAtt : null);
      if (zone === 'hit' || zone === 'crit') vf = vf || C.fAtt;
      if (zone === 'miss') vf = vf || C.fDef;
      if (vf && !rm) vf._body.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-18px) scale(1.08)', offset: 0.5 }, { transform: 'translateY(0) scale(1)' }], { duration: 300, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      if (vf && cries()) { var who = vf === C.fAtt ? C.att : C.def; A().sound('cryWin', { voice: cryOf(C.s, who).voice, army: ui().audioArmy(who) }); }
      // the owner's "~2 s longer": nothing new, idle bob continues
      return at(rm ? 650 : 1330);
    }).then(function () {
      phaseSkip = null;
      document.removeEventListener('keydown', onKey, true);
      C.root.classList.add('out');
      return wait((rm ? 200 : 300) * (k || 1));
    }).then(function () {
      if (C.root.parentNode) C.root.parentNode.removeChild(C.root);
      if (CUR === C0) CUR = null;
      return { zone: zone, lethal: lethal, deathDef: deathDef, deathAtt: deathAtt };
    });
  }
  function sparkAt(C, f, n, cls) {
    var r = f._img.getBoundingClientRect(), rr = C.root.getBoundingClientRect();
    burst(C.root, r.left - rr.left + r.width / 2, r.top - rr.top + r.height * 0.4, n, cls);
  }
  function dirTo(a, b) {
    var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    var dx = (rb.left + rb.width / 2) - (ra.left + ra.width / 2), dy = (rb.top + rb.height / 2) - (ra.top + ra.height / 2);
    var L = Math.sqrt(dx * dx + dy * dy) || 1;
    return { x: dx / L, y: dy / L };
  }
  function lunge(f, other, px, ms, k) {
    var d = dirTo(f, other);
    f._body.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + d.x * px + 'px,' + d.y * px + 'px)', offset: 0.35 }, { transform: 'translate(0,0)' }],
      { duration: (ms || 340) * k, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
  function flinch(f, other, px, k) {
    var d = dirTo(other, f);
    f._img.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(4) saturate(0)' }, { filter: 'brightness(1)' }], { duration: 160 });
    f._body.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(' + d.x * px + 'px,' + d.y * px + 'px) rotate(' + (d.x > 0 ? 8 : -8) + 'deg)', offset: 0.25 },
      { transform: 'translate(' + (d.x * px + 6) + 'px,' + d.y * px + 'px) rotate(0)', offset: 0.45 }, { transform: 'translate(' + (d.x * px - 6) + 'px,' + d.y * px + 'px)', offset: 0.65 },
      { transform: 'translate(0,0)' }], { duration: 420 * k, easing: 'ease-out' });
  }
  /** fighter action by zone (C §2.4) */
  function action(C, zone, ev, armourHit, rm, k) {
    if (rm) return;
    var a = C.fAtt, d = C.fDef;
    if (zone === 'hit' || zone === 'crit') {
      lunge(a, d, zone === 'crit' ? 64 : 48, 340, k);
      setTimeout(function () {
        flinch(d, a, zone === 'crit' ? 34 : 22, k);
        sparkAt(C, d, zone === 'crit' ? 14 : 8, 'team-' + C.tmAtt);
        shake(C.stage, zone === 'crit' ? 10 : 6, 260);
      }, 110 * k);
    } else if (zone === 'clash') {
      lunge(a, d, 46, 340, k); lunge(d, a, 46, 340, k);
      setTimeout(function () {
        var ra = a._img.getBoundingClientRect(), rb = d._img.getBoundingClientRect(), rr = C.root.getBoundingClientRect();
        burst(C.root, (ra.left + ra.width / 2 + rb.left + rb.width / 2) / 2 - rr.left, (ra.top + ra.height / 2 + rb.top + rb.height / 2) / 2 - rr.top, 10, 'clang');
        shake(C.stage, 5, 200);
      }, 120 * k);
    } else {
      lunge(a, d, 40, 340, k);
      var guard = (D().CLASSES[C.def.cls] || {}).grd || 0;
      if (guard > 0 || (C.def.cls === 'K' && C.def.armour)) {
        var sh = h('div.block-shield', badgeEl('shield', 0));
        d.appendChild(sh);
        sh.animate([{ transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.4 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.85 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: 900 });
        setTimeout(function () { sh.remove(); }, 950);
        setTimeout(function () { var dd = dirTo(d, a); a._body.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + dd.x * 16 + 'px,0)' }, { transform: 'translate(0,0)' }], { duration: 260 }); }, 150);
        A().sound('armour', { light: true });
      } else {
        var side = C.youIsAtt ? 1 : -1;
        var kf = [{ transform: 'translate(0,0)' }, { transform: 'translate(' + (30 * side) + 'px,-10px)', offset: 0.4 }, { transform: 'translate(0,0)' }];
        d._body.animate(kf, { duration: 380 * k, easing: 'ease-out' });
        [0.35, 0.15].forEach(function (op, i) {
          var g = d._img.cloneNode(); g.className = 'f-img f-after';
          g.style.opacity = op; d._bob.appendChild(g);
          g.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + (30 * side * (1 - i * 0.3)) + 'px,-8px)', offset: 0.4 }, { transform: 'translate(0,0)', opacity: 0 }], { duration: 380 * k, delay: 30 * (i + 1) });
          setTimeout(function () { g.remove(); }, 460 * k + 80);
        });
      }
    }
  }
  /** 🛡 shield (no damage) · 🩸 drop (wound) · ⭐ star (K.O. victor) over each fighter's chest + caption (C §2.5) */
  function resultIcons(C, ev, zone, armourHit, lethal, deathDef, deathAtt) {
    var capT = '', items = [];
    var guard = (D().CLASSES[C.def.cls] || {}).grd || 0;
    if (zone === 'miss') { items.push([C.fDef, 'shield', 0]); capT = (guard > 0 || (C.def.cls === 'K' && C.def.armour)) ? T('fx.blocked') : T('fx.dodged'); }
    else if (zone === 'clash') {
      if (ev.dmgDef) items.push([C.fDef, 'drop', ev.dmgDef]);
      items.push([C.fAtt, ev.dmgAtt ? 'drop' : 'shield', ev.dmgAtt || 0]);
      capT = ev.dmgAtt ? T('fx.bothHurt') : T('fx.onlyThem');
    } else {
      if (armourHit) { items.push([C.fDef, 'shield', 0]); capT = T('fx.armour'); }
      if (ev.dmgDef && !deathDef) { items.push([C.fDef, 'drop', ev.dmgDef]); if (!armourHit) capT = T('fx.wound', { n: ev.dmgDef }); }
    }
    if (deathDef) { items = items.filter(function (x) { return x[0] !== C.fDef; }); items.push([C.fAtt, 'star', 0]); capT = ''; }
    if (deathAtt) { items = items.filter(function (x) { return x[0] !== C.fAtt; }); items.push([C.fDef, 'star', 0]); capT = ''; }
    if (capT) { C.cap.textContent = capT; C.cap.classList.add('on'); }
    var rr = C.root.getBoundingClientRect();
    // icons sit below the result word and its caption / K.O. line, never on them (QA M4)
    var wr = C.word.getBoundingClientRect(), capR = C.cap.getBoundingClientRect(), subR = C.sub.getBoundingClientRect();
    var avoid = Math.max(wr.bottom, capR.height ? capR.bottom : 0, subR.height ? subR.bottom : 0, wr.bottom + (wr.height ? 40 : 0)) - rr.top;
    items.forEach(function (it, i) {
      var f = it[0], r = f._img.getBoundingClientRect();
      var ic = h('div.res-icon.k-' + it[1], { 'data-kind': it[1] }, badgeEl(it[1], 0), it[2] ? h('b.stroke-sm', '−' + it[2]) : null);
      ic.style.left = (r.left - rr.left + r.width / 2 + (i % 2 ? 18 : -18) * (items.length > 1 && items[0][0] === items[1 % items.length][0] ? 1 : 0)) + 'px';
      var half = window.innerWidth >= 1000 && window.innerHeight >= 600 ? 40 : 28;
      ic.style.top = Math.max(r.top - rr.top + r.height * 0.38, avoid + half + 4) + 'px';
      C.icons.appendChild(ic);
      if (it[1] === 'shield') A().sound('shield');
      if (it[1] === 'drop') A().sound('wound');
    });
  }
  function dropHearts(pl, dmg, rm, k) {
    var icons = pl.querySelectorAll('.pl-hearts .ic.on');
    var lost = Math.min(dmg, icons.length);
    var p = pl._p, left = Math.max(0, p.hp - dmg);
    for (var i = 0; i < lost; i++) {
      (function (ic, j) {
        setTimeout(function () {
          ic.classList.remove('on'); ic.classList.add('off', 'break');
          A().sound('heartBreak');
          if (pl._hp) pl._hp.textContent = Math.max(left, p.hp - (j + 1)) + '/' + p.maxHp;
        }, rm ? 0 : j * 120 * (k || 1));
      })(icons[icons.length - 1 - i], i);
    }
    if (!lost && pl._hp) pl._hp.textContent = left + '/' + p.maxHp;
    if (lost) A().haptic(35);
  }
  function closeCur() {
    if (CUR) CUR._closed = true;                                // V52:speed — a v4 screen still waiting for its mount task stays out
    if (CUR && CUR.abort) { var ab = CUR.abort; CUR.abort = null; ab(); }   // V51:debug — a pending STOP resolves as cancelled now (its rAF dial and idle timer stop)
    if (CUR && CUR.root && CUR.root.parentNode) CUR.root.parentNode.removeChild(CUR.root);
    CUR = null;
    scrState();                                                 // V51:debug — no cover / cine-up left behind
  }

  /** the combat face-off. ctx: {prev, state, view, byAI}; related = the events of the same action */
  function cinematic(ev, ctx, related) {
    var k = kOf();
    if (k === 0) { closeCur(); return Promise.resolve(null); }
    var C = CUR && CUR.from === ev.from && CUR.to === ev.to && CUR.root.parentNode ? CUR : null;
    var first;
    if (ev.v === 4 || (C && C.v4) || isV4(ctx.prev)) {
      if (C && C.v4) return rollAndResult4(C, ev, ctx, related);
      closeCur();
      var sk2AI = !!(ev.v2 && ev.v2.skill2);                   // V2 §7: the AI's class skill is announced like a super
      C = build4(ctx.prev, ev.from, ev.to, ctx.view, { special: !!ev.special, super: (!!ev.super || sk2AI) && !ev.special });
      if (!C) return Promise.resolve(null);
      CUR = C; C.openedAt = performance.now();
      // V5: an AI super / «Натиск» is shown before its throw — an armed chip on its plate and the banner (the human sees what hit them)
      if (ev.super || ev.special || sk2AI) {
        var opAI = C.opOf ? C.opOf(ev.special ? 'charge' : (sk2AI ? 'skill' : 'hero')) : null, kk = kOf() || 1;
        setTimeout(function () {
          if (!C.root.parentNode || C.skipAll) return;
          var nm = opAI ? nameOf(opAI.name) : T('sup.t.charge');
          C.pAtt.querySelector('.pl-chips').appendChild(h('span.pchip.sup-armed', { 'data-testid': 'sup-armed' }, '⚡ ' + nm));
          if (opAI) showBanner(C, opAI, C.tmAtt);
          A().sound('superArm', { type: opAI ? opAI.type : 'charge', army: ui().audioArmy(C.att) });
          if (C.elxAtt && opAI) C.elxAtt.preview(opAI.cost);
        }, 150 * kk);
        // the banner is the AI's pre-throw line (its super's quip) — no attacker / defender bubbles under it this time
      }
      // AI / scripted attack: the intro, then the AI throws by itself (no HOLD ring). A tap before the throw skips to the TAP.
      // V3/V4 (owner: «торопите бой»): no skip before the fight — the window keeps its pace whatever is tapped
      if (!C.mechM3) C.root.addEventListener('pointerdown', function (e) { if (C.phase === 'intro' || C.phase === 'hold') { e.stopPropagation(); C.skipAll = true; if (C.skipIntro) C.skipIntro(); } });
      return intro(C, true).then(function () {
        C.setPhase('hold');
        if (C.wheel && !C.wheelD && !C.skipAll) return aiWheelV3(C, ev.special ? 'charge' : (sk2AI ? 'skill' : (ev.super ? 'super' : 'plain')));
        // V3/V4: the AI's aim beat is readable (≈ 0.9 s from the open: who fights whom) before the dice fly
        var aim = C.mechM3 ? M3_AI_AIM * Math.max(0.8, Math.min(1, kOf() || 1)) : timeline('minor', speedName()).aiThrow;
        var left = aim - (performance.now() - C.openedAt);
        return C.skipAll || left <= 4 ? null : wait(C.mechM3 ? left : Math.min(left, 250));
      }).then(function () {
        var p = rollAndResult4(C, ev, ctx, related);
        if (C.skipAll && C.skipToTap) C.skipToTap();
        return p;
      });
    }
    if (C) first = Promise.resolve();
    else {
      closeCur();
      C = build(ctx.prev, ev.from, ev.to, ctx.view, { special: !!ev.special });
      if (!C) return Promise.resolve(null);
      CUR = C;
      // AI / scripted attack: intro + automatic hold (a tap skips to the settled die)
      C.root.addEventListener('pointerdown', function (e) { if (C.phase === 'intro' || C.phase === 'hold') { e.stopPropagation(); C.skipNow = true; if (C.skipIntro) C.skipIntro(); } });
      first = intro(C, true).then(function () { return autoHold(C, ev); });
    }
    return first.then(function () { return rollAndResult(C, ev, ctx, related); });
  }

  // ================================================================== V4 battle screen (docs/V4-combat.md §3): two dice, TAP
  /* Throw t = 0 (human: HOLD released; AI: O+600). The attacker die lands at A, the defender die is thrown at dStart and lands
     at D, the totals are compared at cmp, the result sequence starts at R and the TAP TO CONTINUE button appears at tap[group].
     The promise of play() resolves only after the tap and the fade-out, so the shell keeps the clock paused until then. */
  // V41 (owner N4): both dice ~2 s quicker than the v3 build — attacker lands 0.8 s after the throw, defender 1.5 s; the result
  // sequence and the TAP move earlier by the same amount (K.O. TAP < 5 s after the throw at Normal; Fast ×0.5)
  // V5 (owner): both dice spin ~0.5 s longer (A 1050, D 2000), then a 400 ms "read" beat (cmp → R): both dice grow, each
  // die lights its result zone in plain words and the margin flies from the winner's die to the loser's with the ❤ cost.
  // K.O. TAP 5.45 s ≤ the 5.5 s pace gate. A rerolled throw (V5 reroll super) drops the extra spin on its first exchange and
  // re-tumbles both dice together for `reroll` ms, so it keeps the same TAP time.
  // V52:speed (owner: «долго всплывает меню боя, в меню боя долго всё крутится»): the numbers live in THE timing table
  // (js/timing.js). Both dice ≈ 40 % shorter and OVERLAPPED (the defender's leaves at 300 while the attacker's still tumbles),
  // a 160 ms read beat, the result sequence at 1.15 s and TAP at 1.5 / 1.65 / 1.85 s (was 3.7 / 4.3 / 5.45 s); the K.O.
  // flyers run in parallel and may finish under the TAP / the auto-close. A reroll keeps the same TAP time (rerollCut /
  // rerollExtra, see d20.timing2).
  function TM() {
    if (BC && BC.timing) return BC.timing;
    if (typeof module === 'object' && typeof require === 'function') { try { return require('./timing.js').timing; } catch (e) { /* standalone */ } }
    return null;
  }
  function TS(speed) { var t = TM(); return t ? t.get(speed || speedName()) : null; }
  var BASE_T = TM() ? TM().NORMAL.battle : { aiThrow: 240, A: 660, roAtt: 680, dStart: 300, D: 960, cmp: 990, R: 1150, fade: 150, reroll: 400, rerollCut: 200, rerollExtra: -260, tap: { minor: 1500, wound: 1650, ko: 1850 } };
  var RM_T = TM() ? TM().NORMAL.rm : { aiThrow: 200, A: 400, roAtt: 420, dStart: 200, D: 600, cmp: 630, R: 780, fade: 150, reroll: 300, rerollCut: 0, rerollExtra: 0, tap: { minor: 1300, wound: 1450, ko: 1650 } };
  var SPEED_K = { normal: 1, fast: 0.5, turbo: 0.1 };
  /** the §3.2 table for a result group ('minor' | 'wound' | 'ko') at a speed ('normal' | 'fast' | 'turbo' | 'rm') — pure */
  /* V3 panel round (owner: «долго, не понять, что происходит»): the V3 battle window lasts 2.8 s × speedK from its opening —
     the AI throws at 0.15 s, both dice have landed by 0.9 s, the result shows at 1.6 s, the screen closes by itself at 2.8 s
     (M3_AUTO after the TAP); a tap skips. Times below are from the throw, like the table in js/timing.js (left untouched). */
  var M3_T = { aiThrow: 150, A: 600, roAtt: 620, dStart: 120, D: 750, cmp: 780, R: 1450, fade: 150, reroll: 300, rerollCut: 0, rerollExtra: 0, tap: { minor: 1500, wound: 1500, ko: 1500 } };
  var M3_AUTO = 2800 - M3_T.aiThrow - M3_T.tap.minor;
  /* Hybrid Auto: a non-manual full window (a King fight, a super) plays at the quick 2.8 s pace through ctx.quick of THAT play() call
     (QUICK is set around its cinematic and cleared at every play()); the global COMBAT_M3.UI.fastBattle stays false */
  var QUICK = false;
  function m3Battle() { if (QUICK) return true; var U = (BC.data && BC.data.COMBAT_M3 && BC.data.COMBAT_M3.UI) || {}; return !!(U.fastBattle && BC.m3ui && BC.m3ui.active && BC.m3ui.active()); }   // owner keeps the V5 battle pace; fastBattle:true restores the 2.8 s window
  function timeline(group, speed) {
    var rm = speed === 'rm', k = rm ? 1 : (SPEED_K[speed] != null ? SPEED_K[speed] : 1), src = rm ? RM_T : (m3Battle() ? M3_T : BASE_T), o = { speed: speed || 'normal', k: k, rm: rm, m3: src === M3_T };
    Object.keys(src).forEach(function (x) { if (x !== 'tap') o[x] = Math.round(src[x] * k); });
    o.tapAll = { minor: Math.round(src.tap.minor * k), wound: Math.round(src.tap.wound * k), ko: Math.round(src.tap.ko * k) };
    o.group = group || 'minor';
    o.tap = o.tapAll[o.group];
    return o;
  }
  /* V4 "Wheels" debug round (owner: «торопите бой… колесо… считаете неправильно»): no dice, so no hidden dice timeline — ms
     after the defence wheel stops: the matrix line at cmp (both won sectors are already lit), the result word + the strike at R,
     TAP at tap[group]; the screen then closes by itself 2 s later. Fast trims it to 80 % at most (wheelK), the pace holds. */
  var M4_T = { aiThrow: 0, A: 0, roAtt: 0, dStart: 0, D: 0, cmp: 350, R: 1000, fade: 240, reroll: 0, rerollCut: 0, rerollExtra: 0, tap: { minor: 2400, wound: 2600, ko: 3300 } };
  function timeline4(group, rm, speedK) {
    var k = rm ? 1 : Math.max(0.8, Math.min(1, speedK || 1)), o = { speed: 'm4', k: k, rm: !!rm, m3: false, m4: true };
    Object.keys(M4_T).forEach(function (x) { if (x !== 'tap') o[x] = Math.round(M4_T[x] * k); });
    o.tapAll = { minor: Math.round(M4_T.tap.minor * k), wound: Math.round(M4_T.tap.wound * k), ko: Math.round(M4_T.tap.ko * k) };
    o.group = group || 'minor'; o.tap = o.tapAll[o.group];
    return o;
  }
  /** pure: the V4 result key (the wheel matrix, then what the HP did): a lethal wound is a K.O., a counter that kills is a counter */
  function m4Key(ev) {
    if (!ev || !ev.m4) return null;
    if (ev.killedDef) return 'ko';
    if (ev.killedAtt) return 'counter';
    return ev.m4.res;
  }
  /** pure: the V4 line under the wheels — «Финт против «Блок» → ранение → нокаут» when the wound was lethal */
  function m4LineKey(ev) {
    var r = ev.m4.res;
    if (ev.killedDef && r !== 'ko') return 'wh.r.woundKo';
    if (ev.killedAtt) return 'wh.r.counterKo';
    return 'wh.r.' + r;
  }
  function m4Line(ev) { return T('wh.vs', { a: T('wh.' + ev.m4.atk), d: T('wh.' + ev.m4.dfn), r: T(m4LineKey(ev)) }); }
  // V3/V4 (owner's pace): the stage skips only after the result has been up M3_SKIP_READ ms; a tap on TAP closes only after
  // M3_MIN_READ ms of result; an auto close waits at least M3_TAP_READ ms after TAP shows
  var M3_SKIP_READ = 700, M3_MIN_READ = 1500, M3_TAP_READ = 2000, M3_AI_AIM = 950;
  /* V4 debug round 2 (owner: «you rush it», 8–12 s a battle): V3's dice battles took V5's TAP times, so an AI miss or graze
     closed after 6.9 s (TAP 1.26 s after the word) and the recruit roll after 4.2 s. V3 keeps V5's dice beats but its own TAP
     times (ms from the throw; the word lands at R = 2440): ≥ 2.5 s of result before TAP, then the M3_TAP_READ auto close. */
  var M3_TAP = { minor: 5000, wound: 5000, ko: 5450 };
  /** pure: a V3 dice timeline (timeline()) with V3's own TAP times, scaled like the rest of it */
  function m3Pace(TT) {
    var o = Object.assign({}, TT), k = TT.k || 1;
    o.tapAll = { minor: Math.max(TT.tapAll.minor, Math.round(M3_TAP.minor * k)), wound: Math.max(TT.tapAll.wound, Math.round(M3_TAP.wound * k)), ko: Math.max(TT.tapAll.ko, Math.round(M3_TAP.ko * k)) };
    o.tap = o.tapAll[o.group]; o.m3pace = true;
    return o;
  }
  /** V3/V4: a K.O.'d fighter falls (tilted away, greyed) and STAYS on stage until the window closes — both fighters are always shown */
  function knockDown(f, now, k, left) {
    if (!f || f.classList.contains('down4')) return;
    f.classList.add('down4'); f.classList.remove('victor', 'crouch');
    var end = { opacity: 0.85, transform: 'translateY(6%) rotate(' + (left ? -14 : 14) + 'deg) scale(.94)', filter: 'grayscale(.9) brightness(.75)' };
    if (now || !f._body.animate) { f._body.style.opacity = end.opacity; f._body.style.transform = end.transform; f._body.style.filter = end.filter; return; }
    var a = f._body.animate([{ opacity: 1, transform: 'translateY(0) rotate(0) scale(1)', filter: 'grayscale(0) brightness(1.6)' }, end], { duration: 520 * (k || 1), easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
    a.onfinish = function () { f._body.style.opacity = end.opacity; f._body.style.transform = end.transform; f._body.style.filter = end.filter; };
  }
  /** result group of a v4 combat event: K.O. (anyone died) · wound (non-lethal hit / heavy / King crit) · minor — pure */
  function groupOf(ev) {
    if (!ev) return 'minor';
    if (ev.killedDef || ev.killedAtt) return 'ko';
    return ev.band === 'hit' || ev.band === 'heavy' || ev.band === 'crit' ? 'wound' : 'minor';
  }
  /** V41 "размен" (trade) on the battle screen — pure: 'even' (equal totals), 'both' (both fighters lose ❤), 'back' (the blow
      bounced back: backfire), else null */
  function tradeOf(ev) {
    if (!ev) return null;
    if (ev.dmgAtt && ev.dmgDef) return 'both';
    if (ev.m4) return null;                               // V4 "Wheels": no dice, no margin (always 0) — never an "even dice" trade
    var tot = ev.totals || null, m = ev.margin != null ? ev.margin : (tot ? tot.att - tot.def : null);
    if (m === 0) return 'even';
    if (ev.band === 'backfire' || ev.kind === 'backfire') return 'back';
    return null;
  }
  var LETTER_KIND = { K: 'ko', W: 'wound', N: 'none', F: 'backfire' };
  /** the defender strip once the attacker die shows fA: 20 kinds + the caption numbers (§3.3) — pure */
  function stripInfo(o, fA) {
    var cells = [], ko = 0, wound = 0;
    for (var f = 1; f <= 20; f++) {
      var kd = LETTER_KIND[(o && o.kindGrid ? o.kindGrid.charAt((fA - 1) * 20 + f - 1) : 'N')] || 'none';
      cells.push(kd);
      if (kd === 'ko') ko = f;
      if (kd === 'ko' || kd === 'wound') wound = f;
    }
    return { cells: cells, koMax: ko, hurtMax: wound, all: ko === 20 };
  }
  /** the four pre-roll chips from odds().kinds (mutually exclusive; a 0 % chip is hidden) — pure */
  function chipsOf(o) {
    var out = [];
    if (!o || !o.kinds) return out;
    [['ko', 'ko'], ['wound', 'wound'], ['none', 'miss'], ['backfire', 'backfire']].forEach(function (x) {
      var p = o.kinds[x[0]] || 0;
      if (p <= 0) return;
      out.push({ kind: x[0], key: 'fx.chip.' + x[1], p: Math.round(p * 100), raw: p });
    });
    return out;
  }
  /** the headline % (K.O., or Wound when K.O. is impossible, e.g. a full King) */
  function headOf(o) {
    if (!o) return { kind: 'ko', p: 0 };
    if (o.v === 4) return o.ko > 0 ? { kind: 'ko', p: Math.round(o.ko * 100) } : { kind: 'wound', p: Math.round((o.wound || 0) * 100) };
    return { kind: 'hit', p: Math.round((o.hit || 0) * 100) };
  }
  function headTxt(o) { var hd = headOf(o); return T(hd.kind === 'wound' ? 'fx.chip.wound' : 'fx.chip.ko', { p: hd.p }); }
  function isV4(s) { try { return !!(s && E()._ && E()._.opposed && E()._.opposed(s)); } catch (e) { return false; } }
  function speedName() { if (reduced()) return 'rm'; var k = kOf(); return k <= 0.15 ? 'turbo' : k <= 0.55 ? 'fast' : 'normal'; }
  var BAND_SND = { backfire: 'clash', miss: 'miss', graze: 'hit', hit: 'hit', heavy: 'hit', crit: 'crit' };
  var BAND_HAPTIC = { backfire: [40, 30, 40], miss: 10, graze: 20, hit: 35, heavy: [30, 20, 40], crit: [30, 30, 60] };

  function plate4(s, p, ch, team, isAtt) {
    var pl = h('div.plate.plate4' + (isAtt ? '.p-att' : '.p-def'), { 'data-team': team, 'data-testid': isAtt ? 'plate-att' : 'plate-def' });
    pl.appendChild(h('div.pl-name.stroke', glyphEl(p.cls, team, 24), h('span', ch.name)));
    pl.appendChild(h('div.pl-role', glyphEl(p.cls, team, 14), h('span', roleLine(p))));
    var bar = ui().hpBar(p.hp, p.maxHp, { armour: p.cls === 'K' ? p.armour !== false : null });
    var num = h('b.hpn.stroke-sm', { 'data-testid': 'hp-num' });
    pl.appendChild(h('div.hprow', bar, num));
    var isV2 = p.xp !== undefined && !!BC.v2ui;                 // V2 (docs/V2-mechanics.md §8): rank / gifts / armour / grit
    var bd = ui().badgeRow(p, isV2 ? { none: true } : null);    // V2: no V1 ⭐ / 🩸 / 🛡 pills beside the V2 badges (QA #2)
    var v2w = isV2 ? h('span.v2slot', { 'data-testid': 'plate-v2' }) : null;
    if (v2w) bd.appendChild(v2w);
    pl.appendChild(bd);
    pl._bar = bar; pl._num = num; pl._bdgs = bd; pl._p = p;
    /** V2: redraw the strip for piece q; pop = pop the badges that are new or grew (a pip gained, a rank, grit) */
    pl.setV2 = function (q, pop) {
      if (!v2w) return;
      var had = v2w._kinds || {}, row = q ? BC.v2ui.badgesEl(q) : null, now = {};
      v2w.innerHTML = '';
      if (row) v2w.appendChild(row);
      if (row) Array.prototype.forEach.call(row.children, function (b) {
        var kd = b.dataset.kind, n = +b.dataset.n || 0; now[kd] = n;
        if (pop && n > (had[kd] || 0)) { b.classList.add('new'); if (!reduced() && b.animate) b.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.6)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.34,1.56,.64,1)' }); }
      });
      v2w._kinds = now;
    };
    if (v2w) { pl.setV2(p, false); var set0 = bd._set; bd._set = function (q, c) { set0(q, c); pl.setV2(q, false); }; }
    pl.setHp = function (n, mx) { mx = mx || p.maxHp; bar._set(n, mx); num.innerHTML = n + '<small>/' + mx + '</small>'; pl._hpNow = n; };
    pl.setHp(p.hp);
    return pl;
  }
  function slot4(role, side, team, size) {
    var sl = h('div.slot.s-' + side + '.s-' + role, { 'data-testid': 'slot-' + role });
    var die = BC.d20 ? BC.d20.create({ size: size, team: team, testid: 'die-' + role }) : null;
    var box = h('div.dbox', die ? die.el : null);
    var tot = h('span.tot');
    var ro = h('div.ro', { 'data-testid': 'ro-' + role }, h('span.lab', T('fx.slot.' + role)), tot);
    sl.appendChild(box); sl.appendChild(ro);
    var S = { el: sl, die: die, box: box, ro: ro, tot: tot, role: role };
    // V5: BOTH dice get a 20-cell strip: the defender's lights before its throw (what each of its faces would give); the
    // attacker's lights in the read beat (what each attacker face gives against the defender's actual roll). Its caption
    // turns into the plain-words zone the die landed in («Промах» · «Ранение» · «Сражён»).
    S.cap = h('div.strip-cap', { 'data-testid': role === 'def' ? 'strip-cap' : 'strip-cap-att' }, '');
    S.strip = h('div.strip', { 'data-testid': 'strip-' + role });
    S.cells = [];
    for (var f = 1; f <= 20; f++) { var c = h('i', { 'data-face': f }); S.cells.push(c); S.strip.appendChild(c); }
    sl.appendChild(h('div.strip-wrap', S.cap, S.strip));
    // V2 (docs/V2-mechanics.md §3–§4, §7): what the modifier is made of (Rank +2 · Armour +1 · Exposed −2 …), shown on the
    // fighter's plate (build4 hands the row in: S.lines); the slot itself stays as it is
    S.lines = null;
    S.setLines = function (lines) {
      if (!S.lines) return;
      S.lines.innerHTML = '';
      if (!BC.v2ui || !lines) return;
      var m3l = !!S.m3lines, ls = BC.v2ui.linesOf(lines, role, m3l);
      S.lines.classList.toggle('many', ls.length > 3);              // phones: more than three lines → the icon form (board.css)
      ls.forEach(function (l) {
        // the word form, and an icon form that short phones show instead (QA #6: five worded lines covered the face at 360×640)
        // V3 round 3: emoji marks (⭐ Rank, as on the piece's badge)
        var ic = m3l ? h('span.m3-li', M3_LINE_IC[l.kind] || '•') : (BC.v2ui.lineIcon ? BC.v2ui.lineIcon(l.kind) : null);
        var up = m3l ? l.up : l.value > 0;
        S.lines.appendChild(h('span.vl' + (up ? '.up' : '.dn') + '.k-' + l.kind, { 'data-kind': l.kind, 'data-v': String(l.value), title: l.txt, 'aria-label': l.txt },
          h('span.vl-t', l.txt), h('span.vl-i', { 'aria-hidden': 'true' }, ic, h('b', l.num))));
      });
    };
    function mods(mod, sup) {
      var base = (mod || 0) - (sup || 0), out = '';
      if (base) out += '<span class="mod">' + (base > 0 ? '+' : '−') + Math.abs(base) + '</span>';
      if (sup) out += '<span class="mod sup">⚡' + (sup > 0 ? '+' : '−') + Math.abs(sup) + '</span>';
      return out;
    }
    /** V5 fixer: a long sum («12 +1 ⚡+1 = 14») never runs past its slot — shrink it about its centre to fit */
    function fitTot() {
      tot.style.transform = ''; tot.style.transformOrigin = 'center';
      if (!S._slW) S._slW = sl.clientWidth || ro.clientWidth;      // V52:speed (round 2) — the slot's width is fixed: read once
      var max = (S._slW * 0.88) - 4, w = tot.scrollWidth, k = w > max && max > 0 && w > 0 ? Math.max(0.5, max / w) : 1;
      fitTot.pop = w > 0 && max > 0 ? Math.max(1.04, Math.min(1.3, max / (w * k))) : 1.3;
      if (k < 1) tot.style.transform = 'scale(' + k.toFixed(3) + ')';
      return k;
    }
    S.preview = function (mod, sup) {
      tot.innerHTML = '<span class="pv">🎲</span>' + mods(mod, sup);
      ro.dataset.mod = String(mod || 0);
      /* V52:speed — fitted on the next frame: called while the battle screen is built, a sync read forced a second full
         layout of the whole screen inside the tap→popup task (~20 ms at CPU ×4) */
      if (typeof requestAnimationFrame === 'function') { if (!S._fitRaf) S._fitRaf = requestAnimationFrame(function () { S._fitRaf = 0; fitTot(); }); } else fitTot();
    };
    S.show = function (face, mod, pop, sup) {
      var tt = face + (mod || 0);
      tot.innerHTML = '<span class="fc">' + face + '</span>' + (mod ? mods(mod, sup) + '<span class="eq">=</span><span class="tt">' + tt + '</span>' : '');
      ro.dataset.face = String(face); ro.dataset.mod = String(mod || 0); ro.dataset.total = String(tt);
      if (!pop) { later(fitTot); return; }                      // V52:speed (round 2) — a skip's re-show fits on the next frame
      var k = fitTot();
      if (pop && tot.animate) tot.animate([{ transform: 'scale(' + (fitTot.pop * k) + ')' }, { transform: 'scale(' + k + ')' }], { duration: 220, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    };
    return S;
  }

  /** build the v4 battle screen DOM for attacker on `from` vs defender on `to` in state s.
      opts: {chooser, human, special, super} — V5: humans get the super row (engine supersFor), an AI super arrives armed. */
  function build4(s, from, to, view, opts) {
    opts = opts || {};
    var att = pieceAtSq(s, from), def = pieceAtSq(s, to);
    if (!att || !def) return null;
    var C = null, geoGo = null;
    /* V52:speed — the screen is built off-document in the tap's task; a task of its own (posted first, ahead of the dice's lazy
       draws) puts it in the page and measures it (geoSoon). So the tap's task is JS only, and no frame ever renders the
       un-measured screen — the forced style + layout happens once, in that second task. */
    var geoP = new Promise(function (res) { geoGo = res; });
    if (!opts.human) nextTask(function () { geoGo(); });
    /* the player's own attack mounts in the tap's task (preRoll → mountNow): the tap → popup budget (≤ 350 ms) has no room
       for the extra frame a second task waits behind; the html classes, the dice faces and the name fitting still go after */
    var M = BC.match, bottom = M.bottomSide();
    var youIsAtt = att.side === bottom;
    var chAtt = ui().charOf(att, s), chDef = ui().charOf(def, s);
    var tmAtt = ui().team(att.side, s), tmDef = ui().team(def.side, s);
    var tmYou = youIsAtt ? tmAtt : tmDef, tmFoe = youIsAtt ? tmDef : tmAtt;
    var o0 = null, oS = null;
    try { o0 = E().odds(s, from, to, {}); } catch (e) { o0 = null; }
    var mechM3 = !!(E().m3 && E().m3.on && E().m3.on(s));
    var canSp = !!opts.chooser && !mechM3;                   // QA #2: V3 never shows the V1 ATTACK / «Натиск» chooser
    if (canSp || opts.special) { try { oS = E().odds(s, from, to, { special: true }); } catch (e) { oS = null; canSp = false; } }
    // V5: the battle options (plain · hero super · «Натиск»), exact odds without and with PERFECT
    var sups = null, supsP = null;
    if ((opts.human || opts.super || opts.special || mechM3) && E().supersFor) { try { sups = E().supersFor(s, from, to, {}); supsP = sups ? E().supersFor(s, from, to, { power: true }) : null; } catch (e) { sups = null; supsP = null; } }
    [sups, supsP].forEach(function (L) { (L || []).forEach(function (op) { if (op.slot === 'skill' && !op.vfx) op.vfx = SK2_VFX[op.id] || 'fx_charge'; }); });   // V2 §7
    var mechV2 = !!(E().mech && E().mech(s) === 'v2');
    // V3: the DECEPTION section (round 5: Recruit only — Theft and Strike + Theft are gone) beside the STRIKE section, on the dice
    var dRows = null;
    if (mechM3 && opts.human && E().m3 && E().m3.deceitRows) { try { dRows = E().m3.deceitRows(s, from, to); } catch (e) { dRows = null; } }
    if (dRows && !dRows.length) dRows = null;
    if (dRows) dRows.forEach(deceitDecor);
    // V3 (QA #1, #2): the engine names the elixir super's slot 'super' — it rides on the attack exactly like the V5 hero super
    var rowOn = !!(opts.human && sups && (dRows || sups.some(function (op) { return op.slot === 'hero' || op.slot === 'super' || op.slot === 'skill' || (op.slot === 'charge' && op.affordable); })));
    C = { v4: true, s: s, from: from, to: to, att: att, def: def, youIsAtt: youIsAtt, o0: o0, oS: oS, special: !!opts.special, super: !!opts.super && !opts.special, power: false, view: view,
      hotseat: !!(M.hotseat && M.hotseat()), sups: sups, supsP: supsP, mechV2: mechV2, dRows: dRows, mechM3: mechM3,
      armed: opts.special ? 'charge' : (opts.super ? (mechV2 && sups && sups.some(function (op) { return op.slot === 'skill'; }) ? 'skill' : (mechM3 ? 'super' : 'hero')) : 'plain') };
    if (dRows && sups && sups[0] && sups[0].slot === 'plain' && !sups[0].available) {      // a Recruit-only target (never in round 5: Recruit needs a capture square)
      var d0 = dRows.filter(function (r) { return r.available; })[0];
      if (d0) C.armed = d0.slot;
    }
    var rootEl = h('div.cine.cine-v3.cine-v4', { 'data-testid': 'cinematic', 'data-phase': 'intro', role: 'dialog', 'aria-label': chAtt.name + ' — ' + chDef.name });
    rootEl.classList.add(youIsAtt ? 'you-att' : 'foe-att');
    rootEl.dataset.you = tmYou; rootEl.dataset.foe = tmFoe;
    var desk = isDesk(), H = window.innerHeight;
    if (reduced()) rootEl.classList.add('rm');
    var scrim = h('div.cine-scrim');
    var fAtt = fighter(chAtt, att, youIsAtt ? 'f-you' : 'f-foe', tmAtt), fDef = fighter(chDef, def, youIsAtt ? 'f-foe' : 'f-you', tmDef);
    fAtt.classList.add('f-att'); fDef.classList.add('f-def');
    var world = h('div.cine-world', fDef, fAtt);
    var pAtt = plate4(s, att, chAtt, tmAtt, true), pDef = plate4(s, def, chDef, tmDef, false);
    pAtt.classList.add(youIsAtt ? 'p-you' : 'p-foe'); pDef.classList.add(youIsAtt ? 'p-foe' : 'p-you');
    var hitChip = h('span.pchip.att', { 'data-testid': 'plate-hit' }, '');
    pAtt.appendChild(h('div.pl-chips', hitChip));
    // V5: each plate shows its side's elixir (5 drops) in the badge row, so an AI super is readable too
    var elxOn = !mechV2 && !!(sups || (s.players && s.players[att.side] && s.players[att.side].elixir != null && E()._ && E()._.elixirOn && E()._.elixirOn(s)));
    var elxAtt = null, elxDef = null;
    if (elxOn) {
      elxAtt = elixirStrip(Math.min(5, s.players[att.side].elixir || 0), tmAtt); pAtt._bdgs.appendChild(elxAtt);
      elxDef = elixirStrip(Math.min(5, (s.players[def.side] || {}).elixir || 0), tmDef);   // round 5: an NPC has no elixir pDef._bdgs.appendChild(elxDef);
    }
    var cry = cryOf(s, att);
    var bubble = h('div.cry-bubble.stroke-sm', { 'data-team': tmAtt, 'data-testid': 'cry' }, '');     // V5: replaced by the quips (kept for old hooks)
    bubble.classList.add(youIsAtt ? 'at-you' : 'at-foe');
    var word = h('div.cine-word.stroke', { 'data-testid': 'res-word' }, '');
    var sub = h('div.cine-sub.stroke', { 'data-testid': 'res-ko' }, '');
    var rays = h('div.res-rays');
    var dieSize = desk ? 96 : (H <= 700 ? 52 : 64);
    var sAtt = slot4('att', youIsAtt ? 'you' : 'foe', tmAtt, dieSize), sDef = slot4('def', youIsAtt ? 'foe' : 'you', tmDef, dieSize);
    if (mechV2 || mechM3) {                                      // V2: the modifier lines ride on each fighter's plate (V3 round 3: Rank +N too)
      rootEl.classList.add('v2l');
      if (mechM3) rootEl.classList.add('m3l');
      sAtt.lines = h('div.v2-lines', { 'data-testid': 'v2-lines-att' }); pAtt.appendChild(sAtt.lines);
      sDef.lines = h('div.v2-lines', { 'data-testid': 'v2-lines-def' }); pDef.appendChild(sDef.lines);
      sAtt.m3lines = sDef.m3lines = mechM3;
    }
    var vs = h('div.vs.stroke-sm', { 'data-testid': 'vs' }, T('hub.vsMark'));
    var margin = h('div.margin-chip.stroke-sm', { 'data-testid': 'margin' }, '');
    var chips = h('div.odds-chips', { 'data-testid': 'odds-chips' });
    var ghost = h('span.hit-ghost', '');
    var tray = h('div.tray', { 'data-testid': 'dice-tray' }, sAtt.el, sDef.el, vs, margin, chips);
    // hold zone: the option row + STOP (humans only; the AI throws by itself)
    var hz = h('div.hold-zone');
    var chooser = null, bN = null, bS = null, supRow = null, supTip = null;
    var sp = canSp || opts.special ? (infoOf(s, att) || {}).special : null;
    if (rowOn) {
      supRow = superRow(C, sups, s.players[att.side].elixir || 0);
      supTip = h('div.sup-tip', { 'aria-live': 'polite' }, '');
      supRow.appendChild(supTip);
      if (dRows) {
        // two labelled sections (owner round 2): ⚔ STRIKE [strike · super · skill] / 🎭 DECEPTION [theft · strike + theft · recruit]
        supRow.classList.add('m3-strike');
        var dRow = deceitRow(C, dRows);
        C.dRow = dRow;
        C.optsBox = h('div.m3-opts', { 'data-testid': 'm3-opts' },
          h('div.m3-sec-t.k-strike.stroke-sm', { 'data-testid': 'sec-strike' }, '⚔ ' + T('m3.sec.strike')), supRow,
          h('div.m3-sec-t.k-deceit.stroke-sm', { 'data-testid': 'sec-deceit' }, '🎭 ' + T('m3.sec.deceit')), dRow);
        hz.appendChild(C.optsBox);
        rootEl.classList.add('has-deceit');
      } else hz.appendChild(supRow);
      bN = C.supBtn.plain || null; bS = C.supBtn.charge || null;          // the lesson coach still points at «Натиск»
      rootEl.classList.add('has-chooser', 'has-sups');
    } else if (canSp) {
      bN = h('button.ch-b.ch-normal', { type: 'button', 'data-testid': 'choose-normal' }, h('span.stroke-sm', T('fx.ch.normal')), h('small', headTxt(o0)));
      bS = h('button.ch-b.ch-special', { type: 'button', 'data-testid': 'choose-special' }, h('span.stroke-sm', T('fx.ch.special') + ' · ' + headTxt(oS)),
        h('small', (sp ? sp.name + ' · ' : '') + T('sp.fx.v4')));
      chooser = h('div.chooser', bN, bS);
      hz.appendChild(chooser);
      rootEl.classList.add('has-chooser');
    }
    var ring = dialEl(0.12 + Math.random() * 0.76);          // V41: the STOP dial (gold arc at a random place each throw; cosmetic RNG)
    // V3 / V4: the wheel of fortune replaces the dial (and, in V3, the option rows): V4 has two (attack · defence)
    var m4on = mechM3 && !!(E().m3.m4 && E().m3.m4(s)), wheel = null, wheelD = null, holdD = null, hold;
    if (mechM3) {
      var tickS = function () { A().sound('wheelTick'); };
      try {
        if (m4on) { var WW = E().m3.wheels(s, from, to); wheel = wheelEl(m4Sectors(WW.att), { onTick: tickS }); wheelD = wheelEl(m4Sectors(WW.def), { onTick: tickS }); }
        else if ((((D().COMBAT_M3 || {}).UI) || {}).wheel !== false) wheel = wheelEl(v3Sectors(sups, dRows), { onTick: tickS });   // owner: dice fight back unless COMBAT_M3.UI.wheel
      } catch (e) { wheel = wheelD = null; }
    }
    if (wheel) {
      hold = h('button.hold-btn.wheel-btn', { type: 'button', 'data-testid': 'hold', 'aria-label': opts.human ? T('wh.tap') : T('wh.att') }, wheel.el);
      rootEl.classList.add('has-wheel');
      if (wheelD) {
        holdD = h('button.hold-btn.wheel-btn.wh-def', { type: 'button', 'data-testid': 'hold-def', 'aria-label': T('wh.def') }, wheelD.el);
        hz.appendChild(h('div.m4-wheels' + (youIsAtt ? '' : '.rev'), h('div.wh-col.wh-a', { 'data-team': tmAtt }, h('div.wh-cap.stroke-sm', T('wh.att')), hold),
          h('div.wh-col.wh-d', { 'data-team': tmDef }, h('div.wh-cap.stroke-sm', T('wh.def')), holdD)));
        rootEl.classList.add('m4');
      } else hz.appendChild(hold);
    } else {
      hold = h('button.hold-btn.stop-btn', { type: 'button', 'data-testid': 'hold', 'aria-label': T('fx.stop') }, ring.el, h('span.hold-txt.stroke-sm', T('fx.stop')));
      hz.appendChild(hold);
    }
    // V4: the matrix line sits ABOVE the two wheels (under them it was covered by the TAP button)
    var m4res = wheelD ? h('div.m4-res.stroke-sm', { 'data-testid': 'm4-res' }, '') : null;
    if (m4res) hz.insertBefore(m4res, hz.firstChild);
    var hint = h('div.hold-hint', T(wheel ? 'wh.hint' : 'fx.stopHint'));
    hz.appendChild(hint);
    if (!opts.human) hz.classList.add('ai');
    var x = h('button.cine-x', { type: 'button', 'data-testid': 'cine-cancel', 'aria-label': T('btn.close') }, ui().icon('close'));
    var skipHint = h('div.cine-skip', { 'data-testid': 'skip-hint' }, T('fx.skip'));
    var tapLbl = desk ? h('span', T('fx.continue')) : h('span', T('fx.tap'));
    var tap = h('button.tap-btn.stroke', { type: 'button', 'data-testid': 'tap-continue', 'data-armed': '0' }, tapLbl, desk ? h('small', T('fx.enter')) : null);
    var resSeq = h('div.res-seq', { 'data-testid': 'res-seq', 'data-phase': 'intro', hidden: true });
    var fx = h('div.cine-fx');
    // V3 / V4 (owner, wheel round): black stage with each army's glow behind its fighter, a minimal VS between them (speed lines hidden by CSS)
    var speed = mechM3 ? h('div.cine-speed', { 'aria-hidden': 'true' }, h('i.sp-l'), h('i.sp-r'), h('i.sp-cut')) : null;
    var swords = mechM3 ? h('div.cine-swords', { 'aria-hidden': 'true' }, T('hub.vsMark')) : null;
    var stage = h('div.cine-stage', speed, rays, world, swords, pDef, pAtt, bubble, word, sub, tray, hz, fx, skipHint, tap, resSeq);
    rootEl.appendChild(scrim); rootEl.appendChild(stage);
    if (opts.human) rootEl.appendChild(x);
    C._host = view && view.root || document.body;              // V52:speed — attached by geoSoon (its own task), see above
    C._geoP = geoP.then(function () { mount4(C); });
    C.mountNow = function () { mount4(C); geoGo(); };
    Object.assign(C, { root: rootEl, stage: stage, world: world, fAtt: fAtt, fDef: fDef, pAtt: pAtt, pDef: pDef, bubble: bubble, word: word, sub: sub, rays: rays,
      sAtt: sAtt, sDef: sDef, vs: vs, margin: margin, chips: chips, ghost: ghost, tray: tray, hz: hz, hold: hold, ring: ring, hint: hint, chooser: chooser, bN: bN, bS: bS,
      sp: sp, x: x, cry: cry, tmAtt: tmAtt, tmDef: tmDef, chAtt: chAtt, chDef: chDef, skipHint: skipHint, tap: tap, resSeq: resSeq, fx: fx, hitChip: hitChip, dieSize: dieSize,
      supRow: supRow, supTip: supTip, elxAtt: elxAtt, elxDef: elxDef, wheel: wheel, wheelD: wheelD, holdD: holdD, m4res: m4res });
    C.setPhase = function (ph) { C.phase = ph; rootEl.dataset.phase = ph; resSeq.dataset.phase = ph; };
    if (sAtt.die) { sAtt.die.show(20); sAtt.die.el.dataset.phase = 'idle'; }
    if (sDef.die) { sDef.die.show(20); sDef.die.el.dataset.phase = 'idle'; sDef.die.el.classList.add('waiting'); }
    function renderChips(o) {
      chips.innerHTML = '';
      chipsOf(o).forEach(function (c) {
        var txt = c.raw > 0 && c.p === 0 ? T(c.key, { p: '<1' }) : T(c.key, { p: c.p });
        chips.appendChild(h('span.oc.k-' + c.kind, { 'data-kind': c.kind, 'data-p': String(c.p) }, txt));
      });
      chips.appendChild(ghost);
    }
    /** the option record for a slot (plain | hero | charge), from supersFor (power = with PERFECT) */
    function opOf(slot, power) {
      if (dRows && DECEIT[slot]) return dRows.filter(function (op) { return op.slot === slot; })[0] || null;
      var L = power ? supsP : sups;
      return L ? L.filter(function (op) { return op.slot === slot; })[0] || null : null;
    }
    C.opOf = opOf;
    function oddsFor(slot, power) {
      var op = opOf(slot, power);
      if (op) return op.odds;
      if (DECEIT[slot]) return o0;
      try { return E().odds(s, from, to, { special: slot === 'charge', super: slot === 'hero' || slot === 'super', skill2: slot === 'skill' ? true : null, power: !!power }); } catch (e) { return slot === 'charge' ? oS : o0; }
    }
    /** arm an option: chips, the plate's headline, the readout preview, PERFECT ghost / MAX, elixir preview, banner */
    C.arm = function (slot, quiet) {
      if (slot !== 'plain' && sups && !opOf(slot)) slot = 'plain';
      if (slot === 'charge' && !sups && !oS) slot = 'plain';
      C.armed = slot; C.special = slot === 'charge'; C.super = slot === 'hero' || slot === 'super';
      var op = opOf(slot), o = oddsFor(slot, false);
      C.skill2 = slot === 'skill' && op ? op.id : null;                // V2 §7: the class skill rides on the attack as skill2
      C.deceit = DECEIT[slot] && op ? op : null;                       // V3: the whole action to apply (Recruit)
      if (C.optsBox) C.optsBox.dataset.armed = slot;
      if (supRow) {
        supRow.dataset.armed = slot;
        Object.keys(C.supBtn).forEach(function (k) { var b = C.supBtn[k]; b.classList.toggle('on', k === slot); b.setAttribute('aria-checked', String(k === slot)); });
      }
      if (chooser) { bN.classList.toggle('on', !C.special); bS.classList.toggle('on', C.special); bN.setAttribute('aria-pressed', String(!C.special)); bS.setAttribute('aria-pressed', String(C.special)); }
      if (C.deceit) {                                                  // Recruit: success · caught, no K.O. chips
        chips.innerHTML = '';
        chips.appendChild(h('span.oc.k-ko', { 'data-kind': 'ok', 'data-p': String(Math.round(op.p * 100)) }, T('m3.opt.okP', { p: Math.round(op.p * 100) })));
        if (op.backfire > 0) chips.appendChild(h('span.oc.k-backfire', { 'data-kind': 'backfire' }, T('m3.opt.bfP', { p: Math.max(1, Math.round(op.backfire * 100)) })));
        chips.appendChild(ghost);
        hitChip.textContent = DECEIT[slot] + ' ' + T('m3.opt.okP', { p: Math.round(op.p * 100) });
      } else {
        renderChips(o);
        hitChip.textContent = (C.deceit ? DECEIT[slot] + ' ' : (slot === 'plain' ? '⚔ ' : '⚡ ')) + headTxt(o);
      }
      sAtt.preview(o && o.atk ? o.atk.mod : 0, o ? supAimOf(o.atk && o.atk.lines) : 0);
      sDef.preview(o && o.def ? o.def.mod : 0);
      if (mechV2 || mechM3) { sAtt.setLines(o && o.atk && o.atk.lines); sDef.setLines(o && o.def && o.def.lines); }
      sDef.ro.classList.toggle('pierced', !!(op && op.type === 'pierce'));
      ring.setMax(maxed());
      if (elxAtt) elxAtt.preview(op ? op.cost : 0);
      C.opCur = op;
      if (C.geo && (opts.human || !quiet)) { if (slot === 'plain') hideBanner(C); else showBanner(C, op || { slot: 'charge', vfx: 'fx_charge', name: { en: 'Charge', ru: 'Натиск' }, line: null, fx: 'sup.fx.charge' }, tmAtt); }
      if (!quiet && slot !== 'plain') { A().sound('superArm', { type: op ? op.type : 'charge', army: ui().audioArmy(att) }); if (!sups) stamp(stage, T('fx.special'), 'special', 400 / Math.max(0.01, kOf())); }
    };
    C.setSpecial = function (on, quiet) { C.arm(on ? 'charge' : 'plain', quiet); };
    function maxed() {
      if (DECEIT[C.armed]) return true;
      var o = oddsFor(C.armed, false), op = oddsFor(C.armed, true);
      return !op || !o || headOf(op).p <= headOf(o).p;          // PERFECT adds 0 points: the arc greys out with MAX
    }
    C.maxed = maxed;
    C.oddsNow = function (power) { return oddsFor(C.armed, power); };
    C.ghostText = function () { return '→ ' + headTxt(C.oddsNow(true)); };
    C.arm(C.armed, true);
    /* V52:speed — measure() (a forced style + layout of the whole fresh screen, ~35 ms on a 4× phone) runs in its own task
       right after the mount (intro waits for it), so the tap's task and the measuring never add up to one long task */
    return C;
  }
  /** V52:speed — a task of its own, soon (MessageChannel; setTimeout where there is none) */
  var NT = null;
  function nextTask(f) {
    if (typeof MessageChannel === 'undefined') { setTimeout(f, 0); return; }
    if (!NT) { NT = { ch: new MessageChannel(), q: [] }; NT.ch.port1.onmessage = function () { var g = NT.q.shift(); if (g) g(); }; }
    NT.q.push(f); NT.ch.port2.postMessage(0);
  }
  /** V52:speed — the second half of the v4 mount: into the page (unless closed meanwhile), the html classes watch, measure */
  function mount4(C) {
    if (C.geo || C._mounted) return;
    C._mounted = true;
    if (CUR !== C || C._closed) return;                         // closed / replaced before it ever showed
    try {
      if (!C.root.parentNode) C._host.appendChild(C.root);
      scrWatch(C.root, true);                                   // V51:debug (V52:speed: html classes after measure, see scrWatch)
      measure(C);
    } catch (e) { console.error(e); }
  }
  /** V52:speed — the battle screen in the page and measured (resolves at once when done) */
  function geoSoon(C) {
    if (C.geo || !C.v4) return Promise.resolve();
    return C._geoP || Promise.resolve();
  }
  /** V2 (docs/V2-mechanics.md §3–§4, QA #3): short ribbons on the plates for what this blow earned — a rank, a name (fame),
   *  Slayer, Last stand, a pip gained / shattered. Once per battle. */
  var RIB_KEY = { rank: null, queen: 'v2.rib.queen', fame: 'v2.rib.fame', slayer: 'v2.rib.slayer', stand: 'v2.line.stand', pip: 'v2.ev.pip', crack: 'v2.ev.crack' };
  function v2Ribbons(C, ev, related, fast) {
    if (!BC.v2ui || !BC.v2ui.notesOf || C._v2rib) return;
    var notes = BC.v2ui.notesOf(related || []);
    if (!notes.length) return;
    C._v2rib = true;
    notes.forEach(function (n, i) {
      var pl = n.id === C.att.id ? C.pAtt : (n.id === C.def.id ? C.pDef : null);
      if (!pl || !(n.kind in RIB_KEY)) return;
      if (n.kind === 'rank' && notes.some(function (m) { return m.kind === 'fame' && m.id === n.id; })) return;   // the name says it
      var row = pl.querySelector('.v2-rib') || pl.appendChild(h('div.v2-rib', { 'data-testid': 'v2-rib' }));
      pl.classList.add('ribbed');
      var txt = RIB_KEY[n.kind] ? T(RIB_KEY[n.kind]) : n.text;
      var r = h('span.v2r.k-' + n.kind + '.stroke-sm', { 'data-kind': n.kind }, txt);
      row.appendChild(r);
      if (!fast && r.animate) r.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.12)', offset: 0.7 }, { opacity: 1, transform: 'scale(1)' }], { duration: 320, delay: i * 120, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' });
    });
  }
  /** a piece's UI name by id (the post state, else the pre-battle one for a fallen piece) */
  function v2Name(ctx, id) {
    var q = null;
    [ctx && ctx.state, ctx && ctx.prev].forEach(function (st) { if (!q && st && st.board) st.board.forEach(function (x) { if (x && x.id === id) q = x; }); });
    if (!q) return null;
    try { return ui().charOf(q, ctx.state).name; } catch (e) { return null; }
  }
  /** V2 §4: the post-battle lines that replace a stock quip — «Slayer» for the one who felled a named veteran, «Last stand»
   *  for the named veteran left at 1 ❤ ({att, def} → text) */
  function v2Quips(C, ev, related) {
    var out = {};
    (related || []).forEach(function (x) {
      var who = x.id === C.att.id ? 'att' : (x.id === C.def.id ? 'def' : null);
      if (!who) return;
      if (x.t === 'slayer') out[who] = T('v2.q.slayer');
      if (x.t === 'lastStand2') out[who] = T('v2.q.stand');
      if (x.t === 'legendQueen') out[who] = T('v2.rib.queen');
    });
    return out;
  }
  /** V2 §3–§4, §7 (QA #3): after a battle the board says what changed — a rank / a pip float over the piece, a name (fame),
   *  Slayer, Last stand or the Banner in the bubble over the board (the two most important) */
  var NOTE_RANK = { queen: -1, slayer: 0, fame: 1, stand: 2, banner: 3 };
  function v2Board(V, evs, ctx) {
    if (!V || !BC.v2ui || !BC.v2ui.notesOf) return;
    var notes = BC.v2ui.notesOf(evs || [], function (id) { return v2Name(ctx, id); });
    if (!notes.length) return;
    var k = kOf();
    notes.filter(function (n) { return !n.big; }).forEach(function (n, i) {
      if (!V.floatText || !n.id) return;
      setTimeout(function () { try { V.floatText(n.id, n.text, 'v2f v2f-' + n.kind); } catch (e) { /* the screen went away */ } }, i * 260 * (k || 0));
    });
    var big = notes.filter(function (n) { return n.big && n.kind !== 'queen'; }).sort(function (a, b) { return NOTE_RANK[a.kind] - NOTE_RANK[b.kind]; }).slice(0, 2);
    if (big.length && V.notice) V.notice(big.map(function (n) { return n.text; }).join(' · '), 3000);
  }
  /** V2 (docs/V2-mechanics.md §7): the VFX cell of each class skill */
  /* V3 round 3: the battle window's modifier lines (odds().atk / def.lines kinds) as emoji marks */
  /** V3 round 3: when Recruit opens in this match ('0:40' on a 3:00 clock) */
  function recruitAt(s) {
    try { var ms = E().m3.sched(s).ms.recruit, t = Math.round(ms / 1000); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); } catch (e) { return '0:40'; }
  }
  var M3_LINE_IC = { rank: '⭐', cornered: '👑', charge: '🐎', super: '⚡', fame: '🎯', npc: '🌀', mired: '🟫', fog: '🌫', cap: '⛔', spear: '🔱', banner: '🚩', bound: '⛓', curse: '💀' };
  var SK2_VFX = { charge: 'fx_charge', volley: 'fx_volley', ram: 'fx_stomp', banner: 'fx_drum' };
  /** the super's own share of the attacker's mod (the ⚡ part of the readout: «13 +2 ⚡+1 = 16») */
  function supAimOf(lines) { var n = 0; (lines || []).forEach(function (l) { if (l.kind === 'special') n += l.value; }); return n; }


  /** a v4 battle: the throw (t = 0) → both dice → read beat → result sequence → TAP. Resolves after the tap + fade-out. */
  function rollAndResult4(C, ev, ctx, related) {
    var k = kOf(), rm = reduced(), V = ctx.view, sp = speedName();
    var w4 = !!ev.m4, m3w = !!C.mechM3;                         // V4 wheels (no dice) · V3/V4 (both fighters stay, no stray skip)
    var group = groupOf(ev), TT = w4 ? timeline4(group, rm, k) : timeline(group, sp);
    if (m3w && !w4 && !TT.m3 && !TT.rm) TT = m3Pace(TT);         // V3 dice: its own TAP times (8–12 s a battle)
    var att = C.att, def = C.def, armyAtt = ui().audioArmy(att), armyDef = ui().audioArmy(def);
    var deathDef = related.filter(function (x) { return x.t === 'death' && x.id === def.id; })[0];
    var deathAtt = related.filter(function (x) { return x.t === 'death' && x.id === att.id; })[0];
    var starEv = related.filter(function (x) { return x.t === 'star' || x.t === 'legend'; })[0];
    var kAnim = rm ? 1 : (k || 1);                     // choreography scale (ms × kAnim)
    var sk2 = (ev.v2 && ev.v2.skill2) || ev.skill2 || null;      // V2 §7: the class skill used in this attack
    var o = null; try { o = E().odds(C.s, C.from, C.to, { special: !!ev.special, power: !!ev.power, super: !!ev.super && !sk2, skill2: sk2 }); } catch (e) { o = null; }
    var fA = ev.faces ? ev.faces[0] : (ev.face || 10), fD = ev.faces ? ev.faces[1] : 10;   // V4: no dice (ev.faces null)
    var mA = ev.mods ? ev.mods.att : 0, mD = ev.mods ? ev.mods.def : 0;
    var supA = supAimOf(ev.lines && ev.lines.att);
    // V5 reroll: the first exchange shows its own faces, «AGAIN!», then both dice re-tumble together onto the final faces
    var rr = ev.rerolled && ev.rerolled.length === 2 ? ev.rerolled : null;
    var fA1 = rr ? rr[0] : fA, fD1 = rr ? rr[1] : fD;
    var T2 = Object.assign({}, TT), XS = rm ? 0 : -(BASE_T.rerollCut || 0);   // XS: the extra spin a rerolled first throw gives back
    if (rr) {
      var cut = rm ? 0 : Math.round((BASE_T.rerollCut || 0) * TT.k);
      T2.A = TT.A - cut; T2.roAtt = TT.roAtt - cut; T2.dStart = TT.dStart - cut; T2.D = rm ? TT.D : TT.D - TT.reroll;
      T2.D2 = T2.D + TT.reroll;
      var sh = rm ? TT.reroll : 0;                                     // reduced motion: the reroll adds its 300 ms
      T2.cmp = TT.cmp + sh; T2.R = TT.R + sh; T2.tap = TT.tap + sh;
    }
    var SI = stripInfo(o, fA1);
    var post = ctx.state, pidAtt = att.id, pidDef = def.id;
    function postPiece(id) { var q = null; (post && post.board || []).forEach(function (x) { if (x && x.id === id) q = x; }); return q; }
    var qAtt = postPiece(pidAtt), qDef = postPiece(pidDef);
    var attWins = ev.kind === 'ko' || ev.kind === 'wound';
    var victor = deathDef ? 'att' : deathAtt ? 'def' : null;
    var trade = tradeOf(ev);
    var C0 = C;
    // the option that was used (super / «Натиск»): its record drives the elixir drain, the VFX and the after-effects
    var opUsed = null;
    if (sk2) opUsed = (C.opOf && C.opOf('skill')) || { slot: 'skill', id: sk2, type: sk2, cost: 0, vfx: SK2_VFX[sk2] || 'fx_charge', name: (D().SKILLS_V2 && Object.keys(D().SKILLS_V2).map(function (c) { return D().SKILLS_V2[c]; }).filter(function (x) { return x.id === sk2; })[0] || {}).name || null, fx: 'sk2.' + sk2 + '.desc' };
    else if (ev.super || ev.special) {
      opUsed = (C.opOf && (C.opOf(ev.special ? 'charge' : 'hero') || (!ev.special && C.opOf('super')))) || null;
      if (!opUsed) { var su0 = null; try { su0 = ev.special ? (D().superFor ? D().superFor(null) : null) : (D().superFor ? D().superFor(att) : null); } catch (e) { su0 = null; } if (su0) opUsed = { slot: ev.special ? 'charge' : 'hero', id: su0.id, type: su0.type, cost: su0.cost, vfx: su0.vfx, name: su0.name, line: su0.line, fx: 'sup.fx.' + su0.type }; }
    }
    LAST = { faces: [fA, fD], mods: [mA, mD], kind: ev.kind, band: ev.band, group: group, power: !!ev.power, special: !!ev.special, super: ev.super || null, superType: ev.superType || null,
      rerolled: rr, openedAt: C.openedAt || null, throwAt: performance.now(), tapAt: null, timeline: T2 };
    // ---------------- dice plans: the attacker die flies from HOLD (human) or its own outer edge; the defender's from its edge
    var trayR = C.tray.getBoundingClientRect(), boxA = C.sAtt.box.getBoundingClientRect();
    var size = C.dieSize, outA = C.sAtt.el.classList.contains('s-you') ? -1 : 1;
    var x0A = outA * Math.min(trayR.width * 0.2, 90), y0A = size * 1.4;
    if (C.human && C.hold) {
      var hr = C.hold.getBoundingClientRect();
      if (hr.width) { x0A = (hr.left + hr.width / 2) - (boxA.left + boxA.width / 2); y0A = -((hr.top + hr.height / 2) - (boxA.top + boxA.height / 2)); }
    }
    var seed = ((ctx.state.cfg.seed >>> 0) ^ (ctx.prev.ply * 2654435761) ^ 0xD20 ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;   // V41: a new tumble every throw (cosmetic)
    var zonesD = SI.cells;
    function zonesAOf(oo) { var z = []; for (var fa = 1; fa <= 20; fa++) { var cnt = { ko: 0, wound: 0, none: 0, backfire: 0 }; stripInfo(oo, fa).cells.forEach(function (c) { cnt[c]++; }); z.push(Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0]); } return z; }
    var zonesA = zonesAOf(o);
    var outD = -outA;
    // ---------------- skip / keys
    var TL = Timeline(1), skipped = false, tapShown = false, postQuip = false, resAt = 0;
    function skipNow() {
      if (skipped || tapShown) return;
      skipped = true;
      C.root.classList.add('skipped');
      quipClear(C, 'pre');
      batchReads(TL.skip);                                       // V52:speed (round 2) — no read-after-write inside the skip
    }
    C.skipToTap = skipNow;
    var lastDown = -1e9;
    function onDown(e) {
      if (e.target.closest && e.target.closest('.tap-btn, .chooser, .sup-row, .cine-x')) return;
      e.stopPropagation(); e.preventDefault();
      /* V3/V4 debug round (owner: «торопите бой»): a stray tap (the wheel's own tap, a double tap) never jumps over the fight —
         the stage only fast-forwards once the result has been on screen M3_SKIP_READ ms; the TAP read keeps its own minimum */
      if (m3w && !tapShown && (!resAt || performance.now() - resAt < M3_SKIP_READ)) return;
      /* V52:speed — a tap anywhere fast-forwards: during the roll / sequence to the result (TAP), on the result it closes.
         The carry-over guard only holds off a RAPID repeat (a press within tapArm ms of the previous one, e.g. the second tap
         of a skip burst); a fresh press right after TAP appears — even while the button still pops in — closes at once. */
      var tNow = performance.now(), fresh = tNow - lastDown >= ((TS() || {}).tapArm || 250);
      lastDown = tNow;
      if (tapShown) { if (C.tapClose && !C.tapClose(false, true, fresh)) wiggle(); return; }
      skipNow();
    }
    function onKey(e) {
      if (tapShown) return;
      if (m3w && (!resAt || performance.now() - resAt < M3_SKIP_READ)) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); } return; }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) skipNow(); }
    }
    C.root.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    function wiggle() { if (!rm && C.tap.animate) C.tap.animate([{ rotate: '0deg' }, { rotate: '3deg' }, { rotate: '-3deg' }, { rotate: '0deg' }], { duration: 200 }); }
    function lightDefStrip(faceA) {
      var si = stripInfo(o, faceA);
      si.cells.forEach(function (kd, i) { C.sDef.cells[i].className = 'k-' + kd; });
      var me = !C.youIsAtt && !C.hotseat, key, f = 0;
      if (si.all) key = me ? 'fx.stripMeAll' : 'fx.stripAll';
      else if (si.koMax > 0) { key = me ? 'fx.stripMe' : 'fx.strip'; f = me ? si.koMax + 1 : si.koMax; }
      else if (def.cls === 'K' && si.hurtMax > 0 && si.hurtMax < 20) { key = me ? 'fx.stripMeW' : 'fx.stripW'; f = me ? si.hurtMax + 1 : si.hurtMax; }
      else key = me ? 'fx.stripMeNone' : 'fx.stripNone';
      C.sDef.cap.textContent = T(key, { f: f });
      C.sDef.cap.className = 'strip-cap';
      C.sDef.el.classList.add('lit');
      return si;
    }

    // ================= t = 0: the throw
    C.root.classList.add('in', 'show-f', 'show-p', 'show-s');   // V51:debug — whatever happened to the intro, the screen is shown
    C.setPhase(w4 ? 'clash' : 'die-att');
    // the attacker lunges at the throw: a pre-throw line in lane B (small phones, just over the heads) leaves now
    C.hz.classList.add(ev.m4 ? 'm4-done' : 'thrown');          // V4: the two stopped wheels stay up — they ARE the battle
    if (ev.m4) C.root.classList.add('m4');
    if (C.chooser) C.chooser.classList.add('gone');
    if (C.supRow) C.supRow.classList.add('gone'); if (C.optsBox) C.optsBox.classList.add('gone');
    if (C.human || !C.banner) hideBanner(C);
    else TL.at(T2.D, function () { hideBanner(C); });            // the AI's super stays named (held small) while both dice roll
    // V41 fixer: STOP and the chooser are gone for sure once their fade-out is over (even if a CSS transition stalls)
    if (!ev.m4) setTimeout(function () { if (C.hold) C.hold.style.visibility = 'hidden'; if (C.chooser) C.chooser.style.visibility = 'hidden'; if (C.supRow) C.supRow.style.visibility = 'hidden'; if (C.optsBox) C.optsBox.style.visibility = 'hidden'; }, 300);
    C.root.classList.add('rolling');
    C.tray.classList.add('thrown');
    C.skipHint.classList.add('on');
    C.sAtt.preview(mA, supA);
    if (ev.power) {
      if (!rm) stamp(C.stage, T('fx.perfect'), 'perfect', 400 / Math.max(0.01, k));
      A().sound('perfect');
      C.sAtt.el.appendChild(h('span.pf-chip', T('fx.perfectChip')));
    }
    if (ev.special) C.sAtt.el.appendChild(h('span.pf-chip.sp', '⚡ +3'));
    if ((ev.super || sk2) && opUsed && opUsed.name) C.sAtt.el.appendChild(h('span.pf-chip.sp.sup', { 'data-testid': 'sup-chip' }, '⚡ ' + nameOf(opUsed.name)));
    if (C.mechV2 || C.mechM3) { C.sAtt.setLines(ev.lines && ev.lines.att); C.sDef.setLines(ev.lines && ev.lines.def); }   // V2 / V3: the lines of the real throw
    // V5: the elixir it costs drains right-to-left (120 ms a drop) and the super's VFX plays from the attacker's side
    if (opUsed && C.elxAtt && opUsed.cost) C.elxAtt.drain(opUsed.cost, rm ? 0 : 120 * kAnim, true);
    if (opUsed && !skipped) vfxThrow(C, opUsed.slot === 'charge' ? { vfx: 'fx_charge' } : opUsed, kAnim);
    if (!w4) A().sound('dieThrow', { role: 'att' });
    if (!rm && C.fAtt._body.animate) C.fAtt._body.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(' + (C.youIsAtt ? -14 : 14) + 'px,0) rotate(' + (C.youIsAtt ? -5 : 5) + 'deg)', offset: 0.55 }, { transform: 'translate(0,0) rotate(0)' }], { duration: 360 * kAnim });
    C.fAtt.classList.remove('crouch');
    var rollA = C.sAtt.die && !w4 ? C.sAtt.die.roll2({ face: fA1, seed: seed, role: 'att', k: k || 1, rm: rm, size: size, x0: x0A, x1: 0, y0: y0A, zones: zonesA, extra: rr ? XS : 0,
      onStep: function (i) { if (!skipped && i % 2 === 0) A().sound('dieTick', { i: i, army: armyAtt }); },   // V41: fewer, quieter ticks
      onBounce: function (n) { if (!skipped) A().sound('dieClack', { k: n }); },
      onPhase: function (p) { if (skipped) return; if (p === 'teeter') A().sound('dieTeeter'); if (p === 'tip') A().sound('dieTip'); } }) : null;
    void rollA;
    // ================= A: attacker die final (V4: no dice — none of the dice beats run)
    if (!w4) TL.at(T2.A, function (fast) {
      if (C.sAtt.die && fast) C.sAtt.die.snap();
      if (C.phase === 'die-att') C.setPhase('att-landed');      // V52:speed — the defender's die may already be in the air
      if (!fast) { A().sound('dieSettle'); A().sound('land'); A().haptic(25); }
    });
    if (!w4) TL.at(T2.roAtt, function (fast) {
      C.sAtt.show(fA1, mA, !fast && !rm, supA);
      lightDefStrip(fA1);                     // the defender strip lights up: what each of THEIR faces would give against this total
    });
    // ================= the defender's die
    var rollD = null;
    if (!w4) TL.at(T2.dStart, function (fast) {
      // V52:speed — the defender's die leaves while the attacker's still tumbles (the throws overlap); only a skip snaps it
      if (fast && C.sAtt.die && C.sAtt.die.el.dataset.phase !== 'settled') C.sAtt.die.snap();
      C.setPhase('die-def');
      if (C.sDef.die) {
        C.sDef.die.el.classList.remove('waiting');
        rollD = C.sDef.die.roll2({ face: fD1, seed: (seed ^ 0x9E37) >>> 0, role: 'def', k: k || 1, rm: rm, size: size, x0: outD * Math.min(trayR.width * 0.2, 90), x1: 0, y0: size * 1.3, zones: zonesD, extra: rr ? XS : 0,
          onStep: function (i) { if (!skipped && i % 2 === 0) A().sound('dieTick', { i: i, army: armyDef, role: 'def' }); },
          onBounce: function (n) { if (!skipped) A().sound('dieClack', { k: n, role: 'def' }); },
          onPhase: function (p) {
            if (skipped) return;
            if (p === 'teeter') { A().sound('dieTeeter', { role: 'def' }); C.root.classList.add('freeze'); var fr = C.sDef.die.front; C.sDef.cells.forEach(function (c, j) { c.classList.toggle('up', j === fr - 1); }); }
            if (p === 'tip') A().sound('dieTip');
          } });
        if (fast) C.sDef.die.snap();
      }
      if (!fast) A().sound('dieThrow', { role: 'def' });
    });
    if (!w4) TL.at(T2.D, function (fast) {
      if (C.sDef.die && fast && rollD) C.sDef.die.snap();
      C.root.classList.remove('freeze');
      C.sDef.cells.forEach(function (c, j) { c.classList.remove('up'); c.classList.toggle('landed', j === fD1 - 1); c.classList.toggle('dim', j !== fD1 - 1); });
      if (!fast) { A().sound('dieSettle', { role: 'def' }); A().sound('land'); A().haptic(25); }
    });
    // ================= V5 reroll: «AGAIN!» and both dice re-tumble together (no teeter) onto the final faces
    if (rr) {
      TL.at(T2.D + 10, function (fast) {
        C.setPhase('reroll');
        C.root.classList.add('rerolled');
        if (fast) return;
        stamp(C.stage, T('sup.again'), 'again', 250 / Math.max(0.01, k));
        A().sound('superArm', { type: 'reroll', army: armyAtt });
        if (opUsed) vfxAt(C, opUsed.vfx || 'fx_smoke', (vfxPts(C).vs.x), vfxPts(C).vs.y, vfxPts(C).size * 0.7, 'area', { dur: 500, k: kAnim });
        C.sDef.cells.forEach(function (c) { c.classList.remove('landed', 'dim'); });
        [[C.sAtt, fA, 0x51], [C.sDef, fD, 0x77]].forEach(function (x) {
          var S = x[0];
          if (!S.die) return;
          if (rm) { setTimeout(function () { S.die.show(x[1]); }, TT.reroll); return; }
          S.die.roll2({ face: x[1], seed: (seed ^ x[2]) >>> 0, role: 'def', k: k || 1, rm: false, size: size, x0: 0, x1: 0, y0: size * 0.6, extra: BASE_T.rerollExtra,
            onBounce: function (n) { if (!skipped) A().sound('dieClack', { k: n }); } });
        });
      });
      TL.at(T2.D2, function (fast) {
        if (fast) { if (C.sAtt.die) C.sAtt.die.show(fA); if (C.sDef.die) C.sDef.die.show(fD); }
        else { if (C.sAtt.die) C.sAtt.die.snap(); if (C.sDef.die) C.sDef.die.snap(); A().sound('dieSettle'); }
        C.sAtt.show(fA, mA, !fast && !rm, supA);
        lightDefStrip(fA);
        C.sDef.cells.forEach(function (c, j) { c.classList.toggle('landed', j === fD - 1); c.classList.toggle('dim', j !== fD - 1); });
      });
    }
    // ================= compare + V5 read beat: dice grow, each die's strip names its zone, the margin flies winner → loser
    var lostL = attWins ? (ev.dmgDef || 0) : (ev.dmgAtt || 0);
    TL.at(T2.cmp, function (fast) {
      C.setPhase('compare');
      if (ev.m4 && C.m4res) {                                    // V4: «Удар против «Блок» → НОКАУТ» (a lethal wound says so)
        C.m4res.textContent = m4Line(ev);
        C.m4res.dataset.res = m4Key(ev); C.m4res.classList.add('on');
        if (!fast) { var landed = ev.m4.res === 'ko' || ev.m4.res === 'wound'; A().sound(landed ? 'punch' : 'whiff', { army: armyAtt }); if (landed || ev.m4.res === 'blocked') A().sound('clash', { army: armyAtt }); }
      }
      C.sDef.show(fD, mD, !fast && !rm);
      var m = ev.margin != null ? ev.margin : (fA + mA) - (fD + mD);
      // a super that moved the band (Sure Hit: a miss became a wound; no-backfire supers) says so: «−8 → ⚡ Ранение»
      var bandTx = T('band.' + ev.band);
      if (ev.rawBand && ev.rawBand !== ev.band && (ev.super || ev.special)) bandTx = '⚡ ' + bandTx;
      C.margin.textContent = T('fx.margin', { s: m > 0 ? '+' : m < 0 ? '−' : '±', n: Math.abs(m), band: bandTx });
      C.margin.className = 'margin-chip stroke-sm on b-' + ev.band;
      C.margin.dataset.band = ev.band;
      // both dice grow a little; each die's own strip lights the zone it fell in, in plain words
      C.sAtt.el.classList.add('big'); C.sDef.el.classList.add('big');
      var gk = C.geo && C.geo.desk && C.geo.H < 800 ? 1.08 : 1.18;        // short desktops (1280×720): the grown die must not sit on its label
      [C.sAtt, C.sDef].forEach(function (S) { if (S.die && S.die.grow) S.die.grow(gk); });
      if (o && o.kindGrid) {
        for (var fa = 1; fa <= 20; fa++) {
          var kd = LETTER_KIND[o.kindGrid.charAt((fa - 1) * 20 + fD - 1)] || 'none';
          C.sAtt.cells[fa - 1].className = 'k-' + kd + (fa === fA ? ' landed' : ' dim');
        }
      }
      C.sAtt.el.classList.add('lit');
      C.sAtt.cap.textContent = T('v5b.att.' + ev.kind); C.sAtt.cap.className = 'strip-cap dz k-' + ev.kind;
      C.sDef.cap.textContent = T('v5b.def.' + ev.kind); C.sDef.cap.className = 'strip-cap dz k-' + ev.kind;
      C.sAtt.cap.dataset.kind = C.sDef.cap.dataset.kind = ev.kind;
      var winSlot = attWins ? C.sAtt : C.sDef, loseSlot = attWins ? C.sDef : C.sAtt;
      marginFly(C, winSlot, loseSlot, m, lostL, ev, fast, kAnim);
      if (trade === 'even') {                       // V41: equal totals — both slots ringed, "=" in the VS disc
        C.sAtt.el.classList.add('win'); C.sDef.el.classList.add('win'); C.vs.textContent = '='; C.vs.dataset.dir = 'even';
        return;
      }
      winSlot.el.classList.add('win'); loseSlot.el.classList.add('lose');
      winSlot.el.dataset.win = '1'; loseSlot.el.dataset.win = '0';
      var loserLeft = loseSlot.el.classList.contains('s-you');
      C.vs.textContent = loserLeft ? '◀' : '▶';
      C.vs.dataset.dir = attWins ? 'def' : 'att';
    });
    // ================= R: the result word + the sequence
    var heavyish = ev.band === 'heavy' || ev.band === 'crit', RB = (TM() ? TM().NORMAL.result : null) || {};
    // V52:speed — the beats come from the timing table (Normal ms × kAnim): impact, hit-stop, drain, the K.O. flyers in parallel
    var I = (heavyish ? RB.impactHeavy : RB.impact) * kAnim, stop = (ev.band === 'heavy' ? RB.stopHeavy : ev.band === 'crit' ? RB.stopCrit : 0) * kAnim;
    var tgtIsAtt = !!ev.dmgAtt && !ev.dmgDef;
    var hpBefore = tgtIsAtt ? (ev.attHpBefore != null ? ev.attHpBefore : att.hp) : (ev.defHpBefore != null ? ev.defHpBefore : def.hp);
    var dmg = tgtIsAtt ? ev.dmgAtt : ev.dmgDef;
    var lost = Math.max(0, Math.min(dmg || 0, hpBefore - (tgtIsAtt ? (qAtt ? qAtt.hp : 0) : (qDef ? qDef.hp : 0))));
    if (!lost && dmg) lost = Math.min(dmg, hpBefore);
    var per = rm ? 70 : Math.min(RB.perHeart, RB.drainMax / Math.max(1, lost)) * kAnim;
    var R = T2.R;
    var drainAt = R + I + stop + (rm ? 0 : RB.drainLead * kAnim);
    var drainEnd = drainAt + per * lost;
    var koAt = victor ? drainEnd + RB.koAfter * kAnim : null;
    TL.at(R, function (fast) {
      C.setPhase('sequence');
      C.resSeq.dataset.kind = ev.kind; C.resSeq.dataset.band = ev.band; C.resSeq.dataset.group = group;
      resAt = performance.now();
      C.word.textContent = w4 ? T('wh.word.' + m4Key(ev)) : T('fx.word.' + ev.band);   // V4: the wheel result, never a dice band
      C.word.dataset.kind = ev.band;
      C.word.className = 'cine-word stroke on b-' + ev.band;
      fitWord(C.word);
      placeWord(C);
      if (ev.band === 'crit' && !rm) C.rays.classList.add('on');
      C.tray.classList.add('back');
      C.skipHint.classList.add('on');
      var snd = BAND_SND[ev.band] || 'hit';
      A().sound(snd, { army: armyAtt, piece: att, victim: armyDef, soft: ev.band === 'graze', heavy: ev.band === 'heavy' });
      if (ev.band === 'backfire') A().sound('hurt', { army: armyAtt });
      A().haptic(BAND_HAPTIC[ev.band] || 20);
      if (!fast && !rm) choreo(C, ev, I, stop, kAnim);
      // V41 (N7): the winner's glow is a ground halo UNDER the fighter (its shadow turns gold), never over the body
      if (trade === 'even') { C.fAtt.classList.add('victor'); C.fDef.classList.add('victor'); }
      else (attWins ? C.fAtt : C.fDef).classList.add('victor');
      // V41 "размен": a two-sided split with both heroes and a TRADE! line (even dice / the blow bounced back / both hurt)
      if (trade) {
        C.root.classList.add('trade', 'trade-' + trade); C.root.dataset.trade = trade;
        C.trade = h('div.trade-tag.stroke-sm', { 'data-testid': 'trade' }, h('b', T('fx.trade')), h('span', T(trade === 'even' ? 'fx.tradeEven' : 'fx.tradeBack')));
        C.stage.appendChild(C.trade);
        placeWord(C);
        if (!fast && !rm) { var seam = h('div.trade-seam'); C.fx.appendChild(seam); setTimeout(function () { seam.remove(); }, 900 * kAnim); }
      }
    });
    // V5: a landing super repeats its cell at full size on the defender's side; after-effects at R+300
    if (opUsed && ev.super && attWins) TL.at(R + I, function () { vfxLand(C, opUsed, kAnim); }, true);
    if (opUsed && ev.super) TL.at(R + 300 * kAnim, function (fast) { afterFx(C, ev, opUsed, kAnim, fast || rm); });
    // HP drain (right-most segment first), floater, badges
    if (lost) {
      var plT = tgtIsAtt ? C.pAtt : C.pDef, figT = tgtIsAtt ? C.fAtt : C.fDef;
      TL.at(drainAt - 120 * kAnim, function () { floater(C, figT, '−' + lost, ev.band, tgtIsAtt); }, true);
      for (var j = 0; j < lost; j++) (function (jj) {
        TL.at(drainAt + jj * per, function (fast) {
          var n = hpBefore - jj - 1;
          var seg = plT._bar.children[n];
          if (fast || rm || !seg) { plT.setHp(Math.max(0, n)); return; }
          seg.classList.add('flash');
          setTimeout(function () { if (!tapShown) { seg.classList.remove('flash'); seg.classList.add('ghost'); } }, 50 * kAnim);
          setTimeout(function () { if (!tapShown) plT.setHp(Math.max(0, n)); }, 200 * kAnim);      // never after the final frame
          plT._num.innerHTML = Math.max(0, n) + '<small>/' + plT._p.maxHp + '</small>';
          A().sound('heartBreak');
        });
      })(j);
    }
    if (ev.armourCrack) {
      TL.at(R + I + RB.drainLead * kAnim, function (fast) {
        var pl = ev.armourCrack === 'att' ? C.pAtt : C.pDef;
        pl._bar.classList.add('cracked');
        if (!fast) A().sound('armour', { army: ev.armourCrack === 'att' ? armyAtt : armyDef });
      });
    }
    var badgeAt = ev.kind === 'none' ? R + RB.badge * kAnim : drainEnd + RB.koAfter * kAnim;
    if (C.mechV2) TL.at(badgeAt, function (fast) {
      // V2 (docs/V2-mechanics.md §3–§4, QA #2/#3): the plates show what the blow changed — a pip gained / shattered, a rank, grit
      if (qDef) C.pDef.setV2(qDef, !(fast || rm));
      if (qAtt) C.pAtt.setV2(qAtt, !(fast || rm));
      v2Ribbons(C, ev, related, fast || rm);
      if (!fast && ev.v2 && ev.v2.pips && qDef && (qDef.pips || 0) > (def.pips || 0)) A().sound('shield');
    });
    else if (!victor || ev.dmgAtt) TL.at(badgeAt, function (fast) {
      if (ev.kind === 'none' && qDef) { C.pDef._bdgs._earn('shield', qDef.blocks || 0, fast || rm); if (!fast) A().sound('shield'); }
      if (ev.dmgDef && qDef) { C.pDef._bdgs._earn('drop', qDef.wounds || 0, fast || rm); if (!fast) A().sound('wound'); }
      if (ev.dmgAtt && qAtt) { C.pAtt._bdgs._earn('drop', qAtt.wounds || 0, fast || rm); if (!fast) A().sound('wound'); }
      if (ev.kind === 'backfire' && qDef && (qDef.blocks || 0) > (def.blocks || 0)) C.pDef._bdgs._earn('shield', qDef.blocks, true);
    });
    // V3 round 5: coins only from kills — the purse flies from the fallen fighter to its killer; a named veteran's bounty adds
    // the «Bounty hunter!» ribbon on the killer's plate (and its post-battle line, below)
    if (ev.loot && ev.loot.gold > 0) TL.at(drainAt + 120 * kAnim, function (fast) {
      var toAtt = ev.loot.side === att.side, from = toAtt ? C.fDef : C.fAtt, to = toAtt ? C.fAtt : C.fDef;
      if (!fast) flyer('💰 +' + ev.loot.gold, feetOf(from), feetOf(to), 520 * kAnim, 'pts loot');
      var pl = toAtt ? C.pAtt : C.pDef, chips = pl && pl.querySelector('.pl-chips');
      if (chips) chips.appendChild(h('span.pchip.m3-lootc', { 'data-testid': 'loot-chip' }, '💰 +' + ev.loot.gold));
      if (ev.hunt && pl) {
        var row = pl.querySelector('.v2-rib') || pl.appendChild(h('div.v2-rib', { 'data-testid': 'v2-rib' }));
        pl.classList.add('ribbed');
        row.appendChild(h('span.v2r.k-hunt.stroke-sm', { 'data-kind': 'hunt', 'data-testid': 'hunt-rib' }, '🎯 ' + T('m3.hunt.rib')));
      }
      if (!fast) A().sound(ev.hunt ? 'crown' : 'gold');
    });
    // V5 quips after the result: K.O. → the fallen hero's «lose» as it falls, then the victor's «win»; else winner, then loser
    var winWho = victor ? victor : (attWins ? 'att' : 'def'), loseWho = winWho === 'att' ? 'def' : 'att';
    var v2say = C.mechV2 ? v2Quips(C, ev, related) : {};        // V2 §4: «Slayer» for the winner, «Last stand» for the one at 1 ❤
    if (ev.hunt) v2say[ev.hunt.side === att.side ? 'att' : 'def'] = T('m3.hunt.q');   // V3 round 5: the bounty hunter's line
    function postSay(who, kind) { var q = quip(C, who, kind, { post: true, text: v2say[who] || null }); if (q) postQuip = true; return q; }
    // K.O.: dissolve, dust, K.O. line, ⭐ flyer into the victor's ⭐ pill, "+N pts", victor hop + cry
    if (victor) {
      var vicFig = victor === 'att' ? C.fAtt : C.fDef, losFig = victor === 'att' ? C.fDef : C.fAtt;
      var vicPl = victor === 'att' ? C.pAtt : C.pDef, vicP = victor === 'att' ? qAtt : qDef, vicSide = victor === 'att' ? att.side : def.side;
      var d = deathDef || deathAtt, pts = d && d.pts != null ? d.pts : (d && d.wp) || 0;
      TL.at(koAt, function (fast) {
        var koT = T(koWord(victor === 'att' ? def : att, C.s));
        if (koT !== C.word.textContent) { C.sub.textContent = koT; C.sub.classList.add('on'); }   // V4: the word already says K.O. — no echo line
        placeWord(C);
        if (m3w) knockDown(losFig, fast || rm, kAnim, losFig === C.fAtt ? C.youIsAtt : !C.youIsAtt);   // V3/V4: it falls, it stays on stage
        else {
          losFig.classList.add('gone4');
          if (fast || rm) { losFig._body.style.opacity = '0'; }
          else {
            losFig._body.animate([{ opacity: 1, transform: 'scale(1) rotate(0)', filter: 'brightness(1)' }, { opacity: 0, transform: 'scale(.7) rotate(14deg)', filter: 'brightness(2)' }], { duration: RB.koFade * kAnim, easing: 'ease-in', fill: 'forwards' });   // V51:debug — no blur: a 3 px blur over the whole fighter re-rasterised every frame
          }
        }
        if (!fast && !rm) sparkAt(C, losFig, 16, 'dust');
        A().sound('ko', { army: deathDef ? armyDef : armyAtt, victim: deathDef ? armyDef : armyAtt }); A().haptic([30, 30, 60]);
      });
      TL.at(koAt, function () { postSay(loseWho, 'lose'); }, true);
      TL.at(koAt + RB.koStar * kAnim, function () {
        var pill = vicPl._bdgs._pill('star');
        if (pill) { pill.hidden = false; }
        flyer('⭐', feetOf(losFig), feetOf(vicFig), RB.koStarFly * kAnim, 'star small ground');     // V41 (N5): along the ground, never across a face
      }, true);
      TL.at(koAt + RB.koEarn * kAnim, function (fast) {
        if (C.mechV2) { if (vicP) vicPl.setV2(vicP, !(fast || rm)); v2Ribbons(C, ev, related, fast || rm); }   // V2: rank / XP, not a ⭐ count
        else vicPl._bdgs._earn('star', vicP ? (vicP.kos || 0) : 1, fast || rm);
        if (!fast) A().sound('star', { army: victor === 'att' ? armyAtt : armyDef });
      });
      /* V3/V4: the score is the number of enemy pieces taken. Its «+1 taken» flyer is NOT flown here: the score chip is under
         this full-screen stage and the path crossed the result word (V4 debug round 2). ui-m3.js post() flies it after the
         close, from the square the piece fell on to the chip, both in sight. */
      if (m3w) { /* see ui-m3.js killFly */ }
      else if (pts && V && V.scoreTarget) TL.at(koAt + RB.koPts * kAnim, function () {
        flyer(T('score.plus', { n: pts }), feetOf(losFig), centerOf(V.scoreTarget(vicSide)), RB.koPtsFly * kAnim, 'pts');
        A().sound('crown');
      }, true);
      TL.at(koAt + RB.koHop * kAnim, function () {
        if (!rm) vicFig._body.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-18px) scale(1.08)', offset: 0.5 }, { transform: 'translateY(0) scale(1)' }], { duration: 320, easing: 'cubic-bezier(.34,1.56,.64,1)' });
        if (cries()) { var who = victor === 'att' ? att : def; A().sound('cryWin', { voice: cryOf(C.s, who).voice, army: ui().audioArmy(who) }); }
      }, true);
      TL.at(koAt + RB.koWin * kAnim, function () { postSay(winWho, 'win'); }, true);
    } else {
      TL.at(R + (group === 'wound' ? 420 : 300) * kAnim, function () {
        var vf = attWins ? C.fAtt : C.fDef;
        if (!rm) vf._body.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-18px) scale(1.06)', offset: 0.5 }, { transform: 'translateY(0) scale(1)' }], { duration: 320, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      }, true);
      // the loser must speak BEFORE TAP (TAP clears every pending timer): a minor result's TAP is only ~1.3 s after R
      // V52:speed — both lines in the one bottom lane, side by side; they may outlive the TAP (the close takes them)
      TL.at(R + RB.winQuip * kAnim, function () { postSay(winWho, 'win'); }, true);
      TL.at(R + RB.loseQuip * kAnim, function () { postSay(loseWho, 'lose'); }, true);
    }
    // ================= final frame (also what a skip lands on): HP + badges = the post-apply state
    function finalFrame() {
      [[C.pAtt, qAtt, att], [C.pDef, qDef, def]].forEach(function (x) {
        var pl = x[0], q = x[1];
        if (q) { pl.setHp(q.hp, q.maxHp); pl._bdgs._set(q); if (q.cls === 'K' && q.armour === false) pl._bar.classList.add('cracked'); }
        else { pl.setHp(0); }
      });
      if (m3w) { if (deathDef) knockDown(C.fDef, true, 1, !C.youIsAtt); if (deathAtt) knockDown(C.fAtt, true, 1, C.youIsAtt); }   // V3/V4: down, still on stage
      else {
        if (deathDef) { C.fDef.classList.add('gone4'); C.fDef._body.style.opacity = '0'; }
        if (deathAtt) { C.fAtt.classList.add('gone4'); C.fAtt._body.style.opacity = '0'; }
      }
      if (C.sAtt.die && C.sAtt.die.front !== fA) C.sAtt.die.snap();
      if (C.sAtt.die && C.sAtt.die.front !== fA) C.sAtt.die.show(fA);
      if (C.sDef.die && C.sDef.die.front !== fD) { C.sDef.die.el.classList.remove('waiting'); if (rollD) C.sDef.die.snap(); if (C.sDef.die.front !== fD) C.sDef.die.show(fD); }
    }
    var run = TL.run(T2.tap).then(function () {
      finalFrame();
      document.removeEventListener('keydown', onKey, true);
      if (!postQuip) postSay(winWho, 'win');                  // skipped to TAP: the winner still gets the last word
      return tapPhase(C, T2, group);
    }).then(function () {
      C.root.removeEventListener('pointerdown', onDown);
      quipClear(C); hideBanner(C);
      clearTimeout(C._qT1); clearTimeout(C._qT2); (C._qWait || []).forEach(clearTimeout);
      if (C.root.parentNode) C.root.parentNode.removeChild(C.root);
      if (LAST) LAST.goneAt = performance.now();
      if (CUR === C0) CUR = null;
      var zone = ev.kind === 'wound' || ev.kind === 'ko' ? 'hit' : ev.kind === 'none' ? 'miss' : 'clash';
      var res = { zone: zone, kind: ev.kind, lethal: !!victor, deathDef: deathDef, deathAtt: deathAtt, star: starEv };
      return afterFrame().then(function () { return res; });
    });
    return run;

    function tapPhase(C, TT, group) {
      tapShown = true;
      return new Promise(function (resolve) {
        C.setPhase('tap');
        C.skipHint.classList.remove('on');
        var b = C.tap, armed = false, closed = false, autoT = 0;
        b.classList.add('on');
        if (rm) b.classList.add('static');
        /* V52:speed (round 3) — the cover stays on through the TAP read and lifts with the close. Tried: lifting it one frame
           after the TAP shows, in a task of its own (the close's 90–140 ms task got shorter), but that is one more dropped
           frame in every battle: battle-probe p95 median 16.8 → 33.3 ms (2 runs of 3 failed), frame p95 of moves / AI turns
           worse too. Measured at CPU ×4, 390×844, iframe. */
        LAST.tapAt = performance.now();
        var shownAt = LAST.tapAt;
        A().sound('tapReady');
        var TSx = TS() || {}, ARM = TSx.tapArm != null ? TSx.tapArm : 250;
        var armT = setTimeout(function () { armed = true; b.dataset.armed = '1'; }, ARM);
        var pulseT = setTimeout(function () { b.classList.add('pulse'); }, 600);
        var auto = (A().settings && A().settings.battleAuto) || 0;
        if (TT.m3) auto = 2;                                  // V3 panel round: the window always closes by itself (2.8 s × k)
        // V52:speed — Auto (the default since V52) closes the result by itself after tapAuto[setting] ms (quick 0.45 s · slow
        // 1.4 s at Normal); TAP stays as «close now». Hot-seat keeps the tap (the screen is shared).
        var autoMs = auto && TSx.tapAuto ? (TSx.tapAuto[auto] != null ? TSx.tapAuto[auto] : auto * 1000) : auto * 1000;
        if (TT.m3) autoMs = Math.max(300, Math.round(M3_AUTO * (TT.k || 1)));
        if (m3w && !TT.m3 && auto) autoMs = Math.max(autoMs || 0, M3_TAP_READ);   // V3/V4: an auto close never comes in under 2 s (Fast too)
        /* V52:speed (round 2) — readability: the first exchange (pre / preDef lines, still up) gets quips.readMin ms on screen
           before the screen closes BY ITSELF (a short Fast battle closed them after 1.0–1.3 s). A tap still closes at once. */
        if (auto && autoMs > 0 && !TT.m3) {
          var rdMin = ((TSx.quips || {}).readMin) || 0, preLast = 0;
          (C.quips || []).forEach(function (q) { if (q._phase === 'pre' && !q._gone && q._at > preLast) preLast = q._at; });
          if (rdMin && preLast) autoMs = Math.max(autoMs, Math.round(rdMin - (shownAt - preLast)));
        }
        if (auto && !C.hotseat) {
          var ringEl2 = h('span.tap-ring', { 'data-testid': 'tap-ring' });
          ringEl2.style.animationDuration = (autoMs / 1000) + 's';
          b.appendChild(ringEl2);
          autoT = setTimeout(function () { close(true); }, autoMs);
        }
        function key(e) {
          if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown' && !e.repeat) close(false); }
        }
        /* V51:fix — a press that STARTED on the shown TAP button is deliberate, however soon: only a carry-over (the skip tap's
           own click, whose pointerdown came before the button existed) is held off by the 350 ms guard. A tap at 0.25-0.35 s
           was dropped and the battle sat on TAP until a second tap (probe: PHASE HANG 25 s). */
        var pressedOn = false;
        b.addEventListener('pointerdown', function () { pressedOn = true; });
        function click(e) { e.stopPropagation(); e.preventDefault(); if (pressedOn) armed = true; close(false); }
        function close(force) {
          /* V51:debug — armed by elapsed time, not by the timer alone: on a loaded phone the timer fires late and a deliberate
             tap was dropped ("TAP doesn't respond"). A carry-over tap in the first tapArm ms is still ignored. */
          if (!armed && performance.now() - shownAt >= ARM) armed = true;
          if (closed || (!armed && !force)) return false;
          if (m3w && !force && resAt && performance.now() - resAt < M3_MIN_READ) return false;   // the result reads ≥ 1.5 s
          closed = true;
          C.tapClose = null;
          TL.kill();                                         // V52:speed — beats still pending (K.O. flyers, last quips) stop here
          clearTimeout(armT); clearTimeout(pulseT); clearTimeout(autoT);
          document.removeEventListener('keydown', key, true);
          b.removeEventListener('click', click);
          TEST.cont = null;
          LAST.closeAt = performance.now();
          A().sound('tap');
          C.setPhase('out');
          C.root.classList.add('out');
          wait(TT.fade).then(resolve);
          return true;
        }
        C.tapClose = function (force, stage, fresh) { if (stage && fresh) armed = true; if (stage && !armed && performance.now() - shownAt < ARM) return false; return close(force); };
        document.addEventListener('keydown', key, true);
        b.addEventListener('click', click);
        TEST.cont = function () { close(true); };
      });
    }
  }
  /** the result choreography (§4 of the UX doc, ms from R): lunges, impact, hit-stop, sparks, shake, punch-in */
  function choreo(C, ev, I, stop, k) {
    var a = C.fAtt, d = C.fDef, b = ev.band;
    var LUNGE = { backfire: 40, miss: 48, graze: 48, hit: 56, heavy: 70, crit: 76 }, FLINCH = { graze: 18, hit: 26, heavy: 36, crit: 40 };
    var SHAKE = { backfire: 5, graze: 4, hit: 6, heavy: 9, crit: 11 }, SPARKS = { backfire: 6, graze: 6, hit: 10, heavy: 14, crit: 18 };
    var dir = dirTo(a, d);
    if (b === 'heavy' || b === 'crit') {
      a._body.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + (-dir.x * 12) + 'px,0)', offset: 0.3 }, { transform: 'translate(' + (dir.x * LUNGE[b]) + 'px,' + (dir.y * LUNGE[b]) + 'px)', offset: 0.62 }, { transform: 'translate(0,0)' }],
        { duration: 490 * k, easing: 'cubic-bezier(.22,1,.36,1)' });
    } else if (b === 'backfire') {
      a._body.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(' + (dir.x * 40) + 'px,0)', offset: 0.25 }, { transform: 'translate(' + (-dir.x * 36) + 'px,0) rotate(' + (dir.x > 0 ? -10 : 10) + 'deg)', offset: 0.55 }, { transform: 'translate(0,0) rotate(0)' }],
        { duration: 640 * k, easing: 'ease-out' });
    } else lunge(a, d, LUNGE[b] || 48, 340, k);
    setTimeout(function () {
      if (FLINCH[b]) {
        flinch(d, a, FLINCH[b], k);
        if (b === 'heavy' || b === 'crit') d._bob.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(10px)', offset: 0.3 }, { transform: 'translateY(0)' }], { duration: 700 * k });
        sparkAt(C, d, SPARKS[b], b === 'crit' ? 'gold' : 'team-' + C.tmAtt);
      }
      if (b === 'backfire') {
        a._img.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(4) saturate(0)' }, { filter: 'brightness(1)' }], { duration: 160 });
        sparkAt(C, a, SPARKS[b], 'clang');
        d._body.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-18px)', offset: 0.5 }, { transform: 'translateY(0)' }], { duration: 320, delay: 600 * k });
      }
      if (b === 'miss') {
        var side = dir.x > 0 ? 1 : -1;
        d._body.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + (34 * side) + 'px,-8px)', offset: 0.4 }, { transform: 'translate(0,0)' }], { duration: 380 * k, easing: 'ease-out' });
        [0.35, 0.15].forEach(function (op, i) {
          var g = d._img.cloneNode(); g.className = 'f-img f-after'; g.style.opacity = op; d._bob.appendChild(g);
          g.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + (34 * side * (1 - i * 0.3)) + 'px,-8px)', offset: 0.4 }, { transform: 'translate(0,0)', opacity: 0 }], { duration: 380 * k, delay: 30 * (i + 1) });
          setTimeout(function () { g.remove(); }, 460 * k + 80);
        });
        A().sound('whoosh');
      }
      if (SHAKE[b]) shake(C.world, SHAKE[b], 260 * k);
      if (b === 'heavy' || b === 'crit') {
        C.root.classList.add('freeze');
        setTimeout(function () { C.root.classList.remove('freeze'); }, stop);
        var fl = h('div.impact-flash'); C.fx.appendChild(fl); setTimeout(function () { fl.remove(); }, 120 * k);
      }
      if (b === 'crit' && C.world.animate) C.world.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 520 * k, easing: 'ease-out' });
    }, I);
  }
  function floater(C, fig, txt, band, toAtt) {
    if (reduced()) return;
    // V41 (owner N5): the wound shows at the HP bar it drains (never over the fighter's body)
    var pl = toAtt ? C.pAtt : C.pDef, bar = pl && pl._bar ? pl._bar : fig._img;
    var r = bar.getBoundingClientRect(), rr = C.root.getBoundingClientRect();
    var f = h('div.dmg-float.at-bar.stroke.b-' + band, { 'data-testid': 'dmg-float', 'data-n': txt.replace(/\D/g, ''), 'data-target': toAtt ? 'att' : 'def' }, txt);
    f.style.left = (r.left - rr.left + r.width / 2) + 'px';
    f.style.top = (r.bottom - rr.top + 26) + 'px';
    C.fx.appendChild(f);
    var an = f.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: 0.15 }, { transform: 'translate(-50%,-80%) scale(1)', opacity: 1, offset: 0.75 }, { transform: 'translate(-50%,-110%) scale(1)', opacity: 0 }], { duration: 900 * (kOf() || 1), easing: 'ease-out' });
    an.onfinish = function () { f.remove(); };
  }

  // ================================================================== V5:battle (owner V5; docs/V5-supers.md §3)
  /* (1) quips: BC.lines — attacker «pre» → defender «preDef» before the throw, winner «win» → loser «lose» after it. A bubble
         lives in a lane ABOVE the heads (desktop: over the plates; phone: between the plates and the heads, the fighters
         shrink a little to make room) or BELOW the feet (phone, after the result: between the tray and TAP). Never on a
         fighter's box; never blocks TAP; a tap on a bubble dismisses it.
     (2) the read beat: after both dice land they grow, each die's own strip lights the zone it fell in with a plain word,
         and the margin flies from the winner's die to the loser's with the ❤ it costs.
     (3) supers: an elixir strip on each plate, the hero's super next to the STOP dial (same mechanism as STOP: arm, then
         STOP commits), exact odds per option (engine supersFor), the AI's choice as a banner, a VFX per vfx id. */
  var VFX_KIND = { fx_charge: 'proj', fx_pierce: 'proj', fx_volley: 'proj', fx_wind: 'proj', fx_drum: 'area', fx_stomp: 'area', fx_shieldwall: 'area', fx_incense: 'area',
    fx_cleave: 'slash', fx_dragon: 'slash', fx_thunder: 'slash', fx_hunt: 'slash', fx_bullseye: 'area', fx_fate: 'area', fx_smoke: 'area' };
  var VFX_IDS = Object.keys(VFX_KIND);
  /** sprite hook: ids listed in BC.VFX_SPRITES (assets/vfx/sprites.js, written by whoever cuts the Higgsfield sheet) are
      drawn from assets/vfx/<id>.webp; every other id uses the procedural SVG stand-in. (A probe <img> would log a console
      error for each missing file on file://, so existence is declared, not guessed.) */
  function vfxSprite(id) { var L = (BC && BC.VFX_SPRITES) || (typeof window !== 'undefined' && window.BC && window.BC.VFX_SPRITES) || []; return L.indexOf ? L.indexOf(id) >= 0 : false; }
  (function loadSprites() {
    if (typeof document === 'undefined' || !document.head) return;
    try { var sc = document.createElement('script'); sc.src = 'assets/vfx/sprites.js'; sc.async = true; document.head.appendChild(sc); } catch (e) { /* optional */ }
  })();
  var VFX_ART = {   // [gradient stops, glyph svg body (viewBox 0 0 100 100)]
    fx_charge: [['#FFF6C8', '#FFC93C', '#FF7A1A'], '<path d="M8 62 L70 40 L92 50 L70 60 Z" fill="#FFF6C8"/><path d="M4 70h40M10 52h34M14 80h26" stroke="#FFE08A" stroke-width="5" stroke-linecap="round"/><circle cx="86" cy="50" r="9" fill="#fff"/>'],
    fx_pierce: [['#FFFFFF', '#BFE3FF', '#6C8CFF'], '<path d="M30 20 L58 34 L52 50 L74 62 L46 80 L52 60 L30 50 Z" fill="#E8F2FF" opacity=".9"/><path d="M14 50 L86 50" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M86 50 l-14 -10 v20 z" fill="#fff"/><path d="M60 22l6-8M66 80l8 6M74 30l10-4" stroke="#BFE3FF" stroke-width="4" stroke-linecap="round"/>'],
    fx_cleave: [['#FFD0C0', '#FF3D5A', '#8A0F2A'], '<path d="M16 78 Q50 6 88 26 Q56 22 22 82 Z" fill="#FF5A6E"/><path d="M26 88 Q60 26 94 42 Q66 38 32 92 Z" fill="#FFB3A0" opacity=".85"/><circle cx="78" cy="70" r="4" fill="#FFC93C"/><circle cx="20" cy="30" r="3" fill="#FFC93C"/>'],
    fx_thunder: [['#FFFFFF', '#FFE45C', '#FF9F1C'], '<path d="M56 4 L28 52 L48 52 L36 96 L76 40 L54 40 L68 4 Z" fill="#FFF6B0" stroke="#FFC93C" stroke-width="3" stroke-linejoin="round"/><circle cx="44" cy="90" r="10" fill="#fff" opacity=".8"/>'],
    fx_bullseye: [['#FFF6C8', '#FFC93C', '#E09A12'], '<circle cx="50" cy="50" r="40" fill="none" stroke="#FFE08A" stroke-width="7"/><circle cx="50" cy="50" r="26" fill="none" stroke="#FFC93C" stroke-width="7"/><circle cx="50" cy="50" r="11" fill="#fff"/><path d="M94 12 L54 46" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M94 12l-12 2 10 10z" fill="#FFE08A"/>'],
    fx_fate: [['#E8FFF2', '#3DD68C', '#C79A1F'], '<path d="M30 14h40l-16 30v12l16 30H30l16-30V44z" fill="none" stroke="#FFE08A" stroke-width="6" stroke-linejoin="round"/><path d="M38 80h24l-12-18z" fill="#3DD68C"/><circle cx="20" cy="40" r="3" fill="#fff"/><circle cx="82" cy="60" r="3" fill="#fff"/>'],
    fx_hunt: [['#FFD0D0', '#E0213E', '#5A0718'], '<path d="M22 20 L44 84M42 14 L62 84M62 12 L80 80" stroke="#FF4A5E" stroke-width="8" stroke-linecap="round"/><path d="M70 10 a22 22 0 1 0 18 30 a16 16 0 1 1 -18 -30z" fill="#FF8A8A" opacity=".8"/>'],
    fx_incense: [['#F2FFE0', '#9BE36B', '#E79BC3'], '<path d="M50 92 C20 70 80 60 50 40 C26 24 70 14 52 4" fill="none" stroke="#C8F59A" stroke-width="8" stroke-linecap="round"/><path d="M34 70 q-10 -8 0 -16 q10 8 0 16z M66 54 q-10 -8 0 -16 q10 8 0 16z" fill="#FFB3D9"/>'],
    fx_shieldwall: [['#E6F6FF', '#6CC6FF', '#2A6FDB'], '<path d="M10 80 A40 40 0 0 1 90 80 Z" fill="#9AD8FF" opacity=".55" stroke="#E6F6FF" stroke-width="4"/><path d="M30 80 l6 -12 h14 l6 12 M50 68 l6 -12 h14 l6 12 M18 66 l6 -12 h14" fill="none" stroke="#E6F6FF" stroke-width="2.5" opacity=".9"/>'],
    fx_volley: [['#FFF1D6', '#D9A35B', '#7A4A1C'], '<path d="M14 18 L46 76M30 10 L58 74M48 8 L70 72M66 10 L82 72M84 14 L90 70" stroke="#8A5A2B" stroke-width="5" stroke-linecap="round"/><path d="M46 76l-8-4 4 10zM58 74l-8-2 6 9zM70 72l-7-3 4 9z" fill="#E8E2D6"/><ellipse cx="62" cy="86" rx="30" ry="6" fill="#E8D2A8" opacity=".7"/>'],
    fx_drum: [['#FFE6C8', '#FF9F1C', '#8A4A12'], '<circle cx="50" cy="56" r="40" fill="none" stroke="#FFC27A" stroke-width="6"/><circle cx="50" cy="56" r="26" fill="none" stroke="#FF9F1C" stroke-width="6"/><circle cx="50" cy="56" r="12" fill="#FFE6C8"/><path d="M50 4 l4 9 10 1 -8 6 3 10 -9 -6 -9 6 3 -10 -8 -6 10 -1z" fill="#FFF3B0"/>'],
    fx_stomp: [['#FFF1D6', '#C8A26A', '#6A4A28'], '<ellipse cx="50" cy="74" rx="44" ry="14" fill="#8A6A40"/><path d="M14 74 L30 66 L40 76 L56 64 L66 76 L86 68" fill="none" stroke="#3A2A18" stroke-width="4"/><circle cx="30" cy="40" r="16" fill="#E8D2A8"/><circle cx="54" cy="30" r="20" fill="#F2E2C2"/><circle cx="74" cy="44" r="14" fill="#E8D2A8"/>'],
    fx_smoke: [['#F0E8FF', '#9A86C8', '#3A2A5A'], '<circle cx="36" cy="56" r="24" fill="#B9A8E0"/><circle cx="62" cy="46" r="26" fill="#CFC2F0"/><circle cx="56" cy="70" r="20" fill="#A898D0"/><path d="M84 18 l4 8 8 2 -6 6 2 8 -8 -4 -8 4 2 -8 -6 -6 8 -2z" fill="#E6E6F2"/>'],
    fx_dragon: [['#E0FFF2', '#2FD27A', '#0B5E3A'], '<path d="M12 70 Q50 -6 90 40 Q60 22 30 80 Z" fill="#7CF0B8" opacity=".75"/><path d="M20 60 C34 40 54 64 70 44 C80 32 92 40 86 52" fill="none" stroke="#E0FFF2" stroke-width="6" stroke-linecap="round"/><circle cx="86" cy="50" r="5" fill="#FFC93C"/>'],
    fx_wind: [['#FFF1D6', '#FF8A2A', '#B5381A'], '<path d="M8 40 Q50 20 70 40 Q86 56 66 64 Q52 68 54 54" fill="none" stroke="#FFF1D6" stroke-width="6" stroke-linecap="round"/><path d="M14 62 Q50 50 80 70" fill="none" stroke="#FFC27A" stroke-width="5" stroke-linecap="round"/><circle cx="84" cy="30" r="5" fill="#FFC93C"/><circle cx="30" cy="80" r="4" fill="#FF6A3D"/><path d="M60 14 q8 6 0 14 q-4 -8 0 -14z" fill="#fff"/>']
  };
  /** the art of one VFX cell: the cut sprite when declared, else a gradient blob + glyph (same id, so nothing waits) */
  function vfxArt(id, small) {
    id = VFX_ART[id] ? id : 'fx_charge';
    var wrap = h('span.vfx-art', { 'data-vfx': id });
    if (vfxSprite(id)) { wrap.appendChild(h('img', { src: 'assets/vfx/' + id + '.webp', alt: '' })); wrap.dataset.sprite = '1'; return wrap; }
    var a = VFX_ART[id], gid = 'vg-' + id + (small ? '-s' : '') + '-' + (++vfxArt.n);
    wrap.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="' + gid + '"><stop offset="0" stop-color="' + a[0][0] + '" stop-opacity=".95"/><stop offset=".55" stop-color="' + a[0][1] + '" stop-opacity=".55"/><stop offset="1" stop-color="' + a[0][2] + '" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="50" cy="50" r="50" fill="url(#' + gid + ')"/>' + a[1] + '</svg>';
    return wrap;
  }
  vfxArt.n = 0;

  /* ---------------------------------------------------------------- geometry (stage px, transforms ignored) */
  function rel(el, st) { if (!el) return null; var r = el.getBoundingClientRect(), s0 = st.getBoundingClientRect(); return [r.left - s0.left, r.top - s0.top, r.right - s0.left, r.bottom - s0.top]; }
  function hit(a, b, pad) { pad = pad || 0; return !!(a && b && a[0] < b[2] - pad && a[2] > b[0] + pad && a[1] < b[3] - pad && a[3] > b[1] + pad); }
  function area(a) { return a ? Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]) : 0; }
  function inter(a, b) { if (!a || !b) return 0; var w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), hh = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > 0 && hh > 0 ? w * hh : 0; }
  /** measure the final layout once (every intro class on, transitions off), and on phones shrink the fighters just enough
      to open a bubble lane between the plates and the heads (≤ 20 % of their height) */
  function measure(C) {
    var root = C.root, had = {};
    ['show-f', 'show-p', 'show-s', 'show-h'].forEach(function (c) { had[c] = root.classList.contains(c); root.classList.add(c); });
    root.classList.add('v5-measure');
    var tapOn = C.tap.classList.contains('on'); C.tap.classList.add('on');
    var st = C.stage, W = st.clientWidth, H = st.clientHeight;
    var g = { W: W, H: H, desk: isDesk() };
    g.fig = { att: rel(C.fAtt, st), def: rel(C.fDef, st) };
    g.pl = [rel(C.pAtt, st), rel(C.pDef, st)];
    g.tray = rel(C.tray, st); g.hz = rel(C.hz, st); g.tap = rel(C.tap, st); g.x = C.x && C.x.parentNode ? rel(C.x, st) : null;
    if (C.sAtt && C.sAtt.box && C.sDef && C.sDef.box) g.box = { att: rel(C.sAtt.box, C.tray), def: rel(C.sDef.box, C.tray) };   // V52:speed — for marginFly
    g.font = g.desk ? 20 : (H <= 700 ? 12.5 : 14);
    g.need = Math.round(g.font * 1.18 * 2 + (g.desk ? 22 : 14));
    var figTop = Math.min(g.fig.att[1], g.fig.def[1]), plTop = Math.min(g.pl[0][1], g.pl[1][1]), plBot = Math.max(g.pl[0][3], g.pl[1][3]);
    g.laneA = [6, Math.min(figTop, plTop) - 6];
    if (g.laneA[1] - g.laneA[0] < g.need) {           // no room over the plates (short phones): the banner's lane is under them
      g.laneA = null;
      g.laneB = [Math.max(plBot + 4, 4), figTop - 6];
    }
    g.laneC = g.tray && g.tap ? [g.tray[3] + 8, g.tap[1] - 8] : null;
    /* V52:speed (owner: «диалоги в поп-ап окне боя — всегда снизу в одном месте»): ONE quip lane at the foot of the arena, just
       over the dice tray, the attacker's bubble on its fighter's half and the defender's on the other (3 lines at most). The
       fighters stand a little higher and a little smaller to open it (their heads stay where they were; ≤ 22 % of their
       height); every line — the first exchange, the winner's, the loser's — appears there, so the eye never hunts for it. */
    g.qFont = g.desk ? 16 : (H <= 700 ? 11.5 : 12.5);
    g.qNeed = Math.round(g.qFont * 1.2 * 3 + (g.desk ? 20 : 13));
    if (g.tray && C.mechM3) {
      /* V3 round 7 (owner: «не закрывайте бойцов — низ бойцов скрыт»): the fighters stand ON the dice tray (css m3.css), full
         height, nothing in front of them; the one quip lane moves onto the tray's top (over the idle dice — the lines are cleared
         when the throw starts) */
      /* owner (wheel round): the bubbles covered the dice — the lane is now ABOVE the heads (under the plates, over the art's
         head-room), the tail pointing down at the speaker; never on the tray */
      var plB = Math.max(g.pl[0][3], g.pl[1][3]), hFig = Math.min(g.fig.att[3] - g.fig.att[1], g.fig.def[3] - g.fig.def[1]);
      /* V4 debug round 2 (owner: «both fighters visible from open to close»): on short phones the lane under the plates fell
         across both faces (360×640: half of each head hidden for 2–3 s). On phones a bubble hangs from the top of the lane
         (a two-line line, the usual one, ends one line higher), and when even that digs past the art's head-room (Q_HEADROOM of
         the box) and the free band between the feet and the wheels allows it (V4: no dice tray under the fighters), both
         fighters step down by just that much (their size and the VS between them are kept). */
      var Q_HEADROOM = 0.06, Q_FREE = 56;
      g.qTop = !g.desk; g.qTopY = plB + 4;
      var qNeed2 = Math.round(g.qFont * 1.2 * 2 + 13), qBot = plB + 4 + (g.qTop ? qNeed2 : g.qNeed);
      var dig = Math.ceil(qBot - (figTop + hFig * Q_HEADROOM));
      var trayShown = getComputedStyle(C.tray).visibility !== 'hidden';
      if (dig > 0 && !trayShown && g.hz) {
        var feet0 = Math.max(g.fig.att[3], g.fig.def[3]);
        var room0 = Math.floor(g.hz[1] - Q_FREE - feet0);          // the hint / the V4 line sit in this band over the wheels
        var down = Math.min(dig, Math.max(0, room0));
        if (down > 0) {
          [C.fAtt, C.fDef].forEach(function (f) {
            var top0 = parseFloat(getComputedStyle(f).top) || 0;
            f.style.top = Math.round(top0 + down) + 'px';
          });
          g.fig = { att: rel(C.fAtt, st), def: rel(C.fDef, st) };
          figTop = Math.min(g.fig.att[1], g.fig.def[1]);
          g.stepped = down;
        }
      }
      var qB = Math.min(Math.max(plB + 4 + g.qNeed, figTop + Math.round(hFig * Q_HEADROOM)), g.tray[1] - 8);
      g.laneQ = [qB - g.qNeed, qB]; g.qAbove = true;
    } else if (g.tray) {
      var feet = Math.max(g.fig.att[3], g.fig.def[3]), room = g.tray[1] - 8 - feet, lift = Math.max(0, g.qNeed + 4 - room);
      var hF = Math.min(g.fig.att[3] - g.fig.att[1], g.fig.def[3] - g.fig.def[1]);
      lift = Math.min(Math.ceil(lift), Math.round(hF * 0.22));
      if (lift > 0) {
        [C.fAtt, C.fDef].forEach(function (f) {
          var cs = getComputedStyle(f), top0 = parseFloat(cs.top) || 0, h0 = f.getBoundingClientRect().height;
          f.style.top = Math.round(top0 - lift) + 'px'; f.style.height = Math.round(h0 - lift) + 'px';
        });
        g.fig = { att: rel(C.fAtt, st), def: rel(C.fDef, st) };
        g.lifted = lift;
      }
      g.laneQ = [g.tray[1] - 6 - g.qNeed, g.tray[1] - 6];
    }
    var swd = C.root.querySelector('.cine-swords');                       // ⚔ between the fighters, at chest height
    if (swd) swd.style.top = Math.round(figTop + (Math.max(g.fig.att[3], g.fig.def[3]) - figTop) * 0.5) + 'px';
    if (C.fitNames && !C._fitDone) { C._fitDone = true; try { C.fitNames(); } catch (e) { /* layout-less test DOM */ } }   // V52:speed
    if (!tapOn) C.tap.classList.remove('on');
    ['show-f', 'show-p', 'show-s', 'show-h'].forEach(function (c) { if (!had[c]) root.classList.remove(c); });
    root.classList.remove('v5-measure');
    C.geo = g;
    return g;
  }
  /** V5 fixer: the result word (and the K.O. line / TRADE tag under it) sits UNDER both faces — on the chests, above the
      dice tray — instead of at a fixed % that stamped it across the heads on phones and at 1280×720 */
  function placeWord(C) { later(function () { placeWord0(C); }); }
  function placeWord0(C) {
    var g = C.geo; if (!g || !g.fig || !C.word) return;
    // the art has head-room: on the small phone fighters the chin sits near 60 % of the box (faceBox's 45 % is the VFX no-draw zone)
    var fr = g.desk ? 0.45 : 0.6, faceBot = Math.max(g.fig.att[1] + (g.fig.att[3] - g.fig.att[1]) * fr, g.fig.def[1] + (g.fig.def[3] - g.fig.def[1]) * fr);
    var wh = C.word.offsetHeight || 48, sh = C.sub && C.sub.textContent ? C.sub.offsetHeight : 0;
    var th = C.trade && C.trade.parentNode ? C.trade.offsetHeight : 0;
    var below = (th ? th + 6 : 0) + (sh ? sh + 4 : 0);
    var floor = (g.laneQ && !g.qAbove ? g.laneQ[0] : (g.tray ? g.tray[1] : g.H)) - 4;     // V52:speed — over the quip lane
    if (C.wheelD && g.hz) floor = Math.min(floor, g.hz[1] - 4 - (C.m4res && C.m4res.offsetHeight ? C.m4res.offsetHeight + 4 : 26));   // V4: over the wheels and their line
    var room = floor - faceBot - 2 - below;
    if (room > 0 && wh > room && C.word.offsetHeight) {   // not enough room under the faces: a smaller word, not one across them
      var fs = parseFloat(getComputedStyle(C.word).fontSize) || 40;
      C.word.style.fontSize = Math.max(Math.round(fs * 0.62), Math.floor(fs * room / wh)) + 'px';
      wh = C.word.offsetHeight || wh;
    }
    var y = faceBot + wh / 2 + 2;
    if (g.qAbove && g.laneQ) y = Math.max(y, g.laneQ[1] + wh / 2 + 6);   // V3/V4: never under the quip bubbles (1280×720)
    if (y + wh / 2 + below > floor) y = Math.max(wh / 2 + 4, floor - below - wh / 2);
    C.word.style.top = Math.round(y) + 'px';
    if (C.rays) C.rays.style.top = Math.round(y) + 'px';
    var yy = y + wh / 2 + 4;
    if (th) { C.trade.style.top = Math.round(yy) + 'px'; yy += th + 4; }
    if (C.sub) C.sub.style.top = Math.round(yy + sh / 2) + 'px';
  }
  /** the face box of a fighter (no-draw zone for VFX): the upper 45 % of its box, inner 70 % of its width */
  function faceBox(b) { var w = b[2] - b[0], hh = b[3] - b[1]; return [b[0] + w * 0.15, b[1], b[2] - w * 0.15, b[1] + hh * 0.45]; }

  /* ---------------------------------------------------------------- (1) quips */
  function armySlot(p) {
    var rid = p && p.rid ? String(p.rid) : '', i = rid.indexOf('.');
    if (i > 0) return { army: rid.slice(0, i), slot: rid.slice(i + 1) };
    return { army: (p && p.army) || '', slot: (p && p.cls) || 'P' };
  }
  function quipLine(C, p, kind) {
    var L = BC.lines; if (!L || !L.pick || !p) return '';
    var as = armySlot(p), cfg = C.s && C.s.cfg, seed = ((cfg && cfg.seed) || 0) + ':' + ((C.s && C.s.ply) || 0) + ':' + p.id + ':' + kind;
    try { return L.pick(as.army, as.slot, kind, seed, ui().lang()) || ''; } catch (e) { return ''; }
  }
  function quipsOn() { var k = kOf(); return k > 0.15; }
  /** show one bubble in the bottom lane (V52:speed). who 'att'|'def'; kind pre|preDef|win|lose; o = {post, dur (ms, 0 = until
      replaced / closed)} → the element, {deferred:true} (it waits for the first exchange's minimum time) or null.
      Each fighter owns its half of the lane: a new line replaces the one already in that half — except a first-exchange line
      younger than quips.preMin, which the new line waits for. */
  function quip(C, who, kind, o) {
    o = o || {};
    if (!C || !C.geo || !quipsOn() || (C.root && !C.root.parentNode)) return null;
    var g = C.geo, L = g.laneQ;
    if (!L) return null;
    var p = who === 'att' ? C.att : C.def, text = o.text || quipLine(C, p, kind);
    if (!text) return null;
    var fig = g.fig[who], team = who === 'att' ? C.tmAtt : C.tmDef, cx = (fig[0] + fig[2]) / 2, left = cx < g.W / 2, slot = left ? 'L' : 'R';
    var QT = (TS() || {}).quips || { preMin: 1800 }, now = performance.now();
    var cur = (C.quips || []).filter(function (q) { return !q._gone && q._slot === slot; })[0];
    if (cur && cur._phase === 'pre' && o.post && !o.waited) {
      var age = now - (cur._at || now);
      if (age < QT.preMin) {
        var tid = setTimeout(function () { quip(C, who, kind, Object.assign({}, o, { waited: true })); }, QT.preMin - age);
        (C._qWait = C._qWait || []).push(tid);
        return { deferred: true };
      }
    }
    if (cur) quipHide(cur);
    var el = h('div.quip.lane-q', { 'data-testid': 'quip', 'data-kind': kind, 'data-who': who, 'data-team': team, 'data-lane': 'Q', role: 'status' });
    el.appendChild(h('b.q-name', (who === 'att' ? C.chAtt : C.chDef).name));
    el.appendChild(h('span.q-txt', text));
    el.style.fontSize = g.qFont + 'px';
    var half = g.W / 2, maxW = Math.max(120, Math.min(g.desk ? 400 : half - 14, half - 14));
    el.style.maxWidth = maxW + 'px';
    el.style.visibility = 'hidden';
    C.stage.appendChild(el);
    later(function () {                                        // V52:speed (round 2) — a skip places it at the next frame
      if (el._gone || !el.parentNode) return;
      var w = Math.min(el.offsetWidth, maxW), hh = el.offsetHeight;
      var x = left ? Math.max(8, Math.min(half - 6 - w, cx - w / 2)) : Math.max(half + 6, Math.min(g.W - 8 - w, cx - w / 2));
      var y = g.qAbove ? L[1] - hh : L[0];
      if (g.qAbove && g.qTop) {                                // phones: the top or the foot of the lane, whichever hides less of the faces
        var yT = Math.min(L[1] - hh, Math.max(L[0], g.qTopY)), fa = faceBox(g.fig.att), fd = faceBox(g.fig.def);
        var cost = function (yy) { var b = [x, yy, x + w, yy + hh]; return inter(b, fa) + inter(b, fd); };
        if (cost(yT) <= cost(y)) y = yT;
      }
      el._box = [x, y, x + w, y + hh];
      el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
      el.style.setProperty('--tail', Math.round(Math.max(14, Math.min(w - 14, cx - x))) + 'px');
      el.classList.add(g.qAbove ? 'tail-down' : 'tail-up');
      el.style.visibility = '';
      if (!reduced() && el.animate) el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.7 }, { opacity: 1, transform: 'scale(1)' }], { duration: 200, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    });
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); quipHide(el); });
    el._phase = o.post ? 'post' : 'pre'; el._slot = slot; el._at = now;
    (C.quips = C.quips || []).push(el);
    if (o.dur) el._t = setTimeout(function () { quipHide(el); }, o.dur);
    return el;
  }
  function quipHide(el) {
    if (!el || el._gone) return; el._gone = true; clearTimeout(el._t);
    /* V51:fix (round 2): the fade-out is a WAAPI animation, same 180 ms / ease / opacity 0 / scale .85 as the .out transition. A
       CSS transition on an element that has already run a WAAPI animation (the pop-in above) is refused by the compositor
       («incompatible animations») and ran on the main thread, repainting the screen every frame; at the battle exit, with the
       board just revealed under it, those were 30–50 ms frames. The .out class still sets the end state and pointer-events. */
    if (!reduced() && el.animate) {
      el.style.transition = 'none';
      el.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.85)' }], { duration: 180, easing: 'ease', fill: 'forwards' });
    }
    el.classList.add('out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
  }
  function quipClear(C, phase) { (C && C.quips || []).forEach(function (q) { if (!phase || q._phase === phase) quipHide(q); }); }
  function quipDur(text) { var k = kOf() || 1; return Math.round((String(text || '').length > 30 ? 1150 : 950) * Math.max(0.7, Math.min(1, k))); }
  /** the pre-throw exchange (V52:speed): the attacker's «pre» on the first frame, the defender's «preDef» 250 ms later, side
      by side in the bottom lane; both stay through the throw and the spin (≥ quips.preMin) until the result lines replace them */
  function preQuips(C, delay) {
    if (!quipsOn() || !BC.lines) return;
    clearTimeout(C._qT1); clearTimeout(C._qT2);
    var go1 = function () { quip(C, 'att', 'pre', {}); };
    /* V52:speed — the first line goes up on the screen's first frame (rAF), not inside the mount task: its size read forced a
       full layout of the freshly built screen there */
    if (delay) C._qT1 = setTimeout(go1, delay); else if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go1); else go1();
    C._qT2 = setTimeout(function () { quip(C, 'def', 'preDef', {}); }, (delay || 0) + 250 * Math.max(0.6, kOf() || 1));
  }

  /* ---------------------------------------------------------------- (3) supers: row, banner, elixir strip */
  function nameOf(x) { var L = ui().lang(); return x ? (x[L] || x.en || '') : ''; }
  function supName(op) { return op.slot === 'plain' ? T('sup.plain') : nameOf(op.name); }
  function pipsEl(cost, have, total) {
    var w = h('span.pips', { 'aria-hidden': 'true' });
    for (var i = 0; i < (total || 5); i++) w.appendChild(h('i' + (i < cost ? (i < have ? '.on' : '.miss') : ''), ''));
    return w;
  }
  function elixirStrip(n, team) {
    var w = h('span.pl-elx', { 'data-testid': 'fx-elixir', 'data-n': String(n), 'data-team': team, title: T('fx.elixir') });
    for (var i = 0; i < 5; i++) w.appendChild(h('i' + (i < n ? '.on' : ''), ''));
    w._n = n;
    w.preview = function (cost) { Array.prototype.forEach.call(w.children, function (d, i) { d.classList.toggle('spend', cost > 0 && i < w._n && i >= w._n - cost); }); };
    w.drain = function (cost, per, snd) {
      var n0 = w._n; w._n = Math.max(0, n0 - cost); w.dataset.n = String(w._n);
      for (var j = 0; j < cost; j++) (function (jj) {
        setTimeout(function () { var d = w.children[n0 - 1 - jj]; if (d) { d.classList.remove('spend'); d.classList.remove('on'); d.classList.add('drain'); } if (snd) A().sound('elixir', { k: jj }); }, jj * per);
      })(j);
    };
    return w;
  }
  /** the super row (radio): plain · the hero's super · «Натиск» (only when affordable) — from engine supersFor */
  /* ---------------------------------------------------------------- V3 round 2: the DECEPTION section (owner 2026-12-04) */
  var DECEIT = { recruit: '🤝', hire: '🪙' };   // round 5: hire an NPC for coins                 // round 5 (owner): Theft and Strike + Theft are gone
  var DECEIT_VFX = { recruit: 'fx_incense', hire: 'fx_incense' };
  var DECEIT_LINE = { recruit: 'm3.opt.recLine', hire: 'm3.opt.hireLine' };
  /** an i18n key in both languages ({en, ru}) for the banner / nameOf */
  function dual(key, vars) {
    var I = BC.i18n, out = {};
    ['en', 'ru'].forEach(function (L) { var v = I && I.DICT && I.DICT[L] ? I.DICT[L][key] : null; v = v == null ? T(key) : v; Object.keys(vars || {}).forEach(function (k) { v = v.split('{' + k + '}').join(String(vars[k])); }); out[L] = v; });
    return out;
  }
  function deceitDecor(op) {
    op.name = dual('m3.opt.' + op.slot); op.line = dual(DECEIT_LINE[op.slot]); op.vfx = DECEIT_VFX[op.slot]; op.type = op.slot; op.missing = 0;
    return op;
  }
  /** the reason an option cannot be taken, in words */
  function whyText(op) {
    var w = op && op.why;
    if (!w) return '';
    if (w === 'elixir') return T('sup.need', { n: op.missing });
    if (op.section === 'deceit' || w === 'reach') {
      if (w === 'locked' && op.slot === 'recruit') return T('m3.why.recLocked', { n: recruitAt(BC.match && BC.match.state) });
      var I = BC.i18n, k = 'm3.why.' + w;
      return I && I.has && I.has(k) ? T(k) : T('m3.why.status');
    }
    return T('sk2.why.' + w);
  }
  /** the DECEPTION row: Recruit (success %) — a radio button in the
   *  same group as the STRIKE row (C.supBtn) */
  function deceitRow(C, ops) {
    var row = h('div.sup-row.m3-deceit', { 'data-testid': 'deceit-row', role: 'radiogroup', 'aria-label': T('m3.sec.deceit') });
    ops.forEach(function (op) {
      var pc = Math.round((op.p || 0) * 100);
      var b = h('button.sup-b.s-' + op.slot, { type: 'button', role: 'radio', 'data-testid': 'sup-' + op.slot, 'data-p': String(pc), 'aria-checked': 'false' });
      b.appendChild(h('span.sb-ic', { 'aria-hidden': 'true' }, DECEIT[op.slot]));
      var line2 = op.slot === 'hire' ? h('span.sb-s', h('b', op.cost + ' 🪙')) : h('span.sb-s', h('b', pc + '%'));
      if (op.gold && op.slot !== 'hire') line2.appendChild(h('i.sb-g', h('i.m3-coin'), '+' + op.gold));
      var nm = op.slot === 'hire' ? T('m3.opt.hireN', { n: op.cost }) : T('m3.opt.' + op.slot);
      b.appendChild(h('span.sb-t', h('span.sb-n.stroke-sm' + (nm.length > 9 ? '.two' : ''), nm), line2));
      var lab = T('m3.opt.' + op.slot) + ' · ' + T('m3.opt.okP', { p: pc });
      b.setAttribute('aria-label', lab + (op.why ? ' · ' + whyText(op) : ''));
      b.setAttribute('title', nameOf(op.line));
      if (!op.affordable) { b.classList.add('poor'); b.setAttribute('aria-disabled', 'true'); }
      b._op = op;
      C.supBtn[op.slot] = b; row.appendChild(b);
    });
    return row;
  }
  /** V3 round 2: a Theft / Recruit roll inside the battle window — both dice, the totals against the need, the result word and the
   *  coins / the turncoat. ev = the engine's m3rob / m3recruit event. The human's window (CUR) carries on after STOP; the AI's
   *  opens here first (with its option named on the plate). Resolves when the window has gone. */
  function minorBattle(ev, ctx) {
    var k = kOf();
    if (k === 0 || !ctx || !ctx.view) { closeCur(); return Promise.resolve(null); }
    var C = CUR && CUR.v4 && CUR.from === ev.from && CUR.to === ev.to && CUR.root.parentNode ? CUR : null;
    var first = Promise.resolve();
    if (!C) {
      closeCur();
      C = build4(ctx.prev, ev.from, ev.to, ctx.view, {});
      if (!C) return Promise.resolve(null);
      CUR = C; C.openedAt = performance.now();
      var slot = 'recruit';
      if (!C.mechM3) C.root.addEventListener('pointerdown', function (e) { if (C.phase === 'intro' || C.phase === 'hold') { e.stopPropagation(); C.skipAll = true; if (C.skipIntro) C.skipIntro(); } });
      first = intro(C, true).then(function () {
        if (!C.root.parentNode) return null;
        var pc0 = C.pAtt.querySelector('.pl-chips');
        Array.prototype.forEach.call(pc0.querySelectorAll('.pchip'), function (x) { if (x.parentNode) x.parentNode.removeChild(x); });   // not a blow: no K.O. % here
        pc0.appendChild(h('span.pchip.sup-armed', { 'data-testid': 'deceit-armed' }, DECEIT[slot] + ' ' + T('m3.opt.' + slot) + (ev.p != null ? ' · ' + Math.round(ev.p * 100) + '%' : '')));
        showBanner(C, deceitDecor({ slot: slot }), C.tmAtt);
        return C.skipAll ? null : wait((C.mechM3 ? M3_AI_AIM : 420) * k);   // V3/V4: the AI's aim beat, as before a blow
      });
    }
    return first.then(function () { return minorRoll4(C, ev, ctx); });
  }
  function minorRoll4(C, ev, ctx) {
    var k = kOf() || 1, rm = reduced(), kA = rm ? 1 : k;
    var fA = ev.faces[0], fD = ev.faces[1], mA = ev.mods ? ev.mods.att : 0, mD = ev.mods ? ev.mods.def : 0;
    var C0 = C, done = false, fin = null, timers = [];
    var p = new Promise(function (r) { fin = r; });
    function later2(f, ms) { timers.push(setTimeout(function () { if (!done) f(); }, ms)); }
    C.setPhase('die-att');
    later2(function () { hideBanner(C); quipClear(C); }, 520 * kA);    // the result word lands where the banner / the bubbles were
    C.root.classList.add('in', 'show-f', 'show-p', 'show-s', 'rolling', 'minor-roll');
    C.hz.classList.add('thrown');
    if (C.optsBox) C.optsBox.classList.add('gone');
    if (C.supRow) C.supRow.classList.add('gone');
    if (C.chooser) C.chooser.classList.add('gone');
    later2(function () { if (C.hold) C.hold.style.visibility = 'hidden'; if (C.optsBox) C.optsBox.style.visibility = 'hidden'; if (C.supRow) C.supRow.style.visibility = 'hidden'; }, 300);
    C.tray.classList.add('thrown');
    C.sAtt.preview(mA); C.sDef.preview(mD);
    C.margin.textContent = T('m3.need', { n: (ev.need > 0 ? '+' : ev.need < 0 ? '−' : '±') + Math.abs(ev.need) });
    C.margin.className = 'margin-chip stroke-sm on';
    var size = C.dieSize, seed = ((ctx.state.cfg.seed >>> 0) ^ (ctx.prev.ply * 2654435761) ^ 0x51 ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    A().sound('dieThrow', { role: 'att' });
    if (C.sAtt.die) C.sAtt.die.roll2({ face: fA, seed: seed, role: 'att', k: k, rm: rm, size: size, x0: 0, x1: 0, y0: size * 1.3, onBounce: function (n) { A().sound('dieClack', { k: n }); } });
    var TT = timeline('minor', speedName());
    /* V4 debug round 2: V3 / V4 recruit rolls keep the battle's own beats (both dice as in a blow, the word at R, TAP at
       M3_TAP.minor, the auto close M3_TAP_READ later; a tap closes only once the result has read M3_MIN_READ) — the old
       squeezed roll (word at 1.76 s, gone at 4.2 s) stays for the 2.8 s fastBattle window and for reduced motion */
    var m3p = !!C.mechM3 && !TT.m3 && !TT.rm && !rm;
    if (m3p) TT = m3Pace(TT);
    var tA = m3p ? TT.A : Math.min(TT.A, 900 * kA), tD = m3p ? TT.D : Math.min(TT.D, 1500 * kA), tR = m3p ? TT.R : tD + 260 * kA;
    var tTap = m3p ? TT.tap : tR + 420 * kA, tClose = m3p ? TT.tap + M3_TAP_READ : tR + 1900 * kA, resAt = 0;
    later2(function () { if (C.sAtt.die) C.sAtt.die.snap(); C.sAtt.show(fA, mA, !rm); A().sound('dieSettle'); }, tA);
    later2(function () {
      C.setPhase('die-def');
      if (C.sDef.die) { C.sDef.die.el.classList.remove('waiting'); C.sDef.die.roll2({ face: fD, seed: (seed ^ 0x9E37) >>> 0, role: 'def', k: k, rm: rm, size: size, x0: 0, x1: 0, y0: size * 1.2, onBounce: function (n) { A().sound('dieClack', { k: n, role: 'def' }); } }); }
      A().sound('dieThrow', { role: 'def' });
    }, m3p ? TT.dStart : Math.min(TT.dStart, 400 * kA));
    later2(function () { if (C.sDef.die) C.sDef.die.snap(); C.sDef.show(fD, mD, !rm); A().sound('dieSettle', { role: 'def' }); }, tD);
    later2(function () {
      C.setPhase('sequence'); resAt = performance.now();
      var m = ev.margin, ok = !!ev.ok, bf = ev.band === 'backfire';
      C.margin.textContent = T('m3.margin', { n: (m > 0 ? '+' : m < 0 ? '−' : '±') + Math.abs(m) }) + ' · ' + T('m3.need', { n: (ev.need > 0 ? '+' : ev.need < 0 ? '−' : '±') + Math.abs(ev.need) });
      C.margin.className = 'margin-chip stroke-sm on b-' + (ok ? 'crit' : bf ? 'backfire' : 'miss');
      var word = bf ? T('m3.w.caught') : (ok ? T('m3.w.recOk') : T('m3.w.recFail'));
      C.word.textContent = word; C.word.dataset.kind = ok ? 'ok' : (bf ? 'backfire' : 'miss');
      C.word.className = 'cine-word stroke on b-' + (ok ? 'crit' : bf ? 'backfire' : 'miss');
      fitWord(C.word); placeWord(C);
      var bottom = BC.match && BC.match.bottomSide ? BC.match.bottomSide() : 'p1';
      var subK = bf ? 'm3.w.sub.caught' : (ok ? (ev.side === bottom ? 'm3.w.sub.recOk' : 'm3.w.sub.foeRec') : null);
      if (subK) { C.sub.textContent = T(subK); C.sub.classList.add('on'); placeWord(C); }
      (ok ? C.fAtt : C.fDef).classList.add('victor');
      A().sound(ok ? 'crown' : (bf ? 'hurt' : 'miss')); A().haptic(ok ? [20, 20, 40] : 15);
      if (ok && !rm && C.fDef._body.animate) {         // the turncoat turns round and takes the recruiter's colours
        C.fDef._body.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(-1)' }], { duration: 360 * kA, fill: 'forwards' });
        C.pDef.dataset.team = C.tmAtt;
      }
      if (bf) { var q = null; (ctx.state.board || []).forEach(function (x) { if (x && x.id === ev.attId) q = x; }); C.pAtt.setHp(q ? q.hp : 0); floater(C, C.fAtt, '−1', 'backfire', true); }
    }, tR);
    later2(function () { C.setPhase('tap'); C.tap.classList.add('on'); }, tTap);
    function close() {
      if (done) return; done = true;
      timers.forEach(clearTimeout);
      C.root.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      quipClear(C); hideBanner(C);
      var gone = function () {
        if (C.root.parentNode) C.root.parentNode.removeChild(C.root);
        if (CUR === C0) CUR = null;
        scrState();
        afterFrame().then(function () { fin(null); });
      };
      if (!m3p) { gone(); return; }
      C.setPhase('out'); C.root.classList.add('out');           // V3/V4: the same fade-out as a blow's window
      scrState();
      setTimeout(gone, TT.fade || 240);
    }
    var opened = performance.now();
    function readOk() { return !m3p || (resAt && performance.now() - resAt >= M3_MIN_READ); }   // V3/V4: the result reads ≥ 1.5 s
    function onDown(e) { if (e.target.closest && e.target.closest('.cine-x')) return; e.stopPropagation(); if (performance.now() - opened > 250 && readOk()) close(); }
    function onKey(e) { if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape' || readOk()) close(); } }
    C.root.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    later2(close, tClose);                                  // closes by itself (a tap closes it sooner)
    return p;
  }
  function superRow(C, ops, el) {
    var row = h('div.sup-row', { 'data-testid': 'sup-row', 'data-armed': 'plain', role: 'radiogroup', 'aria-label': T('sup.row') });
    C.supBtn = {};
    ops.forEach(function (op) {
      if (op.slot === 'charge' && !op.affordable) return;
      // V2 (docs/V2-mechanics.md §7, QA #10): a class skill that adds nothing here (Ram / Charge on a 1-❤ target) is not offered —
      // it would burn the one use per match; Volley's gain is the backfire it removes, so the button says so
      var gain = BC.v2ui && BC.v2ui.skillGain ? BC.v2ui.skillGain(op) : null;
      if (gain === 'none') op = Object.assign({}, op, { affordable: false, available: false, why: 'noGain' });
      var hd = headOf(op.odds), b = h('button.sup-b.s-' + op.slot, { type: 'button', role: 'radio', 'data-testid': 'sup-' + op.slot, 'data-cost': String(op.cost), 'data-p': String(hd.p), 'data-kind': hd.kind, 'aria-checked': 'false' });
      if (op.slot !== 'plain') b.appendChild(vfxArt(op.vfx || 'fx_charge', true));
      var top = h('span.sb-n.stroke-sm', op.slot === 'plain' ? '⚔ ' + supName(op) : (op.slot === 'charge' ? '⚡ ' : '') + supName(op));
      var line2 = h('span.sb-s');
      if (op.cost) line2.appendChild(pipsEl(op.cost, Math.min(op.cost, el)));
      if (op.slot === 'skill') { top.appendChild(h('span.sb-once', { title: T('sk2.once') }, '1×')); b.setAttribute('title', nameOf(op.desc) + ' · ' + T('sk2.once')); }
      var kw = T(hd.kind === 'wound' ? 'fx.chip.wound' : 'fx.chip.ko', { p: '' }).replace('%', '').trim();      // «Сражён» / «Рана»
      line2.appendChild(h('b', h('span.sb-k', kw + ' '), hd.p + '%'));
      var nobf = gain === 'nobf' ? h('small.sb-nobf', { 'data-testid': 'sk2-nobf' }, T('sk2.nobf')) : null;
      b.setAttribute('aria-label', (op.slot === 'plain' ? T('sup.plain') : supName(op)) + ' · ' + T(hd.kind === 'wound' ? 'fx.chip.wound' : 'fx.chip.ko', { p: hd.p }) + (op.cost ? ' · ' + T('sup.cost', { n: op.cost }) : ''));
      b.appendChild(h('span.sb-t', top, line2, nobf));
      if (!op.affordable) { b.classList.add('poor'); b.setAttribute('aria-disabled', 'true'); }
      b._op = op;
      C.supBtn[op.slot] = b; row.appendChild(b);
    });
    // a long hero super name («НИКТО НЕ ПРОЙДЁТ», "DRAGONFLY CHARGE") wraps onto two smaller lines instead of «НИКТО Н…»
    // V52:speed — all writes, then all reads, then the writes: one layout, not one per name; run by measure() (every intro
    // class on) and once more 250 ms later (the display font may land late)
    var fitNames = function () {
      var ns = Array.prototype.slice.call(row.querySelectorAll('.sb-n'));
      ns.forEach(function (n) { n.classList.remove('two'); });
      ns.filter(function (n) { return n.scrollWidth > n.clientWidth + 1; }).forEach(function (n) { n.classList.add('two'); });
    };
    C.fitNames = function () { fitNames(); setTimeout(function () { if (row.isConnected) fitNames(); }, 250); };
    return row;
  }
  function bannerEl(C, op, team) {
    var b = h('div.sup-banner', { 'data-testid': 'sup-banner', 'data-team': team, 'data-on': '0', 'aria-live': 'polite' });
    b.appendChild(vfxArt(op.vfx || 'fx_charge', true));
    b.appendChild(h('span.bn-t', h('b.stroke-sm', nameOf(op.name)), h('small', nameOf(op.line) || T(op.fx || 'sup.fx.charge'))));
    return b;
  }
  /** stamp the banner in the top lane (above the heads), hold it at 70 % while armed */
  function showBanner(C, op, team) {
    hideBanner(C);
    if (!op || op.slot === 'plain' || !C.geo) return null;
    var b = bannerEl(C, op, team), g = C.geo;
    C.stage.appendChild(b);
    // centred and bottom-anchored on the lane by CSS (left 50% · translate −50% −100%), so it is right even when the screen is
    // still fading in and nothing can be measured yet
    var L = g.laneA || g.laneB;
    var bh = b.offsetHeight || (g.desk ? 66 : 50);
    var bTop = L ? Math.max(L[1] - 4, bh + 2) : bh + 2;
    if (!g.laneA && (!L || L[1] - L[0] < bh) && g.fig && g.tray) {
      // small phones: no room between the plates and the heads — the banner would cover both elixir strips and the odds chip;
      // it goes on the fighters' bodies instead (under the faces, over the tray), where the result word lands later
      var faceBot = Math.max(faceBox(g.fig.att)[3], faceBox(g.fig.def)[3]), floor = (g.laneQ && !g.qAbove ? g.laneQ[0] : g.tray[1]) - 4;
      bTop = Math.min(floor, Math.max(faceBot + bh + 2, (faceBot + floor) / 2 + bh / 2));
    }
    b.style.top = Math.round(bTop) + 'px';
    b.dataset.on = '1';
    var bb = banRect(b);                                  // a pre-throw line beside the banner stays; one under it goes
    (C.quips || []).forEach(function (q) { if (q._phase === 'pre' && (!q._box || hit(q._box, bb, -2))) quipHide(q); });
    if (!reduced() && b.animate) b.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.08)', offset: 0.7 }, { opacity: 1, transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    b._t = setTimeout(function () { b.classList.add('hold'); }, 600);
    // V2 (docs/V2-mechanics.md §7, QA #9): on short phones the banner sits on both faces while STOP waits — the armed button
    // already says what is armed, so the banner fades after its stamp
    if (C.mechV2 && C.human && !g.laneA) setTimeout(function () { if (C.banner === b) hideBanner(C); }, reduced() ? 900 : 1300);
    C.banner = b;
    return b;
  }
  /** the banner's full-size box in stage px (its layout box: left 50% · translate −50% −100%; the stamp / hold scale ignored) */
  function banRect(b) { var w = b.offsetWidth, hh = b.offsetHeight, l = b.offsetLeft - w / 2, t = b.offsetTop - hh; return [l, t, l + w, t + hh]; }
  function hideBanner(C) { var b = C && C.banner; if (!b) return; clearTimeout(b._t); b.dataset.on = '0'; b.classList.add('out'); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 220); C.banner = null; }

  /* ---------------------------------------------------------------- VFX choreography (§3.4) */
  function vfxAt(C, id, x, y, size, mode, o) {
    o = o || {};
    var el = h('div.vfx.m-' + mode, { 'data-testid': 'vfx', 'data-vfx': id, 'data-mode': mode });
    el.appendChild(vfxArt(id));
    el.style.width = el.style.height = Math.round(size) + 'px';
    el.style.left = Math.round(x - size / 2) + 'px'; el.style.top = Math.round(y - size / 2) + 'px';
    if (o.flip) el.classList.add('flip');
    (o.under ? C.world : C.fx).insertBefore(el, o.under ? C.world.firstChild : null);
    var rm = reduced(), k = o.k || 1, dur = (o.dur || 520) * k, an = null;
    if (!el.animate) { setTimeout(function () { el.remove(); }, dur); return el; }
    if (rm) an = el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: dur });
    else if (mode === 'proj') an = el.animate([{ transform: 'translate(0,0) scale(.7)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'translate(' + (o.dx || 0) + 'px,' + (o.dy || 0) + 'px) scale(1)', opacity: 1, offset: 0.75 }, { transform: 'translate(' + (o.dx || 0) + 'px,' + (o.dy || 0) + 'px) scale(1.25)', opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.3,.7,.4,1)' });
    else if (mode === 'slash') an = el.animate([{ transform: 'scale(.3) rotate(-25deg)', opacity: 0 }, { transform: 'scale(1.15) rotate(0)', opacity: 1, offset: 0.35 }, { transform: 'scale(1) rotate(6deg)', opacity: 0 }], { duration: dur, easing: 'ease-out' });
    else an = el.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.05)', opacity: 1, offset: 0.4 }, { transform: 'scale(1.2)', opacity: 0 }], { duration: dur, easing: 'ease-out' });
    an.onfinish = function () { el.remove(); };
    setTimeout(function () { if (el.parentNode) el.remove(); }, dur + 200);
    return el;
  }
  /** the stage points for VFX: lower half of each fighter (the faces are a no-draw zone) and the VS point between them */
  function vfxPts(C) {
    var g = C.geo || measure(C), a = g.fig.att, d = g.fig.def, ha = a[3] - a[1], hd = d[3] - d[1];
    var pa = { x: (a[0] + a[2]) / 2, y: a[3] - ha * 0.27 }, pd = { x: (d[0] + d[2]) / 2, y: d[3] - hd * 0.27 };
    var size = Math.min(g.desk ? 240 : 150, Math.min(ha, hd) * 0.5);
    return { att: pa, def: pd, vs: { x: (pa.x + pd.x) / 2, y: (pa.y + pd.y) / 2 }, size: size };
  }
  function vfxThrow(C, op, k) {
    if (!op || !op.vfx) return;
    var P = vfxPts(C), id = op.vfx, kind = VFX_KIND[id] || 'area', s = P.size * 0.6, flip = P.att.x > P.def.x;
    if (kind === 'proj') vfxAt(C, id, P.att.x, P.att.y, s, 'proj', { dx: P.vs.x - P.att.x, dy: P.vs.y - P.att.y, dur: 420, k: k, flip: flip });
    else if (kind === 'slash') vfxAt(C, id, P.vs.x, P.vs.y, s, 'slash', { dur: 420, k: k, flip: flip });
    else vfxAt(C, id, P.att.x, P.att.y, s, 'area', { dur: 520, k: k, flip: flip });
    A().sound('superFx', { vfx: id, kind: kind });
  }
  function vfxLand(C, op, k) {
    if (!op || !op.vfx) return;
    var P = vfxPts(C);
    vfxAt(C, op.vfx, P.def.x, P.def.y, P.size, VFX_KIND[op.vfx] === 'slash' ? 'slash' : 'area', { dur: 520, k: k, flip: P.att.x > P.def.x });
  }
  function pillTo(row, txt, cls) { if (!row) return null; var p = h('span.bdg.v5p' + (cls ? '.' + cls : ''), h('b', txt)); row.appendChild(p); if (!reduced() && p.animate) p.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.25)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 260 }); return p; }
  function textFly(C, txt, x, y, cls, k) {
    var f = h('div.v5-fly.stroke' + (cls ? '.' + cls : ''), txt);
    C.fx.appendChild(f);
    // keep the whole line on screen (a long «Королей не оглушают» at 360 px used to run off the right edge)
    var W = (C.geo && C.geo.W) || (C.stage && C.stage.clientWidth) || 0;
    if (W) {
      f.style.maxWidth = (W - 16) + 'px';
      if (f.offsetWidth >= W - 16) { f.style.whiteSpace = 'normal'; f.style.textAlign = 'center'; f.style.width = (W - 16) + 'px'; }
      var hw = f.offsetWidth * 0.58;                                   // half width × the 1.15 pop
      x = Math.max(8 + hw, Math.min(W - 8 - hw, x));
    }
    // never across the result word / K.O. line: drop under them (above the dice tray)
    var fw = f.offsetWidth, fh = f.offsetHeight;
    [C.word, C.sub].forEach(function (e) {
      if (!e || !e.textContent || !e.offsetHeight || !e.parentNode) return;
      if (e === C.word && !e.classList.contains('on')) return;
      var r = rel(e, C.stage), fr = [x - fw / 2, y - fh / 2, x + fw / 2, y + fh / 2];
      if (hit(fr, r, 0)) y = r[3] + fh / 2 + 4;
    });
    var tray = C.geo && C.geo.tray;
    if (tray && y + fh / 2 > tray[1] - 2) y = tray[1] - 2 - fh / 2;
    f.style.left = Math.round(x) + 'px'; f.style.top = Math.round(y) + 'px';
    if (reduced() || !f.animate) { setTimeout(function () { f.remove(); }, 900); return f; }
    var an = f.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-90%) scale(1)', opacity: 1, offset: 0.8 }, { transform: 'translate(-50%,-120%) scale(1)', opacity: 0 }], { duration: 1100 * (k || 1), easing: 'ease-out' });
    an.onfinish = function () { f.remove(); };
    return f;
  }
  /** after-effects at R+300 (heal · ward · volley · stun · pierce · King immune) — display only, the state already has them */
  function afterFx(C, ev, op, k, fast) {
    var t = ev.superType, landed = ev.kind === 'ko' || ev.kind === 'wound', P = vfxPts(C), g = C.geo;
    if (!t) return;
    if (t === 'heal' && landed) {
      if (!fast) vfxAt(C, 'fx_incense', P.att.x, P.att.y, P.size * 0.8, 'area', { dur: 700, k: k });
      var r = rel(C.pAtt._bar, C.stage); textFly(C, T('sup.heal'), (r[0] + r[2]) / 2, r[3] + 18, 'heal', k);
      if (!fast) A().sound('heal', { army: ui().audioArmy(C.att) });
    }
    if (t === 'ward') { if (!fast) vfxAt(C, 'fx_shieldwall', P.att.x, P.att.y, P.size * 0.9, 'area', { dur: 900, k: k, under: true }); pillTo(C.pAtt._bdgs, '🛡+2', 'ward'); if (!fast) A().sound('shield', { army: ui().audioArmy(C.att) }); }
    if (t === 'volley' && ev.volley) {
      if (!fast) vfxAt(C, 'fx_volley', P.def.x, P.def.y, P.size * 0.8, 'proj', { dx: (P.def.x > P.att.x ? 1 : -1) * g.W * 0.4, dy: -P.size * 0.6, dur: 600, k: k });
      textFly(C, T('sup.splash'), P.def.x, P.def.y + P.size * 0.3, 'splash', k);
    }
    if (t === 'stun') {
      if (ev.stunned) {
        if (!fast) vfxAt(C, 'fx_drum', P.def.x, P.def.y, P.size, 'area', { dur: 700, k: k });
        var d = g.fig.def, stars = h('div.v5-stars', { 'data-testid': 'stun-stars' }, '💫', '⭐', '💫');
        stars.style.left = Math.round((d[0] + d[2]) / 2) + 'px'; stars.style.top = Math.round(d[1] - 4) + 'px';
        C.fx.appendChild(stars);
        pillTo(C.pDef._bdgs, '💫', 'stun');
        textFly(C, T('sup.stunned'), P.def.x, P.def.y, 'stun', k);
      } else if (ev.stunImmune) textFly(C, T('sup.kingImmune'), P.def.x, P.def.y + P.size * 0.3, 'immune', k);   // low on the body, off the face
    }
    if (t === 'pierce') C.sDef.ro.classList.add('cracked');
  }
  void area; void inter; void faceBox;
  /** the read beat's margin: «+7» flies from the winner's die to the loser's (an arrow shows who beat whom), then the ❤ it
      costs pops at the loser's die («−2 ❤» · «Без урона» · «Броня треснула») */
  function marginFly(C, winS, losS, m, lost, ev, fast, k) {
    // V52:speed (round 2) — the two dice boxes, measured once with the screen (measure): no forced layout here
    var gb = C.geo && C.geo.box, a = gb ? gb[winS === C.sAtt ? 'att' : 'def'] : rel(winS.box, C.tray), b = gb ? gb[losS === C.sAtt ? 'att' : 'def'] : rel(losS.box, C.tray);
    if (!a || !b) return;
    var txt = (m > 0 ? '+' : m < 0 ? '−' : '±') + Math.abs(m), dir = (b[0] + b[2]) / 2 >= (a[0] + a[2]) / 2 ? 1 : -1;
    var fl = h('div.m-fly.stroke', { 'data-testid': 'margin-fly', 'data-m': String(m), 'data-dir': dir > 0 ? 'r' : 'l' }, h('b', txt), h('i', '➜'));
    var ax = (a[0] + a[2]) / 2, ay = (a[1] + a[3]) / 2, bx = (b[0] + b[2]) / 2;
    fl.style.left = Math.round(ax) + 'px'; fl.style.top = Math.round(ay) + 'px';
    C.tray.appendChild(fl); C.tray.classList.add('m-flying');   // V52:speed (round 3) — a class, not .tray:has(.m-fly)
    var cost = lost > 0 ? T('v5b.hp', { n: lost }) : (ev.armourCrack ? T('v5b.armour') : T('v5b.noDmg'));
    function pop() {
      var c = h('div.m-cost.stroke' + (lost > 0 ? '.hurt' : '.safe'), { 'data-testid': 'margin-cost', 'data-n': String(lost) }, cost);
      c.style.left = Math.round((ax + bx) / 2) + 'px'; c.style.top = Math.round(ay + (C.geo && C.geo.desk ? 30 : 22)) + 'px';
      C.tray.appendChild(c);
      if (!fast && !reduced() && c.animate) c.animate([{ transform: 'translateX(-50%) scale(.3)', opacity: 0 }, { transform: 'translateX(-50%) scale(1.25)', opacity: 1, offset: 0.6 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      if (!fast && lost > 0 && losS.ro.animate) losS.ro.animate([{ translate: '0 0' }, { translate: (dir * 6) + 'px 0' }, { translate: (-dir * 4) + 'px 0' }, { translate: '0 0' }], { duration: 240 });
    }
    if (fast || reduced() || !fl.animate) { fl.style.left = Math.round((ax + bx) / 2) + 'px'; fl.classList.add('rest'); pop(); return; }
    var an = fl.animate([{ transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.2)', opacity: 1, offset: 0.2 },
      { transform: 'translate(calc(-50% + ' + Math.round((bx - ax) * 0.5) + 'px),-50%) scale(1.05)', opacity: 1, offset: 0.55 },
      { transform: 'translate(calc(-50% + ' + Math.round((bx - ax) * 0.5) + 'px),-50%) scale(1)', opacity: 1 }], { duration: 420 * (k || 1), easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
    A().sound('whoosh', { gain: 0.5 });
    setTimeout(pop, 260 * (k || 1));
    void an;
  }

  // ================================================================== winner moment (V3 §3.6): on the board, non-blocking
  var CONF_COLORS = { tk: ['#A78BFA', '#7C3AED', '#FFC93C', '#FF7A1A', '#FFFFFF'], mr: ['#FFD08A', '#FF9F1C', '#FFC93C', '#FF7A1A', '#FFFFFF'], cn: ['#6EE7B7', '#1FA463', '#FFC93C', '#FF7A1A', '#FFFFFF'] };
  function winner(sq, kind, o) {
    o = o || {};
    var V = o.view || (BC.match && BC.match.view), B = V && V.board;
    if (!B || !sq || !B.squares[sq]) return Promise.resolve();
    var rm = reduced(), k = kOf();
    if (k === 0) return Promise.resolve();
    if (BC.m3ui && BC.m3ui.active && BC.m3ui.active() && BC.m3ui.claim) BC.m3ui.claim('result', 1000);   // V3 panel round: the result owns the message slot
    var layer = B.fxLayer || B.overlay, S = B.sq, p = B.xy(sq), cx = p.x + S / 2, cy = p.y + S / 2;
    var id = o.id || null;
    var team = o.team || 'tk';
    if (kind === 'miss' || kind === 'clash') {
      (o.ids || [id]).forEach(function (pid) {
        var sq2 = pid && B.unitSq ? B.unitSq(pid) : sq; if (!sq2) return;
        var q = B.xy(sq2), pu = h('div.win-pulse.at-feet.k-' + (kind === 'miss' ? 'shield' : 'drop'));
        if (BC.glyphs) BC.glyphs.put(pu, BC.glyphs.badge(kind === 'miss' ? 'shield' : 'drop', 0));
        pu.style.left = (q.x + S / 2) + 'px'; pu.style.top = (q.y + S * 0.93) + 'px';          // V41 (N5): under the feet, not over the body
        layer.appendChild(pu);
        setTimeout(function () { pu.remove(); }, rm ? 400 : 650);
      });
      return wait(rm ? 400 : 600);
    }
    var fig = id && B.unitFig ? B.unitFig(id) : null, ue = id && B.unitEl ? B.unitEl(id) : null;
    // V41 (owner N7): the glow and the rays sit UNDER the winner — a ground halo at the feet, behind the sprite (same layer as
    // the units, just before the winner's element, so the winner draws on top of it)
    function under(el, z) {
      if (ue && ue.parentNode) { el.style.zIndex = ue.style.zIndex || String(z); ue.parentNode.insertBefore(el, ue); } else layer.appendChild(el);   // the winner's row: rows in front still draw over it
    }
    var glow = h('div.win-glow.under' + (kind === 'ko' ? '' : '.mini'));
    glow.style.left = cx + 'px'; glow.style.top = (p.y + S * 0.9) + 'px';
    glow.style.setProperty('--s', S + 'px');
    under(glow, 38);
    if (rm) {
      setTimeout(function () { glow.remove(); }, 450);
      return wait(400);
    }
    var dur = kind === 'ko' ? 1300 : 600;
    if (fig && fig.animate) {
      if (ue) ue.classList.add('winning');
      var sc = kind === 'ko' ? 1.35 : 1.15;
      // offsets are fractions of dur (both timelines): up by ~17-30 %, hold, settle by ~88-95 %
      var o1 = kind === 'ko' ? 220 / 1300 : 0.3, o2 = kind === 'ko' ? 900 / 1300 : 0.62, o3 = kind === 'ko' ? 1150 / 1300 : 0.95;
      fig.animate([{ transform: 'scale(1)' }, { transform: 'scale(' + sc + ')', offset: o1, easing: 'ease-in-out' }, { transform: 'scale(' + sc + ')', offset: o2 }, { transform: 'scale(1)', offset: o3 }, { transform: 'scale(1)' }],
        { duration: dur, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      setTimeout(function () { if (ue) ue.classList.remove('winning'); }, dur);
    }
    if (kind === 'ko') {
      var rays = h('div.win-rays.under');
      rays.style.left = cx + 'px'; rays.style.top = (p.y + S * 0.72) + 'px';
      rays.style.setProperty('--s', S + 'px');
      under(rays, 37);
      var tag = h('div.win-tag.stroke-sm', T('fx.winner'));
      tag.style.left = cx + 'px'; tag.style.top = (p.y - S * 0.12) + 'px';
      layer.appendChild(tag);
      // QA #12: a WINNER! tag over an a- / h-file troop was cut by the board's edge — slide it in (the tag is centred on cx)
      var tw = tag.offsetWidth, LW = layer.clientWidth;
      if (tw && LW && (cx - tw / 2 < 2 || cx + tw / 2 > LW - 2)) tag.style.left = Math.round(Math.max(tw / 2 + 2, Math.min(LW - tw / 2 - 2, cx))) + 'px';
      var cols = CONF_COLORS[team] || CONF_COLORS.tk;
      /* V52:speed (round 3) — 20 pieces on 6-keyframe paths (was 28 × 11), made over two frames: the 28 animations created in
         one task (with the move-in hop and the victor's pop) were a 60–125 ms task at CPU ×4 on the board right after a K.O. */
      var NCONF = 20, confOne = function (i) {
        var c = h('i.confetti' + (i % 5 === 0 ? '.star' : ''));
        c.style.background = i % 5 === 0 ? '' : cols[i % cols.length];
        // V41 fixer (N5/N7): a ground burst — confetti and ⭐ start AT THE FEET and fan out sideways, low and falling, never across the body
        c.style.left = cx + 'px'; c.style.top = (p.y + S * 0.94) + 'px';
        layer.appendChild(c);
        var side = i % 2 ? 1 : -1, up = Math.random() * 14;                       // at most 14° above the horizon: peaks a few px over the feet
        var ang = (side > 0 ? -up : -180 + up) * Math.PI / 180, v = 160 + Math.random() * 200, life = 950 + Math.random() * 200, g = 600, frames = [];
        var spin = (Math.random() * 2 - 1) * 900;
        for (var f = 0; f <= 5; f++) {
          var t = (f / 5) * life / 1000;
          var x = Math.cos(ang) * v * t, y = Math.sin(ang) * v * t + 0.5 * g * t * t;
          frames.push({ transform: 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (spin * t).toFixed(0) + 'deg)', opacity: f >= 4 ? Math.max(0, 1 - (f - 4)) : 1 });
        }
        var an = c.animate(frames, { duration: life, easing: 'linear' });
        an.onfinish = (function (el) { return function () { el.remove(); }; })(c);
        setTimeout((function (el) { return function () { el.remove(); }; })(c), life + 60);
      };
      for (var i = 0; i < NCONF / 2; i++) confOne(i);
      var conf2 = function () { for (var j = NCONF / 2; j < NCONF; j++) confOne(j); };
      if (typeof requestAnimationFrame === 'function' && !document.hidden) requestAnimationFrame(function () { setTimeout(conf2, 0); }); else conf2();
      A().sound('confetti');
      A().sound('winSting', { army: o.army, voice: o.voice });
      A().haptic([10, 30, 10]);
      setTimeout(function () { tag.remove(); }, 900);
      setTimeout(function () { rays.remove(); }, 1300);
    } else A().sound('winSting', { army: o.army, mini: true });
    setTimeout(function () { glow.remove(); }, dur);
    return wait(dur);
  }

  // ================================================================== King's Duel at time-up (V3 §3.7)
  function timeUp(events, ctx) {
    var k = kOf(), rm = reduced();
    var tu = events.filter(function (e) { return e.t === 'timeUp'; })[0], du = events.filter(function (e) { return e.t === 'duel'; })[0];
    var V = ctx.view;
    if (!V || k === 0 || !tu) return Promise.resolve();
    closeCur();
    if (fieldOn(ctx) && V.board && BC.field) {                      // V5:field — «Time!» over the board, then the King's Duel on the board
      BC.field.attach(V.board, { mode: 'classic', hud: V });
      A().sound('timeUp', { armies: [ctx.prev.players.p1.army, ctx.prev.players.p2.army] });
      return BC.field.banner('time', null, { cue: null }).then(function () { return du ? BC.field.duel(du, { state: ctx.prev }) : null; });
    }
    var prev = ctx.prev, M = BC.match, bottom = M.bottomSide(), top = bottom === 'p1' ? 'p2' : 'p1';
    var host = V.root || document.body;
    var rootEl = h('div.cine.cine-v3.timeup', { 'data-testid': 'timeup', 'data-phase': 'time' });
    if (rm) rootEl.classList.add('rm');
    rootEl.appendChild(h('div.cine-scrim'));
    var stage = h('div.cine-stage');
    rootEl.appendChild(stage);
    host.appendChild(rootEl);
    scrWatch(rootEl);                                           // V51:debug
    var skipped = false, pend = null;
    function at(ms) { return skipped ? Promise.resolve() : new Promise(function (r) { var t = setTimeout(r, ms * k); pend = function () { clearTimeout(t); r(); }; }); }
    rootEl.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('[data-testid=roll]')) return; e.stopPropagation(); skipped = true; if (pend) pend(); });
    A().sound('timeUp', { armies: [prev.players.p1.army, prev.players.p2.army] });
    var tstamp = h('div.tu-stamp.stroke', T('clock.time'));
    stage.appendChild(tstamp);
    requestAnimationFrame(function () { rootEl.classList.add('in'); tstamp.classList.add('on'); });
    return at(900).then(function () {
      skipped = false;
      tstamp.classList.add('out');
      rootEl.dataset.phase = 'tally';
      // ---------- tally
      // V3 / V4 (owner: «считайте число побеждённых фигур»): the score is the enemy pieces each side took — one chip per piece
      // taken (in the victim's colour, no points on it), +1 each; level kills → the value of the pieces taken decides (a row)
      var m3t = !!(tu.m3 && tu.score);
      var sheet = h('div.tally', { 'data-testid': 'tally' }, h('div.tally-title.stroke', T(m3t ? 'm3.tally.title' : 'tally.title')));
      var cols = h('div.tally-cols');
      var rows = [];
      [bottom, top].forEach(function (side) {
        var army = prev.players[side].army, list = (tu.captured && tu.captured[side]) || [];
        if (m3t) list = list.filter(function (c) { return c && c.cls !== 'K'; });
        var tm = ui().team(side, prev);
        var col = h('div.tally-col', { 'data-team': tm, 'data-side': side },
          h('div.tc-name.stroke-sm', ui().armyLabel(army)));
        var chips = h('div.tc-chips');
        if (m3t) chips.appendChild(h('div.tc-lbl', T('m3.tally.eaten')));
        if (!list.length) chips.appendChild(h('span.tc-none', T('tally.none')));
        list.forEach(function (c) {
          var chip = h('span.tc-chip', glyphEl(c.cls, ui().team(side === 'p1' ? 'p2' : 'p1', prev), 22), m3t ? null : h('b', String(c.pts)));
          chips.appendChild(chip); rows.push({ el: chip, side: side, pts: m3t ? 1 : c.pts });
        });
        var sub = h('div.tc-sub', h('span', T(m3t ? 'm3.tally.kills' : 'tally.subtotal')), h('b.stroke-sm', { 'data-testid': 'tally-' + side }, '0'));
        col.appendChild(chips); col.appendChild(sub);
        col._sub = sub.querySelector('b'); col._n = 0;
        cols.appendChild(col);
      });
      sheet.appendChild(cols);
      stage.appendChild(sheet);
      requestAnimationFrame(function () { sheet.classList.add('on'); });
      var colOf = {}; Array.prototype.forEach.call(cols.children, function (c) { colOf[c.dataset.side] = c; });
      var gap = Math.min(120, 1400 / Math.max(1, rows.length));
      var chain = at(250);
      rows.forEach(function (r, i) {
        chain = chain.then(function () {
          r.el.classList.add('on');
          var c = colOf[r.side]; c._n += r.pts; c._sub.textContent = String(c._n);
          A().sound('tallyTick', { k: i, army: prev.players[r.side].army });
          return at(gap);
        });
      });
      return chain.then(function () {
        Object.keys(colOf).forEach(function (sd) { colOf[sd]._sub.textContent = String(m3t ? tu.score[sd].kills : tu.material[sd]); });
        if (m3t && tu.score[bottom].kills === tu.score[top].kills) {      // level on pieces: the value of what was taken decides
          sheet.appendChild(h('div.tc-value.stroke-sm', { 'data-testid': 'tally-value' }, T('m3.tally.value') + ': ' + (tu.score[bottom].value || 0) + ' : ' + (tu.score[top].value || 0)));
          return at(1300);
        }
        return at(700);
      }).then(function () { sheet.classList.add('out'); return at(250); }).then(function () { sheet.remove(); });
    }).then(function () {
      if (!du) return null;
      skipped = false;
      return duelScene(rootEl, stage, du, tu, ctx);
    }).then(function () {
      rootEl.classList.add('out');
      return wait(300 * (k || 1));
    }).then(function () { if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl); });
  }
  function duelScene(rootEl, stage, du, tu, ctx) {
    var k = kOf(), rm = reduced(), prev = ctx.prev, M = BC.match, V = ctx.view;
    var bottom = M.bottomSide(), top = bottom === 'p1' ? 'p2' : 'p1';
    function kingP(side) { try { var sq = E().kingSq(prev, side); return sq ? prev.board[E()._.I(prev, sq)] : null; } catch (e) { return null; } }
    var kb = kingP(bottom), kt = kingP(top);
    if (!kb || !kt) return Promise.resolve();
    var v4 = isV4(prev);
    rootEl.dataset.phase = 'duel';
    rootEl.classList.add('duel');
    var tmB = ui().team(bottom, prev), tmT = ui().team(top, prev);
    rootEl.dataset.you = tmB; rootEl.dataset.foe = tmT;
    var p1pct = Math.round((du.odds ? du.odds.p1 : 0.5) * 100), pct = { p1: p1pct, p2: 100 - p1pct };
    var title = h('div.duel-title.stroke', T('duel.title'));
    var m3d = du.prize === 0;   // V3/V4: the Duel only breaks a tie — no points (score = pieces eaten)
    var prize = h('div.duel-prize.stroke-sm', m3d ? T('duel.decides') : T('duel.prize', { n: du.prize || (D().DUEL_PRIZE || 5) }));
    var fB = fighter(ui().charOf(kb, prev), kb, 'f-you', tmB), fT = fighter(ui().charOf(kt, prev), kt, 'f-foe', tmT);
    function kPlate(kp, side, tm, cls) {
      var ch = ui().charOf(kp, prev), b = du.bonus ? du.bonus[side] : 0;
      return h('div.plate.' + cls, { 'data-team': tm, 'data-testid': 'duel-plate-' + side },
        h('div.pl-name.stroke', glyphEl('K', tm, 24), h('span', ch.name)),
        v4 ? h('div.hprow', ui().hpBar(kp.hp, kp.maxHp, { armour: kp.armour !== false }), h('b.hpn.stroke-sm', kp.hp + '/' + kp.maxHp), kp.stars ? ui().stars(Math.min(3, kp.stars), 3, 'pl-stars') : null)
          : h('div.pl-hp', ui().hearts(kp.hp, kp.maxHp, 'pl-hearts'), h('b.pl-hpn', kp.hp + '/' + kp.maxHp), kp.stars ? ui().stars(Math.min(3, kp.stars), 3, 'pl-stars') : null),
        h('div.pl-chips', h('span.pchip.att', T('duel.bonus', { n: b })), h('span.pchip.pct', { 'data-testid': 'duel-pct-' + side }, pct[side] + '%')));
    }
    var pB = kPlate(kb, bottom, tmB, 'p-you'), pT = kPlate(kt, top, tmT, 'p-foe');
    var dieSize = isDesk() ? 96 : (window.innerHeight <= 700 ? 56 : 64);
    var dB = BC.d20 ? BC.d20.create({ size: dieSize, team: tmB }) : null, dT = BC.d20 ? BC.d20.create({ size: dieSize, team: tmT }) : null;
    var lane = h('div.duel-dice', h('div.dd.dd-you', h('div.dd-sum.stroke-sm', ''), dB ? dB.el : null), h('div.dd.dd-foe', h('div.dd-sum.stroke-sm', ''), dT ? dT.el : null));
    var word = h('div.cine-word.stroke', '');
    var humans = (prev.cfg.human || []).length;
    var rollBtn = humans ? h('button.btn.btn-orange.duel-roll', { type: 'button', 'data-testid': 'roll' }, h('span.btn-label.stroke', T('fx.roll'))) : null;
    stage.appendChild(title); stage.appendChild(prize); stage.appendChild(fT); stage.appendChild(fB); stage.appendChild(pT); stage.appendChild(pB);
    stage.appendChild(word); stage.appendChild(lane);
    if (rollBtn) stage.appendChild(rollBtn);
    A().sound('duelStart', { voices: [kb.rid || 'class.K', kt.rid || 'class.K'] });
    requestAnimationFrame(function () { rootEl.classList.add('show-f', 'show-p', 'show-s'); });
    var waitRoll = function () {
      if (!rollBtn) return wait(700 * k);
      return new Promise(function (resolve) {
        var t = setTimeout(go, 8000);
        function go() { clearTimeout(t); rollBtn.classList.add('gone'); A().sound('tap'); resolve(); }
        rollBtn.addEventListener('click', function (e) { e.stopPropagation(); go(); });
      });
    };
    var seed = ((prev.cfg.seed >>> 0) ^ 0xD0E1) >>> 0;
    var rolls = du.rolls || [];
    var chain = wait(500 * k).then(waitRoll);
    rolls.forEach(function (r, n) {
      chain = chain.then(function () {
        var fb = r[bottom], ft = r[top], last = n === rolls.length - 1, short = n > 0;
        var kk = (k || 1) * (short ? 0.4 : 1);
        lane.querySelectorAll('.dd-sum').forEach(function (x) { x.textContent = ''; });
        word.className = 'cine-word stroke';
        var ps = [];
        if (v4 && dB && dT && dB.roll2) {
          // V4 §3.8: the same two-die tray — p1's die first, then p2's (the second one teeters)
          var d1 = bottom === 'p1' ? dB : dT, d2 = d1 === dB ? dT : dB, f1 = r.p1, f2 = r.p2;
          var roll = function (d, f, role, sd) {
            A().sound('dieThrow', { role: role });
            return d.roll2({ face: f, seed: sd, role: role, k: kk, rm: rm, size: dieSize, x0: 0, x1: 0, y0: dieSize * 1.3,
              onStep: function (i) { A().sound('dieTick', { i: i, role: role }); }, onBounce: function (q) { A().sound('dieClack', { k: q, role: role }); },
              onPhase: function (ph) { if (ph === 'teeter') A().sound('dieTeeter', { role: role }); } }).then(function () { A().sound('dieSettle', { role: role }); });
          };
          ps.push(roll(d1, f1, 'att', seed + n * 7).then(function () { return wait(150 * kk); }).then(function () { return roll(d2, f2, 'def', seed + n * 7 + 3); }));
        } else {
          if (dB) ps.push(dB.roll({ face: fb, seed: seed + n * 7, travel: 0, k: kk, reduced: rm, onStep: function (i) { A().sound('dieTick', { i: i }); } }));
          if (dT) ps.push(wait(rm ? 0 : 160 * kk).then(function () { return dT.roll({ face: ft, seed: seed + n * 7 + 3, travel: 0, k: kk, reduced: rm }); }));
        }
        return Promise.all(ps).then(function () {
          A().sound('land');
          var sb = fb + (du.bonus ? du.bonus[bottom] : 0), st = ft + (du.bonus ? du.bonus[top] : 0);
          lane.querySelector('.dd-you .dd-sum').textContent = fb + '+' + (du.bonus ? du.bonus[bottom] : 0) + ' = ' + sb;
          lane.querySelector('.dd-foe .dd-sum').textContent = ft + '+' + (du.bonus ? du.bonus[top] : 0) + ' = ' + st;
          if (!last || sb === st) {
            word.textContent = T('duel.again'); word.className = 'cine-word stroke z-clash on';
            A().sound('clash');
            return wait(1200 * (k || 1) * (rm ? 0.6 : 1));
          }
          return null;
        });
      });
    });
    return chain.then(function () {
      var wSide = du.winner, won = wSide === bottom;
      var wf = wSide === bottom ? fB : fT, lf = wSide === bottom ? fT : fB;
      word.textContent = !wSide ? T('res.draw') : (won || M.hotseat() ? T('fx.winner') : T('duel.lost'));
      word.className = 'cine-word stroke on z-' + (won || M.hotseat() ? 'hit' : 'miss');
      if (wSide) {
        if (!rm) {
          wf._body.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-24px) scale(1.12)', offset: 0.5 }, { transform: 'translateY(0) scale(1.06)' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'forwards' });
          lf.classList.add('lost');
          var r = wf.getBoundingClientRect(), rr = rootEl.getBoundingClientRect();
          var rays = h('div.duel-rays'); rays.style.left = (r.left - rr.left + r.width / 2) + 'px'; rays.style.top = (r.top - rr.top + r.height * 0.45) + 'px';
          stage.insertBefore(rays, stage.firstChild);
          burst(rootEl, r.left - rr.left + r.width / 2, r.top - rr.top + r.height * 0.3, 24, 'team-' + (wSide === bottom ? tmB : tmT));
        }
        A().sound(won || M.hotseat() ? 'victory' : 'defeat', { army: prev.players[wSide].army });
        // name the winning King and keep the "+5" on HIS side (it never crosses the loser's die: QA M5)
        var wk = wSide === bottom ? kb : kt, wDd = lane.querySelector(wSide === bottom ? '.dd-you' : '.dd-foe'), lDd = lane.querySelector(wSide === bottom ? '.dd-foe' : '.dd-you');
        prize.textContent = m3d ? T('duel.winsM3', { name: ui().charOf(wk, prev).name }) : T('duel.wins', { name: ui().charOf(wk, prev).name, n: du.prize || (D().DUEL_PRIZE || 5) });
        prize.classList.add('won');
        if (wDd) wDd.classList.add('won');
        if (lDd) lDd.classList.add('lost');
        var dc = centerOf(wDd);
        if (dc && !m3d) flyer('+' + (du.prize || 5), dc, { x: dc.x, y: dc.y - 110 }, 900 * (k || 1), 'pts');
        if (V && V.scoreTarget && V.scoreTarget(wSide) && V.scoreTarget(wSide).animate && !rm) V.scoreTarget(wSide).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 500, delay: 700 });
      }
      if (!v4) return wait((rm ? 1500 : 2000) * (k || 1));
      return wait(900 * (k || 1)).then(function () { return duelTap(rootEl, stage); });
    });
  }
  /** V4 §3.8: the Duel also ends on TAP TO CONTINUE (→ results) */
  function duelTap(rootEl, stage) {
    var desk = isDesk();
    var b = h('button.tap-btn.stroke.on', { type: 'button', 'data-testid': 'tap-continue', 'data-armed': '0' }, h('span', T(desk ? 'fx.continue' : 'fx.tap')), desk ? h('small', T('fx.enter')) : null);
    stage.appendChild(b);
    rootEl.classList.add('cine-v4');
    rootEl.dataset.phase = 'tap';
    A().sound('tapReady');
    return new Promise(function (resolve) {
      var armed = false, done = false, autoT = 0;
      var armT = setTimeout(function () { armed = true; b.dataset.armed = '1'; }, 350);
      setTimeout(function () { b.classList.add('pulse'); }, 600);
      var auto = (A().settings && A().settings.battleAuto) || 0;
      if (auto && !(BC.match.hotseat && BC.match.hotseat())) { var rg = h('span.tap-ring', { 'data-testid': 'tap-ring' }); rg.style.animationDuration = auto + 's'; b.appendChild(rg); autoT = setTimeout(function () { close(true); }, auto * 1000); }
      function key(e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') close(false); } }
      function close(force) {
        if (done || (!armed && !force)) return;
        done = true; clearTimeout(armT); clearTimeout(autoT);
        document.removeEventListener('keydown', key, true);
        TEST.cont = null; A().sound('tap'); resolve();
      }
      b.addEventListener('click', function (e) { e.stopPropagation(); close(false); });
      document.addEventListener('keydown', key, true);
      TEST.cont = function () { close(true); };
    });
  }

  // ================================================================== event playback
  /** ctx: {prev, state, view, action, byAI}. The board shows ctx.prev when this starts. */
  function play(events, ctx) {
    QUICK = false;
    var V = ctx.view, B = V && V.board;
    if (!B) { closeCur(); return Promise.resolve(); }
    var k = kOf();
    var chain = Promise.resolve();
    var combatIdx = events.map(function (e, i) { return e.t === 'combat' ? i : -1; }).filter(function (i) { return i >= 0; });
    var consumed = {};
    combatIdx.forEach(function (ci, n) {
      var endI = n + 1 < combatIdx.length ? combatIdx[n + 1] : events.length;
      for (var j = ci + 1; j < endI; j++) if (events[j].t !== 'turn' && !events[j].npc && !(events[j].t === 'elixir' && events[j].reason === 'turn')) consumed[j] = ci;   // round 5: an NPC's own step plays on its own
    });
    var running = function () { return BC.match && BC.match.whenRunning ? BC.match.whenRunning() : null; };
    /* a fight resolved on the board, no window (an NPC fight no human plays; Hybrid Auto's board fights with dice = true: a small
       d20 chip in each army's colour over attacker and defender shows the faces that decided it, 900 ms, the clock runs on) */
    function npcBoardFight(ev, ctx, related, moveIn, k) {
      var dice = arguments[5] === true;   // Hybrid Auto: a fight shown on the board with two d20 chips
      var sqEl = function (sq) { return B.squares ? B.squares[sq] : null; };
      var marks = [], chips = [];
      if (dice && !k) { B.setState(ctx.state); if (V.refreshChrome) V.refreshChrome(); return Promise.resolve(); }
      if (dice && B.overlay && B.xy && ev.faces && ev.faces.length) {
        var st0 = ctx.prev || ctx.state, sideOf = function (id) { var q = (st0.board || []).filter(function (x) { return x && x.id === id; })[0]; return q ? q.side : null; };
        [[ev.from, ev.faces[0], sideOf(ev.attId) || ev.side], [ev.to, ev.faces[1], sideOf(ev.defId)]].forEach(function (x, n) {
          if (x[1] == null || !x[0]) return;
          var r = B.xy(x[0]), tm = x[2] === 'p1' || x[2] === 'p2' ? ui().team(x[2], st0) : 'npc';
          var c = h('div.bf-dice' + (n ? '.def' : '.att'), { 'data-testid': 'bf-dice', 'data-team': tm, 'aria-hidden': 'true' }, h('b', String(x[1])));
          c.style.left = (r.x + B.sq / 2) + 'px'; c.style.top = (r.y - Math.round(B.sq * 0.12)) + 'px';
          B.overlay.appendChild(c); chips.push(c);
        });
      }
      B.lift(ev.attId, true);
      var m3a = BC.m3ui && BC.m3ui.arrow && BC.m3ui.active && BC.m3ui.active();
      var offArrow = null;                                               // V3 round 7: no arrow — the red squares as before
      if (m3a && BC.m3ui.claim) BC.m3ui.claim('result', 800);              // the result holds the one message slot
      [[ev.from, 'ai-from'], [ev.to, 'ai-target']].forEach(function (x) { var el = sqEl(x[0]); if (el) { el.classList.add(x[1]); marks.push([el, x[1]]); } });
      if (V.boardWrap) V.boardWrap.dataset.npcFight = '1';
      B.flash(ev.defId);
      var txt = ev.killedDef ? T('fx.ko') : (ev.dmgDef ? '−' + ev.dmgDef + ' ❤' : (ev.dmgAtt ? T('fx.miss') + ' −' + ev.dmgAtt + ' ❤' : T('fx.miss')));
      if (V.floatText) { try { V.floatText(ev.killedDef || ev.dmgDef ? ev.defId : ev.attId, txt, ev.killedDef ? 'v2f v2f-ko' : 'dmg'); } catch (e) { /* gone */ } }
      A().sound(ev.killedDef ? 'ko' : 'hit');
      return wait((dice ? 900 : 800) * Math.max(k || 0, 0.6)).then(function () {
        chips.forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
        if (offArrow) offArrow();
        marks.forEach(function (x) { x[0].classList.remove(x[1]); });
        if (V.boardWrap) delete V.boardWrap.dataset.npcFight;
        B.lift(ev.attId, false);
        B.setState(ctx.state);
        if (V.refreshChrome) V.refreshChrome();
        return moveIn && k ? B.hop(moveIn.id, moveIn.from, moveIn.to) : null;
      });
    }
    /* V5:field — two d20 over the squares, totals, lunge, impact, the result, the move-in hop (js/ui-field.js); the clock stays
       held ('cine', M.play) while this plays, so a fight never eats thinking time; then the K.O. winner moment on the board */
    function fieldFight(ev, ctx, related, moveIn, k) {
      closeCur();
      BC.field.attach(B, { mode: 'classic', hud: V });
      var pre = ev.npc && V.npcPreview ? V.npcPreview(ev, ctx) : Promise.resolve();
      return pre.then(function () { return BC.field.fight(ev, { mode: 'classic', speedK: k, state: ctx.state, prev: ctx.prev }); }).then(function (f) {
        B.setState(ctx.state);
        B.lift(ev.attId, false);
        if (V.refreshChrome) V.refreshChrome();
        if (ev.v2) v2Board(V, related, ctx);
        var victorId = ev.killedDef && !ev.killedAtt ? ev.attId : (ev.killedAtt && !ev.killedDef ? ev.defId : null);
        if (f && k && victorId && B.unitSq) {
          var vsq = B.unitSq(victorId), vp = null;
          (ctx.state.board || []).forEach(function (q) { if (q && q.id === victorId) vp = q; });
          if (vsq && vp) { try { winnerP = winner(vsq, 'ko', { id: victorId, team: ui().team(vp.side, ctx.state), view: V, army: ui().audioArmy(vp) }); } catch (e) { console.warn(e); } }
        }
        return null;
      });
    }
    var winnerP = null;
    events.forEach(function (ev, i) {
      chain = chain.then(running).then(function () {
        if (ev.t === 'move' && consumed[i] == null) {
          var p = B.hop(ev.id, ev.from, ev.to);
          return p.then(function () { B.lift(ev.id, false); });
        }
        if (ev.t === 'castle') {
          var kid = pieceIdAt(B, ev.king.from), rid = pieceIdAt(B, ev.rook.from);
          return Promise.all([kid ? B.hop(kid, ev.king.from, ev.king.to) : null, rid ? B.hop(rid, ev.rook.from, ev.rook.to, { sound: false }) : null])
            .then(function () { if (kid) B.lift(kid, false); });
        }
        if (ev.t === 'combat') {
          var related = [];
          Object.keys(consumed).forEach(function (j) { if (consumed[j] === i) related.push(events[+j]); });
          var moveIn = related.filter(function (x) { return x.t === 'move' && x.capture; })[0];
          // V3 round 5 (owner): an NPC against a piece no human plays resolves on the board — attacker lit, target flash,
          // a damage / K.O. float, ~0.8 s — no battle window. An NPC against the human's piece keeps the preview + window.
          var hum = (ctx.state && ctx.state.cfg && ctx.state.cfg.human) || ['p1'];
          if (fieldOn(ctx, ev)) return fieldFight(ev, ctx, related, moveIn, k);   // V5:field — the fight on the board (no window)
          if (ctx.window === 'board') return npcBoardFight(ev, ctx, related, moveIn, k, true);   // Hybrid Auto (AUTO on): dice on the board
          if (ev.npc && hum.indexOf(ev.defSide) < 0) return npcBoardFight(ev, ctx, related, moveIn, k);
          // V3 panel round: the window opens only when a human attacks or defends — an AI strike on an NPC resolves on the board
          if (ev.v === 4 && ctx.prev && ctx.prev.m3 && BC.m3ui && BC.m3ui.active && BC.m3ui.active()) {
            var dq = null; (ctx.prev.board || []).forEach(function (q) { if (q && q.id === ev.defId) dq = q; });
            var dSide = ev.defSide || (dq ? dq.side : null);
            if (hum.indexOf(ev.side) < 0 && hum.indexOf(dSide) < 0) return npcBoardFight(ev, ctx, related, moveIn, k);
          }
          // V3 round 5: an NPC strike shows who strikes whom first (the AI-preview look), then the battle window
          var pre = ev.npc && V.npcPreview ? V.npcPreview(ev, ctx) : Promise.resolve();
          return pre.then(function () { QUICK = !!(ctx.quick && ctx.window === 'full'); return cinematic(ev, ctx, related); }).then(function (res) {
            QUICK = false;
            B.setState(ctx.state);
            B.lift(ev.attId, false);
            if (V.refreshChrome) V.refreshChrome();
            /* V52:speed — the K.O. move-in hop and the winner moment play on the board WHILE the turn moves on (they used to
               hold it ~1 s: hop 440 ms + up to 600 ms of winner moment before the AI could start / the board unlocked) */
            var after = moveIn && k ? B.hop(moveIn.id, moveIn.from, moveIn.to) : Promise.resolve();
            after.then(function () {
              if (ev.v2) v2Board(V, related, ctx);                         // V2 §3–§4: rank / fame / Slayer / pips / Last stand / Banner (after the move-in hop)
              if (!res || !k) return null;
              var zone = res.zone, victorId = res.deathDef ? ev.attId : (res.deathAtt ? ev.defId : null);
              var team = function (id) { var pc = ctx.state.board.filter(function (q) { return q && q.id === id; })[0]; return pc ? ui().team(pc.side, ctx.state) : 'tk'; };
              var sqOf = function (id) { return B.unitSq ? B.unitSq(id) : null; };
              if (victorId) winnerP = winner(sqOf(victorId), 'ko', { id: victorId, team: team(victorId), view: V, army: ui().audioArmy(BC.input.pieceAt(ctx.state, sqOf(victorId)) || {}) });
              else if (zone === 'hit' || zone === 'crit') winnerP = winner(sqOf(ev.attId), 'hit', { id: ev.attId, team: team(ev.attId), view: V });
              else if (zone === 'miss') winnerP = winner(sqOf(ev.defId), 'miss', { id: ev.defId, ids: [ev.defId], view: V });
              else winnerP = winner(sqOf(ev.attId), 'clash', { id: ev.attId, ids: res.kind === 'backfire' ? [ev.attId] : [ev.attId, ev.defId], view: V });
              return null;
            }).catch(function (e) { console.warn(e); });
            return null;
          });
        }
        if (ev.t === 'duel' || ev.t === 'timeUp') return null;          // played by BC.fx.timeUp
        if (ev.t === 'promote' && consumed[i] == null) { B.setState(ctx.state); B.pop(ev.id); A().sound('star'); return wait(240 * k); }
        if (ev.t === 'heal' && consumed[i] == null && V.floatText) { V.floatText(ev.id, '+' + ev.amount + ' ❤', 'heal'); return null; }
        if (ev.t === 'damage' && consumed[i] == null && V.floatText) { V.floatText(ev.id, '−' + ev.amount + ' ❤', 'dmg'); return null; }
        if (ev.t === 'death' && consumed[i] == null) { B.flash(ev.id); return wait(200 * k); }
        return null;
      });
    });
    return chain.then(function () {
      B.setState(ctx.state);
      closeCur();
      try { promoAnnounce(events, ctx); } catch (e) { console.warn(e); }
      /* the board takes taps at once; when the AI moves next it waits for the winner moment to settle a little */
      var next = ctx.state && !ctx.state.over && BC.match && BC.match.isHuman && !BC.match.isHuman(ctx.state.turn);
      var ww = ((TS() || {}).after || {}).winnerWait || 0;          // V52:speed — the AI's own think floor is the pause now
      if (winnerP && next && !reduced() && ww > 0) return Promise.race([winnerP, wait(ww)]);
      return null;
    });
  }
  /** owner round 2: a promotion is announced — the piece's new figure, the new class glyph, «Promoted! Name becomes a Queen»
   *  (a pawn reaching the last rank, a V2 Legend crowned Queen, a V3 rank-3 class choice). Taps through; leaves by itself. */
  var PA_T = null;
  function promoAnnounce(evs, ctx) {
    var seen = {}, list = [];
    (evs || []).forEach(function (ev) { if ((ev.t === 'promote' || ev.t === 'm3promo') && ev.cls && ev.id && !seen[ev.id]) { seen[ev.id] = 1; list.push(ev); } });
    if (!list.length || !ctx || !ctx.state || typeof document === 'undefined') return null;
    var ev = list[list.length - 1], s = ctx.state, p = null;
    (s.board || []).forEach(function (x) { if (x && x.id === ev.id) p = x; });
    if (!p) return null;
    var ch = ui().charOf(p, s), tm = ui().team(p.side, s), k = kOf();
    var old = document.querySelector('.promo-ann'); if (old && old.parentNode) old.parentNode.removeChild(old);
    if (PA_T) clearTimeout(PA_T);
    var g = h('span.pa-gly', { 'aria-hidden': 'true' }); if (BC.glyphs) BC.glyphs.put(g, BC.glyphs.svg(p.cls, tm)); else g.textContent = p.cls;
    var bottom = BC.match && BC.match.bottomSide ? BC.match.bottomSide() : 'p1';
    var el = h('div.promo-ann' + (p.side === bottom ? '.own' : '.foe'), { 'data-testid': 'promo-ann', 'data-cls': p.cls, 'data-team': tm, role: 'status', 'aria-live': 'polite' },
      h('span.pa-fig', h('img.pa-art', { src: ch.art, alt: '' }), g),
      h('span.pa-t', h('b.pa-h.stroke', T('promo.ann')), h('span.pa-s.stroke-sm', T('promo.ann.to', { name: ch.name, cls: T('cls.' + p.cls) }))));
    document.body.appendChild(el);
    A().sound('promote'); A().haptic([15, 30, 15]);
    var gone = function () { if (PA_T) clearTimeout(PA_T); PA_T = null; if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); gone(); });
    PA_T = setTimeout(gone, Math.max(1400, 2600 * (k || 0.5)));
    return el;
  }
  function pieceIdAt(B, sq) {
    var found = null;
    Object.keys(B.units || {}).forEach(function (id) { if (B.units[id].sqName === sq) found = id; });
    return found;
  }

  return { fx: { play: play, preRoll: preRoll, aiWheels: aiWheels, wheelF: wheelF, wheelLay: wheelLay, wheelAt: wheelAt, wheelFlip: wheelFlip, brakeDelta: brakeDelta, WHEEL: WHEEL,
    m4Key: m4Key, m4LineKey: m4LineKey, timeline4: timeline4, M4_T: M4_T, M3_READ: { skip: M3_SKIP_READ, min: M3_MIN_READ, tap: M3_TAP_READ, aim: M3_AI_AIM }, M3_TAP: M3_TAP, m3Pace: m3Pace, minorBattle: minorBattle, whyText: whyText, DECEIT: DECEIT, promoAnnounce: promoAnnounce, closeAll: closeAll, screenState: scrState, timeUp: timeUp, winner: winner, cinematic: cinematic, scaleRoll: scaleRoll, buildScale: buildScale, stamp: stamp,
    burst: burst, shake: shake, flyer: flyer, DIAL: DIAL, stopIdle: stopIdle, dialPos: dialPos, inGold: inGold, hopPlan: hopPlan, zonesFor: zonesFor, zonesOf: zonesOf, ARC: ARC, PERIOD: PERIOD, fOf: fOf, fitWord: fitWord, _test: TEST,
    current: function () { return CUR; }, timeline: timeline, groupOf: groupOf, tradeOf: tradeOf, stripInfo: stripInfo, chipsOf: chipsOf, headOf: headOf,
    fieldOn: fieldOn, VFX_KIND: VFX_KIND, VFX_ART: VFX_ART, armySlot: armySlot, supAimOf: supAimOf, vfxSprite: vfxSprite, hitRect: hit } };       // V5:battle pure parts
});
