/* ui-fx.js — event playback and the battle cinematic (REDESIGN.md §5, §3.6).
   The engine resolves first; every animation here is a pure function of the event list, so a skip never desyncs.
   Exports BC.fx.play(events, ctx), BC.fx.scaleRoll(el, {need, face, army, speed}), BC.fx.stamp, BC.fx.burst, BC.fx.shake. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function T(k, v) { return BC.ui.T(k, v); }
  var ZONE_OF = { riposte: 'miss', repelled: 'miss', clash: 'clash', hit: 'hit', cut: 'crit' };
  var WORD = { miss: 'fx.miss', clash: 'fx.clash', hit: 'fx.hit', crit: 'fx.crit' };
  var OUT_CUE = { miss: 'miss', clash: 'clash', hit: 'hit', crit: 'crit' };
  var HAPTIC = { miss: 10, clash: [40, 30, 40], hit: 35, crit: [30, 30, 60] };

  function reduced() { return A().reducedMotion(); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ================================================================== small effects
  /** spark burst at (x,y) inside parent (absolute coords of parent) */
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
  /** a chunky stroked stamp in the middle of host (YOUR TURN, army name, …) */
  function stamp(host, text, cls, ms) {
    if (!host) return Promise.resolve();
    var k = A().speedK();
    if (k === 0) return Promise.resolve();
    var el = ui().h('div.stamp.stroke' + (cls ? '.' + cls : ''), text);
    host.appendChild(el);
    var D = Math.round((ms || 900) * (k || 1));
    var an = el.animate([
      { transform: 'translate(-50%,-50%) scale(1.8)', opacity: 0, easing: 'cubic-bezier(.17,.89,.32,1.49)' },
      { transform: 'translate(-50%,-50%) scale(.92)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.26 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.8, easing: 'ease-in' },
      { transform: 'translate(-50%,-62%) scale(1)', opacity: 0 }
    ], { duration: D, easing: 'linear' });
    return an.finished.catch(function () {}).then(function () { if (el.parentNode) el.parentNode.removeChild(el); });
  }
  /** "+2 👑" style flyer from one client point to another */
  function flyer(text, from, to, ms, cls) {
    if (reduced() || !from || !to) return Promise.resolve();
    var el = ui().h('div.flyer.stroke' + (cls ? '.' + cls : ''), text);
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
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  // ================================================================== the scale (§2.2, §5)
  /** zones: 20 entries 'miss'|'clash'|'hit'|'crit'. Returns {el, cells, gem, row, land(face), place(i), labels} */
  function buildScale(zones, o) {
    o = o || {};
    var h = ui().h;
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
    // zone words over zones ≥ 2 cells wide (CRIT shows ★); numbers only on the first HIT face and the landed face
    if (!o.plain) {
      var runs = [], cur = null;
      zones.forEach(function (z, i) { if (!cur || cur.z !== z) { cur = { z: z, a: i, b: i }; runs.push(cur); } else cur.b = i; });
      /* labels are centred on their zone; when two would touch (a 2-cell MISS beside a 2-cell CLASH on a small screen),
         the less important one goes: CLASH > HIT > MISS. Widths are estimated in twentieths of the scale. */
      var PRI = { clash: 3, hit: 2, miss: 1, crit: 4 };
      var cellPx = (o.widthPx || 340) / 20;
      var labs = runs.map(function (r) {
        var width = r.b - r.a + 1, lbl = r.z === 'crit' ? '★' : T('zone.' + r.z);
        var half = (lbl.length * 8.9 + 6) / cellPx / 2, mid = r.a + width / 2;
        return { r: r, lbl: lbl, a: mid - half, b: mid + half, mid: mid, keep: r.z === 'crit' || width >= 2 };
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
    S.land = function (face) {
      S.place(face, false);
      gem.classList.add('landed');
      cells.forEach(function (c, i) { c.classList.toggle('dim', i !== face - 1); c.classList.toggle('landed', i === face - 1); });
      if (!reduced() && gem.animate) gem.animate([{ transform: 'translate(-50%,0) scale(1.3)' }, { transform: 'translate(-50%,0) scale(1)' }], { duration: 120 });
      if (!nums.querySelector('.cn.land') && !o.plain) {
        var n = h('span.cn.land', String(face));
        n.style.left = ((face - 0.5) / 20 * 100) + '%';
        var first = nums.querySelector('.cn.first');
        if (first && Math.abs(parseInt(first.textContent, 10) - face) <= 1) first.style.display = 'none';
        nums.appendChild(n);
      }
    };
    return S;
  }
  /** 18 hops over three left-to-right sweeps; intervals grow 25 → 85 ms (scaled to fit 800 ms); last hop = face */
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

  // ================================================================== timeline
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
    /** jump to the final frame: run what has not run (skippable hops are dropped) */
    self.skip = function () {
      if (done) return;
      timers.forEach(clearTimeout);
      items.forEach(function (it) { if (!it.ran) { it.ran = true; if (!it.skippable) { try { it.fn(true); } catch (e) { console.error(e); } } } });
      finish();
    };
    self.done = function () { return done; };
    return self;
  }

  /** Space / Enter / Escape skip a cinematic (keyboard players); the key never reaches the match screen */
  function skipKeys(TL) {
    function onKey(e) {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); TL.skip(); }
    }
    document.addEventListener('keydown', onKey, true);
    return function () { document.removeEventListener('keydown', onKey, true); };
  }

  // ================================================================== cinematic (§5)
  function zonesFor(prev, ev) {
    var zones = [], o = null;
    try { o = BC.engine.odds(prev, ev.from, ev.to, ev.strike ? { strike: ev.strike } : {}); } catch (e) { o = null; }
    if (o && o.faces) {
      var byFace = {};
      Object.keys(o.faces).forEach(function (b) { o.faces[b].forEach(function (f) { byFace[f] = ZONE_OF[b] || 'miss'; }); });
      for (var f = 1; f <= 20; f++) zones.push(byFace[f] || 'miss');
    } else {
      for (var g = 1; g <= 20; g++) { var t = g + (ev.mod || 0); zones.push(g === 1 ? 'miss' : g === 20 ? 'crit' : t <= 4 ? 'miss' : t <= 6 ? 'clash' : 'hit'); }
    }
    var hit = o ? Math.round(o.hit * 100) : Math.round((zones.filter(function (z) { return z === 'hit' || z === 'crit'; }).length / 20) * 100);
    return { zones: zones, hit: hit };
  }
  function cardName(id) {
    var k = 'card.' + id + '.name', s = T(k);
    if (s !== k) return s;
    var c = BC.data.card && BC.data.card(id);
    return c ? c.name : id;
  }
  function cardIdByName(name) {
    var c = (BC.data.CARDS || []).filter(function (x) { return x.name === name; })[0];
    return c ? c.id : null;
  }
  function reasonChips(ev) {
    var out = [];
    (ev.breakdown || []).forEach(function (b) {
      var v = b.value, p = Math.abs(v) * 5, s = v >= 0 ? '+' : '−', txt = null, pri = 5;
      if (b.kind === 'stars') { txt = T('chip.star', { p: p }); pri = 2; }
      else if (b.kind === 'atk') { txt = T('chip.aim', { p: p }); pri = 4; }
      else if (b.kind === 'grd') { txt = T('chip.guard', { p: p }); pri = 4; }
      else if (b.kind === 'level') { txt = T('chip.level', { s: s, p: p }); pri = 3; }
      else if (b.kind === 'card' || b.kind === 'spell' || b.kind === 'skill') {
        var id = b.kind === 'card' && ev.strike ? ev.strike : cardIdByName(b.label);
        txt = T('chip.card', { name: id ? cardName(id) : b.label, s: s, p: p }); pri = 1;
      }
      if (txt) out.push({ txt: txt, pri: pri, good: v > 0 });
    });
    if (ev.strike && !out.some(function (c) { return c.pri === 1; })) out.push({ txt: T('fx.cardOn', { name: cardName(ev.strike) }), pri: 0, good: true });
    out.sort(function (a, b) { return a.pri - b.pri; });
    return out.slice(0, 2);
  }
  function plate(ch, piece, cls) {
    var h = ui().h;
    return h('div.plate.' + cls,
      h('div.pl-name.stroke', ch.name),
      h('div.pl-title', ch.title),
      ui().hearts(piece.hp, piece.maxHp, 'pl-hearts'));
  }
  function fighter(ch, piece, cls, team) {
    var h = ui().h;
    var f = h('div.fighter.' + cls, { 'data-team': team, 'data-cls': piece.cls });
    f.appendChild(h('div.f-shadow'));
    var body = h('div.f-body');
    var img = h('img.f-img', { src: ch.art, alt: '' });
    body.appendChild(img);
    f.appendChild(body);
    f._img = img; f._body = body;
    if (ch.shade) f.classList.add('shade');
    if (ch.rival) f.classList.add('rival');
    return f;
  }

  /** the combat face-off. ctx: {prev, state, view, byAI}; related = the events of the same action */
  function cinematic(ev, ctx, related) {
    var k = A().speedK();
    if (k === 0) return Promise.resolve();
    var h = ui().h, V = ctx.view, prev = ctx.prev, E = BC.engine;
    var att = prev.board[E._.I(prev, ev.from)], def = prev.board[E._.I(prev, ev.to)];
    if (!att || !def) return Promise.resolve();
    var bottom = BC.match.bottomSide();
    var you = att.side === bottom ? att : def, foe = you === att ? def : att;
    var youIsAtt = you === att;
    var chYou = ui().charOf(you, prev), chFoe = ui().charOf(foe, prev);
    var tmYou = ui().team(you.side, prev), tmFoe = ui().team(foe.side, prev);
    var zinfo = zonesFor(prev, ev), zone = ZONE_OF[ev.band] || 'miss';
    var armyAtt = ui().audioArmy(att), armyDef = ui().audioArmy(def);
    var armourHit = related.some(function (x) { return x.t === 'armourCrack' && x.id === def.id; });
    var starEv = related.filter(function (x) { return x.t === 'star'; })[0];
    var deathDef = related.filter(function (x) { return x.t === 'death' && x.id === def.id; })[0];
    var deathAtt = related.filter(function (x) { return x.t === 'death' && x.id === att.id; })[0];
    var lethal = !!(deathDef || deathAtt);
    var rm = reduced();

    // ---- DOM
    var root = h('div.cine', { 'data-testid': 'cinematic', 'data-phase': 'intro', role: 'dialog', 'aria-label': T(WORD[zone]) });
    root.classList.add(youIsAtt ? 'you-att' : 'foe-att');
    root.dataset.you = tmYou; root.dataset.foe = tmFoe;
    var scrim = h('div.cine-scrim');
    var fYou = fighter(chYou, you, 'f-you', tmYou), fFoe = fighter(chFoe, foe, 'f-foe', tmFoe);
    var pYou = plate(chYou, you, 'p-you'), pFoe = plate(chFoe, foe, 'p-foe');
    var word = h('div.cine-word.stroke.z-' + zone, T(WORD[zone]));
    var sub = h('div.cine-sub.stroke', T('fx.ko'));
    var vw = window.innerWidth, desk = vw >= 1000 && window.innerHeight >= 600;
    var S = buildScale(zinfo.zones, { team: ui().team(att.side, prev), widthPx: desk ? 800 : Math.min(360, vw - 30) });
    var chips = h('div.cine-chips');
    reasonChips(ev).forEach(function (c) { chips.appendChild(h('span.rchip' + (c.good ? '.good' : '.bad'), c.txt)); });
    var label = h('div.cine-hit.stroke', T('fx.hitChance', { p: zinfo.hit }));
    var scaleBox = h('div.cine-scalebox', chips, S.el, label);
    if (BC.match.guide && BC.match.guide.captionNeed) {
      BC.match.guide.captionNeed = false;
      var need = zinfo.zones.indexOf('hit') + 1;
      scaleBox.insertBefore(h('div.cine-need', T('fx.need', { n: need || 7 })), scaleBox.firstChild);
    }
    // a Boost card pops in over the scale and shrinks into its reason chip
    var boostCard = null;
    if (ev.strike && BC.hud && BC.hud.cardEl && !reduced()) {
      try { boostCard = BC.hud.cardEl(BC.hud.cardMeta(ev.strike)); boostCard.classList.add('cine-card'); boostCard.setAttribute('tabindex', '-1'); scaleBox.appendChild(boostCard); }
      catch (e) { boostCard = null; }
    }
    var skipHint = h('div.cine-skip', T('match.tapToSkip'));
    var stage = h('div.cine-stage', fFoe, fYou, pFoe, pYou, word, sub, scaleBox, skipHint);
    root.appendChild(scrim); root.appendChild(stage);
    (V.root || document.body).appendChild(root);

    var fAtt = youIsAtt ? fYou : fFoe, fDef = youIsAtt ? fFoe : fYou;
    var pAtt = youIsAtt ? pYou : pFoe, pDef = youIsAtt ? pFoe : pYou;
    function dirTo(a, b) {
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      var dx = (rb.left + rb.width / 2) - (ra.left + ra.width / 2), dy = (rb.top + rb.height / 2) - (ra.top + ra.height / 2);
      var L = Math.sqrt(dx * dx + dy * dy) || 1;
      return { x: dx / L, y: dy / L };
    }
    function lunge(f, other, px, back) {
      if (rm) return;
      var d = dirTo(f, other);
      f._body.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + d.x * px + 'px,' + d.y * px + 'px)', offset: 0.4 }, { transform: 'translate(0,0)' }],
        { duration: (back || 300) * k, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    function knock(f, other, px) {
      if (rm) return;
      var d = dirTo(other, f);
      f._body.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(' + d.x * px + 'px,' + d.y * px + 'px)', offset: 0.25 },
        { transform: 'translate(' + (d.x * px + 6) + 'px,' + d.y * px + 'px)', offset: 0.45 }, { transform: 'translate(' + (d.x * px - 6) + 'px,' + d.y * px + 'px)', offset: 0.65 },
        { transform: 'translate(0,0)' }], { duration: 420 * k, easing: 'ease-out' });
    }
    function whiteFlash(f) { f._img.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(4) saturate(0)' }, { filter: 'brightness(1)' }], { duration: 160 }); }
    function sparkAt(f, n, cls) {
      var r = f._img.getBoundingClientRect(), rr = root.getBoundingClientRect();
      burst(root, r.left - rr.left + r.width / 2, r.top - rr.top + r.height * 0.4, n, cls);
    }
    function dropHearts(pl, piece, dmg) {
      var icons = pl.querySelectorAll('.pl-hearts .ic.on');
      var lost = Math.min(dmg, icons.length);
      for (var i = 0; i < lost; i++) {
        (function (ic, j) {
          setTimeout(function () {
            ic.classList.remove('on'); ic.classList.add('off', 'break');
            A().sound('heartBreak');
          }, rm ? 0 : j * 120 * k);
        })(icons[icons.length - 1 - i], i);
      }
      if (lost) A().haptic(35);
    }

    var TL = Timeline(rm ? 1 : k);
    var end = lethal ? 2750 : 2300;
    if (rm) {
      // reduced motion: fades, the gem on its face at once, no shake or particles, 1,200 ms
      TL.at(0, function () { root.classList.add('in', 'show-f', 'show-p', 'show-s'); A().sound('attack', { army: armyAtt, piece: att }); });
      TL.at(250, function () { root.dataset.phase = 'roll'; S.land(ev.face); A().sound('land'); });
      TL.at(450, function () { root.dataset.phase = 'result'; word.classList.add('on'); A().sound(OUT_CUE[zone], { army: armyAtt, piece: att }); });
      TL.at(600, function () {
        if (ev.dmgDef) dropHearts(pDef, def, ev.dmgDef); if (ev.dmgAtt) dropHearts(pAtt, att, ev.dmgAtt);
        if (lethal) { sub.classList.add('on'); (deathDef ? fDef : fAtt).classList.add('ko'); }
      });
      TL.at(1000, function () { root.classList.add('out'); });
      end = 1200;
    } else {
      TL.at(0, function () {
        A().sound('attack', { army: armyAtt, piece: att }); A().haptic(12);
        if (V.board) V.board.squash(att.id);
      });
      TL.at(80, function () { root.classList.add('in'); });
      if (boostCard) TL.at(300, function () { boostCard.classList.add('on'); A().sound('spirit'); }, true);
      TL.at(120, function () { root.classList.add('show-f'); A().sound('whoosh'); });
      TL.at(300, function () { root.classList.add('show-p'); });
      TL.at(420, function () { root.classList.add('show-s'); });
      TL.at(560, function () { if (chips.children[0]) chips.children[0].classList.add('on'); });
      TL.at(620, function () { if (chips.children[1]) chips.children[1].classList.add('on'); });
      TL.at(700, function () { root.dataset.phase = 'roll'; });
      hopPlan(ev.face, 800).forEach(function (hp, i, arr) {
        var last = i === arr.length - 1;
        TL.at(700 + hp.t, function () { S.place(hp.face, true); A().sound('tick', { army: armyAtt }); }, !last);
      });
      TL.at(1500, function () { S.land(ev.face); A().sound('land'); A().haptic(25); });
      TL.at(1560, function (skipping) {
        root.dataset.phase = 'result';
        word.classList.add('on');
        A().sound(OUT_CUE[zone], { army: armyAtt, piece: att }); A().haptic(HAPTIC[zone]);
        if (skipping) return;
      });
      TL.at(1600, function (skipping) {
        if (skipping) return;
        if (zone === 'hit' || zone === 'crit') { lunge(fAtt, fDef, 40, 300); }
        else if (zone === 'clash') { lunge(fAtt, fDef, 46, 300); lunge(fDef, fAtt, 46, 300); }
        else { lunge(fAtt, fDef, 40, 300); }
      });
      TL.at(1720, function (skipping) {
        if (skipping) return;
        if (zone === 'hit' || zone === 'crit') {
          whiteFlash(fDef); knock(fDef, fAtt, 18); sparkAt(fDef, zone === 'crit' ? 14 : 8, 'team-' + ui().team(att.side, prev));
          shake(stage, zone === 'crit' ? 10 : 6, 260);
        } else if (zone === 'clash') {
          knock(fAtt, fDef, 14); knock(fDef, fAtt, 14);
          var ra = fAtt._img.getBoundingClientRect(), rb = fDef._img.getBoundingClientRect(), rr = root.getBoundingClientRect();
          burst(root, (ra.left + ra.width / 2 + rb.left + rb.width / 2) / 2 - rr.left, (ra.top + ra.height / 2 + rb.top + rb.height / 2) / 2 - rr.top, 10, 'clang');
          shake(stage, 5, 200);
        } else if (!rm) {
          fDef._body.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(0,-24px)', offset: 0.4 }, { transform: 'translate(0,0)' }], { duration: 380 * k });
        }
      });
      TL.at(1760, function () {
        if (armourHit) {
          pDef.appendChild(h('div.armour-stamp.stroke', ui().icon('shield'), h('span', T('fx.armour'))));
          A().sound('armour', { army: armyDef });
        }
        if (ev.dmgDef) dropHearts(pDef, def, ev.dmgDef);
        if (ev.dmgAtt) dropHearts(pAtt, att, ev.dmgAtt);
      });
      TL.at(1900, function () { var a = pDef.querySelector('.armour-stamp'); if (a) a.classList.add('crack'); });
      if (lethal) {
        TL.at(2100, function () {
          sub.classList.add('on');
          var fk = deathDef ? fDef : fAtt;
          whiteFlash(fk); fk.classList.add('ko');
          sparkAt(fk, 16, 'dust');
          A().sound('ko', { army: deathDef ? armyDef : armyAtt, piece: deathDef ? def : att }); A().haptic([30, 30, 60]);
        });
        if (starEv) TL.at(2200, function () {
          var pl = starEv.id === att.id ? pAtt : pDef;
          pl.appendChild(h('div.pl-star', ui().icon('star')));
          A().sound('star', { army: starEv.id === att.id ? armyAtt : armyDef });
        });
        TL.at(2300, function (skipping) {
          var d = deathDef || deathAtt;
          A().sound('crown');
          if (skipping || !d || !d.wp || !V.crownTarget) return;
          var victor = d.side === 'p1' ? 'p2' : 'p1';
          flyer('+' + d.wp + ' 👑', centerOf((deathDef ? fDef : fAtt)._img), centerOf(V.crownTarget(victor)), 400 * k, 'crown');
        });
        TL.at(2550, function () { root.classList.add('out'); });
      } else {
        TL.at(2100, function () { root.classList.add('out'); });
      }
    }
    var onTap = function (e) { e.stopPropagation(); e.preventDefault(); TL.skip(); };
    root.addEventListener('pointerdown', onTap);
    var offKeys = skipKeys(TL);
    return TL.run(end).then(function () {
      offKeys();
      root.dataset.phase = 'done';
      root.classList.add('out', 'gone');
      return wait(150).then(function () { if (root.parentNode) root.parentNode.removeChild(root); });
    });
  }

  // ================================================================== Kings' Duel (§5)
  function duel(ev, ctx) {
    var k = A().speedK();
    if (k === 0) return Promise.resolve();
    var h = ui().h, V = ctx.view, prev = ctx.prev, E = BC.engine;
    var bottom = BC.match.bottomSide(), top = bottom === 'p1' ? 'p2' : 'p1';
    var kb = prev.board[E._.I(prev, E.kingSq(prev, bottom) || 'a1')], kt = prev.board[E._.I(prev, E.kingSq(prev, top) || 'a1')];
    if (!kb || !kt) return Promise.resolve();
    var root = h('div.cine.duel', { 'data-testid': 'cinematic', 'data-phase': 'intro', role: 'dialog', 'aria-label': T('fx.duel'),
      'data-you': ui().team(bottom, prev), 'data-foe': ui().team(top, prev) });
    var plain = []; for (var i = 0; i < 20; i++) plain.push('plain');
    var Sb = buildScale(plain, { plain: true, team: ui().team(bottom, prev), cls: 'duel-b' });
    var St = buildScale(plain, { plain: true, team: ui().team(top, prev), cls: 'duel-t' });
    var won = ev.winner === bottom;
    var word = h('div.cine-word.stroke.z-' + (won ? 'hit' : 'miss'), T(won ? 'fx.victory' : 'fx.defeat'));
    var stage = h('div.cine-stage',
      fighter(ui().charOf(kt, prev), kt, 'f-foe', ui().team(top, prev)), fighter(ui().charOf(kb, prev), kb, 'f-you', ui().team(bottom, prev)),
      h('div.duel-title.stroke', T('fx.duel')), word, h('div.cine-scalebox.duel-box.duel-top', St.el), h('div.cine-scalebox.duel-box.duel-bot', Sb.el));
    root.appendChild(h('div.cine-scrim')); root.appendChild(stage);
    (V.root || document.body).appendChild(root);
    var TL = Timeline(k), t = 700;
    TL.at(80, function () { root.classList.add('in', 'show-f', 'show-p', 'show-s'); A().sound('whoosh'); });
    ev.rolls.forEach(function (r, n) {
      var fb = bottom === 'p1' ? r.p1 : r.p2, ft = bottom === 'p1' ? r.p2 : r.p1;
      var planB = hopPlan(fb, 800), planT = hopPlan(ft, 800);
      planB.forEach(function (hp, i) { TL.at(t + hp.t, function () { Sb.place(hp.face, true); St.place(planT[i].face, true); A().sound('tick'); }, i < 17); });
      TL.at(t + 800, function () { Sb.land(fb); St.land(ft); A().sound('land'); });
      t += n < ev.rolls.length - 1 ? 1600 : 800;
    });
    TL.at(t + 60, function () { root.dataset.phase = 'result'; word.classList.add('on'); A().sound(won ? 'victory' : 'defeat'); });
    TL.at(t + 1200, function () { root.classList.add('out'); });
    root.addEventListener('pointerdown', function (e) { e.stopPropagation(); TL.skip(); });
    var offKeys = skipKeys(TL);
    return TL.run(t + 1400).then(function () {
      offKeys();
      root.dataset.phase = 'done';
      return wait(150).then(function () { if (root.parentNode) root.parentNode.removeChild(root); });
    });
  }

  // ================================================================== campaign CHOICE roll (§5)
  /** renders a two-zone scale into el and rolls it. opts {need, face, army, speed} → Promise (resolves after the stamp) */
  function scaleRoll(el, opts) {
    opts = opts || {};
    var need = opts.need || 11, face = opts.face || 10;
    var k = opts.speed === 'instant' || A().speed() === 'instant' ? 0 : (opts.speed === 'fast' || A().speed() === 'fast' ? 0.6 : 1);
    var zones = [];
    for (var f = 1; f <= 20; f++) zones.push(f === 20 ? 'crit' : (f === 1 || f < need) ? 'miss' : 'hit');
    var h = ui().h;
    var team = opts.army === 'maurya' || opts.army === 'mr' ? 'mr' : 'tk';
    var S = buildScale(zones, { team: team });
    var ok = face === 20 || (face !== 1 && face >= need);
    var word = h('div.roll-word.stroke.z-' + (ok ? 'hit' : 'miss'), T(ok ? 'fx.success' : 'fx.failed'));
    var box = h('div.scale-roll', S.el, word);
    el.appendChild(box);
    if (k === 0) { S.land(face); word.classList.add('on'); return Promise.resolve({ ok: ok }); }
    var TL = Timeline(reduced() ? 1 : k);
    if (reduced()) {
      TL.at(100, function () { S.land(face); A().sound('land'); });
      TL.at(300, function () { word.classList.add('on'); A().sound(ok ? 'hit' : 'miss', { army: opts.army }); });
      box.addEventListener('pointerdown', function () { TL.skip(); });
      return TL.run(1000).then(function () { return { ok: ok }; });
    }
    hopPlan(face, 800).forEach(function (hp, i, arr) {
      TL.at(hp.t, function () { S.place(hp.face, true); A().sound('tick', { army: opts.army }); }, i < arr.length - 1);
    });
    TL.at(800, function () { S.land(face); A().sound('land'); A().haptic(25); });
    TL.at(880, function () { word.classList.add('on'); A().sound(ok ? 'hit' : 'miss', { army: opts.army }); });
    box.addEventListener('pointerdown', function () { TL.skip(); });
    return TL.run(1700).then(function () { return { ok: ok }; });
  }

  // ================================================================== event playback
  /** ctx: {prev, state, view, action, byAI}. The board shows ctx.prev when this starts. */
  function play(events, ctx) {
    var V = ctx.view, B = V && V.board;
    if (!B) return Promise.resolve();
    var k = A().speedK();
    var chain = Promise.resolve();
    var combatIdx = events.map(function (e, i) { return e.t === 'combat' ? i : -1; }).filter(function (i) { return i >= 0; });
    var consumed = {};
    if (combatIdx.length) {
      // everything after the combat up to the next combat belongs to its face-off (damage, deaths, stars, move-in…)
      combatIdx.forEach(function (ci, n) {
        var endI = n + 1 < combatIdx.length ? combatIdx[n + 1] : events.length;
        for (var j = ci + 1; j < endI; j++) consumed[j] = ci;
      });
    }
    var running = function () { return BC.match && BC.match.whenRunning ? BC.match.whenRunning() : null; };
    events.forEach(function (ev, i) {
      chain = chain.then(running).then(function () {
        if (ev.t === 'card') return V.cardFx ? V.cardFx(ev, ctx) : null;
        if (ev.t === 'move' && consumed[i] == null) {
          var p = B.hop(ev.id, ev.from, ev.to);
          return p.then(function () { B.lift(ev.id, false); });
        }
        if (ev.t === 'castle') {
          var kid = B.unitPiece && pieceIdAt(B, ev.king.from), rid = pieceIdAt(B, ev.rook.from);
          return Promise.all([kid ? B.hop(kid, ev.king.from, ev.king.to) : null, rid ? B.hop(rid, ev.rook.from, ev.rook.to, { sound: false }) : null])
            .then(function () { if (kid) B.lift(kid, false); });
        }
        if (ev.t === 'combat') {
          var related = [];
          Object.keys(consumed).forEach(function (j) { if (consumed[j] === i) related.push(events[+j]); });
          var moveIn = related.filter(function (x) { return x.t === 'move' && x.capture; })[0];
          return cinematic(ev, ctx, related).then(function () {
            // the board catches up: K.O.'d troops fade, hearts update, and a winning attacker hops in
            B.setState(ctx.state);
            B.lift(ev.attId, false);
            if (V.refreshChrome) V.refreshChrome();
            if (moveIn && k) return B.hop(moveIn.id, moveIn.from, moveIn.to);
            return null;
          });
        }
        if (ev.t === 'duel') return duel(ev, ctx);
        if (ev.t === 'promote' && consumed[i] == null) { B.setState(ctx.state); B.pop(ev.id); A().sound('star'); return wait(240 * k); }
        if (ev.t === 'heal' && consumed[i] == null && V.floatText) { V.floatText(ev.id, '+' + ev.amount + ' ❤', 'heal'); return null; }
        if (ev.t === 'damage' && consumed[i] == null && V.floatText) { V.floatText(ev.id, '−' + ev.amount + ' ❤', 'dmg'); return null; }
        if (ev.t === 'death' && consumed[i] == null) { B.flash(ev.id); return wait(200 * k); }
        return null;
      });
    });
    return chain.then(function () { B.setState(ctx.state); });
  }
  function pieceIdAt(B, sq) {
    var found = null;
    Object.keys(B.units || {}).forEach(function (id) { if (B.units[id].sqName === sq) found = id; });
    return found;
  }

  return { fx: { play: play, cinematic: cinematic, duel: duel, scaleRoll: scaleRoll, buildScale: buildScale, stamp: stamp, burst: burst, shake: shake,
    flyer: flyer, hopPlan: hopPlan, zonesFor: zonesFor } };
});
