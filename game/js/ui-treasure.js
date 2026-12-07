/* TIMURAJI · Battle Chess — ui-treasure.js (BC.treasureui): the V8 «Сокровища» / Treasure screen. A pure view + input layer
 * on top of BC.treasure (js/treasure.js, read only through its public API) and BC.ai.treasure (the enemy's plan). Art comes from
 * BC.art8 (js/art-treasure.js); fights reuse BC.field (js/ui-field.js: the two d20 over the fighters, the result words, the
 * banners, the speech bubbles) through a view adapter, and BC.anim (js/ui-anim.js) moves the token figures.
 *
 * Layout (fit(W, H), one size table): phone — top bar (⚑ · turn n/17 · gold · Camp ❤ you | foe · ☰), the tall field (60 × 100
 * steps letterboxed in the grass box, p1 at the bottom, no pan / zoom), the command bar in the thumb zone (three wing buttons +
 * End turn; type chips + the purse, which opens the shop tray in place of the wing row). Desktop (≥ 900 × 560): the command
 * panel is a column right of the field.
 *
 * One finger plays a whole turn: tap a wing, drag on the field (the wing marches in formation; release over a gate, an enemy or
 * the enemy Camp = attack, with the odds plate); drag one token to give it its own order (after contact: drag it onto the foe);
 * press and hold a cannon, pull back and release to fire (range rings, the arrow, the live %); double-tap anything for its
 * character card; tap the purse to buy. End turn plays every order at once: the marches together, then each fight with the
 * d20 dice, then the gold flyers and captures; then the enemy plays calmly (tap to skip its animation).
 *
 * BC.treasureui = { screen: {mount, unmount, onLang, onKey}, howto(first), _: pure helpers for the tests }. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  if (!BC.engine && !BC.treasure && typeof global !== 'undefined' && global.BC) BC = global.BC;   // node tests: the shared namespace
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function T(k, v) { try { return BC.ui.T(k, v); } catch (e) { return k; } }
  function TR() { return BC.treasure; }
  function AI() { return (BC.ai && BC.ai.treasure) || BC.aitreasure || null; }
  function ART() { return BC.art8; }
  function h() { return BC.ui.h.apply(null, arguments); }
  function K() { return (BC.data && BC.data.TREASURE_V8) || {}; }
  var UI0 = { tokenPx: { foot: 44, horse: 52, cart: 52, cannon: 40, camp: 64, gate: 36 }, hitPx: 48, dragPx: 8, dblMs: 300, holdMs: 200,
    pull: [20, 110], aimRange: [100, 666], aimDeg: 70, snap: 50, marchMs: 1200, aiMaxMs: 2500, idleHintMs: 5000, idleEveryMs: 7000,
    ghostTurns: 1, bubblesPerSideTurn: 1 };
  function UIK() { var u = K().UI || {}; var o = {}; Object.keys(UI0).forEach(function (k) { o[k] = u[k] != null ? u[k] : UI0[k]; }); return o; }
  var ME = 'p1', FOE = 'p2';
  var WINGS = ['L', 'C', 'R'];
  var CHIPS = ['all', 'cart', 'horse', 'foot', 'cannon'];          // the owner's order: carts, horse, foot, cannons («Все» first)
  var SHOP = ['foot', 'horse', 'cart', 'cannon'];
  var GLYPH = { all: '✦', cart: '🛒', horse: '🐎', foot: '⚔', cannon: '💣' };
  var MARCH = { move: 1, zoc: 1, order: 1, unload: 1, pickup: 1 };
  function other(s) { return s === 'p1' ? 'p2' : 'p1'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function now() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
  function lang() { try { return BC.ui.lang(); } catch (e) { return 'en'; } }

  // ================================================================== pure helpers (exported in _)
  /** fit(W, H) → the size table: {desk, top, cmd, side, boxW, boxH, s (px per step), stageW, stageH, k (token scale)} */
  function fit(W, H) {
    var desk = W >= 900 && H >= 560, low = H <= 700;
    var top = desk ? 52 : (low ? 40 : 44), cmd = desk ? 0 : (low ? 104 : 120), side = desk ? Math.round(clamp(W * 0.26, 280, 340)) : 0;
    var boxW = desk ? W - side : W, boxH = H - top - cmd;
    var s = Math.max(1, Math.min(boxW / 60, boxH / 100));
    return { desk: desk, top: top, cmd: cmd, side: side, boxW: boxW, boxH: boxH, s: s, stageW: 60 * s, stageH: 100 * s, k: clamp(s / 6.5, 0.62, 1.25) };
  }
  /** engine tenths → stage px (top-left of the 60 × 100 stage); y = 0 is the bottom */
  function toStage(x, y, s) { return { x: x / 10 * s, y: (100 - y / 10) * s }; }
  /** stage px → engine tenths, clamped onto the field */
  function fromStage(px, py, s) { return { x: clamp(Math.round(px / s * 10), 0, 600), y: clamp(Math.round(1000 - py / s * 10), 0, 1000) }; }
  /** the cannon's live hit chance at distance d (tenths) without a target's modifiers (the reticle while it is not locked) */
  function liveP(d) {
    var C = K().CANNON || { max: 80, k: 12, min: 10, cap: 90, range: 666 };
    if (d > C.range) return 0;
    return clamp(Math.min(C.max, Math.floor((12000 - C.k * d) / 100)), C.min, C.cap);
  }
  /** aimMap(dx, dy, side, from) → {len, deg, range, to, ok}: the slingshot. (dx, dy) = the pull, finger − barrel in screen px; the
      arrow points the opposite way, clamped to ±aimDeg from forward (up for p1); pull length pull[0]..pull[1] px → range
      aimRange[0]..aimRange[1] tenths; to = the aim point (engine tenths) */
  function aimMap(dx, dy, side, from) {
    var U = UIK(), len = Math.sqrt(dx * dx + dy * dy);
    var ex = -dx, ey = dy;                                           // the arrow in engine axes (screen y is down, engine y is up)
    var fwd = side === 'p2' ? -1 : 1;
    var deg = Math.atan2(ex, ey * fwd) * 180 / Math.PI;
    deg = clamp(deg, -U.aimDeg, U.aimDeg);
    var t = clamp((len - U.pull[0]) / (U.pull[1] - U.pull[0]), 0, 1), range = U.aimRange[0] + t * (U.aimRange[1] - U.aimRange[0]);
    var rad = deg * Math.PI / 180, f = from || { x: 300, y: 85 };
    var to = { x: Math.round(clamp(f.x + Math.sin(rad) * range, 0, 600)), y: Math.round(clamp(f.y + Math.cos(rad) * range * fwd, 0, 1000)) };
    return { len: len, deg: deg, range: range, to: to, ok: len >= U.pull[0] };
  }
  /** the legal target nearest to pt within snap (tenths), or null */
  function snapTarget(list, pt, snap) {
    var best = null, bd = Infinity;
    (list || []).forEach(function (t) { var dx = t.x - pt.x, dy = t.y - pt.y, d = Math.sqrt(dx * dx + dy * dy); if (d <= snap && d < bd) { bd = d; best = t; } });
    return best;
  }
  /** the wing nearest an x (tenths): the drop of a shop tile on the base band */
  function nearestWing(x) { return x < 200 ? 'L' : x < 400 ? 'C' : 'R'; }
  /** wingIds(rs, side, wing, type) → {ids (orderable this turn), engaged (count), all} — engaged, fresh and carrying units stay
      out of a wing drag; cannons only with the «Пушки» chip */
  function wingIds(rs, side, wing, type) {
    var G = TR(), all = G.wingUnits(rs, side, wing, type === 'all' ? null : type) || [], ids = [], eng = 0;
    all.forEach(function (id) {
      var u = G.unit(rs, id); if (!u) return;
      if (u.type === 'cannon' && type !== 'cannon') return;
      if (G.fresh(rs, u)) return;
      if (G.carrying(u)) return;
      if (u.type === 'cannon' && u.firedRound === rs.round) return;
      if (G.engaged(rs, id)) { eng++; return; }
      ids.push(id);
    });
    return { ids: ids, engaged: eng, all: all };
  }
  /** the id of a fight's defender as a BC.field piece class: 'K' for the General (the Camp), else the roster letter */
  function clsOfSlot(slot) { var c = String(slot || 'P').charAt(0); return 'PNBRQK'.indexOf(c) >= 0 ? c : 'P'; }
  /** fightView(e) → the BC.field fight event for an engine 'fight' event (contract §16.6) */
  function fightView(e) {
    var kA = e.killedAtt || [], kD = e.killedDef || [];
    var kind = e.winner === 'att' ? (e.defWiped ? 'ko' : 'wound') : (e.hitsAtt ? 'backfire' : 'miss');
    var defGen = /^p[12]:K$/.test(String(e.def));
    return { fightId: 'tr' + e.id + ':' + (e.ply != null ? e.ply : ''), side: e.attSide, attId: e.att, defId: e.def, faces: e.faces, totals: e.totals,
      mods: { att: e.bA || 0, def: (e.bD || 0) + (e.terrain || 0) }, kind: kind, dmgDef: e.hitsDef || 0, dmgAtt: e.hitsAtt || 0,
      killedDef: !defGen && (kD.indexOf(e.def) >= 0 || (kind === 'ko' && String(e.def).indexOf('gate:') === 0)), killedAtt: kA.indexOf(e.att) >= 0,
      attCls: null, defCls: defGen ? 'K' : null, npc: e.defSide === 'npc' ? { kind: 'guard' } : null };
  }
  /** a fight plays at full tempo (Classic beat sheet) when the engine marks it big, or it is the first of the match */
  function isBig(e, first) { return !!(e && (e.big || first)); }
  /** the ironic line (§13) an event earns, or null: {event, id (speaker), side} */
  function quipFor(e, ctx) {
    ctx = ctx || {};
    switch (e.t) {
      case 'fire': return !e.hit && e.p >= 60 ? { event: 'missHigh', id: e.cannon } : null;
      case 'fight': {
        if (e.faces && e.faces[0] === 20) return { event: 'nat20', id: e.att };
        if (e.faces && e.faces[1] === 20 && String(e.def).indexOf('gate:') !== 0) return { event: 'nat20', id: e.def };
        if (e.winner === 'att' && e.p != null && e.p < 0.4) return { event: 'winLow', id: e.att };
        if (e.spear && e.winner === 'def') return { event: 'spearWall', id: e.def };
        if (e.faces && e.faces[0] === 1 && e.winner !== 'att') return { event: 'nat1', id: e.att };
        return null;
      }
      case 'cannonTaken': return { event: 'cannonTaken', id: e.id };
      case 'wreck': return e.crewId ? { event: 'cartWreck', id: e.crewId } : null;
      case 'capture': return e.island === 'big' ? { event: 'castleTaken', id: e.by } : null;
      case 'surrender': return ctx.gateId ? { event: 'guardsSurrender', id: ctx.gateId } : null;
      case 'pickup': return { event: 'sackPick', id: e.id };
      case 'drop': return ctx.near ? { event: 'sackDrop', id: ctx.near } : null;
      case 'walls': return { event: 'walls', id: ME + ':K' };
      case 'campHit': return { event: 'campHit', id: e.side + ':K' };
      case 'unload': return ctx.first ? { event: 'firstGold', id: e.id } : null;
    }
    return null;
  }
  /** resultState(rs) → the classic-like state the shared results screen reads (board with both Generals + the heroes who
      scored, players, cfg, over with a Treasure reason so no Classic branch fires) */
  function resultState(rs) {
    var ar = (rs.cfg && rs.cfg.armies) || { p1: 'tokugawa', p2: 'maurya' }, board = [], o = rs.over || {};
    ['p1', 'p2'].forEach(function (sd) {
      board.push({ id: sd + '-K', side: sd, army: ar[sd], cls: 'K', rid: ar[sd] + '.K', hp: rs.camps && rs.camps[sd] ? rs.camps[sd].hp : 1, maxHp: (K().HP || {}).camp || 5, kos: 0, blocks: 0 });
      var hs = (rs.stats && rs.stats[sd] && rs.stats[sd].heroes) || {};
      Object.keys(hs).forEach(function (slot) {
        var x = hs[slot]; if (!x || !(x.kills > 0) || slot === 'K') return;
        board.push({ id: sd + '-' + slot, side: sd, army: ar[sd], cls: clsOfSlot(slot), rid: ar[sd] + '.' + slot, hp: x.routed ? 0 : 1, maxHp: 1, kos: x.kills, blocks: 0 });
      });
    });
    return { board: board, players: { p1: { army: ar.p1, captured: [] }, p2: { army: ar.p2, captured: [] } },
      cfg: { tier: 'v4', seed: rs.cfg ? rs.cfg.seed : 0, armies: ar, human: ['p1'] },
      over: { winner: o.winner || null, reason: 'tr-' + (o.reason || 'surrender'), draw: !o.winner }, ply: rs.ply || 0, treasure: true };
  }
  /** densify(points, step) → the points with extra ones so no segment is longer than step (one hop per segment) */
  function densify(pts, step) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      if (i === 0) { out.push(pts[0]); continue; }
      var a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy), n = Math.max(1, Math.ceil(L / Math.max(8, step)));
      for (var k = 1; k <= n; k++) out.push({ x: a.x + dx * k / n, y: a.y + dy * k / n });
    }
    return out;
  }

  // ================================================================== the screen
  var S = null;
  function alive(tok) { return !!(S && (tok == null || S.tok === tok)); }
  function sound(c) { try { A().sound(c); } catch (e) { /* audio */ } }
  function haptic(p) { try { A().haptic(p); } catch (e) { /* none */ } }
  function reduced() { try { return !!A().reducedMotion(); } catch (e) { return false; } }
  function instant() { try { return A().speed && A().speed() === 'instant'; } catch (e) { return false; } }
  function speedK() { try { var k = A().speedK(); return k > 0 ? k : 0; } catch (e) { return 1; } }
  function toast(t) { try { A().toast(t); } catch (e) { /* none */ } }
  function hints() { var p = A().progress; p.hints = p.hints || {}; return p.hints; }
  function saveP() { try { A().saveProgress(); } catch (e) { /* storage */ } }

  /* ---------------------------------------------------------------- waits that a tap can cut short */
  function wait(ms) {
    if (!S) return Promise.resolve();
    var m = S.fast ? Math.min(ms, 40) : ms;
    return new Promise(function (res) {
      var rec = { res: res, t: 0 };
      rec.t = setTimeout(function () { if (S) S.waits = S.waits.filter(function (x) { return x !== rec; }); res(); }, m);
      if (S) S.waits.push(rec); else res();
    });
  }
  function skip() {
    if (!S || S.phase === 'plan' || S.phase === 'over') return;
    if (S.fast) return;
    S.fast = true;
    S.waits.forEach(function (w) { clearTimeout(w.t); w.res(); }); S.waits = [];
    (S.skips || []).forEach(function (f) { try { f(); } catch (e) { /* done */ } }); S.skips = [];
    try { if (BC.field && BC.field.clear) BC.field.clear(); } catch (e) { /* field */ }
    try { if (BC.anim) BC.anim.clear(); } catch (e) { /* anim */ }
  }
  function skippable(p) {
    if (!S || S.fast) return Promise.resolve();
    return new Promise(function (res) { var done = false, fin = function () { if (!done) { done = true; res(); } }; S.skips.push(fin); Promise.resolve(p).then(fin, fin); });
  }

  var screen = {};
  screen.mount = function (el, p) {
    p = p || {};
    if (!TR() || !p.rs || !ART()) { A().go('hub', {}, { replace: true }); return; }
    var rs = p.rs;
    S = { el: el, rs: rs, ds: TR().clone(rs), meta: p.meta || {}, tok: {}, dom: {}, phase: 'plan', fast: false, waits: [], skips: [],
      sel: { wing: null, type: 'all', unit: null }, shop: false, ptr: null, lastTap: null, fireSel: null, ghosts: [], spoke: {}, fought: false,
      maxHp: {}, groundKey: '', coachQ: [], coachT: 0, idleT: 0, lastInput: now(), ver: 0, banked0: { p1: rs.banked.p1, p2: rs.banked.p2 }, done: false };
    var root = h('div.tr8.match', { 'data-testid': 'treasure' });
    S.root = root;
    el.appendChild(root);
    document.documentElement.classList.add('tr8-on');
    // top bar: ⚑ · turn n/17 (blue = yours, red = the enemy's) · gold · Camp ❤ you | foe · ☰
    var flag = h('button.ibtn.tr-flag', { type: 'button', 'aria-label': T('rt.flag'), title: T('rt.flag'), 'data-testid': 'tr-flag' }, '⚑');
    flag.addEventListener('click', function () { sound('tap'); confirmSurrender(); });
    S.roundEl = h('div.tr-round', { 'data-testid': 'tr-round' });
    S.goldTop = h('div.tr-gold-top', { 'data-testid': 'tr-gold-top', title: T('tr.gold') });
    S.campEl = h('div.tr-camps', { 'data-testid': 'tr-camps', title: T('tr.camp') });
    var menuB = ui().menuButton ? ui().menuButton(function () { return { kind: 'treasure', onQuit: quit, onHowto: function () { howto(false); } }; }) : null;
    if (menuB) menuB.classList.add('tr-menu');
    root.appendChild(h('div.tr-top', flag, h('div.tr-top-mid', S.roundEl, S.goldTop, S.campEl), menuB));
    // the field box (grass letterbox) + the 60 × 100 stage
    S.box = h('div.tr-box.tr8-field-bg', { 'data-testid': 'tr-field' });
    S.stage = h('div.tr-stage');
    S.ground = h('div.tr-ground', { 'aria-hidden': 'true' });
    S.planL = h('div.tr-plan', { 'aria-hidden': 'true' });
    S.tokL = h('div.tr-toks');
    S.aimL = h('div.tr-aim', { 'aria-hidden': 'true' });
    S.fx = h('div.b-fx.tr-fx', { 'aria-hidden': 'true' });
    S.over = h('div.b-over.tr-over');
    S.plate = h('div.tr-plate', { 'data-testid': 'tr-odds', 'aria-live': 'polite' });
    S.stage.appendChild(S.ground); S.stage.appendChild(S.planL); S.stage.appendChild(S.tokL); S.stage.appendChild(S.aimL);
    S.stage.appendChild(S.fx); S.stage.appendChild(S.over); S.stage.appendChild(S.plate);
    S.box.appendChild(S.stage);
    S.coach = h('div.tr-coach', { 'data-testid': 'tr-coach', 'aria-live': 'polite' });
    S.box.appendChild(S.coach);
    S.banner = h('div.tr-banner', { 'data-testid': 'tr-banner' });
    S.box.appendChild(S.banner);
    root.appendChild(S.box);
    // the command bar
    S.cmd = h('div.tr-cmd', { 'data-testid': 'tr-cmd' });
    root.appendChild(S.cmd);
    buildCmd();
    // the BC.field view adapter (dice, result words, banners, bubbles over the tokens)
    S.V = view();
    if (BC.field && BC.field.attach) { try { BC.field.attach(S.V, { mode: 'rt', bottom: ME }); } catch (e) { /* field */ } }
    if (BC.anim) { try { BC.anim.bind(S.stage); } catch (e) { /* anim */ } }
    bindPointer();
    layout();
    S.onResize = function () { layout(); };
    window.addEventListener('resize', S.onResize);
    startPlayerTurn(true);
    var hs = hints();
    if (!hs.treasureHowto) { hs.treasureHowto = true; saveP(); howto(true); }
    else firstWords();
  };
  screen.unmount = function () {
    if (!S) return;
    window.removeEventListener('resize', S.onResize);
    clearTimeout(S.idleT); clearTimeout(S.coachT);
    S.waits.forEach(function (w) { clearTimeout(w.t); }); S.waits = [];
    if (S.ptr && S.ptr.holdT) clearTimeout(S.ptr.holdT);
    try { if (BC.field && BC.field.detach) BC.field.detach(); } catch (e) { /* field */ }
    try { if (BC.anim) BC.anim.clear(); } catch (e) { /* anim */ }
    document.documentElement.classList.remove('tr8-on');
    S = null;
  };
  screen.onLang = function () { if (!S) return; buildCmd(); renderTop(); renderCmd(); };
  screen.onKey = function (e) {
    if (!S) return false;
    if (e.key === 'Enter' && S.phase === 'plan') { endTurn(); return true; }
    if (e.key === 'Escape' && (S.sel.wing || S.sel.unit || S.shop)) { S.sel.wing = null; S.sel.unit = null; S.shop = false; S.fireSel = null; renderAll(); renderCmd(); return true; }
    return false;
  };

  /* ---------------------------------------------------------------- layout */
  function layout() {
    if (!S) return;
    var W = window.innerWidth, H = window.innerHeight, z = fit(W, H), st = S.root.style;
    S.root.classList.toggle('desk', z.desk);
    S.root.classList.toggle('low', !z.desk && H <= 700);
    st.setProperty('--tr-top', z.top + 'px'); st.setProperty('--tr-cmd', z.cmd + 'px'); st.setProperty('--tr-side', z.side + 'px');
    var bw = S.box.clientWidth || z.boxW, bh = S.box.clientHeight || z.boxH;
    var s = Math.max(1, Math.min(bw / 60, bh / 100));
    S.s = s; S.k = clamp(s / 6.5, 0.62, 1.25);
    S.sw = 60 * s; S.sh = 100 * s;
    var ss = S.stage.style;
    ss.width = S.sw + 'px'; ss.height = S.sh + 'px'; ss.left = Math.round((bw - S.sw) / 2) + 'px'; ss.top = Math.round((bh - S.sh) / 2) + 'px';
    var sq = Math.round(44 * S.k);
    S.V.sq = sq; S.V.N = Math.max(1, Math.round(S.sw / sq)); S.V.H = S.sh;
    S.fx.style.setProperty('--sq', sq + 'px');
    S.groundKey = '';
    renderAll(true);
  }
  function px(x, y) { return toStage(x, y, S.s); }
  function tokPx(type) { var U = UIK().tokenPx; return Math.round((U[type] || 44) * S.k); }

  /* ---------------------------------------------------------------- the view adapter for BC.field (contract §16.6) */
  function view() {
    var V = {
      el: S.stage, fxLayer: S.fx, overlay: S.over, laneLayer: function () { return null; }, sq: 44, N: 9, H: 600, state: null, units: S.dom,
      anchor: function (id) {
        if (!S || id == null) return null;
        var d = S.dom[id]; if (!d) return null;
        return { x: d.cx, y: d.cy - d.size / 2, r: d.cy < V.H * 0.15 ? 0 : 1, c: Math.round(d.cx / V.sq), s: V.sq, sq: null };
      },
      unitFig: function (id) { var d = S && S.dom[id]; return d ? d.fig : null; },
      unitHpw: function () { return null; },
      unitPiece: function (id) { return S ? pieceFor(id) : null; },
      setState: function () { if (S) renderTokens(); },
      syncUnit: function () { /* tokens repaint from the display state after each event */ },
      lift: function (id, on) { var d = S && S.dom[id]; if (d) d.el.classList.toggle('lift', !!on); },
      flash: function (id) { var d = S && S.dom[id]; if (!d) return; d.el.classList.add('flash'); setTimeout(function () { if (d.el) d.el.classList.remove('flash'); }, 220); },
      sqClientRect: function (id) { var d = S && id != null && S.dom[id]; return d ? d.el.getBoundingClientRect() : null; }
    };
    return V;
  }
  function pieceFor(id) {
    if (!S) return null;
    var p = null;
    try { p = TR().pseudo(S.ds, id); } catch (e) { p = null; }
    if (!p) return null;
    if (p.side === 'p1' || p.side === 'p2') p.army = p.army || S.rs.cfg.armies[p.side];
    p.maxHp = p.maxHp || S.maxHp[id] || p.hp || 1;
    return p;
  }
  function shimState() {
    var sh = TR().shim(S.ds), ar = S.rs.cfg.armies;
    sh.players = { p1: { army: ar.p1 }, p2: { army: ar.p2 } };
    sh.cfg.seed = S.rs.cfg.seed; sh.ply = S.ds.ply;
    (S.ds.islands || []).forEach(function (isl) { ['p1', 'p2'].forEach(function (sd) { if (isl.owner === 'npc' && isl.guards[sd] > 0) { var g = pieceFor('gate:' + isl.id + ':' + sd); if (g) sh.board.push(g); } }); });
    return sh;
  }

  /* ---------------------------------------------------------------- the top bar + the command bar */
  function renderTop() {
    if (!S) return;
    var rs = S.rs, lim = ((K().TURNS || {}).limit || 17) + (rs.overtime ? ((K().TURNS || {}).overtime || 1) : 0);
    var mine = rs.side === ME && !rs.over;
    S.roundEl.textContent = T('tr.round', { n: Math.min(rs.round, lim), max: lim });
    S.roundEl.className = 'tr-round ' + (mine ? 'mine' : 'foe');
    S.roundEl.title = mine ? T('tr.yourTurn') : T('tr.foeTurn');
    S.goldTop.textContent = '💰 ' + S.ds.purse[ME];
    var cm = S.ds.camps;
    S.campEl.innerHTML = '';
    S.campEl.appendChild(h('span.tr-camp.me', { 'data-testid': 'tr-camp-p1' }, '❤' + cm.p1.hp));
    S.campEl.appendChild(h('span.tr-camp-sep', '|'));
    S.campEl.appendChild(h('span.tr-camp.foe', { 'data-testid': 'tr-camp-p2' }, '❤' + cm.p2.hp));
  }
  function buildCmd() {
    if (!S) return;
    var c = S.cmd; c.innerHTML = '';
    S.wingB = {}; S.chipB = {}; S.tileB = {};
    S.row1 = h('div.tr-row1');
    S.wingRow = h('div.tr-wings', { role: 'group' });
    WINGS.forEach(function (w) {
      var b = h('button.tr-wing', { type: 'button', 'data-wing': w, 'data-testid': 'tr-wing-' + w, 'aria-pressed': 'false' }, h('span.tr-wing-l', T('tr.wing.' + w)), h('i.tr-wing-n'));
      b.addEventListener('click', function () { tapWing(w); });
      S.wingB[w] = b; S.wingRow.appendChild(b);
    });
    S.shopRow = h('div.tr-shop', { role: 'group', 'aria-label': T('tr.shop'), 'data-testid': 'tr-shop' });
    SHOP.forEach(function (t) {
      var tile = h('button.tr-tile', { type: 'button', 'data-unit': t, 'data-testid': 'tr-buy-' + t },
        h('span.tr-tile-ic'), h('span.tr-tile-n', T('tr.type.' + t)), h('b.tr-tile-p', '💰' + ((K().PRICE || {})[t] || 0)));
      tile.querySelector('.tr-tile-ic').innerHTML = ART().shopIcon(t, { side: ME, army: S.rs.cfg.armies[ME], size: 30 });
      tile.title = T('tr.unit.' + t);
      tile.addEventListener('pointerdown', function (e) { tileDown(e, t); });
      tile.addEventListener('click', function (e) { if (S && S.tileDrag && S.tileDrag.moved) { e.preventDefault(); return; } buy(t, S ? S.sel.wing : null); });
      S.tileB[t] = tile; S.shopRow.appendChild(tile);
    });
    S.endB = h('button.tr-end', { type: 'button', 'data-testid': 'tr-end' }, h('span.tr-end-l'));
    S.endB.addEventListener('click', function () { sound('tap'); endTurn(); });
    S.row1.appendChild(S.wingRow); S.row1.appendChild(S.shopRow); S.row1.appendChild(S.endB);
    S.row2 = h('div.tr-row2');
    S.chips = h('div.tr-chips', { role: 'group' });
    CHIPS.forEach(function (t) {
      var b = h('button.tr-chip', { type: 'button', 'data-type': t, 'data-testid': 'tr-chip-' + t, 'aria-pressed': String(t === 'all') }, h('i.tr-chip-ic', { 'aria-hidden': 'true' }, GLYPH[t]), h('span.tr-chip-l', T('tr.type.' + t)));
      b.addEventListener('click', function () { tapChip(t); });
      S.chipB[t] = b; S.chips.appendChild(b);
    });
    S.purseB = h('button.tr-purse', { type: 'button', 'data-testid': 'tr-purse', 'aria-expanded': 'false' }, h('b.tr-purse-n'), h('i.tr-purse-a', '▸'));
    S.purseB.addEventListener('click', function () { sound('tap'); toggleShop(); });
    S.row2.appendChild(S.chips); S.row2.appendChild(S.purseB);
    c.appendChild(S.row1); c.appendChild(S.row2);
    S.hintEl = h('div.tr-cmd-hint', { 'data-testid': 'tr-cmd-hint' });
    c.appendChild(S.hintEl);
  }
  function renderCmd() {
    if (!S) return;
    var rs = S.rs, plan = S.phase === 'plan' && rs.side === ME && !rs.over;
    S.cmd.classList.toggle('shop-on', !!S.shop);
    S.cmd.classList.toggle('locked', !plan);
    WINGS.forEach(function (w) {
      var b = S.wingB[w], wi = wingIds(rs, ME, w, S.sel.type), n = b.querySelector('.tr-wing-n');
      b.setAttribute('aria-pressed', String(S.sel.wing === w));
      n.textContent = wi.engaged ? '−' + wi.engaged : '';
      n.title = wi.engaged ? T('tr.engaged', { n: wi.engaged }) : '';
      b.classList.toggle('empty', !wi.all.length);
      b.disabled = !plan;
    });
    CHIPS.forEach(function (t) { S.chipB[t].setAttribute('aria-pressed', String(S.sel.type === t)); S.chipB[t].disabled = !plan; });
    var shop = TR().shop(rs, ME);
    shop.forEach(function (it) { var b = S.tileB[it.unit]; if (!b) return; b.classList.toggle('off', !!it.why); b.disabled = !plan || !!it.why; b.dataset.why = it.why || ''; });
    S.purseB.querySelector('.tr-purse-n').textContent = '💰 ' + S.ds.purse[ME];
    S.purseB.setAttribute('aria-expanded', String(!!S.shop));
    S.purseB.title = T('tr.purse', { n: S.ds.purse[ME] });
    S.purseB.disabled = !plan;
    S.endB.querySelector('.tr-end-l').textContent = plan ? T('tr.endTurn') : (rs.over ? T('tr.reject.over') : T('tr.foeTurn'));
    S.endB.disabled = !plan;
    S.endB.classList.toggle('foe', !plan);
    S.hintEl.textContent = S.shop ? T('tr.shop.hint') : (!plan && !rs.over ? T('tr.skip') : '');
    renderTop();
  }
  function tapWing(w) {
    if (!S || S.phase !== 'plan') return;
    sound('tap');
    S.sel.unit = null; S.fireSel = null;
    S.sel.wing = S.sel.wing === w ? null : w;
    if (S.sel.wing) coach('wing', 'tr.coach.wing', true);
    renderAll(); renderCmd();
  }
  function tapChip(t) {
    if (!S || S.phase !== 'plan') return;
    sound('tap');
    S.sel.type = t;
    renderAll(); renderCmd();
  }
  function toggleShop() {
    if (!S || S.phase !== 'plan') return;
    S.shop = !S.shop;
    if (S.shop) { hints().tr8shop = true; saveP(); }
    renderCmd();
  }
  /** the current selection's orderable ids (a wing with the type chip, or one unit) */
  function selIds() {
    if (!S) return [];
    if (S.sel.unit) return [S.sel.unit];
    if (S.sel.wing) return wingIds(S.rs, ME, S.sel.wing, S.sel.type).ids;
    return [];
  }

  /* ---------------------------------------------------------------- rendering the field */
  function renderAll(full) { if (!S) return; renderGround(full); renderTokens(); renderPlan(); }
  function renderGround(force) {
    var ds = S.ds, lateR = (K().TURNS || {}).sudden || 12;
    var cracked = S.rs.round >= lateR;
    var isl = ds.islands.map(function (i) { return { id: i.id, x: i.x, y: i.y, r: i.r, gold: i.gold, max: i.id === 'big' ? ((K().GOLD || {}).big || 14) : ((K().GOLD || {}).small || 8), owner: i.owner }; });
    var key = JSON.stringify(isl) + cracked + S.sw;
    if (!force && key === S.groundKey) return;
    S.groundKey = key;
    S.ground.innerHTML = ART().field({ theme: 'day', grid: true, islands: isl, camps: { p1: { cracked: cracked }, p2: { cracked: cracked } } });
  }
  /** every token on the field: units, the gate guards, the two Generals on their Camps, the dropped sacks */
  function entities() {
    var ds = S.ds, G = TR(), out = [], sel = S.sel, rs = S.rs, plan = S.phase === 'plan' && rs.side === ME;
    var wingSet = null;
    if (sel.wing && plan) { wingSet = {}; wingIds(rs, ME, sel.wing, sel.type).ids.forEach(function (id) { wingSet[id] = 1; }); }
    ds.units.forEach(function (u) {
      S.maxHp[u.id] = Math.max(S.maxHp[u.id] || 0, u.hp);
      var mine = u.side === ME, origin = String(u.id).slice(0, 2);
      var e = { id: u.id, kind: 'unit', type: u.type, side: u.side, x: u.x, y: u.y, size: tokPx(u.type), u: u };
      e.o = { type: u.type, side: u.side, army: u.army, slot: u.slot, size: e.size, hp: u.type === 'cannon' ? u.hp : u.hp, hpMax: S.maxHp[u.id],
        men: u.type === 'cannon' ? null : G.men(u), gold: u.gold || 0,
        sel: plan && mine && (sel.unit === u.id || (wingSet && wingSet[u.id]) || S.fireSel === u.id),
        free: plan && mine && G.mobile(u) && G.engaged(S.ds, u.id),
        fresh: G.fresh(ds, u), dim: !!(plan && mine && wingSet && !wingSet[u.id] && !sel.unit),
        reload: u.type === 'cannon' && mine && plan && G.canFire(rs, u.id) === 'reload',
        captured: u.type === 'cannon' && origin !== u.side ? u.side : null, label: u.slot };
      out.push(e);
    });
    ds.islands.forEach(function (isl) {
      if (isl.owner !== 'npc') return;
      ['p1', 'p2'].forEach(function (sd) {
        var n = isl.guards[sd]; if (!(n > 0)) return;
        var g = isl.gates[sd];
        out.push({ id: 'gate:' + isl.id + ':' + sd, kind: 'gate', type: 'guard', side: 'npc', x: g.x, y: g.y, size: tokPx('gate'), island: isl.id, facing: sd,
          o: { island: isl.id, n: n, facing: sd, size: tokPx('gate') } });
      });
    });
    ['p1', 'p2'].forEach(function (sd) {
      var c = ds.camps[sd];
      out.push({ id: sd + ':K', kind: 'general', type: 'general', side: sd, x: c.x, y: c.y, size: Math.round(UIK().tokenPx.camp * 0.56 * S.k),
        o: { type: 'general', side: sd, army: S.rs.cfg.armies[sd], slot: 'K', size: Math.round(UIK().tokenPx.camp * 0.56 * S.k), hp: c.hp, hpMax: (K().HP || {}).camp || 5 } });
    });
    (ds.sacks || []).forEach(function (sk) {
      out.push({ id: sk.id, kind: 'sack', type: 'sack', side: 'npc', x: sk.x, y: sk.y, size: Math.round(30 * S.k), o: { gold: sk.gold, size: Math.round(30 * S.k) } });
    });
    return out;
  }
  function svgFor(e) {
    var a = ART();
    if (e.kind === 'gate') return a.guard(e.o);
    if (e.kind === 'sack') return a.sack(e.o);
    return a.token(e.o);
  }
  function renderTokens() {
    if (!S) return;
    var list = entities(), seen = {};
    list.forEach(function (e) {
      seen[e.id] = 1;
      var d = S.dom[e.id];
      if (!d) {
        var fig = h('div.tr-u-fig');
        var el = h('div.tr-u', { 'data-id': e.id, 'data-kind': e.kind, 'data-type': e.type, 'data-side': e.side, 'data-testid': 'tr-u-' + e.id }, fig);
        d = { el: el, fig: fig, img: fig, key: '', id: e.id };
        S.dom[e.id] = d; S.tokL.appendChild(el);
      }
      var p = px(e.x, e.y);
      d.cx = p.x; d.cy = p.y; d.size = e.size; d.e = e;
      d.el.style.width = e.size + 'px'; d.el.style.height = e.size + 'px';
      d.el.style.transform = 'translate(' + Math.round(p.x - e.size / 2) + 'px,' + Math.round(p.y - e.size / 2) + 'px)';
      d.el.dataset.side = e.side;
      var key = JSON.stringify(e.o);
      if (key !== d.key) { d.key = key; d.fig.innerHTML = svgFor(e); }
      d.el.classList.toggle('mine', e.side === ME);
    });
    Object.keys(S.dom).forEach(function (id) {
      if (seen[id]) return;
      var d = S.dom[id];
      if (d.dying) return;
      if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
      delete S.dom[id];
    });
    S.V.state = shimState();
  }
  /** this turn's plan: every own standing order as a path (solid to this turn's reach, dotted beyond), the enemy's last moves
      as faint ghosts, plus the live drag preview */
  function renderPlan() {
    if (!S) return;
    var a = ART(), frags = [], rs = S.rs, G = TR(), M = K().MOVE || {};
    if (S.phase === 'plan' && rs.side === ME) {
      rs.units.forEach(function (u) {
        if (u.side !== ME || !u.order) return;
        var o = u.order, dest = null, target = null;
        if (o.kind === 'attack') target = o.target;
        else if (o.kind === 'move' || o.kind === 'home') dest = o.to;
        else if (o.kind === 'loop') { var isl = G.island(rs, o.island); if (isl) dest = isl.yards[ME]; }
        if (!dest && !target) return;
        var wp = null; try { wp = G.walkPreview(rs, u.id, dest || { x: u.x, y: u.y }, target); } catch (e) { wp = null; }
        if (!wp || !wp.full || wp.full.length < 2) return;
        frags.push(a.path({ points: wp.full, reach: M[u.type] || 80, side: ME, attack: o.kind === 'attack', carry: o.kind === 'home' && u.gold > 0 }));
      });
    }
    (S.ghosts || []).forEach(function (g) { frags.push(a.path({ points: g.points, reach: 0, side: g.side, ghost: true })); });
    if (S.preview) frags = frags.concat(S.preview);
    S.planL.innerHTML = frags.length ? a.overlay(frags) : '';
  }

  /* ---------------------------------------------------------------- pointer input (contract §16.3) */
  function bindPointer() {
    var st = S.stage;
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', onCancel);
    st.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    S.box.addEventListener('pointerdown', function (e) { if (e.target === S.box || e.target === S.coach) { if (S.phase !== 'plan') skip(); } });
    S.cmd.addEventListener('pointerdown', function () { if (S && S.phase !== 'plan') skip(); });
  }
  function local(e) { var r = S.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hitR(d) { return Math.max(UIK().hitPx / 2, d.size / 2 + 4); }
  /** the token under a stage point: {own: my unit} / {any: anything} / {target: an enemy unit, a gate facing me, the enemy Camp} */
  function hitAt(p, what) {
    var best = null, bd = Infinity, G = TR();
    Object.keys(S.dom).forEach(function (id) {
      var d = S.dom[id], e = d.e; if (!e || d.dying) return;
      var dx = d.cx - p.x, dy = d.cy - p.y, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd > hitR(d) || dd >= bd) return;
      if (what === 'own' && !(e.kind === 'unit' && e.side === ME)) return;
      if (what === 'target') {
        if (e.kind === 'unit' && e.side === ME) return;
        if (e.kind === 'gate' && e.facing !== ME) return;
        if (e.kind === 'general' && e.side === ME) return;
        if (e.kind === 'sack') return;
      }
      bd = dd; best = e;
    });
    if (!best && what === 'target') {                                 // an island itself (not mine) = its gate on my side
      var pt = fromStage(p.x, p.y, S.s), isl = G.islandAt(S.rs, pt);
      if (isl && isl.owner !== ME) best = { id: 'gate:' + isl.id + ':' + ME, kind: 'gate', island: isl.id, side: 'npc', facing: ME };
      var cp = S.rs.camps[FOE], dc = Math.sqrt((pt.x - cp.x) * (pt.x - cp.x) + (pt.y - cp.y) * (pt.y - cp.y));
      if (!best && dc <= 70) best = { id: FOE + ':K', kind: 'general', side: FOE };
    }
    return best;
  }
  /** the engine target string of a hit entity */
  function targetOf(e) {
    if (!e) return null;
    if (e.kind === 'gate') return 'gate:' + e.island;
    if (e.kind === 'general') return 'camp:' + e.side;
    if (e.kind === 'unit') return e.id;
    return null;
  }
  function onDown(e) {
    if (!S) return;
    try { A().firstGesture && A().firstGesture(); } catch (x) { /* audio */ }
    S.lastInput = now(); idleArm();
    if (S.phase !== 'plan') { skip(); return; }
    if (S.ptr) return;
    var p = local(e), own = hitAt(p, 'own'), any = hitAt(p, 'any');
    S.ptr = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: now(), own: own, any: any, mode: 'down', holdT: 0 };
    try { S.stage.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ }
    if (own && own.type === 'cannon' && S.rs.side === ME && TR().canFire(S.rs, own.id) == null && TR().fireTargets(S.rs, own.id).length) {
      var P = S.ptr;
      P.holdT = setTimeout(function () { if (S && S.ptr === P && P.mode === 'down') startAim(own); }, UIK().holdMs);
    }
    e.preventDefault();
  }
  function onMove(e) {
    if (!S || !S.ptr || e.pointerId !== S.ptr.id) return;
    var P = S.ptr, p = local(e); P.x = p.x; P.y = p.y;
    if (P.mode === 'aim') { updateAim(); return; }
    if (P.mode === 'down') {
      var dx = P.x - P.x0, dy = P.y - P.y0;
      if (Math.sqrt(dx * dx + dy * dy) > UIK().dragPx) { clearTimeout(P.holdT); beginDrag(); }
    }
    if (P.mode === 'drag') updateDrag();
  }
  function onUp(e) {
    if (!S || !S.ptr || e.pointerId !== S.ptr.id) return;
    var P = S.ptr; S.ptr = null;
    clearTimeout(P.holdT);
    try { S.stage.releasePointerCapture(e.pointerId); } catch (x) { /* fine */ }
    if (P.mode === 'aim') { endAim(P); return; }
    if (P.mode === 'drag') { endDrag(P); return; }
    if (P.mode === 'down') tap(P);
  }
  function onCancel(e) {
    if (!S || !S.ptr || e.pointerId !== S.ptr.id) return;
    clearTimeout(S.ptr.holdT); S.ptr = null; S.preview = null; S.aim = null; S.aimL.innerHTML = ''; hidePlate(); renderPlan();
  }
  function tap(P) {
    var any = P.any, t = now();
    // double-tap (300 ms, 24 px) on anything → its character card
    if (S.lastTap && any && S.lastTap.id === any.id && t - S.lastTap.t <= UIK().dblMs && Math.abs(P.x - S.lastTap.x) <= 24 && Math.abs(P.y - S.lastTap.y) <= 24) {
      S.lastTap = null; openCard(any); return;
    }
    S.lastTap = { t: t, x: P.x, y: P.y, id: any ? any.id : null };
    // a cannon picked by a tap, then a tap on a target: fire (the accessibility fallback)
    if (S.fireSel && !P.own) {
      var tgt = hitAt({ x: P.x, y: P.y }, 'target'), tg = targetOf(tgt);
      if (tg) { var cid = S.fireSel; S.fireSel = null; act({ kind: 'fire', cannon: cid, target: tg }); return; }
    }
    if (P.own) {
      sound('tap');
      var id = P.own.id;
      S.sel.wing = null;
      if (S.sel.unit === id) { S.sel.unit = null; S.fireSel = null; }
      else {
        S.sel.unit = id; S.fireSel = null;
        var u = TR().unit(S.rs, id);
        if (u && u.type === 'cannon' && TR().canFire(S.rs, id) == null) {
          S.fireSel = id; coach('cannon', 'tr.coach.cannon', true);
          S.aimL.innerHTML = ART().overlay([ART().rings({ at: { x: u.x, y: u.y }, side: ME })]);
          setTimeout(function () { if (S && S.fireSel === id && !S.aim) S.aimL.innerHTML = ''; }, 2400);
        }
      }
      renderAll(); renderCmd();
      return;
    }
    if (!any && (S.sel.unit || S.fireSel)) { S.sel.unit = null; S.fireSel = null; S.aimL.innerHTML = ''; renderAll(); renderCmd(); }
  }

  /* ---------------------------------------------------------------- dragging: one unit or the selected wing */
  function beginDrag() {
    var P = S.ptr, rs = S.rs;
    if (P.own) {
      var u = TR().unit(rs, P.own.id);
      if (!u) { P.mode = 'none'; return; }
      P.drag = { kind: 'unit', ids: [u.id], lead: u.id, cannon: u.type === 'cannon' };
    } else {
      var ids = selIds();
      if (!ids.length) {
        P.mode = 'none';
        if (S.sel.wing) { var wi = wingIds(rs, ME, S.sel.wing, S.sel.type); toast(wi.engaged ? T('tr.engaged', { n: wi.engaged }) : T('tr.reject.fresh')); }
        return;
      }
      P.drag = { kind: 'group', ids: ids };
    }
    P.mode = 'drag';
    S.fireSel = null;
    updateDrag();
  }
  function leadOf(ids) {
    var G = TR(), us = ids.map(function (id) { return G.unit(S.rs, id); }).filter(function (u) { return u && G.mobile(u) && !G.carrying(u); });
    if (!us.length) return null;
    try { var l = G._.leadOf(us); return l ? l.id : us[0].id; } catch (e) { return us[0].id; }
  }
  function updateDrag() {
    var P = S.ptr, D = P.drag, G = TR(), a = ART(), rs = S.rs, M = K().MOVE || {};
    var dest = fromStage(P.x, P.y, S.s), tgtE = D.cannon ? null : hitAt({ x: P.x, y: P.y }, 'target'), target = targetOf(tgtE);
    var frags = [];
    D.dest = dest; D.target = target; D.tgtE = tgtE;
    if (D.kind === 'unit') {
      var u = G.unit(rs, D.lead), wp = null;
      try { wp = G.walkPreview(rs, D.lead, dest, target); } catch (e) { wp = null; }
      if (wp && wp.full) frags.push(a.path({ points: wp.full, reach: M[u.type] || 80, side: ME, attack: !!target, carry: u.gold > 0 && G.inBand(ME, dest) }));
      D.turns = wp ? wp.turns : 0;
    } else {
      var lead = target ? leadOf(D.ids) : null;
      if (target && lead) {
        D.lead = lead;
        var lw = null; try { lw = G.walkPreview(rs, lead, dest, target); } catch (e) { lw = null; }
        if (lw && lw.full) frags.push(a.path({ points: lw.full, reach: M[G.unit(rs, lead).type] || 80, side: ME, attack: true }));
        D.turns = lw ? lw.turns : 0;
      } else {
        var fm = []; try { fm = G.formation(rs, D.ids, dest); } catch (e) { fm = []; }
        var mx = 0;
        fm.forEach(function (f) {
          var uu = G.unit(rs, f.id); if (!uu) return;
          var pw = null; try { pw = G.walkPreview(rs, f.id, f.to, null); } catch (e) { pw = null; }
          if (pw && pw.full) frags.push(a.path({ points: pw.full, reach: M[uu.type] || 80, side: ME }));
          if (pw) mx = Math.max(mx, pw.turns || 0);
          var sp = toStage(f.to.x, f.to.y, 10);                       // the ghost spot (viewBox px: 600 × 1000)
          frags.push('<circle class="tr-ghost-dot" cx="' + Math.round(sp.x) + '" cy="' + Math.round(sp.y) + '" r="16" fill="#FFFFFF" fill-opacity=".28" stroke="#FFFFFF" stroke-opacity=".85" stroke-width="3" stroke-dasharray="6 5"/>');
        });
        D.turns = mx;
      }
    }
    S.preview = frags;
    renderPlan();
    // the plate over the finger: the odds of an attack, or the turns a walk takes
    if (target) {
      var pv = null; try { pv = G.preview(rs, D.lead || leadOf(D.ids), target); } catch (e) { pv = null; }
      showPlate(P, pv);
    } else showPlate(P, null, D.turns);
  }
  function showPlate(P, pv, turns) {
    var el = S.plate; el.innerHTML = '';
    if (pv) {
      el.appendChild(h('div.tr-plate-t', T('tr.odds', { a: pv.aF, d: pv.dF, p: Math.round((pv.win || 0) * 100) })));
      var bs = h('div.tr-plate-b');
      var a = ART();
      (pv.joinA || []).forEach(function () { var s = h('span.tr-badge'); s.innerHTML = a.badge('sword', null, { size: 20 }); bs.appendChild(s); });
      (pv.joinD || []).forEach(function () { var s = h('span.tr-badge'); s.innerHTML = a.badge('shield', null, { size: 20 }); bs.appendChild(s); });
      if (pv.spear) { var sp = h('span.tr-badge.txt'); sp.innerHTML = a.badge('spear', null, { size: 20 }); sp.appendChild(h('span', T('tr.badge.wall'))); bs.appendChild(sp); }
      if (pv.terrain) { var tr = h('span.tr-badge.txt'); tr.innerHTML = a.badge('terrain', null, { size: 20 }); tr.appendChild(h('span', T('tr.badge.terrain', { n: pv.terrain }))); bs.appendChild(tr); }
      if (pv.turns > 1 && !pv.reachable) bs.appendChild(h('span.tr-badge.txt', h('span', T('tr.turns', { n: pv.turns }))));
      if (bs.firstChild) el.appendChild(bs);
      el.className = 'tr-plate on atk';
    } else if (turns > 1) {
      el.appendChild(h('div.tr-plate-t', T('tr.turns', { n: turns })));
      el.className = 'tr-plate on';
    } else { el.className = 'tr-plate'; return; }
    var w = el.offsetWidth || 120, hh = el.offsetHeight || 30;
    var x = clamp(P.x - w / 2, 2, S.sw - w - 2), y = P.y - hh - 46;
    if (y < 2) y = P.y + 40;
    el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  function hidePlate() { if (S) { S.plate.className = 'tr-plate'; S.plate.innerHTML = ''; } }
  function endDrag(P) {
    var D = P.drag; S.preview = null; hidePlate();
    if (!D) { renderPlan(); return; }
    var G = TR(), inp;
    if (D.kind === 'unit') {
      var u = G.unit(S.rs, D.lead);
      if (D.target && u && G.mobile(u)) {
        if (G.carrying(u)) { toast(T('tr.reject.carrying')); renderPlan(); return; }
        inp = { kind: 'attack', id: u.id, target: D.target };
      } else inp = { kind: 'order', ids: [D.lead], to: D.dest };
    } else {
      inp = { kind: 'order', ids: D.ids, to: D.dest };
      if (D.target) inp.target = D.target;
    }
    act(inp);
    renderPlan();
  }

  /* ---------------------------------------------------------------- the cannon: hold, pull, release (contract §16.4) */
  function startAim(own) {
    var P = S.ptr, u = TR().unit(S.rs, own.id); if (!u) return;
    P.mode = 'aim';
    haptic(12); sound('tap');
    S.sel.unit = u.id; S.sel.wing = null; S.fireSel = null;
    S.aim = { cid: u.id, from: { x: u.x, y: u.y }, list: TR().fireTargets(S.rs, u.id), lock: null };
    coach('cannon', 'tr.coach.cannon', true);
    renderTokens();
    updateAim();
  }
  function updateAim() {
    var P = S.ptr, Ai = S.aim; if (!Ai) return;
    var d = S.dom[Ai.cid], cx = d ? d.cx : px(Ai.from.x, Ai.from.y).x, cy = d ? d.cy : px(Ai.from.x, Ai.from.y).y;
    var m = aimMap(P.x - cx, P.y - cy, ME, Ai.from), a = ART(), frags = [a.rings({ at: Ai.from, side: ME, aim: m.ok ? m.to : null })];
    var lock = m.ok ? snapTarget(Ai.list, m.to, UIK().snap) : null;
    if (lock && (!Ai.lock || Ai.lock.target !== lock.target)) { haptic(8); sound('tap'); }
    Ai.lock = lock; Ai.m = m;
    if (m.ok) {
      var to = lock ? { x: lock.x, y: lock.y } : m.to, dx = to.x - Ai.from.x, dy = to.y - Ai.from.y;
      var pp = lock ? lock.p : liveP(Math.sqrt(dx * dx + dy * dy));
      frags.push(a.aim({ from: Ai.from, to: to, p: pp, locked: !!lock, label: pp + '%' }));
      S.aimL.setAttribute('data-p', String(pp)); S.aimL.setAttribute('data-locked', lock ? lock.target : '');
    }
    S.aimL.innerHTML = a.overlay(frags);
  }
  function endAim(P) {
    var Ai = S.aim; S.aim = null; S.aimL.innerHTML = '';
    if (!Ai) return;
    if (Ai.lock) { act({ kind: 'fire', cannon: Ai.cid, target: Ai.lock.target }); return; }
    if (Ai.m && Ai.m.ok) toast(T('tr.reject.target'));
    renderTokens();
    void P;
  }

  /* ---------------------------------------------------------------- the shop tray (tap a tile; or drag it onto the base band) */
  function tileDown(e, t) {
    if (!S || S.phase !== 'plan') return;
    var b = S.tileB[t]; if (!b || b.disabled) return;
    var D = { t: t, x0: e.clientX, y0: e.clientY, moved: false, ghost: null, id: e.pointerId };
    S.tileDrag = D;
    var mv = function (ev) {
      if (ev.pointerId !== D.id) return;
      var dx = ev.clientX - D.x0, dy = ev.clientY - D.y0;
      if (!D.moved && Math.sqrt(dx * dx + dy * dy) > UIK().dragPx) {
        D.moved = true;
        D.ghost = h('div.tr-tile-ghost', { 'aria-hidden': 'true' }); D.ghost.innerHTML = ART().shopIcon(t, { side: ME, army: S.rs.cfg.armies[ME], size: 44 });
        document.body.appendChild(D.ghost);
      }
      if (D.ghost) D.ghost.style.transform = 'translate(' + (ev.clientX - 22) + 'px,' + (ev.clientY - 52) + 'px)';
    };
    var up = function (ev) {
      if (ev.pointerId !== D.id) return;
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      if (D.ghost && D.ghost.parentNode) D.ghost.parentNode.removeChild(D.ghost);
      if (!D.moved || !S) return;
      var r = S.stage.getBoundingClientRect(), pt = fromStage(ev.clientX - r.left, ev.clientY - 30 - r.top, S.s);
      if (ev.clientX >= r.left && ev.clientX <= r.right && TR().inBand(ME, pt)) buy(t, nearestWing(pt.x));
      setTimeout(function () { if (S && S.tileDrag === D) S.tileDrag = null; }, 0);
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  function buy(t, wing) {
    if (!S || S.phase !== 'plan') return;
    var inp = { kind: 'buy', unit: t };
    if (wing) inp.wing = wing;
    act(inp);
  }

  /* ---------------------------------------------------------------- applying an input (own turn) */
  function act(inp) {
    if (!S || S.phase !== 'plan' || S.rs.side !== ME || S.rs.over) return null;
    var res = TR().apply(S.rs, inp);
    if (!res.ok) { toast(T('tr.reject.' + (res.why || 'input'))); sound('miss'); renderAll(); renderCmd(); return res; }
    S.lastInput = now();
    if (inp.kind === 'order' || inp.kind === 'attack' || inp.kind === 'stop') {
      sound('tap');
      S.ds = TR().clone(S.rs);
      if (inp.kind === 'order' && S.sel.unit) S.sel.unit = null;
      renderAll(); renderCmd();
      return res;
    }
    if (inp.kind === 'buy') { playBuy(res.events, ME); return res; }
    if (inp.kind === 'fire') { runPlay(function (tok) { return playShot(res.events, tok); }); return res; }
    return res;
  }
  /** a short presentation in the middle of the own turn (a shot): input locks, then back to planning */
  function runPlay(fn) {
    var tok = S.tok = {};
    S.phase = 'play'; S.fast = false; renderCmd();
    return Promise.resolve(fn(tok)).then(function () {
      if (!alive(tok)) return;
      S.ds = TR().clone(S.rs);
      if (S.rs.over) { endMatch(); return; }
      S.phase = 'plan'; S.fast = false; renderAll(); renderCmd();
    }, function (e) { console.warn('treasure play', e); if (alive(tok)) { S.ds = TR().clone(S.rs); S.phase = S.rs.over ? 'over' : 'plan'; renderAll(); renderCmd(); if (S.rs.over) endMatch(); } });
  }
  function playBuy(evs, side) {
    var b = evs.filter(function (e) { return e.t === 'buy'; })[0];
    S.ds = TR().clone(S.rs);
    renderAll(); renderCmd();
    if (!b) return;
    sound('buy');
    var d = S.dom[b.id];
    if (d && BC.anim && !reduced()) { try { BC.anim.deploy(d.fig, { ms: 600, sq: d.size, layer: S.fx, at: { x: d.cx, y: d.cy + d.size * 0.4 } }); } catch (e) { /* anim */ } }
    if (d) floatText(d.cx, d.cy - d.size * 0.6, b.topUp ? '+1' : '−' + b.cost + ' 💰', side === ME ? 'buy' : 'foe');
  }

  /* ---------------------------------------------------------------- the shot (600 ms ball arc, smoke, the stamp) */
  function playShot(evs, tok) {
    var f = evs.filter(function (e) { return e.t === 'fire'; })[0];
    if (!f) return Promise.resolve();
    var G = TR(), c = G.unit(S.ds, f.cannon), tp = null;
    try { tp = G.targetPoint(S.ds, c ? c.side : ME, f.target); } catch (e) { tp = null; }
    if (!c || !tp) { S.ds = G.clone(S.rs); renderAll(); return Promise.resolve(); }
    var a = ART(), from = px(c.x, c.y), to = px(tp.x, tp.y);
    S.shotSide = c.side;
    sound(f.hit ? 'cannon' : 'cannonMiss');
    var smoke = fxFrag(a.impact({ at: { x: c.x, y: c.y }, kind: 'smoke' }), 900);
    void smoke;
    var ball = h('div.tr-ball', { 'aria-hidden': 'true' });
    S.over.appendChild(ball);
    var ms = S.fast || instant() ? 60 : 600, lift = Math.min(90, Math.abs(to.y - from.y) * 0.35 + 30);
    if (ball.animate && !reduced()) {
      ball.animate([{ transform: 'translate(' + from.x + 'px,' + from.y + 'px) scale(.8)' },
        { transform: 'translate(' + ((from.x + to.x) / 2) + 'px,' + ((from.y + to.y) / 2 - lift) + 'px) scale(1.25)', offset: 0.5 },
        { transform: 'translate(' + to.x + 'px,' + to.y + 'px) scale(.9)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
    }
    return wait(ms).then(function () {
      if (!alive(tok)) return;
      if (ball.parentNode) ball.parentNode.removeChild(ball);
      var aim = { x: tp.x + (f.hit ? 0 : ((f.roll % 7) - 3) * 9), y: tp.y + (f.hit ? 0 : ((f.roll % 5) - 2) * 9) };
      fxFrag(a.impact({ at: aim, kind: f.hit ? 'hit' : 'miss' }), 900);
      stamp(to.x, to.y, f.hit);
      if (f.hit) { try { BC.field.shake && BC.field.shake(3, 140); } catch (e) { /* field */ } }
      var tgtId = /^gate:/.test(f.target) ? 'gate:' + f.target.slice(5) + ':' + c.side : (/^camp:/.test(f.target) ? f.target.slice(5) + ':K' : f.target);
      var td = S.dom[tgtId];
      if (f.hit && td && BC.anim) { try { BC.anim.hit(td.fig, { sq: td.size }); } catch (e) { /* anim */ } }
      var q = quipFor(f); if (q) say(q, c.side);
      return wait(500).then(function () {
        if (!alive(tok)) return;
        var rest = evs.slice(evs.indexOf(f) + 1);
        return playEvents(rest, tok, {});
      });
    });
  }
  function fxFrag(frag, ms) {
    var w = h('div.tr-fxsvg', { 'aria-hidden': 'true' });
    w.innerHTML = ART().overlay([frag]);
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, ms || 900);
    return w;
  }
  function stamp(x, y, hit) {
    var w = h('div.tr-stamp' + (hit ? '.hit' : '.miss'), { 'data-testid': 'tr-stamp' });
    w.innerHTML = ART().stamp(hit ? 'hit' : 'miss', T(hit ? 'tr.hit' : 'tr.miss'), { size: Math.round(96 * S.k) });
    w.style.transform = 'translate(' + Math.round(clamp(x, 50, S.sw - 50)) + 'px,' + Math.round(clamp(y - 30, 30, S.sh - 30)) + 'px)';
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 1100);
  }
  function floatText(x, y, text, cls) {
    if (!S) return;
    var w = h('div.tr-float.stroke-sm' + (cls ? '.' + cls : ''), { 'aria-hidden': 'true' }, text);
    w.style.left = Math.round(clamp(x, 24, S.sw - 24)) + 'px'; w.style.top = Math.round(clamp(y, 12, S.sh - 12)) + 'px';
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 1300);
  }
  function coinFly(fromEl, n) {
    if (!S || !fromEl || typeof document === 'undefined') return;
    var r0 = fromEl.getBoundingClientRect(), tgt = S.phase !== 'over' ? S.purseB : null, r1 = tgt && tgt.offsetParent ? tgt.getBoundingClientRect() : S.goldTop.getBoundingClientRect();
    var c = h('div.tr-coin', { 'aria-hidden': 'true' }); c.innerHTML = ART().coinFly({ n: n, size: 30 });
    document.body.appendChild(c);
    var x0 = r0.left + r0.width / 2 - 15, y0 = r0.top, x1 = r1.left + r1.width / 2 - 15, y1 = r1.top + r1.height / 2 - 15;
    var ms = S.fast ? 80 : 700;
    if (c.animate && !reduced()) c.animate([{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1)' }, { transform: 'translate(' + ((x0 + x1) / 2) + 'px,' + (Math.min(y0, y1) - 60) + 'px) scale(1.2)', offset: 0.45 },
      { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.7)' }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); if (S && S.purseB) { S.purseB.classList.remove('ping'); void S.purseB.offsetWidth; S.purseB.classList.add('ping'); } }, ms + 20);
  }

  /* ---------------------------------------------------------------- speech bubbles (≤ 1 per side per turn, never over faces) */
  function say(q, side) {
    if (!S || !q || !BC.lines || !BC.lines.trSay || !BC.field || !BC.field.quip) return false;
    var sd = side || (String(q.id).indexOf('gate:') === 0 ? 'npc' : String(q.id).slice(0, 2));
    var cap = UIK().bubblesPerSideTurn || 1;
    if ((S.spoke[sd] || 0) >= cap) return false;
    if (!S.dom[q.id]) return false;
    var text = BC.lines.trSay(q.event, S.rs.cfg.seed + ':' + S.rs.ply + ':' + q.event + ':' + q.id, lang());
    if (!text) return false;
    var ok = false;
    try { ok = !!BC.field.quip(q.id, text, { talk: true, kind: 'tr', pri: 3, ms: 2600, side: sd === 'npc' ? null : sd }); } catch (e) { ok = false; }
    if (ok) S.spoke[sd] = (S.spoke[sd] || 0) + 1;
    return ok;
  }
  function firstWords() {
    if (!S || !BC.lines || !BC.lines.say || !BC.field || !BC.field.quip) return;
    var tok = S.tok;
    setTimeout(function () {
      if (!S || S.tok !== tok) return;
      var ar = S.rs.cfg.armies, t = BC.lines.say(ar.p2, 'matchStart', S.rs.cfg.seed + ':tr', lang());
      if (t) { try { BC.field.quip(FOE + ':K', t, { talk: true, kind: 'tr', pri: 3, ms: 2600 }); } catch (e) { /* field */ } }
    }, 700);
  }

  /* ---------------------------------------------------------------- the turn: end turn → playback → the enemy → your turn */
  function endTurn() {
    if (!S || S.phase !== 'plan' || S.rs.side !== ME || S.rs.over) return;
    S.sel.unit = null; S.fireSel = null; S.shop = false; S.preview = null; hidePlate();
    clearTimeout(S.idleT);
    var res = TR().apply(S.rs, { kind: 'endTurn' });
    if (!res.ok) { toast(T('tr.reject.' + res.why)); return; }
    var tok = S.tok = {};
    S.phase = 'play'; S.fast = false; renderAll(); renderCmd();
    playEvents(res.events, tok, { mine: true }).then(function () {
      if (!alive(tok)) return;
      S.ds = TR().clone(S.rs); renderAll();
      if (S.rs.over) { endMatch(); return; }
      if (S.rs.side === FOE) return aiTurn(tok);
      startPlayerTurn();
    }).catch(function (e) { console.warn('treasure playback', e); recover(); });
  }
  function recover() {
    if (!S) return;
    S.ds = TR().clone(S.rs); renderAll();
    if (S.rs.over) { endMatch(); return; }
    if (S.rs.side === FOE) { aiTurn(S.tok = {}); return; }
    startPlayerTurn();
  }
  function aiTurn(tok) {
    if (!alive(tok)) return;
    S.phase = 'ai'; S.fast = false; S.ghosts = []; S.spoke = {};
    renderAll(); renderCmd();
    banner(T('tr.foeTurn'), 'foe', 900);
    var lvl = S.meta.opponent || 'veteran', plan = [];
    try { plan = (AI() && AI().plan(S.rs, FOE, lvl)) || []; } catch (e) { console.warn('treasure ai', e); plan = []; }
    var i = 0, t0 = now(), U = UIK();
    function next() {
      if (!alive(tok)) return Promise.resolve();
      if (S.rs.over || S.rs.side !== FOE) return Promise.resolve();
      if (i >= plan.length || plan[i].kind === 'endTurn' || plan[i].kind === 'surrender') return Promise.resolve();
      var inp = plan[i++], res = TR().apply(S.rs, inp);
      if (!res.ok) return next();
      var late = now() - t0 > U.aiMaxMs;
      if (inp.kind === 'fire') {
        var c = TR().unit(S.ds, inp.cannon), tp = null; try { tp = TR().targetPoint(S.ds, FOE, inp.target); } catch (e) { tp = null; }
        if (c && tp && !S.fast && !late) {
          var so = res.events.filter(function (e) { return e.t === 'fire'; })[0];
          S.aimL.innerHTML = ART().overlay([ART().aim({ from: { x: c.x, y: c.y }, to: tp, p: so ? so.p : 50, locked: true, label: (so ? so.p : 50) + '%' })]);
          return wait(600).then(function () { if (!alive(tok)) return; S.aimL.innerHTML = ''; return playShot(res.events, tok); }).then(function () { if (alive(tok)) { S.ds = TR().clone(S.rs); renderAll(); } return next(); });
        }
        return playShot(res.events, tok).then(function () { if (alive(tok)) { S.ds = TR().clone(S.rs); renderAll(); } return next(); });
      }
      if (inp.kind === 'buy') { playBuy(res.events, FOE); return wait(late ? 60 : 380).then(next); }
      return next();
    }
    return wait(500).then(next).then(function () {
      if (!alive(tok)) return;
      if (S.rs.over) { S.ds = TR().clone(S.rs); renderAll(); endMatch(); return; }
      if (S.rs.side !== FOE) { startPlayerTurn(); return; }
      var res = TR().apply(S.rs, { kind: 'endTurn' });
      return playEvents(res.events, tok, { foe: true }).then(function () {
        if (!alive(tok)) return;
        S.ds = TR().clone(S.rs); renderAll();
        if (S.rs.over) { endMatch(); return; }
        if (S.rs.side === FOE) return aiTurn(tok);
        startPlayerTurn();
      });
    }).catch(function (e) { console.warn('treasure ai turn', e); recover(); });
  }
  function startPlayerTurn(first) {
    if (!S) return;
    S.tok = {};
    S.phase = 'plan'; S.fast = false; S.spoke = {};
    S.ds = TR().clone(S.rs);
    renderAll(); renderCmd();
    if (!first) banner(T('tr.yourTurn'), 'mine', 900);
    // coach marks, once per profile
    var G = TR(), rs = S.rs;
    var eng = rs.units.filter(function (u) { return u.side === ME && G.mobile(u) && G.engaged(rs, u.id) && !G.fresh(rs, u); });
    if (eng.length) coach('contact', 'tr.coach.contact');
    else if (!first) {
      if (rs.purse[ME] >= 2 && !hints().tr8shop) coach('shop', 'tr.coach.shop');
      else if (rs.round >= 2) coach('cannon', 'tr.coach.cannon');
    }
    idleArm();
  }

  /* ---------------------------------------------------------------- playback of a batch of events */
  function playEvents(evs, tok, o) {
    o = o || {};
    var i = 0;
    function step() {
      if (!alive(tok)) return Promise.resolve();
      if (i >= evs.length) return Promise.resolve();
      var e = evs[i];
      if (MARCH[e.t] || e.t === 'retreat') {
        var grp = [];
        while (i < evs.length && (MARCH[evs[i].t] || evs[i].t === 'retreat')) grp.push(evs[i++]);
        return march(grp, tok, o).then(step);
      }
      i++;
      return Promise.resolve(one(e, evs, i, tok, o)).then(function () { if (alive(tok)) { renderTokens(); renderTop(); } return step(); });
    }
    return step();
  }
  function march(grp, tok, o) {
    var moves = grp.filter(function (e) { return e.t === 'move' || e.t === 'retreat'; }), G = TR(), ds = S.ds;
    if (o.foe) moves.forEach(function (e) { if (e.t === 'move' && e.path && e.path.length > 1) S.ghosts.push({ points: e.path, side: FOE }); });
    var ms = S.fast || instant() ? 0 : (moves.some(function (e) { return e.t === 'move'; }) ? UIK().marchMs : 420);
    var olds = {};
    moves.forEach(function (e) { var u = G.unit(ds, e.id); if (u) { olds[e.id] = { x: u.x, y: u.y }; u.x = e.to.x; u.y = e.to.y; } });
    renderTokens(); renderPlan();
    if (ms > 0 && BC.anim) {
      moves.forEach(function (e) {
        var d = S.dom[e.id]; if (!d) return;
        var pts = (e.path && e.path.length > 1 ? e.path : [e.from, e.to]).map(function (q) { return px(q.x, q.y); });
        pts = densify(pts, Math.max(20, d.size * 0.9));
        var dest = pts[pts.length - 1], off = pts.map(function (q) { return { x: q.x - dest.x, y: q.y - dest.y }; });
        off[off.length - 1] = { x: 0, y: 0 };
        try { BC.anim.walk(d.fig, off, { ms: ms, face: 1, sq: d.size }); } catch (x) { /* anim */ }
      });
      if (moves.length) sound('dust');
    }
    return wait(ms ? ms + 60 : 0).then(function () {
      if (!alive(tok)) return;
      var rest = grp.filter(function (e) { return e.t !== 'move' && e.t !== 'retreat'; });
      var chain = Promise.resolve();
      rest.forEach(function (e) { chain = chain.then(function () { return one(e, grp, 0, tok, o); }); });
      return chain;
    });
  }
  /** one non-move event: the state change on the display copy + its little show */
  function one(e, evs, idx, tok, o) {
    var G = TR(), ds = S.ds, d;
    switch (e.t) {
      case 'fight': return playFight(e, evs, idx, tok);
      case 'casualty': {
        if (String(e.id).indexOf('gate:') === 0) { var gp = e.id.split(':'), isl = G.island(ds, gp[1]); if (isl) isl.guards[gp[2]] = e.hp; return null; }
        var u = G.unit(ds, e.id); if (!u) return null;
        u.hp = e.hp;
        if (e.killed) removeUnit(e.id, true);
        return null;
      }
      case 'damage': {
        var tg = e.target;
        if (/^gate:/.test(tg)) { var is2 = G.island(ds, tg.slice(5)); if (is2 && is2.owner === 'npc' && S.shotSide) is2.guards[S.shotSide] = e.hp; return null; }
        if (/^camp:/.test(tg)) { var cs = tg.slice(5); if (ds.camps[cs]) ds.camps[cs].hp = e.hp; return null; }
        var tu = G.unit(ds, tg); if (!tu) return null;
        tu.hp = e.hp;
        if (e.killed) removeUnit(tg, true);
        return null;
      }
      case 'enter': {
        var eu = G.unit(ds, e.id), ei = G.island(ds, e.island); if (!eu || !ei) return null;
        var yd = ei.yards[eu.side], from = { x: eu.x, y: eu.y };
        return march([{ t: 'move', id: e.id, from: from, to: { x: yd.x, y: yd.y }, path: [from, { x: yd.x, y: yd.y }] }], tok, {});
      }
      case 'capture': {
        var ci = G.island(ds, e.island); if (!ci) return null;
        ci.owner = e.side; ci.guards = { p1: 0, p2: 0 };
        renderGround();
        fxFrag(ART().flag({ at: { x: ci.x, y: ci.y }, side: e.side }), 1600);
        sound('banner');
        var nm = T('tr.island.' + e.island);
        if (BC.field && BC.field.banner) { try { BC.field.banner('tr', null, { text: (e.side === ME ? '🏴 ' : '') + T(e.side === ME ? 'tr.taken' : 'tr.lost', { island: nm }), ms: 1300, cls: 'tr8-b ' + (e.side === ME ? 'mine' : 'foe') }); } catch (x) { /* field */ } }
        var q = quipFor(e); if (q) say(q, e.side);
        return wait(700);
      }
      case 'surrender': {
        var si = G.island(ds, e.island), gid = null;
        if (si) { ['p1', 'p2'].forEach(function (sd) { if (si.guards[sd] > 0 && S.dom['gate:' + si.id + ':' + sd]) gid = 'gate:' + si.id + ':' + sd; }); }
        var sq = quipFor(e, { gateId: gid }); if (sq) say(sq, 'npc');
        if (si) { var gs = gid ? si.gates[gid.split(':')[2]] : si; fxFrag(ART().flag({ at: { x: gs.x, y: gs.y }, white: true }), 1600); }
        if (e.guards > 0) floatText(px(si ? si.x : 300, si ? si.y : 500).x, px(si ? si.x : 300, si ? si.y : 500).y - 30, T('tr.guardsGo'), 'npc');
        return wait(400);
      }
      case 'load': {
        var lu = G.unit(ds, e.id), li = G.island(ds, e.island);
        if (lu) lu.gold = (lu.gold || 0) + e.gold;
        if (li) li.gold = e.left;
        renderGround();
        d = S.dom[e.id];
        if (d) floatText(d.cx, d.cy - d.size * 0.6, '+' + e.gold + ' 💰', lu && lu.side === ME ? 'gold' : 'foe');
        if (lu && lu.side === ME) coach('gold', 'tr.coach.gold');
        sound('gold');
        return wait(260);
      }
      case 'unload': {
        var uu = G.unit(ds, e.id), sd0 = uu ? uu.side : String(e.id).slice(0, 2), first = (S.banked0[sd0] || 0) === 0 && (ds.banked[sd0] || 0) === 0;
        if (uu) uu.gold = 0;
        ds.purse[sd0] = e.purse; ds.banked[sd0] = (ds.banked[sd0] || 0) + e.gold;
        d = S.dom[e.id];
        if (d) { floatText(d.cx, d.cy - d.size * 0.6, T('tr.unload', { n: e.gold }), sd0 === ME ? 'gold' : 'foe'); if (sd0 === ME) coinFly(d.el, e.gold); }
        sound('gold');
        var uq = quipFor(e, { first: first }); if (uq) { S.banked0[sd0] = 1; say(uq, sd0); }
        renderCmd();
        return wait(320);
      }
      case 'drop': {
        ds.sacks = ds.sacks || []; ds.sacks.push({ id: e.sack.id, x: e.sack.x, y: e.sack.y, gold: e.sack.gold });
        var near = nearestUnit(e.sack, 160);
        var dq = quipFor(e, { near: near }); if (dq) say(dq);
        return null;
      }
      case 'pickup': {
        ds.sacks = (ds.sacks || []).filter(function (s) { return s.id !== e.sack; });
        var pu = G.unit(ds, e.id); if (pu) pu.gold = (pu.gold || 0) + e.gold;
        d = S.dom[e.id]; if (d) floatText(d.cx, d.cy - d.size * 0.6, T('tr.pickup'), pu && pu.side === ME ? 'gold' : 'foe');
        var pq = quipFor(e); if (pq) say(pq);
        sound('gold');
        return null;
      }
      case 'wreck': {
        var wc = G.unit(ds, e.cart), at = wc ? { x: wc.x, y: wc.y } : null;
        if (wc) removeUnit(e.cart, true);
        var crew = G.unit(S.rs, e.crewId);
        if (crew && !G.unit(ds, e.crewId)) ds.units.push(G.clone(crew));
        if (at) { var wp = px(at.x, at.y); floatText(wp.x, wp.y - 30, T('tr.wreck'), 'foe'); }
        renderTokens();
        var wq = quipFor(e); if (wq) say(wq);
        return wait(300);
      }
      case 'cannonTaken': {
        var cu = G.unit(ds, e.id); if (cu) cu.side = e.to;
        renderTokens();
        d = S.dom[e.id]; if (d) floatText(d.cx, d.cy - d.size * 0.6, T('tr.cannonTaken'), e.to === ME ? 'gold' : 'foe');
        var cq = quipFor(e); if (cq) say(cq, e.to);
        return wait(300);
      }
      case 'campHit': {
        if (ds.camps[e.side]) ds.camps[e.side].hp = e.hp;
        d = S.dom[e.side + ':K'];
        if (d) { floatText(d.cx, d.cy - d.size, '−1 ❤', 'dmg'); if (BC.anim) { try { BC.anim.hit(d.fig, { sq: d.size }); } catch (x) { /* anim */ } } }
        try { BC.field.shake && BC.field.shake(4, 180); } catch (x) { /* field */ }
        sound('hit');
        var hq = quipFor(e); if (hq) say(hq, e.side);
        renderTop();
        return wait(400);
      }
      case 'walls': renderGround(true); banner(T('tr.walls'), 'warn', 1500); sound('banner'); var wq2 = quipFor(e); if (wq2) say(wq2, ME); return wait(600);
      case 'drums': banner(T('tr.drums'), 'warn', 1500); sound('banner'); return wait(600);
      case 'overtime': banner(T('tr.overtime'), 'warn', 1500); sound('banner'); return wait(600);
      case 'turnStart': S.spoke = {}; return null;
      case 'buy': return null;
      case 'over': return null;
    }
    return null;
  }
  function nearestUnit(pt, R) {
    var best = null, bd = R || 9999;
    S.ds.units.forEach(function (u) { var dx = u.x - pt.x, dy = u.y - pt.y, dd = Math.sqrt(dx * dx + dy * dy); if (dd < bd && S.dom[u.id]) { bd = dd; best = u.id; } });
    return best;
  }
  function removeUnit(id, anim) {
    var ds = S.ds, d = S.dom[id];
    ds.units = ds.units.filter(function (u) { return u.id !== id; });
    if (!d) return;
    if (anim && !d.ko && BC.anim && !S.fast) {
      d.dying = true;
      try { BC.anim.ko(d.fig, { sq: d.size, away: 1 }); } catch (e) { /* anim */ }
      setTimeout(function () { if (d.el.parentNode) d.el.parentNode.removeChild(d.el); if (S && S.dom[id] === d) delete S.dom[id]; }, 520);
    } else {
      if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
      delete S.dom[id];
    }
  }
  /** one fight: BC.field's dice over the two tokens (the Classic beat sheet for big fights, else the real-time one), BC.anim on
      the figures (the lunge at the impact, the hit / K.O. at the result), the joiners pulse; then the casualties apply */
  function playFight(e, evs, idx, tok) {
    var first = !S.fought; S.fought = true;
    var big = isBig(e, first), mode = big ? 'classic' : 'rt', Fd = BC.field;
    var q = quipFor(e);
    if (!Fd || !Fd.fight || S.fast || instant() || typeof document === 'undefined') { if (q) say(q); return null; }
    var k = mode === 'rt' ? 1 : Math.max(0.35, speedK() || 1);
    var tl = null; try { tl = Fd._.timeline(mode, reduced(), false, 0); } catch (x) { tl = null; }
    tl = tl || { impact: 1240, result: 1320, end: 2400 };
    var impact = Math.round(tl.impact * k), result = Math.round(tl.result * k);
    var dA = S.dom[e.att], dD = S.dom[e.def];
    var joins = (e.joinA || []).concat(e.joinD || []);
    joins.forEach(function (id) { var dj = S.dom[id]; if (dj) dj.el.classList.add('tr-join'); });
    if (BC.anim && dA) {
      var vx = dD ? dD.cx - dA.cx : 0, vy = dD ? dD.cy - dA.cy : -1, L = Math.sqrt(vx * vx + vy * vy) || 1;
      try { BC.anim.attack(dA.fig, dD ? dD.fig : null, 'melee', { contactAt: impact, vec: { x: vx / L, y: vy / L }, sq: dA.size }); } catch (x) { /* anim */ }
    }
    var tRes = setTimeout(function () {
      if (!S || S.fast) return;
      var A2 = BC.anim; if (!A2) return;
      (e.killedDef || []).concat(e.killedAtt || []).forEach(function (id) { var dk = S.dom[id]; if (dk) { dk.ko = true; try { A2.ko(dk.fig, { sq: dk.size, away: 1 }); } catch (x) { /* anim */ } } });
      var hurt = e.winner === 'att' ? dD : dA;
      if (hurt && !hurt.ko) { try { A2.hit(hurt.fig, { sq: hurt.size }); } catch (x) { /* anim */ } }
    }, result);
    var pr = null;
    try { pr = Fd.fight(fightView(e), { mode: mode, speedK: k, figs: false, quips: false, state: S.V.state }); } catch (x) { pr = null; }
    return skippable(pr || wait(tl.end * k)).then(function () {
      clearTimeout(tRes);
      joins.forEach(function (id) { var dj = S.dom[id]; if (dj) dj.el.classList.remove('tr-join'); });
      if (!alive(tok)) return;
      if (q) say(q);
      return wait(120);
    });
  }

  /* ---------------------------------------------------------------- banners, coach marks, the idle hint */
  function banner(text, cls, ms) {
    if (!S) return;
    var b = S.banner;
    b.textContent = text; b.className = 'tr-banner on ' + (cls || '');
    clearTimeout(S.bannerT);
    S.bannerT = setTimeout(function () { if (S && S.banner === b) b.className = 'tr-banner'; }, S.fast ? 300 : (ms || 1200));
  }
  function coach(key, textKey, now0) {
    if (!S) return;
    var hs = hints(), hk = 'tr8' + key;
    if (hs[hk]) return;
    hs[hk] = true; saveP();
    showCoach(T(textKey), now0);
  }
  function showCoach(text) {
    if (!S) return;
    S.coach.textContent = text; S.coach.classList.add('on');
    clearTimeout(S.coachT);
    S.coachT = setTimeout(function () { if (S) S.coach.classList.remove('on'); }, 4600);
  }
  function idleArm() {
    if (!S) return;
    clearTimeout(S.idleT);
    if (S.phase !== 'plan') return;
    var U = UIK(), first = true;
    function fire() {
      if (!S || S.phase !== 'plan') return;
      if (now() - S.lastInput >= U.idleHintMs - 50 && !S.ptr) showCoach(T('tr.idle'));
      S.idleT = setTimeout(fire, U.idleEveryMs);
      first = false;
    }
    S.idleT = setTimeout(fire, U.idleHintMs);
    void first;
  }

  /* ---------------------------------------------------------------- the character card (double-tap) */
  function openCard(ent) {
    if (!S || !ent || !BC.hud || !BC.hud.openCharCard) return null;
    var id = ent.id, p = pieceFor(id); if (!p) return null;
    var st = S.V.state || shimState(), sh = null;
    try { sh = BC.hud.openCharCard(BC.hud.infoForPiece(p, st), function () { return BC.hud.infoForPiece(pieceFor(id) || p, S ? S.V.state : st); }); } catch (e) { console.warn('treasure card', e); return null; }
    if (!sh || !sh.body) return sh;
    var G = TR(), lines = [];
    if (ent.kind === 'unit') {
      var u = G.unit(S.ds, id);
      if (u) {
        lines.push(T('tr.card.squad') + ' · ' + T('tr.type.' + u.type));
        if (u.type !== 'cannon') lines.push(T('tr.card.men', { n: G.men(u) }));
        if (u.gold > 0) lines.push(T('tr.card.gold', { n: u.gold }));
        if (u.type === 'cannon' && G.canFire(S.rs, id) === 'reload') lines.push(T('tr.reload'));
      }
    } else if (ent.kind === 'general') {
      lines.push(T('tr.card.general') + ' · ' + T('tr.campHp', { hp: S.ds.camps[ent.side].hp }));
    } else if (ent.kind === 'gate') {
      var isl = G.island(S.ds, ent.island);
      lines.push(T('tr.island.' + ent.island));
      if (isl) lines.push(T('tr.card.guards', { n: isl.guards[ent.facing] || 0 }));
    }
    if (lines.length) {
      var box = h('div.tr-cc-extra', { 'data-testid': 'tr-cc-extra' });
      lines.forEach(function (l) { box.appendChild(h('div.tr-cc-line', l)); });
      sh.body.insertBefore(box, sh.body.firstChild);
    }
    return sh;
  }

  /* ---------------------------------------------------------------- surrender, quit, the end */
  function confirmSurrender() {
    if (!S || S.rs.over) return;
    var sh = ui().sheet({ cls: 'rt-sheet.tr-sheet', testid: 'tr-surrender' });
    sh.body.appendChild(h('h2.sheet-title.stroke', T('rt.surrender')));
    sh.body.appendChild(h('div.rt-sheet-row',
      ui().btn('dark', T('rt.surrenderNo'), function () { sh.close(); }),
      ui().btn('orange', T('rt.surrenderYes'), function () {
        sh.close(); if (!S || S.rs.over) return;
        TR().apply(S.rs, { kind: 'surrender', side: ME });
        S.ds = TR().clone(S.rs); endMatch();
      }, { 'data-testid': 'tr-surrender-yes' })));
  }
  function quit() {
    if (!S) return;
    var rs = S.rs, meta = S.meta;
    S.done = true; S.phase = 'over';
    if (!rs.over) TR().apply(rs, { kind: 'surrender', side: ME });
    if (BC.match && BC.match.finishTreasure) BC.match.finishTreasure(rs, meta, { toHub: true });
    else A().go('hub', {}, { replace: true });
  }
  function endMatch() {
    if (!S || S.done) return;
    S.done = true; S.phase = 'over';
    clearTimeout(S.idleT);
    renderCmd();
    var rs = S.rs, o = rs.over || {}, won = o.winner === ME, fast = instant();
    var tok = S.tok = {};
    var txt = T('tr.reason.' + (o.reason || 'surrender'));
    banner((won ? '🏆 ' : '') + txt, won ? 'win' : (o.winner ? 'loss' : 'draw'), 2600);
    sound(won ? 'banner' : 'tap');
    if (BC.anim && o.winner) {
      var figs = [];
      Object.keys(S.dom).forEach(function (id) { var d = S.dom[id]; if (d.e && d.e.side === o.winner) figs.push(d.fig); });
      try { BC.anim.cheer(figs, {}); } catch (e) { /* anim */ }
    }
    try {
      if (BC.lines && BC.lines.say && BC.field && BC.field.quip) {
        var ar = rs.cfg.armies, t = BC.lines.say(ar[ME], won ? 'victory' : 'defeat', rs.cfg.seed + ':end', lang());
        if (t) BC.field.quip(ME + ':K', t, { talk: true, kind: 'tr', pri: 4, ms: 2400 });
      }
    } catch (e) { /* field */ }
    setTimeout(function () {
      if (!S || S.tok !== tok) return;
      if (BC.match && BC.match.finishTreasure) BC.match.finishTreasure(rs, S.meta);
      else A().go('hub', {}, { replace: true });
    }, fast ? 200 : (o.reason === 'surrender' ? 900 : 2400));
  }

  /* ---------------------------------------------------------------- «Как играть в Сокровища» (first match + ☰) */
  function howtoNode() {
    var D = K(), mini = h('div.tr-howto-mini', { 'aria-hidden': 'true' });
    try { mini.innerHTML = ART().field({ theme: 'day', grid: false }); } catch (e) { /* art */ }
    var list = h('ol.tr-howto-l');
    for (var i = 1; i <= 6; i++) list.appendChild(h('li', T('tr.howto.' + i, { hp: (D.HP || {}).camp || 5, n: (D.TURNS || {}).limit || 17 })));
    return h('div.tr-howto', { 'data-testid': 'tr-howto' }, mini, list);
  }
  function howto(first) {
    if (typeof document === 'undefined' || !ui() || !ui().sheet) return null;
    var sh = ui().sheet({ cls: 'rt-sheet.tr-sheet.tr-howto-sheet', testid: 'tr-howto-sheet', onClose: function () { if (first && S) { firstWords(); setTimeout(function () { if (S && S.phase === 'plan') coach('wing', 'tr.coach.wing'); }, 400); } } });
    sh.body.appendChild(h('h2.sheet-title.stroke', T('tr.howto.title')));
    sh.body.appendChild(howtoNode());
    sh.body.appendChild(h('div.rt-sheet-row', ui().btn('orange', T(first ? 'tr.howto.ok' : 'btn.resume'), function () { sh.close(); }, { 'data-testid': 'tr-howto-ok' })));
    return sh;
  }

  return { treasureui: { screen: screen, howto: howto, _: { fit: fit, toStage: toStage, fromStage: fromStage, aimMap: aimMap, snapTarget: snapTarget, liveP: liveP,
    nearestWing: nearestWing, wingIds: wingIds, fightView: fightView, isBig: isBig, quipFor: quipFor, resultState: resultState, densify: densify, clsOfSlot: clsOfSlot,
    CHIPS: CHIPS, SHOP: SHOP, WINGS: WINGS, UIK: UIK, howtoNode: howtoNode,
    S: function () { return S; }, act: function (inp) { return act(inp); }, endTurn: function () { endTurn(); }, skip: function () { skip(); }, openCard: function (id) { var d = S && S.dom[id]; return d ? openCard(d.e) : null; } } } };
});
