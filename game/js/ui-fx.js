/* ui-fx.js — the event player (BUILD_SPEC §10.6, GDD §6.7–6.8).
   play(events) walks the engine's event list on one timeline. A shadow copy of the pieces is updated per event so tokens
   show hearts/stars as they change; at the end the board re-renders from the real post-action state, so skip() (any tap on
   the skip-catcher, or any key) always lands on the engine truth within one frame. Only transform/opacity animate. */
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
  var running = false, skipping = false, anims = [], timers = [], pool = [];
  var SPEEDS = { standard: 1, fast: 0.5, instant: 0 };

  function A() { return BC.app; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function icon(id) { return '<svg class="ic" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function reduced() { return A() && A().reducedMotion && A().reducedMotion(); }

  function wait(ms) {
    if (skipping || ms <= 0) return Promise.resolve();
    return new Promise(function (r) { var id = setTimeout(r, ms); timers.push({ id: id, r: r }); });
  }
  function anim(node, frames, opts) {
    if (!node || skipping || !node.animate) return { finished: Promise.resolve(), cancel: function () {} };
    var a = node.animate(frames, opts);
    anims.push(a);
    a.finished.catch(function () { /* cancelled */ });
    return a;
  }
  function skip() {
    if (!running) return;
    skipping = true;
    anims.forEach(function (a) { try { a.finish(); } catch (e) { try { a.cancel(); } catch (e2) { /* gone */ } } });
    anims = [];
    timers.forEach(function (t) { clearTimeout(t.id); t.r(); });
    timers = [];
  }
  function particle(cls) {
    var p = pool.pop() || el('i');
    p.className = 'pt ' + cls; p.removeAttribute('style'); p.innerHTML = '';
    return p;
  }
  function release(p) { if (p.parentNode) p.parentNode.removeChild(p); if (pool.length < 40) pool.push(p); }

  // ------------------------------------------------------------------ shadow model
  function Shadow(prev) {
    var N = prev.size, map = {};
    prev.board.forEach(function (p, i) {
      if (!p) return;
      map[p.id] = Object.assign({}, p, { status: Object.assign({}, p.status), sq: BC.util.idxToSq(i, N) });
    });
    this.map = map;
  }
  Shadow.prototype.byId = function (id) { return this.map[id] || null; };
  Shadow.prototype.at = function (sq) { for (var k in this.map) if (this.map[k].sq === sq) return this.map[k]; return null; };

  // ------------------------------------------------------------------ the player
  function play(events, opts) {
    opts = opts || {};
    var view = opts.view, speedName = opts.speed || 'standard';
    var k = reduced() ? Math.min(SPEEDS[speedName] == null ? 1 : SPEEDS[speedName], 0.5) : (SPEEDS[speedName] == null ? 1 : SPEEDS[speedName]);
    if (!view || !events || !events.length) return Promise.resolve();
    running = true; skipping = false;
    var ctx = { view: view, board: view.board, k: k, speed: speedName, shadow: new Shadow(opts.prev), prev: opts.prev, state: opts.state,
      consumed: {}, events: events };
    if (view.skipCatcher) view.skipCatcher(true);
    var chain = Promise.resolve();
    if (k === 0) {
      instant(ctx);
    } else {
      events.forEach(function (ev, i) {
        chain = chain.then(function () {
          if (ctx.consumed[i] || skipping) return;
          var h = H[ev.t];
          return h ? h(ev, ctx, i) : null;
        });
      });
    }
    return chain.catch(function (e) { console.error(e); }).then(function () {
      if (view.skipCatcher) view.skipCatcher(false);
      clearScale(ctx);
      try {
        ctx.board.layerTokens.getAnimations({ subtree: true }).forEach(function (a) { try { a.cancel(); } catch (e) { /* done */ } });
      } catch (e) { /* older engines */ }
      if (skipping) {
        var stale = ctx.board.layerFx.querySelectorAll('.die,.shard,.px-red,.shield-half,.star-fly,.petal,.ink-dot');
        for (var s = 0; s < stale.length; s++) { if (stale[s].classList.contains('pt')) release(stale[s]); else stale[s].remove(); }
      }
      running = false; skipping = false; anims = []; timers = [];
    });
  }

  /** Instant: no motion, only the outcome stamp fading over 400 ms (non-blocking). */
  function instant(ctx) {
    ctx.events.forEach(function (ev) {
      if (ev.t === 'combat') {
        var st = stampFor(ev, ctx.events);
        setTimeout(function () { stamp(ctx, ev.to, st, { instant: true }); }, 0);
        outcomeSound(ev, ctx.events);
      }
      if (ev.t === 'turn') banner(ctx, ev);
      if (ev.t === 'card') hudCall(ctx, 'cardPlayed', ev, 0);
    });
  }

  function sqDist(a, b) { var A_ = BC.util.sqToCR(a), B_ = BC.util.sqToCR(b); return Math.max(Math.abs(A_.c - B_.c), Math.abs(A_.r - B_.r)); }
  function px(ctx, sq) { return ctx.board.center(sq); }
  function tok(ctx, id) { return ctx.board.tokenEl(id); }
  function hudCall(ctx, fn) {
    var h = ctx.view.hud; if (!h || typeof h[fn] !== 'function') return null;
    return h[fn].apply(h, Array.prototype.slice.call(arguments, 2));
  }
  function refreshToken(ctx, id) {
    var t = tok(ctx, id), p = ctx.shadow.byId(id);
    if (t && p) BC.board.updateToken(t, p);
  }

  /** FLIP: the token's left/top jump to the destination; transform animates from the old offset to zero. */
  function slide(ctx, id, from, to, dur, opts) {
    opts = opts || {};
    var t = tok(ctx, id); if (!t) return Promise.resolve();
    var a = px(ctx, from), b = px(ctx, to);
    ctx.board.placeToken(t, to);
    if (dur <= 0) return Promise.resolve();
    var dx = a.x - b.x, dy = a.y - b.y;
    var frames;
    if (opts.arc) {
      frames = [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' },
        { transform: 'translate(' + dx / 2 + 'px,' + (dy / 2 - 18) + 'px) scale(1.08)', offset: 0.5 },
        { transform: 'translate(0,0)' }];
    } else frames = [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'translate(0,0)' }];
    t.classList.add('moving');
    var an = anim(t, frames, { duration: dur, easing: 'cubic-bezier(.2,.8,.2,1)' });
    return an.finished.then(function () { t.classList.remove('moving'); }, function () { t.classList.remove('moving'); });
  }
  function moveDur(ctx, from, to) {
    if (ctx.k === 0) return 0;
    if (ctx.k < 1) return 120;
    return Math.min(140 + 22 * sqDist(from, to), 320);
  }

  // ------------------------------------------------------------------ handlers
  var H = {};
  H.move = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id); if (p) p.sq = ev.to;
    var arc = p && p.cls === 'N';
    A().sound('place');
    return slide(ctx, ev.id, ev.from, ev.to, moveDur(ctx, ev.from, ev.to), { arc: arc }).then(function () { squash(ctx, ev.id); });
  };
  H.castle = function (ev, ctx) {
    var king = ctx.shadow.at(ev.king.from), rook = ctx.shadow.at(ev.rook.from);
    if (king) king.sq = ev.king.to; if (rook) rook.sq = ev.rook.to;
    A().sound('place');
    return Promise.all([
      king ? slide(ctx, king.id, ev.king.from, ev.king.to, moveDur(ctx, ev.king.from, ev.king.to)) : null,
      rook ? slide(ctx, rook.id, ev.rook.from, ev.rook.to, moveDur(ctx, ev.rook.from, ev.rook.to), { arc: true }) : null
    ]);
  };
  H.swap = function (ev, ctx) {
    var pa = ctx.shadow.at(ev.a), pb = ctx.shadow.at(ev.b);
    if (pa) pa.sq = ev.b; if (pb) pb.sq = ev.a;
    var d = Math.max(160, moveDur(ctx, ev.a, ev.b));
    return Promise.all([pa ? slide(ctx, pa.id, ev.a, ev.b, d, { arc: true }) : null, pb ? slide(ctx, pb.id, ev.b, ev.a, d) : null]);
  };
  H.push = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id);
    if (ev.blocked || !ev.to || ev.to === ev.from) { shake(ctx, ev.id); return wait(140 * ctx.k); }
    if (p) p.sq = ev.to;
    return slide(ctx, ev.id, ev.from, ev.to, 160 * ctx.k).then(function () { shake(ctx, ev.id); });
  };
  H.damage = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id); if (p) p.hp = ev.hp;
    hurtFx(ctx, ev);
    refreshToken(ctx, ev.id);
    return wait(160 * ctx.k);
  };
  H.heal = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id); if (p) p.hp = ev.hp;
    refreshToken(ctx, ev.id);
    floater(ctx, ev.sq, '+' + ev.amount + '♥', 'heal');
    A().sound('heal');
    return wait(200 * ctx.k);
  };
  H.armourCrack = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id); if (p) p.armour = false;
    crackFx(ctx, ev);
    refreshToken(ctx, ev.id);
    return wait(300 * ctx.k);
  };
  H.death = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id);
    shards(ctx, ev.id, ev.sq);
    if (p) delete ctx.shadow.map[ev.id];
    A().sound('kill');
    hudCall(ctx, 'captureFx', ev);
    return wait(220 * ctx.k);
  };
  H.promote = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id); if (p) { p.cls = ev.cls; p.promoted = ev.cls; if (p.hp < p.maxHp) p.hp = p.maxHp; }
    var t = tok(ctx, ev.id);
    A().sound('promote');
    if (t) anim(t.querySelector('.tk-body'), [{ transform: 'rotateY(0)' }, { transform: 'rotateY(90deg)', offset: 0.5 }, { transform: 'rotateY(0)' }], { duration: 420 * ctx.k });
    return wait(210 * ctx.k).then(function () { refreshToken(ctx, ev.id); floater(ctx, ev.sq, 'PROMOTED', 'gold'); return wait(210 * ctx.k); });
  };
  H.star = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id); if (p) p.stars = ev.stars;
    starArc(ctx, ev);
    A().sound('star');
    var tid = setTimeout(function () { refreshToken(ctx, ev.id); }, 380 * ctx.k);
    timers.push({ id: tid, r: function () { refreshToken(ctx, ev.id); } });
    return null;                                   // non-blocking
  };
  H.legend = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id); if (p) { p.maxHp = ev.maxHp; p.hp = ev.hp; p.stars = Math.max(p.stars, 3); }
    refreshToken(ctx, ev.id);
    legendFx(ctx, ev);
    return null;
  };
  H.fieldName = function (ev, ctx) { later(ctx, 520, function () { ribbon(ctx, ev.sq, ev.name, 'name'); }); return null; };
  H.status = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id);
    if (p) { if (ev.status === 'lastStand') p.lastStand = ev.on; else p.status[ev.status] = ev.on; }
    refreshToken(ctx, ev.id);
    if (ev.on && ev.status === 'stun') floater(ctx, ev.sq, 'STUNNED', 'grey');
    if (ev.on && ev.status === 'pacified') floater(ctx, ev.sq, 'PACIFIED', 'grey');
    if (ev.saved) floater(ctx, ev.sq, 'LAST STAND', 'gold');
    return null;
  };
  H.turncoat = function (ev, ctx) {
    var p = ctx.shadow.byId(ev.id); if (p) { p.side = ev.side; p.turncoat = true; }
    var t = tok(ctx, ev.id);
    if (t) anim(t.querySelector('.tk-body'), [{ transform: 'rotateY(0)' }, { transform: 'rotateY(180deg)' }, { transform: 'rotateY(360deg)' }], { duration: 600 * ctx.k });
    refreshToken(ctx, ev.id);
    ribbon(ctx, ev.sq, 'TURNCOAT', 'gold');
    return wait(400 * ctx.k);
  };
  H.spirit = function (ev, ctx) { hudCall(ctx, 'pulse', 'spirit', ev.side, ev); return null; };
  H.fate = function (ev, ctx) { hudCall(ctx, 'pulse', 'fate', ev.side, ev); return null; };
  H.effect = function (ev, ctx) { hudCall(ctx, 'refreshStrips'); return null; };
  H.effectEnd = H.effect;
  H.turn = function (ev, ctx) { banner(ctx, ev); return null; };
  H.peril = function (ev, ctx) { hudCall(ctx, 'peril', ev); return null; };
  H.pending = function () { return null; };
  H.win = function (ev, ctx) {
    var me = BC.match.state && BC.match.state.cfg.human;
    var good = me && (me.length > 1 || me.indexOf(ev.winner) >= 0);
    A().sound(good ? 'victory' : 'defeat'); A().haptic(good ? 'victory' : 'select');
    return wait(300 * ctx.k);
  };
  H.roll = function (ev, ctx) {
    var sq = ev.sq; if (!sq) return null;
    var d = dieNode(ctx, BC.match.state && BC.match.state.players[BC.match.state.turn] ? null : null);
    placeAt(ctx, d, sq, -0.55);
    ctx.board.layerFx.appendChild(d);
    setDie(d, ev.face, ev.ok ? 'hit' : 'repelled');
    anim(d, [{ transform: d._base + ' scale(.4) rotate(-200deg)', opacity: 0 }, { transform: d._base + ' scale(1) rotate(0)', opacity: 1 }], { duration: 260 * ctx.k, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    A().sound('dice-land');
    floater(ctx, sq, ev.face + (ev.bonus ? ' +' + ev.bonus : '') + ' ' + (ev.ok ? '✓' : '✕'), ev.ok ? 'heal' : 'grey');
    return wait(420 * ctx.k).then(function () { fadeOut(d, 200); });
  };
  H.duel = function (ev, ctx) {
    var txt = (ev.rolls || []).map(function (r) { return r.p1 + '–' + r.p2; }).join(' · ');
    hudCall(ctx, 'bigBanner', "KING'S DUEL", txt);
    return wait(900 * ctx.k);
  };
  H.card = function (ev, ctx) {
    var mine = BC.match.isHuman(ev.side);
    var p = hudCall(ctx, 'cardPlayed', ev, ctx.k);
    A().sound('card');
    if (ev.targets && ev.targets.length && ev.kind !== 'strike') inkDots(ctx, ev.targets[0]);
    if (!mine) return p || wait(700 * ctx.k);
    return wait(ev.kind === 'strike' ? 0 : 260 * ctx.k);
  };

  // ------------------------------------------------------------------ the combat sequence (GDD §6.7, 900 ms at standard)
  H.combat = function (ev, ctx, idx) {
    var k = ctx.k, board = ctx.board;
    var att = ctx.shadow.byId(ev.attId), def = ctx.shadow.byId(ev.defId);
    var tAtt = tok(ctx, ev.attId), tDef = tok(ctx, ev.defId);
    var a = px(ctx, ev.from), b = px(ctx, ev.to), S = b.size;
    var kingBlow = def && def.cls === 'K';
    // events that resolve inside this attack's 660–900 window
    var sub = [];
    for (var j = idx + 1; j < ctx.events.length; j++) {
      var e = ctx.events[j];
      if (e.t === 'turn' || e.t === 'combat' || e.t === 'card' || e.t === 'win') break;
      if (e.t === 'damage' || e.t === 'death' || e.t === 'armourCrack' || (e.t === 'move' && e.capture)) { sub.push(e); ctx.consumed[j] = true; }
    }
    // 0–120: lunge + board push-in at the target
    var lift = tAtt && tAtt.querySelector('.tk-lift');
    var lx = (b.x - a.x) * 0.35, ly = (b.y - a.y) * 0.35;
    if (ev.ranged) { lx *= 0.25; ly *= 0.25; }
    A().sound('whoosh');
    anim(lift, [{ transform: 'translate(0,0)' }, { transform: 'translate(' + lx + 'px,' + ly + 'px) scale(1.06)' }],
      { duration: 120 * k, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    scaleBoard(ctx, ev.to, 1.06, 120 * k);
    hudCall(ctx, 'combatStart', ev);
    // 80–480: the die tumbles above the target
    var die = dieNode(ctx, att ? att.army : 'tokugawa');
    return wait(80 * k).then(function () {
      if (skipping) return;
      placeAt(ctx, die, ev.to, -0.62);
      board.layerFx.appendChild(die);
      var base = die._base, tumble = 400 * k;
      anim(die, [
        { transform: base + ' translateY(-' + (S * 0.9).toFixed(0) + 'px) rotate(0deg) scale(.7)', opacity: 0, offset: 0 },
        { transform: base + ' translateY(0) rotate(380deg) scale(1)', opacity: 1, offset: 0.38 },
        { transform: base + ' translateY(-' + (S * 0.3).toFixed(0) + 'px) rotate(640deg)', offset: 0.55 },
        { transform: base + ' translateY(0) rotate(860deg)', offset: 0.7 },
        { transform: base + ' translateY(-' + (S * 0.1).toFixed(0) + 'px) rotate(990deg)', offset: 0.82 },
        { transform: base + ' translateY(0) rotate(1076deg)', offset: 0.94 },
        { transform: base + ' translateY(0) rotate(1080deg)', offset: 1 }
      ], { duration: tumble, easing: 'linear', fill: 'forwards' });
      [0.38, 0.7, 0.94].forEach(function (f) { var id = setTimeout(function () { A().sound('dice'); A().haptic('tick'); }, tumble * f); timers.push({ id: id, r: function () {} }); });
      var flick = setInterval(function () { setDie(die, 1 + Math.floor(Math.random() * 20)); }, 55);
      return wait(tumble).then(function () {
        clearInterval(flick);
        // 480: lands, face fills with the band colour
        setDie(die, ev.face, ev.band);
        A().sound('dice-land'); A().haptic('die');
        var total = ev.face + ev.mod;
        var chip = ev.faces.length > 1 ? ev.faces.join(' | ') + ' → ' + ev.face + (ev.mod ? ' ' + sign(ev.mod) : '') + ' = ' + total
          : ev.face + (ev.mod ? ' ' + sign(ev.mod) + ' = ' + total : '');
        if (ev.table) chip += ' · table';
        var chipEl = floater(ctx, ev.to, chip, 'chip', { dy: -1.15, life: 900 * Math.max(k, 0.6), noRise: true });
        // 480–660: stamp, target reacts, die slides to the corner
        var st = stampFor(ev, ctx.events.slice(idx));
        stamp(ctx, ev.to, st, { king: kingBlow });
        outcomeSound(ev, ctx.events.slice(idx));
        if (ev.dmgDef > 0 || ev.killedDef) shake(ctx, ev.defId);
        if (ev.dmgAtt > 0) shake(ctx, ev.attId);
        anim(die, [{ transform: die._base + ' rotate(1080deg) translate(0,0) scale(1)' },
          { transform: die._base + ' rotate(1080deg) translate(' + (S * 0.36) + 'px,' + (-S * 0.1) + 'px) scale(.46)' }],
          { duration: 180 * k, delay: 120 * k, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
        return wait(180 * k);
      }).then(function () {
        // 660–900: resolve
        var moves = [], hold = 0;
        sub.forEach(function (e) {
          if (e.t === 'damage') { var p = ctx.shadow.byId(e.id); if (p) p.hp = e.hp; hurtFx(ctx, e); refreshToken(ctx, e.id); }
          else if (e.t === 'armourCrack') { var q = ctx.shadow.byId(e.id); if (q) q.armour = false; crackFx(ctx, e); refreshToken(ctx, e.id); }
          else if (e.t === 'death') { shards(ctx, e.id, e.sq); delete ctx.shadow.map[e.id]; hudCall(ctx, 'captureFx', e); hold = 1; }
          else if (e.t === 'move') moves.push(e);
        });
        if (lift) anim(lift, [{ transform: 'translate(' + lx + 'px,' + ly + 'px) scale(1.06)' }, { transform: 'translate(0,0) scale(1)' }],
          { duration: (moves.length ? 60 : 160) * k, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
        var mv = moves.map(function (e) {
          var p = ctx.shadow.byId(e.id); if (p) p.sq = e.to;
          return wait(40 * k).then(function () { return slide(ctx, e.id, e.from, e.to, 150 * k); });
        });
        scaleBoard(ctx, ev.to, 1, 200 * k);
        hudCall(ctx, 'logPulse');
        fadeOut(die, 260 * k, 120 * k);
        return Promise.all(mv.concat([wait((hold ? 200 : 180) * k)])).then(function () {
          if (lift) { anims.forEach(function (an) { if (an.effect && an.effect.target === lift) { try { an.cancel(); } catch (x) { /* done */ } } }); }
        });
      });
    });
  };
  /** a cosmetic that outlives the blocking timeline (not cancelled by skip; the board is already final by then) */
  function later(ctx, ms, fn) { if (skipping) { fn(); return; } setTimeout(fn, ms * Math.max(ctx.k, 0.5)); }
  function sign(n) { return n >= 0 ? '+' + n : '−' + Math.abs(n); }

  function stampFor(ev, rest) {
    var crack = rest.some(function (e) { return e.t === 'armourCrack' && e.id === ev.defId; });
    var fateUp = rest.some(function (e) { return e.t === 'fate' && e.reason === 'repelled'; });
    var dmg = typeof ev.dmgRolled === 'number' ? ev.dmgRolled : ev.dmgDef;
    if (ev.band === 'cut') return { text: 'CUT!', sub: ev.killedDef ? 'SLAIN' : (crack ? 'ARMOUR CRACKED · 1♥' : '−' + ev.dmgDef + '♥'), cls: 'cut' };
    if (crack) return { text: 'ARMOUR CRACKED', sub: '1♥ LEFT', cls: 'armour' };
    if (ev.band === 'hit') return ev.killedDef ? { text: 'SLAIN', sub: 'HIT', cls: 'kill' } : { text: 'HIT', sub: '−' + (ev.dmgDef || dmg) + '♥', cls: 'hit' };
    if (ev.band === 'clash') return ev.killedDef ? { text: 'SLAIN', sub: 'CLASH! −1♥ EACH', cls: 'kill' } : { text: 'CLASH!', sub: '−1♥ EACH', cls: 'clash' };
    if (ev.band === 'repelled') return { text: 'REPELLED', sub: fateUp ? '+FATE' : (ev.ranged ? 'VOLLEY · NO FATE' : ''), cls: 'repelled' };
    if (ev.band === 'riposte') return { text: 'RIPOSTE!', sub: ev.killedAtt ? 'ATTACKER FALLS' : '−1♥ TO ATTACKER', cls: 'riposte' };
    return { text: ev.band.toUpperCase(), sub: '', cls: 'hit' };
  }
  function outcomeSound(ev, rest) {
    var crack = rest.some(function (e) { return e.t === 'armourCrack'; });
    var cue = ev.band === 'cut' ? 'cut' : ev.killedDef ? 'kill' : ev.band === 'hit' ? 'hit' : ev.band === 'clash' ? 'clash' : ev.band === 'repelled' ? 'repel' : 'riposte';
    A().sound(cue);
    if (crack) A().sound('armour');
    var hp = { cut: 'cut', kill: 'kill', hit: 'hit', clash: 'clash', repel: 'select', riposte: 'riposte' }[cue];
    A().haptic(hp);
    var s = BC.match.state, def = s && null;
    A().announce(stampFor(ev, rest).text + ' — ' + ev.face + (ev.mod ? sign(ev.mod) : '') + ' against need ' + ev.need);
  }

  // ------------------------------------------------------------------ pieces of juice
  function scaleBoard(ctx, sq, s, dur) {
    var bel = ctx.board.board, c = px(ctx, sq);
    if (reduced()) return;
    bel.style.transformOrigin = c.x.toFixed(0) + 'px ' + c.y.toFixed(0) + 'px';
    bel.classList.add('cine');
    var from = bel._scale || 1;
    anim(bel, [{ transform: 'scale(' + from + ')' }, { transform: 'scale(' + s + ')' }], { duration: dur, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    bel._scale = s;
  }
  function clearScale(ctx) {
    var bel = ctx.board.board;
    bel._scale = 1; bel.classList.remove('cine');
    if (bel.getAnimations) bel.getAnimations().forEach(function (a) { try { a.cancel(); } catch (e) { /* ok */ } });
    bel.style.transform = '';
  }
  function placeAt(ctx, node, sq, dy) {
    var c = px(ctx, sq);
    node._base = 'translate(' + (c.x - c.size / 2).toFixed(1) + 'px,' + (c.y - c.size / 2 + dy * c.size).toFixed(1) + 'px)';
    node.style.transform = node._base;
    node.style.width = node.style.height = c.size.toFixed(1) + 'px';
  }
  function dieNode(ctx, army) {
    var d = el('div', 'die die-' + (army === 'maurya' ? 'mr' : 'tk'));
    d.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#d20"/></svg><b class="die-n">20</b>';
    return d;
  }
  function setDie(d, n, band) {
    d.querySelector('.die-n').textContent = n;
    if (band) d.setAttribute('data-band', band);
  }
  function fadeOut(node, dur, delay) {
    if (!node) return;
    var a = anim(node, [{ opacity: 1 }, { opacity: 0 }], { duration: dur || 200, delay: delay || 0, fill: 'forwards' });
    var kill = function () { if (node.parentNode) node.parentNode.removeChild(node); };
    if (skipping) kill(); else a.finished.then(kill, kill);
  }
  /** hanko stamp on the target square; lingers to 1500 ms without blocking input */
  function stamp(ctx, sq, st, opts) {
    opts = opts || {};
    var c = px(ctx, sq), W = ctx.board.board.clientWidth;
    var s = el('div', 'stamp st-' + st.cls + (opts.king ? ' king' : ''));
    s.innerHTML = '<span class="st-ink"></span><b class="st-main">' + st.text + '</b>' + (st.sub ? '<small class="st-sub">' + st.sub + '</small>' : '');
    ctx.board.layerFx.appendChild(s);
    var w = s.offsetWidth || 120, h = s.offsetHeight || 50;
    var x = Math.max(4, Math.min(W - w - 4, c.x - w / 2)), y = Math.max(4, Math.min(W - h - 4, c.y - h / 2));
    s.style.left = x.toFixed(0) + 'px'; s.style.top = y.toFixed(0) + 'px';
    var lifeKill = function () { if (s.parentNode) s.parentNode.removeChild(s); };
    if (opts.instant || !s.animate) {
      if (s.animate) s.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 650 }).finished.then(lifeKill, lifeKill);
      else setTimeout(lifeKill, 650);
      return;
    }
    // the stamp outlives skip(): it is not registered in `anims`
    var big = opts.king ? 1.4 : 1;
    s.animate([
      { transform: 'scale(' + (1.6 * big) + ') rotate(-7deg)', opacity: 0 },
      { transform: 'scale(' + (0.95 * big) + ') rotate(-4deg)', opacity: 1, offset: 0.55 },
      { transform: 'scale(' + big + ') rotate(-4deg)', opacity: 1 }
    ], { duration: 180, easing: 'cubic-bezier(.17,.89,.32,1.49)', fill: 'forwards' });
    var f = s.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 1100, fill: 'forwards' });
    f.finished.then(lifeKill, lifeKill);
  }
  function floater(ctx, sq, text, kind, o) {
    o = o || {};
    var c = px(ctx, sq), f = el('b', 'floater fl-' + kind, text);
    ctx.board.layerFx.appendChild(f);
    var W = ctx.board.board.clientWidth, w = f.offsetWidth || 60;
    var x = Math.max(2, Math.min(W - w - 2, c.x - w / 2)), y = c.y + (o.dy != null ? o.dy : -0.75) * c.size;
    f.style.left = x.toFixed(0) + 'px'; f.style.top = Math.max(2, y).toFixed(0) + 'px';
    var life = o.life || 900;
    var kill = function () { if (f.parentNode) f.parentNode.removeChild(f); };
    if (!f.animate) { setTimeout(kill, life); return f; }
    f.animate(o.noRise ? [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'scale(1)', offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
      : [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)', offset: 0.2 }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: 'translateY(-10px)' }],
      { duration: life, easing: 'ease-out', fill: 'forwards' }).finished.then(kill, kill);
    return f;
  }
  function ribbon(ctx, sq, text, kind) {
    var c = px(ctx, sq), r = el('div', 'ribbon rb-' + kind, '<span>' + text + '</span>');
    ctx.board.layerFx.appendChild(r);
    var W = ctx.board.board.clientWidth, w = r.offsetWidth || 140;
    r.style.left = Math.max(2, Math.min(W - w - 2, c.x - w / 2)).toFixed(0) + 'px';
    r.style.top = Math.max(2, c.y + c.size * 0.3).toFixed(0) + 'px';
    var kill = function () { if (r.parentNode) r.parentNode.removeChild(r); };
    if (!r.animate) { setTimeout(kill, 1800); return; }
    r.animate([{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.17 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.85 }, { opacity: 0 }],
      { duration: 1800, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }).finished.then(kill, kill);
  }
  function shake(ctx, id) {
    var t = tok(ctx, id); if (!t || reduced()) return;
    anim(t.querySelector('.tk-body'), [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' },
      { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }], { duration: 240 * Math.max(ctx.k, 0.5) });
  }
  function squash(ctx, id) {
    var t = tok(ctx, id); if (!t || reduced() || ctx.k === 0) return;
    anim(t.querySelector('.tk-body'), [{ transform: 'scale(1.08,.9)' }, { transform: 'scale(1)' }], { duration: 120, easing: 'ease-out' });
  }
  function hurtFx(ctx, e) {
    if (!e.amount) return;
    var c = px(ctx, e.sq), fx = ctx.board.layerFx;
    floater(ctx, e.sq, '−' + e.amount + '♥', 'dmg', { dy: -0.2 });
    if (reduced()) return;
    for (var i = 0; i < 4; i++) {
      var p = particle('px-red');
      p.style.left = (c.x - 3).toFixed(0) + 'px'; p.style.top = (c.y + c.size * 0.28).toFixed(0) + 'px';
      fx.appendChild(p);
      var ang = (-140 + i * 33) * Math.PI / 180, d = c.size * (0.35 + 0.1 * (i % 2));
      (function (p) {
        var a = anim(p, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(' + (Math.cos(ang) * d).toFixed(0) + 'px,' + (Math.sin(ang) * d - 6).toFixed(0) + 'px)', opacity: 0 }],
          { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
        a.finished.then(function () { release(p); }, function () { release(p); });
        if (skipping) release(p);
      })(p);
    }
  }
  function crackFx(ctx, e) {
    var t = tok(ctx, e.id); var c = px(ctx, e.sq), fx = ctx.board.layerFx;
    A().sound('armour');
    if (reduced()) return;
    [-1, 1].forEach(function (s) {
      var h = el('i', 'shield-half ' + (s < 0 ? 'l' : 'r'), icon('i-shield'));
      h.style.left = (c.x + c.size * 0.18).toFixed(0) + 'px'; h.style.top = (c.y - c.size * 0.45).toFixed(0) + 'px';
      h.style.width = h.style.height = (c.size * 0.3).toFixed(0) + 'px';
      fx.appendChild(h);
      var a = anim(h, [{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: 'translate(' + (s * 10) + 'px,' + (c.size * 0.5) + 'px) rotate(' + (s * 40) + 'deg)', opacity: 0 }],
        { duration: 300 * Math.max(ctx.k, 0.5), easing: 'cubic-bezier(.4,0,1,1)' });
      var kill = function () { if (h.parentNode) h.parentNode.removeChild(h); };
      if (skipping) kill(); else a.finished.then(kill, kill);
    });
    if (t) t.classList.remove('armoured');
  }
  function shards(ctx, id, sq) {
    var t = tok(ctx, id); if (!t) return;
    var c = px(ctx, sq), fx = ctx.board.layerFx, D = c.size * 0.88;
    var img = t.querySelector('.art');
    t.classList.add('dying');
    if (reduced() || !img) return;
    for (var i = 0; i < 8; i++) {
      var p = particle('shard');
      var a0 = i * 45, a1 = a0 + 45;
      var pt = function (a) { var r = a * Math.PI / 180; return (50 + 72 * Math.sin(r)).toFixed(1) + '% ' + (50 - 72 * Math.cos(r)).toFixed(1) + '%'; };
      p.style.cssText = 'left:' + (c.x - D / 2).toFixed(1) + 'px;top:' + (c.y - D / 2).toFixed(1) + 'px;width:' + D.toFixed(1) + 'px;height:' + D.toFixed(1) + 'px;' +
        'clip-path:polygon(50% 50%,' + pt(a0) + ',' + pt(a1) + ')';
      p.setAttribute('data-army', t.dataset.army);
      p.appendChild(img.cloneNode(true));
      fx.appendChild(p);
      var mid = (a0 + 22.5) * Math.PI / 180, dist = c.size * 0.55;
      (function (p, mid, i) {
        var a = anim(p, [{ transform: 'translate(0,0) rotate(0)', opacity: 1 },
          { transform: 'translate(' + (Math.sin(mid) * dist).toFixed(0) + 'px,' + (-Math.cos(mid) * dist + c.size * 0.2).toFixed(0) + 'px) rotate(' + ((i % 2 ? 1 : -1) * 50) + 'deg) scale(.8)', opacity: 0 }],
          { duration: 220 * Math.max(ctx.k, 0.55) + 120, easing: 'cubic-bezier(.2,.8,.2,1)' });
        a.finished.then(function () { release(p); }, function () { release(p); });
        if (skipping) release(p);
      })(p, mid, i);
    }
  }
  function starArc(ctx, ev) {
    if (reduced()) return;
    var c = px(ctx, ev.sq), fx = ctx.board.layerFx;
    var s = particle('star-fly'); s.innerHTML = icon('i-star');
    s.style.left = (c.x - 9).toFixed(0) + 'px'; s.style.top = (c.y - 9).toFixed(0) + 'px';
    fx.appendChild(s);
    var a = anim(s, [{ transform: 'translate(0,' + (c.size * 0.4).toFixed(0) + 'px) scale(.4)', opacity: 0 },
      { transform: 'translate(' + (c.size * 0.25).toFixed(0) + 'px,' + (-c.size * 0.6).toFixed(0) + 'px) scale(1.3)', opacity: 1, offset: 0.55 },
      { transform: 'translate(0,' + (-c.size * 0.38).toFixed(0) + 'px) scale(.7)', opacity: 0.9 }], { duration: 400 * Math.max(ctx.k, 0.5), easing: 'cubic-bezier(.2,.8,.2,1)' });
    a.finished.then(function () { release(s); }, function () { release(s); });
  }
  function legendFx(ctx, ev) {
    var c = px(ctx, ev.sq), fx = ctx.board.layerFx;
    var t = tok(ctx, ev.id);
    A().sound('legend');
    later(ctx, 560, function () { ribbon(ctx, ev.sq, 'LEGEND · ' + (ev.name || ''), 'gold'); });
    if (t) { t.classList.add('sheen'); setTimeout(function () { t.classList.remove('sheen'); }, 950); }
    if (reduced()) return;
    var army = t ? t.dataset.army : 'tokugawa';
    for (var i = 0; i < 12; i++) {
      var p = particle('petal ' + (army === 'maurya' ? 'lotus' : 'sakura'));
      p.style.left = (c.x - 5).toFixed(0) + 'px'; p.style.top = (c.y - 5).toFixed(0) + 'px';
      fx.appendChild(p);
      var ang = i * 30 * Math.PI / 180, d = c.size * (0.7 + (i % 3) * 0.15);
      (function (p, ang, d, i) {
        var a = anim(p, [{ transform: 'translate(0,0) rotate(0) scale(.5)', opacity: 1 },
          { transform: 'translate(' + (Math.cos(ang) * d).toFixed(0) + 'px,' + (Math.sin(ang) * d + 14).toFixed(0) + 'px) rotate(' + (i * 47) + 'deg) scale(1)', opacity: 0 }],
          { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
        a.finished.then(function () { release(p); }, function () { release(p); });
      })(p, ang, d, i);
    }
  }
  function inkDots(ctx, sq) {
    if (reduced() || !sq || BC.util.sqToIdx(sq, ctx.board.N) < 0) return;
    var c = px(ctx, sq), fx = ctx.board.layerFx;
    for (var i = 0; i < 16; i++) {
      var p = particle('ink-dot');
      p.style.left = (c.x - 3).toFixed(0) + 'px'; p.style.top = (c.y - 3).toFixed(0) + 'px';
      fx.appendChild(p);
      var ang = (i * 22.5 + (i % 3) * 7) * Math.PI / 180, d = c.size * (0.3 + (i % 4) * 0.09);
      (function (p, ang, d) {
        var a = anim(p, [{ transform: 'translate(0,0) scale(1.3)', opacity: 0.95 }, { transform: 'translate(' + (Math.cos(ang) * d).toFixed(0) + 'px,' + (Math.sin(ang) * d).toFixed(0) + 'px) scale(.4)', opacity: 0 }],
          { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
        a.finished.then(function () { release(p); }, function () { release(p); });
      })(p, ang, d);
    }
  }
  function banner(ctx, ev) {
    var st = BC.match.state;
    var mine = BC.match.isHuman(ev.side);
    if (mine && st && st.cfg.mode !== 'hotseat') { A().sound('turn'); }
    hudCall(ctx, 'turnBanner', ev.side, ctx.k);
  }

  return { fx: { play: play, skip: skip, busy: function () { return running; }, stampFor: stampFor } };
});
