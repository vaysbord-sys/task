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
  function isDesk() { return typeof window !== 'undefined' && window.innerWidth >= 1000 && window.innerHeight >= 600; }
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
    var dx = to.x - from.x, dy = to.y - from.y;
    var an = el.animate([
      { transform: 'translate(' + from.x + 'px,' + from.y + 'px) translate(-50%,-50%) scale(.6)', opacity: 0 },
      { transform: 'translate(' + (from.x + dx * 0.3) + 'px,' + (from.y + dy * 0.3 - 60) + 'px) translate(-50%,-50%) scale(1.2)', opacity: 1, offset: 0.3 },
      { transform: 'translate(' + to.x + 'px,' + to.y + 'px) translate(-50%,-50%) scale(.7)', opacity: 0.9 }
    ], { duration: ms || 420, easing: 'cubic-bezier(.45,0,.55,1)' });
    return an.finished.catch(function () {}).then(function () { if (el.parentNode) el.parentNode.removeChild(el); });
  }
  function centerOf(el) {
    if (!el) return null;
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : el;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function badgeEl(kind, n, cls) {
    var s = h('span.ri' + (cls ? '.' + cls : ''));
    if (BC.glyphs) s.innerHTML = BC.glyphs.badge(kind, n || 0);
    return s;
  }
  function glyphEl(cls, team, size) {
    var s = h('span.pl-gly');
    if (BC.glyphs) s.innerHTML = BC.glyphs.svg(cls, team, size);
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
        timers.push(setTimeout(finish, endMs * k));
      });
    };
    function exec(it) { if (it.ran) return; it.ran = true; try { it.fn(false); } catch (e) { console.error(e); } }
    function finish() { if (done) return; done = true; timers.forEach(clearTimeout); if (endCb) endCb(); }
    self.skip = function () {
      if (done) return;
      timers.forEach(clearTimeout);
      items.forEach(function (it) { if (!it.ran) { it.ran = true; if (!it.skippable) { try { it.fn(true); } catch (e) { console.error(e); } } } });
      finish();
    };
    return self;
  }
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
  var TEST = {};                  // test hooks: holdF(), release(f)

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
  function fOf(ms) { var p = (ms % PERIOD) / (PERIOD / 2); return p <= 1 ? p : 2 - p; }
  function kOf() { var k = A().speedK(); return k || 0; }

  /** V3 §9.2: the human's pre-roll half. Resolves {special, power} (or {cancel:true}); the battle screen stays open. */
  function preRoll(ctx) {
    var s = ctx.state, k = kOf();
    var P = s.players[ctx.side || s.turn];
    var canSp = !!(E().canSpecial ? E().canSpecial(s, ctx.side || s.turn) : (P.elixir >= 5));
    if (k === 0) return Promise.resolve({ special: false, power: false });
    closeCur();
    var C = build(s, ctx.from, ctx.to, ctx.view, { chooser: canSp, human: true });
    if (!C) return Promise.resolve({ special: false, power: false });
    CUR = C; C.human = true;
    return intro(C).then(function () { return holdPhase(C); });
  }
  /** intro: squash, scrim, fighters slide in, plates, cry bubble, strip rises; chooser + HOLD at 600 */
  function intro(C, auto) {
    var k = kOf(), rm = reduced(), V = C.view;
    var att = C.att, army = ui().audioArmy(att);
    C.phase = 'intro'; C.root.dataset.phase = 'intro';
    A().sound('attack', { army: army, piece: att, cls: att.cls }); A().haptic(12);
    if (V && V.board) V.board.squash(att.id);
    var skipped = false;
    C.skipIntro = function () { skipped = true; };
    function at(ms) { return skipped ? Promise.resolve() : wait((rm ? ms * 0.5 : ms) * k); }
    var cryDone = false;
    return at(60).then(function () {
      C.root.classList.add('in');
      return at(40);
    }).then(function () {
      C.root.classList.add('show-f'); A().sound('whoosh');
      return at(200);
    }).then(function () {
      C.root.classList.add('show-p');
      return at(50);
    }).then(function () {
      if (C.cry.text) C.bubble.classList.add('on');
      if (cries()) A().sound('cry', { voice: C.cry.voice, army: army });
      setTimeout(function () { C.bubble.classList.add('out'); cryDone = true; }, (rm ? 1200 : 1350) * (k || 1));
      if (C.special && !C.human) { stamp(C.stage, T('fx.special'), 'special', 700); A().sound('perfect'); }
      return at(100);
    }).then(function () {
      C.root.classList.add('show-s');
      return at(150);
    }).then(function () {
      C.root.classList.add('show-h');
      void cryDone;
    });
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
          C.ghost.textContent = inArc ? '→ ' + Math.round(C.oddsNow(true).hit * 100) + '%' : '';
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
      var seed = ((ctx.state.cfg.seed >>> 0) ^ (ctx.prev.ply * 2654435761) ^ 0xD20) >>> 0;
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
        C.sub.textContent = T('fx.ko'); C.sub.classList.add('on');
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
    if (CUR && CUR.root && CUR.root.parentNode) CUR.root.parentNode.removeChild(CUR.root);
    CUR = null;
  }

  /** the combat face-off. ctx: {prev, state, view, byAI}; related = the events of the same action */
  function cinematic(ev, ctx, related) {
    var k = kOf();
    if (k === 0) { closeCur(); return Promise.resolve(null); }
    var C = CUR && CUR.from === ev.from && CUR.to === ev.to && CUR.root.parentNode ? CUR : null;
    var first;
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

  // ================================================================== winner moment (V3 §3.6): on the board, non-blocking
  var CONF_COLORS = { tk: ['#A78BFA', '#7C3AED', '#FFC93C', '#FF7A1A', '#FFFFFF'], mr: ['#FFD08A', '#FF9F1C', '#FFC93C', '#FF7A1A', '#FFFFFF'], cn: ['#6EE7B7', '#1FA463', '#FFC93C', '#FF7A1A', '#FFFFFF'] };
  function winner(sq, kind, o) {
    o = o || {};
    var V = o.view || (BC.match && BC.match.view), B = V && V.board;
    if (!B || !sq || !B.squares[sq]) return Promise.resolve();
    var rm = reduced(), k = kOf();
    if (k === 0) return Promise.resolve();
    var layer = B.fxLayer || B.overlay, S = B.sq, p = B.xy(sq), cx = p.x + S / 2, cy = p.y + S / 2;
    var id = o.id || null;
    var team = o.team || 'tk';
    if (kind === 'miss' || kind === 'clash') {
      (o.ids || [id]).forEach(function (pid) {
        var sq2 = pid && B.unitSq ? B.unitSq(pid) : sq; if (!sq2) return;
        var q = B.xy(sq2), pu = h('div.win-pulse.k-' + (kind === 'miss' ? 'shield' : 'drop'));
        pu.innerHTML = BC.glyphs ? BC.glyphs.badge(kind === 'miss' ? 'shield' : 'drop', 0) : '';
        pu.style.left = (q.x + S / 2) + 'px'; pu.style.top = (q.y + S * 0.35) + 'px';
        layer.appendChild(pu);
        setTimeout(function () { pu.remove(); }, rm ? 400 : 650);
      });
      return wait(rm ? 400 : 600);
    }
    var glow = h('div.win-glow' + (kind === 'ko' ? '' : '.mini'));
    glow.style.left = cx + 'px'; glow.style.top = cy + 'px';
    glow.style.setProperty('--s', S + 'px');
    layer.appendChild(glow);
    var fig = id && B.unitFig ? B.unitFig(id) : null, ue = id && B.unitEl ? B.unitEl(id) : null;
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
      var rays = h('div.win-rays');
      rays.style.left = cx + 'px'; rays.style.top = cy + 'px';
      rays.style.setProperty('--s', S + 'px');
      layer.appendChild(rays);
      var tag = h('div.win-tag.stroke-sm', T('fx.winner'));
      tag.style.left = cx + 'px'; tag.style.top = (p.y - S * 0.12) + 'px';
      layer.appendChild(tag);
      var cols = CONF_COLORS[team] || CONF_COLORS.tk;
      for (var i = 0; i < 28; i++) {
        var c = h('i.confetti' + (i % 5 === 0 ? '.star' : ''));
        c.style.background = i % 5 === 0 ? '' : cols[i % cols.length];
        c.style.left = cx + 'px'; c.style.top = cy + 'px';
        layer.appendChild(c);
        var ang = (-60 - Math.random() * 60) * Math.PI / 180, v = 380 + Math.random() * 240, life = 950 + Math.random() * 200, g = 1500, frames = [];
        var spin = (Math.random() * 2 - 1) * 900;
        for (var f = 0; f <= 10; f++) {
          var t = (f / 10) * life / 1000;
          var x = Math.cos(ang) * v * t, y = Math.sin(ang) * v * t + 0.5 * g * t * t;
          frames.push({ transform: 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (spin * t).toFixed(0) + 'deg)', opacity: f >= 7.5 ? Math.max(0, 1 - (f - 7.5) / 2.5) : 1 });
        }
        var an = c.animate(frames, { duration: life, easing: 'linear' });
        an.onfinish = (function (el) { return function () { el.remove(); }; })(c);
        setTimeout((function (el) { return function () { el.remove(); }; })(c), life + 60);
      }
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
    var prev = ctx.prev, M = BC.match, bottom = M.bottomSide(), top = bottom === 'p1' ? 'p2' : 'p1';
    var host = V.root || document.body;
    var rootEl = h('div.cine.cine-v3.timeup', { 'data-testid': 'timeup', 'data-phase': 'time' });
    if (rm) rootEl.classList.add('rm');
    rootEl.appendChild(h('div.cine-scrim'));
    var stage = h('div.cine-stage');
    rootEl.appendChild(stage);
    host.appendChild(rootEl);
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
      var sheet = h('div.tally', { 'data-testid': 'tally' }, h('div.tally-title.stroke', T('tally.title')));
      var cols = h('div.tally-cols');
      var rows = [];
      [bottom, top].forEach(function (side) {
        var army = prev.players[side].army, list = (tu.captured && tu.captured[side]) || [];
        var tm = ui().team(side, prev);
        var col = h('div.tally-col', { 'data-team': tm, 'data-side': side },
          h('div.tc-name.stroke-sm', M.hotseat() || side !== bottom ? ui().armyLabel(army) : T('match.you')));
        var chips = h('div.tc-chips');
        if (!list.length) chips.appendChild(h('span.tc-none', T('tally.none')));
        list.forEach(function (c) {
          var chip = h('span.tc-chip', glyphEl(c.cls, ui().team(side === 'p1' ? 'p2' : 'p1', prev), 22), h('b', String(c.pts)));
          chips.appendChild(chip); rows.push({ el: chip, side: side, pts: c.pts });
        });
        var sub = h('div.tc-sub', h('span', T('tally.subtotal')), h('b.stroke-sm', { 'data-testid': 'tally-' + side }, '0'));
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
        Object.keys(colOf).forEach(function (sd) { colOf[sd]._sub.textContent = String(tu.material[sd]); });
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
    rootEl.dataset.phase = 'duel';
    rootEl.classList.add('duel');
    var tmB = ui().team(bottom, prev), tmT = ui().team(top, prev);
    rootEl.dataset.you = tmB; rootEl.dataset.foe = tmT;
    var p1pct = Math.round((du.odds ? du.odds.p1 : 0.5) * 100), pct = { p1: p1pct, p2: 100 - p1pct };
    var title = h('div.duel-title.stroke', T('duel.title'));
    var prize = h('div.duel-prize.stroke-sm', T('duel.prize', { n: du.prize || (D().DUEL_PRIZE || 5) }));
    var fB = fighter(ui().charOf(kb, prev), kb, 'f-you', tmB), fT = fighter(ui().charOf(kt, prev), kt, 'f-foe', tmT);
    function kPlate(kp, side, tm, cls) {
      var ch = ui().charOf(kp, prev), b = du.bonus ? du.bonus[side] : 0;
      return h('div.plate.' + cls, { 'data-team': tm, 'data-testid': 'duel-plate-' + side },
        h('div.pl-name.stroke', glyphEl('K', tm, 24), h('span', ch.name)),
        h('div.pl-hp', ui().hearts(kp.hp, kp.maxHp, 'pl-hearts'), h('b.pl-hpn', kp.hp + '/' + kp.maxHp), kp.stars ? ui().stars(Math.min(3, kp.stars), 3, 'pl-stars') : null),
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
        if (dB) ps.push(dB.roll({ face: fb, seed: seed + n * 7, travel: 0, k: kk, reduced: rm, onStep: function (i) { A().sound('dieTick', { i: i }); } }));
        if (dT) ps.push(wait(rm ? 0 : 160 * kk).then(function () { return dT.roll({ face: ft, seed: seed + n * 7 + 3, travel: 0, k: kk, reduced: rm }); }));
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
        prize.textContent = T('duel.wins', { name: ui().charOf(wk, prev).name, n: du.prize || (D().DUEL_PRIZE || 5) });
        prize.classList.add('won');
        if (wDd) wDd.classList.add('won');
        if (lDd) lDd.classList.add('lost');
        var dc = centerOf(wDd);
        if (dc) flyer('+' + (du.prize || 5), dc, { x: dc.x, y: dc.y - 110 }, 900 * (k || 1), 'pts');
        if (V && V.scoreTarget && V.scoreTarget(wSide) && V.scoreTarget(wSide).animate && !rm) V.scoreTarget(wSide).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 500, delay: 700 });
      }
      return wait((rm ? 1500 : 2000) * (k || 1));
    });
  }

  // ================================================================== event playback
  /** ctx: {prev, state, view, action, byAI}. The board shows ctx.prev when this starts. */
  function play(events, ctx) {
    var V = ctx.view, B = V && V.board;
    if (!B) { closeCur(); return Promise.resolve(); }
    var k = kOf();
    var chain = Promise.resolve();
    var combatIdx = events.map(function (e, i) { return e.t === 'combat' ? i : -1; }).filter(function (i) { return i >= 0; });
    var consumed = {};
    combatIdx.forEach(function (ci, n) {
      var endI = n + 1 < combatIdx.length ? combatIdx[n + 1] : events.length;
      for (var j = ci + 1; j < endI; j++) if (events[j].t !== 'turn' && !(events[j].t === 'elixir' && events[j].reason === 'turn')) consumed[j] = ci;
    });
    var running = function () { return BC.match && BC.match.whenRunning ? BC.match.whenRunning() : null; };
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
          return cinematic(ev, ctx, related).then(function (res) {
            B.setState(ctx.state);
            B.lift(ev.attId, false);
            if (V.refreshChrome) V.refreshChrome();
            var after = moveIn && k ? B.hop(moveIn.id, moveIn.from, moveIn.to) : Promise.resolve();
            return after.then(function () {
              if (!res || !k) return null;
              var zone = res.zone, victorId = res.deathDef ? ev.attId : (res.deathAtt ? ev.defId : null);
              var team = function (id) { var pc = ctx.state.board.filter(function (q) { return q && q.id === id; })[0]; return pc ? ui().team(pc.side, ctx.state) : 'tk'; };
              var sqOf = function (id) { return B.unitSq ? B.unitSq(id) : null; };
              if (victorId) winnerP = winner(sqOf(victorId), 'ko', { id: victorId, team: team(victorId), view: V, army: ui().audioArmy(BC.input.pieceAt(ctx.state, sqOf(victorId)) || {}) });
              else if (zone === 'hit' || zone === 'crit') winnerP = winner(sqOf(ev.attId), 'hit', { id: ev.attId, team: team(ev.attId), view: V });
              else if (zone === 'miss') winnerP = winner(sqOf(ev.defId), 'miss', { id: ev.defId, ids: [ev.defId], view: V });
              else winnerP = winner(sqOf(ev.attId), 'clash', { id: ev.attId, ids: [ev.attId, ev.defId], view: V });
              return null;
            });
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
      /* the board takes taps at once; when the AI moves next it waits for the winner moment to settle a little */
      var next = ctx.state && !ctx.state.over && BC.match && BC.match.isHuman && !BC.match.isHuman(ctx.state.turn);
      if (winnerP && next && !reduced()) return Promise.race([winnerP, wait(600)]);
      return null;
    });
  }
  function pieceIdAt(B, sq) {
    var found = null;
    Object.keys(B.units || {}).forEach(function (id) { if (B.units[id].sqName === sq) found = id; });
    return found;
  }

  return { fx: { play: play, preRoll: preRoll, timeUp: timeUp, winner: winner, cinematic: cinematic, scaleRoll: scaleRoll, buildScale: buildScale, stamp: stamp,
    burst: burst, shake: shake, flyer: flyer, hopPlan: hopPlan, zonesFor: zonesFor, zonesOf: zonesOf, ARC: ARC, PERIOD: PERIOD, fOf: fOf, _test: TEST,
    current: function () { return CUR; } } };
});
