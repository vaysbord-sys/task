/* TIMURAJI · Battle Chess — ui-treasure.js (BC.treasureui): the V8 «Сокровища» / Treasure screen. A pure view + input layer
 * on top of BC.treasure (js/treasure.js, read only through its public API) and BC.ai.treasure (the enemy's plan). Art comes from
 * BC.art8 (js/art-treasure.js: full-body cutout figures, minimal islands, the thin aim line); fights reuse BC.field
 * (js/ui-field.js: the two d20 over the fighters with both rolls, bonuses and totals, the result words, the speech bubbles)
 * through a view adapter, and BC.anim (js/ui-anim.js) moves the figures.
 *
 * Owner correction #1 (minimal, top-tier casual polish): no circles / rings / outlines around figures, the HP bar only when
 * wounded, one figure = one unit, a cannon with its two gunners beside the barrel (2 alive = ready, 1 = anchored: fires but
 * cannot move, 0 = silenced), carts with 4 faces, riders on horses / elephants. Gold from looting + a bounty for every kill,
 * elixir as a slow trickle; the shop tiles use the Siege reserve-card look (Addendum C).
 *
 * Layout (fit(W, H), one size table): phone — a compact top bar (turn · gold · elixir · both Camps · ☰), the tall field (60 × 100
 * steps, p1 at the bottom, no pan / zoom), the command bar in the thumb zone: the shop row (4 unit cards; while a wing is
 * selected it becomes the troop-type filter) and below it the wing segmented control + End turn, the one primary button.
 * Desktop (≥ 900 × 560): the field and the command panel side by side, centred.
 *
 * One finger plays a turn: tap a wing, drag on the field (the wing marches; release over a gate, an enemy or the enemy Camp =
 * attack with the odds plate); drag one figure to give it its own order — after contact drag it onto an enemy (odds preview);
 * press and hold a cannon (or one of its gunners), pull back and release to fire (thin line + reticle with one %); double-tap
 * anything for its character card; tap a shop card to buy (gold first, elixir when gold is short; hold a card or tap the
 * gold / elixir pills for the buy sheet with both prices). End turn plays every order at once: the marches together, then each
 * fight with the d20 dice (≤ 2.5 s, tap to skip), then the gold, bounties and captures; then the enemy plays calmly.
 *
 * BC.treasureui = { screen: {mount, unmount, onLang, onKey}, howto(first), buySheet(), _: pure helpers for the tests }. */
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
  var UI0 = { tokenPx: { foot: 40, archer: 41, grenadier: 44, horse: 46, cart: 78, cannon: 56, gunner: 38, general: 48, gate: 56, sack: 34, wreck: 70 }, hitPx: 48, dragPx: 8, dblMs: 320,
    holdMs: 220, pull: [20, 110], aimRange: [100, 666], aimDeg: 70, snap: 50, marchMs: 1100, aiMaxMs: 2600, idleHintMs: 6000, idleEveryMs: 9000,
    fightMs: 2300, buyHoldMs: 450, bubblesPerSideTurn: 1,
    // OWNER-FIX-2 ADDENDUM 19: the 5:00 battle clock, ~15 s per human turn, a flat charge per enemy turn (see the clock section);
    // ADDENDUM 18: the deployment countdown comes from TREASURE_V8.DEPLOY.seconds (30)
    clockMs: 300000, turnMs: 15000, aiChargeMs: 0, lateMs: 30000, tickMs: 200, autoHoldMs: 650,
    // owner (after ADDENDUM 20): the 5:00 is REAL time, animations included — so every animation plays twice as fast
    animMul: 0.5 };
  /** the UI knobs: UI0, with TREASURE_V8.UI timing values on top (token sizes stay the full-figure ones of BC.art8.SIZE) */
  /** the animation speed factor (0.5 = twice as fast: the 5:00 battle clock counts real time) */
  function AM() { var m = UI0.animMul; return m > 0 && m <= 1 ? m : 1; }
  function UIK() {
    var u = K().UI || {}, o = {};
    Object.keys(UI0).forEach(function (k) { o[k] = k !== 'tokenPx' && k !== 'marchMs' && k !== 'aiMaxMs' && k !== 'idleHintMs' && k !== 'idleEveryMs' && k !== 'dblMs' && k !== 'holdMs' && u[k] != null ? u[k] : UI0[k]; });
    o.deployMs = ((K().DEPLOY || {}).seconds || 30) * 1000;
    return o;
  }
  /** mm:ss of a clock in ms (rounded UP to the second, so «0:00» means it is over) */
  function fmtClock(ms) {
    var s = Math.max(0, Math.ceil((ms || 0) / 1000)), m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  var ME = 'p1', FOE = 'p2';
  var WINGS = ['L', 'C', 'R'];
  var TYPES = ['all', 'cart', 'horse', 'foot', 'cannon'];          // the owner's order: carts, horse, foot, cannons («Все» first)
  // BASH BATTLE (owner fix #2 ADDENDUM 4/5): the buyable unit types — cannon · archer · rider · infantry (no carts)
  // OWNER-FIX-2 ADDENDUM 20: + the grenadier (heavy infantry), between the rider and the footman
  var SHOP = ['cannon', 'archer', 'horse', 'grenadier', 'foot'];
  var HPK = { foot: 'foot', horse: 'rider', cart: 'cart', gunner: 'gunner', cannon: 'cannon', grenadier: 'grenadier', archer: 'archer', general: 'camp' };
  var MARCH = { move: 1, zoc: 1, order: 1 };
  function other(s) { return s === 'p1' ? 'p2' : 'p1'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function now() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
  function lang() { try { return BC.ui.lang(); } catch (e) { return 'en'; } }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }

  // ================================================================== pure helpers (exported in _)
  /** fit(W, H) → the size table: {desk, low, top, cmd, side, boxW, boxH, s (px per step), stageW, stageH, k (token scale)} */
  function fit(W, H) {
    var desk = W >= 900 && H >= 560, low = !desk && H <= 700;
    // HUD r4: the top bar carries the two General widgets (face + kills + Camp + elixir); the command bar = the wallet strip +
    // one row of tall widgets (4 buy + End turn)
    var top = desk ? 60 : (low ? 50 : 58), cmd = desk ? 0 : (low ? 116 : 148), side = desk ? 320 : 0;
    var boxW = desk ? W - side - 40 : W - 12, boxH = H - top - cmd - (desk ? 16 : 4);
    return scales(boxW, boxH, { desk: desk, low: low, top: top, cmd: cmd, side: side, boxW: boxW, boxH: boxH });
  }
  /** the stage scales for a box: s = px per step down the field, sx = px per step across. Round 1: the field fills the box
      width too (no dead bands on narrow phones): x may stretch up to ASPECT[1] × y (the art spreads positions, never shapes),
      or squeeze down to ASPECT[0] on tall phones; k = the figure scale (from both) */
  var ASPECT = [0.9, 1.25];
  function scales(bw, bh, o) {
    o = o || {};
    var s = Math.max(1, bh / 100), sx = Math.max(1, bw / 60);
    if (sx > s * ASPECT[1]) sx = s * ASPECT[1];
    if (sx < s * ASPECT[0]) s = sx / ASPECT[0];
    o.s = s; o.sx = sx; o.stageW = 60 * sx; o.stageH = 100 * s; o.ax = sx / s; o.k = clamp((s + sx) / 2 / 6.2, 0.7, 1.3);
    return o;
  }
  /** engine tenths → stage px (top-left of the 60 × 100 stage); y = 0 is the bottom. sx = px per step across (default s) */
  function toStage(x, y, s, sx) { return { x: x / 10 * (sx || s), y: (100 - y / 10) * s }; }
  /** stage px → engine tenths, clamped onto the field */
  function fromStage(px, py, s, sx) { return { x: clamp(Math.round(px / (sx || s) * 10), 0, 600), y: clamp(Math.round(1000 - py / s * 10), 0, 1000) }; }
  /** the cannon's live hit chance at distance d (tenths) without a target's modifiers (the reticle while it is not locked);
      ADDENDUM 20: the engine's distance curve CANNON.CURVE at the default release quality (AIM.q) */
  function liveP(d) {
    var C = K().CANNON || {};
    if (d > C.range) return 0;
    return clamp(Math.round(TR().accuracy('cannon', d).p0), C.min || 0, Math.min(C.cap || 95, 99));
  }
  /** aimMap(dx, dy, side, from) → {len, deg, range, to, ok}: the slingshot. (dx, dy) = the pull, finger − barrel in screen px; the
      shot goes the opposite way, clamped to ±aimDeg from forward (up for p1); pull length pull[0]..pull[1] px → range
      aimRange[0]..aimRange[1] tenths; to = the aim point (engine tenths) */
  function aimMap(dx, dy, side, from) {
    var U = UIK(), len = Math.sqrt(dx * dx + dy * dy);
    var ax = (S && S.ax) || 1, ex = -dx / ax, ey = dy;            // the shot in engine axes (screen y is down, engine y is up; the field may be stretched in x)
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
    (list || []).forEach(function (t) { var d = dist(t, pt); if (d <= snap && d < bd) { bd = d; best = t; } });
    return best;
  }
  /** the wing nearest an x (tenths): the drop of a shop card on the base band */
  function nearestWing(x) { return x < 200 ? 'L' : x < 400 ? 'C' : 'R'; }
  /** a unit type's full HP (ADDENDUM 20 HP model: TREASURE_V8.HP points, 100 by default; tokens / the card show hp / full) */
  function hpMax(type) { var H = K().HP || {}; return H[HPK[type] || type] || 1; }
  /** inContact(rs, id): an enemy figure within CONTACT + ZOC of this mobile unit — face to face, so it is commanded one by one
      (wing marches leave it where it fights; a wing drag ONTO a target still takes it) */
  function inContact(rs, id) {
    var G = TR(), u = G.unit(rs, id); if (!u || !G.mobile(u)) return false;
    var R = (K().CONTACT || 80) + (K().ZOC || 80);
    return rs.units.some(function (e) { return e.side !== u.side && dist(u, e) <= R; });
  }
  /** wingIds(rs, side, wing, type, attack) → {ids (orderable this turn), contact (count left out), all}. Gunners never (an order
      to the cannon moves them), cannons only with the cannon type and a full crew; fresh units and gold carriers stay out;
      units in contact stay out of a plain march (attack = true: a drag onto a target takes them too) */
  function wingIds(rs, side, wing, type, attack) {
    var G = TR(), all = G.wingUnits(rs, side, wing, null) || [], ids = [], eng = 0, mine = [];
    type = type || 'all';
    all.forEach(function (id) {
      var u = G.unit(rs, id); if (!u || u.type === 'gunner') return;
      if (type !== 'all' && u.type !== type) return;
      if (u.type === 'cannon' && type !== 'cannon') return;
      mine.push(id);
      if (G.fresh(rs, u) || G.carrying(u)) return;
      if (u.type === 'cannon') { if (G.cannonState(rs, u) === 'ready' && u.firedRound !== rs.round) ids.push(id); return; }
      if (!attack && inContact(rs, id)) { eng++; return; }
      ids.push(id);
    });
    return { ids: ids, contact: eng, all: mine };
  }
  /** typeCounts(rs, side, wing) → {all, cart, horse, foot, cannon}: the figures of a wing per type (the filter row) */
  function typeCounts(rs, side, wing) {
    var G = TR(), c = { all: 0, cart: 0, horse: 0, foot: 0, archer: 0, grenadier: 0, cannon: 0 };
    (G.wingUnits(rs, side, wing, null) || []).forEach(function (id) { var u = G.unit(rs, id); if (!u || u.type === 'gunner') return; if (c[u.type] != null) c[u.type]++; if (u.type !== 'cannon') c.all++; });
    return c;
  }
  /** tokenOpts(u, c) → the BC.art8.token options of a unit: gunners are infantry figures, riders keep their rider art, a cart
      shows its 4 passengers' faces, a cannon is drawn without its built-in gunner (its two gunners are units of their own) */
  function tokenOpts(u, c) {
    c = c || {};
    // gunners and grenadiers (ADDENDUM 20: heavy infantry, drawn as a foot figure with its own art, token ×1.1) are infantry figures
    var t = u.type === 'gunner' || u.type === 'grenadier' ? 'foot' : u.type;
    var o = { type: t, side: u.side, army: u.army, slot: u.slot, size: c.size || UI0.tokenPx[u.type] || 44, hp: u.hp, hpMax: c.hpMax || hpMax(u.type), gold: u.gold || 0 };
    if (u.art && (t === 'foot' || t === 'horse')) o.art = 'assets/cut/' + u.art + '.webp';
    if (u.type === 'gunner') o.crewman = true;                         // UI-FIXES #2: the gunner carries his linstock
    if (t === 'cart') { o.crew = (u.passengers || []).slice(0, 4); o.men = o.crew.length || 4; }
    // OWNER-FIX-2 ADDENDUM 12/13: a cannon faces INWARD — toward the centre/castle. Left flank (x<300) points right, right flank
    // points left, so the two guns face each other. Elevation still follows the aim angle.
    if (t === 'cannon') { o.gunner = false; o.dir = (u.x < ((K().FIELD || {}).w || 600) / 2) ? 1 : -1; if (c.reload) o.reload = true; if (c.angle) o.angle = Math.round(c.angle); }
    if (c.sel) o.sel = true;
    if (c.free) o.free = true;
    if (c.fresh) o.fresh = true;
    if (c.dim) o.dim = true;
    if (c.fight) { o.fight = true; }                                // HP bar shows only during a duel (OWNER-FIX-2 #3/#9)
    // status icons (OWNER-FIX-2 #9): chevrons by wins, red droplet when wounded, shield while defending
    try { var rs = S && S.rs; o.rank = TR().rankOf(u.wins || 0); o.wounded = !!TR().wounded(rs, u); if (rs) o.defend = !!TR().defending(rs, u); } catch (e) { /* art defaults */ }
    return o;
  }
  /** the id of a fight's defender as a BC.field piece class: 'K' for the General (the Camp), else the roster letter */
  function clsOfSlot(slot) { var c = String(slot || 'P').charAt(0); return 'PNBRQK'.indexOf(c) >= 0 ? c : 'P'; }
  /** the display id of an engine target / defender: 'camp:p2' → 'p2:K' (the General on the Camp), 'gate:big' + side → the guards */
  function dispId(id, side) {
    id = String(id || '');
    if (/^camp:p[12]$/.test(id)) return id.slice(5) + ':K';
    if (/^gate:[a-z]+$/.test(id) && side) return id + ':' + side;
    return id;
  }
  /** fightView(e) → the BC.field fight event for an engine 'fight' event: both d20 faces, the bonuses (the defender's include
      the terrain), the totals, the outcome kind (ko / wound / backfire / miss; a clash reads as the side that was hit) */
  function fightView(e) {
    var kA = e.killedAtt || [], kD = e.killedDef || [], res = e.result || e.winner || 'clash';
    var kind;
    if (res === 'att') kind = e.defWiped || kD.length ? 'ko' : 'wound';
    else if (res === 'def') kind = e.hitsAtt ? 'backfire' : 'miss';
    else kind = e.hitsDef ? (kD.length ? 'ko' : 'wound') : (e.hitsAtt ? 'backfire' : 'miss');
    var defId = dispId(e.def, e.attSide), defGen = /^p[12]:K$/.test(defId);
    var sd = e.sides || {}, bA = sd.att && sd.att.bonus != null ? sd.att.bonus : (e.bA || 0);
    var bD = sd.def && sd.def.bonus != null ? sd.def.bonus + (sd.def.terrain || 0) : (e.bD || 0) + (e.terrain || 0);
    return { fightId: 'tr' + e.id + ':' + (e.ply != null ? e.ply : ''), side: e.attSide, attId: e.att, defId: defId, faces: e.faces, totals: e.totals,
      mods: { att: bA, def: bD }, kind: kind, dmgDef: e.hitsDef || 0, dmgAtt: e.hitsAtt || 0,
      killedDef: !defGen && (kD.indexOf(e.def) >= 0 || kD.indexOf(defId) >= 0 || (kind === 'ko' && String(e.def).indexOf('gate:') === 0)), killedAtt: kA.indexOf(e.att) >= 0,
      attCls: null, defCls: defGen ? 'K' : null, npc: e.defSide === 'npc' ? { kind: 'guard' } : null };
  }
  /** the ironic line an event earns, or null: {event, id (speaker)} */
  function quipFor(e, ctx) {
    ctx = ctx || {};
    switch (e.t) {
      case 'fire': return e.t === 'fire' && e.hit === false && e.p >= 70 && e.cannon ? { event: 'missHigh', id: e.cannon, miss: true } : null;   // r2: only on a real miss
      case 'fight': {
        var defId = dispId(e.def, e.attSide);
        if (e.faces && e.faces[0] === 20) return { event: 'nat20', id: e.att };
        if (e.faces && e.faces[1] === 20 && defId.indexOf('gate:') !== 0) return { event: 'nat20', id: defId };
        if ((e.result || e.winner) === 'att' && e.p != null && e.p <= 0.35) return { event: 'winLow', id: e.att };
        if (e.spear && (e.result || e.winner) === 'def') return { event: 'spearWall', id: defId };
        if (e.faces && e.faces[0] === 1 && (e.result || e.winner) !== 'att') return { event: 'nat1', id: e.att };
        return null;
      }
      case 'cannonWreck': return ctx.speaker ? { event: 'cannonWreck', id: ctx.speaker } : null;
      case 'silenced': return ctx.speaker ? { event: 'silenced', id: ctx.speaker } : null;
      case 'anchored': return ctx.speaker ? { event: 'anchored', id: ctx.speaker } : null;
      case 'wreck': return e.crew && e.crew.length ? { event: 'cartWreck', id: e.crew[0] } : (e.crewId ? { event: 'cartWreck', id: e.crewId } : null);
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
  /** shopRows(rs, side) → [{unit, price, priceElixir, why, whyElixir, pay}] — pay = what a tap on the card spends: gold when it
      can (the main loop), elixir when gold is short but elixir is enough, null when neither */
  function shopRows(rs, side) {
    return TR().shop(rs, side).map(function (r) { var o = Object.assign({}, r); o.pay = !r.why ? 'gold' : (!r.whyElixir ? 'elixir' : null); return o; });
  }
  /** resultState(rs) → the classic-like state the shared results screen reads (board with both Generals + the heroes who
      scored, players, cfg, over with a Treasure reason so no Classic branch fires) */
  function resultState(rs) {
    var ar = (rs.cfg && rs.cfg.armies) || { p1: 'tokugawa', p2: 'maurya' }, board = [], o = rs.over || {};
    ['p1', 'p2'].forEach(function (sd) {
      board.push({ id: sd + '-K', side: sd, army: ar[sd], cls: 'K', rid: ar[sd] + '.K', hp: rs.camps && rs.camps[sd] ? rs.camps[sd].hp : 1, maxHp: (K().HP || {}).camp || 3, kos: 0, blocks: 0 });
      var hs = (rs.stats && rs.stats[sd] && rs.stats[sd].heroes) || {};
      Object.keys(hs).forEach(function (slot) {
        var x = hs[slot]; if (!x || !(x.kills > 0) || slot === 'K') return;
        // a hero with no roster character of his own (a 3rd/4th archer or rider, a grenadier) shows as his troop type with his
        // own figure — never as the chess class («Ладья») with a stranger's portrait
        var ty = slotType(rs, sd, slot), ros = ((BC.data && BC.data.ROSTER) || {})[ar[sd]] || {}, own = ros[slot] && ty !== 'grenadier';
        var u0 = null; (rs.units || []).forEach(function (u) { if (u.side === sd && u.slot === slot) u0 = u; });
        var pc = { id: sd + '-' + slot, side: sd, army: ar[sd], cls: clsOfSlot(slot), rid: own ? ar[sd] + '.' + slot : ar[sd] + '.tr-' + slot, hp: x.routed ? 0 : 1, maxHp: 1, kos: x.kills, blocks: 0, type: ty };
        if (!own && u0 && u0.art && u0.type !== 'cannon') pc.skin = u0.art;
        board.push(pc);
      });
    });
    return { board: board, players: { p1: { army: ar.p1, captured: [] }, p2: { army: ar.p2, captured: [] } },
      cfg: { tier: 'v4', seed: rs.cfg ? rs.cfg.seed : 0, armies: ar, human: ['p1'] },
      over: { winner: o.winner || null, reason: 'tr-' + (o.reason || 'surrender'), draw: !o.winner }, ply: rs.ply || 0, treasure: true };
  }
  /** slotType(rs, side, slot) → the troop type of a roster slot: the only type whose TREASURE_V8.SLOTS list names it, else the
      unit on it (null when unknown) */
  function slotType(rs, side, slot) {
    // the slot's own type first (a freed slot can be reused by a bought unit of another type), then the unit on it
    var SL = K().SLOTS || {}, hit = Object.keys(SL).filter(function (k) { return k !== 'gunner' && (SL[k] || []).indexOf(slot) >= 0; });
    if (hit.length === 1) return hit[0];
    var t = null; (rs.units || []).forEach(function (u) { if (u.side === side && u.slot === slot) t = u.type; });
    return t || null;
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
  /** the small inline icons of the HUD (no emoji: they render differently on every phone) */
  function icon(kind, size) {
    var s = size || 18;
    if (kind === 'gold') return '<svg class="tr-ic tr-ic-gold" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10.6" r="8.2" fill="#C98512"/><circle cx="10" cy="9.6" r="8.2" fill="#FFC93C"/><circle cx="10" cy="9.6" r="5.4" fill="none" stroke="#E2A225" stroke-width="1.6"/><path d="M6.4 6.8 Q8 4.8 10.4 4.6" stroke="#FFF2B8" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';
    if (kind === 'elixir') return '<svg class="tr-ic tr-ic-elx" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.6 Q16 9 16 12.6 A6 6 0 0 1 4 12.6 Q4 9 10 1.6 Z" fill="#B44BEA"/><path d="M10 2.6 Q15 9.2 15 12.4 A5 5 0 0 1 5 12.4 Q5 9.2 10 2.6 Z" fill="#DE7BFF"/><path d="M7.6 12 Q7.6 9.4 9.6 7" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';
    if (kind === 'camp') return '<svg class="tr-ic tr-ic-camp" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 18V8h2v2h2V8h4v2h2V8h2v10z" fill="currentColor" opacity=".9"/><path d="M10 1v6" stroke="currentColor" stroke-width="1.4"/><path d="M10 1.4h4.4l-1.2 1.4 1.2 1.4H10z" fill="currentColor"/><path d="M8.6 18v-3.4a1.4 1.4 0 0 1 2.8 0V18z" fill="#140A33" opacity=".55"/></svg>';
    if (kind === 'anchor') return '<svg class="tr-ic tr-ic-anchor" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="4.4" r="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 6.4v10.2M6.4 9.4h7.2M3.8 11.6Q4.4 16.6 10 16.6Q15.6 16.6 16.2 11.6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';
    if (kind === 'hourglass') return '<svg class="tr-ic tr-ic-wait" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5h10M5 17.5h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6.4 3v2.6Q6.4 8 10 10Q13.6 8 13.6 5.6V3M6.4 17v-2.6Q6.4 12 10 10Q13.6 12 13.6 14.4V17" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/><path d="M8 16.2Q8 14 10 13Q12 14 12 16.2Z" fill="currentColor"/></svg>';
    if (kind === 'star') return '<svg class="tr-ic tr-ic-star" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L10 14.5l-5 2.7 1-5.6L1.9 7.7l5.6-.7z" fill="#FFC93C" stroke="#B9770E" stroke-width="1.2" stroke-linejoin="round"/></svg>';
    if (kind === 'down') return '<svg class="tr-ic tr-ic-down" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v12M4.6 10l5.4 5.6 5.4-5.6" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    if (kind === 'swords') return '<svg class="tr-ic" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l9 9M17 3l-9 9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M10 13l-3 3M10 13l3 3M4.6 14.6l1.8 1.8M15.4 14.6l-1.8 1.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
    return '';
  }

  // ================================================================== the screen
  var S = null;
  function alive(tok) { return !!(S && (tok == null || S.tok === tok)); }
  function sound(c) { try { A().sound(c); } catch (e) { /* audio */ } }
  function haptic(p) { try { A().haptic(p); } catch (e) { /* none */ } }
  function reduced() { try { return !!A().reducedMotion(); } catch (e) { return false; } }
  function instant() { try { return A().speed && A().speed() === 'instant'; } catch (e) { return false; } }
  /* toast(t): the message lane (below, with the banner) */
  function hints() { var p = A().progress; p.hints = p.hints || {}; return p.hints; }
  function saveP() { try { A().saveProgress(); } catch (e) { /* storage */ } }
  function army(side) { return S.rs.cfg.armies[side]; }
  function culture(side) { var c = (K().CULTURE || {})[army(side)]; return c || 'jp'; }

  /* ---------------------------------------------------------------- waits that a tap can cut short */
  function wait(ms) {
    if (!S) return Promise.resolve();
    var m = S.fast ? Math.min(ms, 30) : Math.round(ms * AM());
    return new Promise(function (res) {
      var rec = { res: res, t: 0 };
      rec.t = setTimeout(function () { if (S) S.waits = S.waits.filter(function (x) { return x !== rec; }); res(); }, m);
      if (S) S.waits.push(rec); else res();
    });
  }
  function skip() {
    if (!S || S.phase === 'plan' || S.phase === 'over' || S.phase === 'deploy') return;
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
      sel: { wing: null, type: 'all', unit: null }, ptr: null, lastTap: null, fireSel: null, ghosts: [], spoke: {}, fought: false,
      groundKey: '', laneT: 0, laneQ: [], laneNow: null, idleT: 0, lastInput: now(), banked0: { p1: rs.banked.p1, p2: rs.banked.p2 }, done: false, aimAngle: {}, wrecks: [], popIds: {},
      clk: { match: UIK().clockMs, turn: UIK().turnMs, dep: UIK().deployMs }, dep: null, fallen: {}, hidden: false };
    var root = h('div.tr8.match', { 'data-testid': 'treasure' });
    S.root = root;
    el.appendChild(root);
    document.documentElement.classList.add('tr8-on');
    buildTop();
    // the field box + the 60 × 100 stage (the ground clips to its rounded corners; figures may stand over the edge)
    S.box = h('div.tr-box', { 'data-testid': 'tr-field' });
    S.stage = h('div.tr-stage');
    S.ground = h('div.tr-ground.tr8-field-bg', { 'aria-hidden': 'true' });
    S.planL = h('div.tr-plan', { 'aria-hidden': 'true' });
    S.tokL = h('div.tr-toks');
    S.aimL = h('div.tr-aim', { 'aria-hidden': 'true', 'data-testid': 'tr-aim' });
    S.fx = h('div.b-fx.tr-fx', { 'aria-hidden': 'true' });
    S.over = h('div.b-over.tr-over');
    S.plate = h('div.tr-plate', { 'data-testid': 'tr-odds', 'aria-live': 'polite' });
    S.depL = h('div.tr-dep', { 'aria-hidden': 'true', 'data-testid': 'tr-dep' });   // ADDENDUM 18: the deployment cells
    [S.ground, S.depL, S.planL, S.tokL, S.aimL, S.fx, S.over, S.plate].forEach(function (x) { S.stage.appendChild(x); });
    S.box.appendChild(S.stage);
    S.coach = h('div.tr-coach', { 'data-testid': 'tr-coach', 'aria-live': 'polite' });
    root.appendChild(S.coach);           // r2: the message lane lives in the top bar row — never over the enemy Camp / General
    S.banner = h('div.tr-banner', { 'data-testid': 'tr-banner' });
    root.appendChild(S.banner);
    root.appendChild(S.box);
    S.cmd = h('div.tr-cmd', { 'data-testid': 'tr-cmd' });
    root.appendChild(S.cmd);
    buildCmd();
    S.V = view();
    if (BC.field && BC.field.attach) { try { BC.field.attach(S.V, { mode: 'rt', bottom: ME }); } catch (e) { /* field */ } }
    if (BC.anim) { try { BC.anim.bind(S.stage); } catch (e) { /* anim */ } }
    bindPointer();
    layout();
    S.onResize = function () { layout(); };
    window.addEventListener('resize', S.onResize);
    // the clocks (ADDENDUM 18 / 19): one ticker drives the deployment countdown, the 5:00 battle clock and the 15 s turn timer
    S.onVis = function () { if (!S) return; S.hidden = !!(typeof document !== 'undefined' && document.hidden); S.tickLast = clockNow(); };
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', S.onVis);
    S.tickLast = clockNow();
    S.tickT = setInterval(tick, UIK().tickMs);
    if (S.tickT && S.tickT.unref) S.tickT.unref();
    if (rs.phase === 'deploy') startDeploy(); else startPlayerTurn(true);
    var hs = hints();
    if (!hs.treasureHowto2) { hs.treasureHowto2 = true; hs.treasureHowto = true; saveP(); howto(true); }
    else firstWords();
  };
  screen.unmount = function () {
    if (!S) return;
    window.removeEventListener('resize', S.onResize);
    clearInterval(S.tickT);
    if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', S.onVis);
    if (S.dep && S.dep.drag && S.dep.drag.ghost && S.dep.drag.ghost.parentNode) S.dep.drag.ghost.parentNode.removeChild(S.dep.drag.ghost);
    clearTimeout(S.endHoldT);
    clearTimeout(S.idleT); clearTimeout(S.laneT); clearTimeout(S.ghostT); if (S.depthRaf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(S.depthRaf);
    S.waits.forEach(function (w) { clearTimeout(w.t); }); S.waits = [];
    if (S.ptr && S.ptr.holdT) clearTimeout(S.ptr.holdT);
    if (S.shopSheet) { try { S.shopSheet.close(); } catch (e) { /* gone */ } }
    try { if (BC.field && BC.field.detach) BC.field.detach(); } catch (e) { /* field */ }
    try { if (BC.anim) BC.anim.clear(); } catch (e) { /* anim */ }
    document.documentElement.classList.remove('tr8-on');
    S = null;
  };
  screen.onLang = function () { if (!S) return; buildTop(); buildCmd(); renderCmd(); };
  screen.onKey = function (e) {
    if (!S) return false;
    if (e.key === 'Enter' && S.phase === 'deploy') { finishDeploy(); return true; }
    if (e.key === 'Enter' && S.phase === 'plan') { endTurn(); return true; }
    if (e.key === 'Escape' && (S.sel.wing || S.sel.unit)) { S.sel.wing = null; S.sel.unit = null; S.fireSel = null; renderAll(); renderCmd(); return true; }
    // BASH BATTLE is a single manual mode: no wing keyboard shortcuts (wings are not exposed)
    return false;
  };

  /* ---------------------------------------------------------------- layout */
  function layout() {
    if (!S) return;
    var W = window.innerWidth, H = window.innerHeight, z = fit(W, H), st = S.root.style;
    S.root.classList.toggle('desk', z.desk);
    S.root.classList.toggle('low', z.low);
    st.setProperty('--tr-top', z.top + 'px'); st.setProperty('--tr-cmd', z.cmd + 'px'); st.setProperty('--tr-side', z.side + 'px');
    if (z.desk) { var tot = Math.round(z.stageW + z.side + 40), pad = Math.max(0, Math.round((W - tot) / 2)); st.paddingLeft = pad + 'px'; st.paddingRight = pad + 'px'; }
    else { st.paddingLeft = ''; st.paddingRight = ''; }
    var bw = S.box.clientWidth || z.boxW, bh = S.box.clientHeight || z.boxH;
    var sc = scales(bw, bh);
    S.s = sc.s; S.sx = sc.sx; S.k = sc.k; S.ax = sc.ax;
    S.sw = sc.stageW; S.sh = sc.stageH;
    try { ART().setAspect(S.ax); } catch (e) { /* old art */ }
    var ss = S.stage.style;
    ss.width = S.sw + 'px'; ss.height = S.sh + 'px'; ss.left = Math.round((bw - S.sw) / 2) + 'px'; ss.top = Math.round((bh - S.sh) / 2) + 'px';
    var sq = Math.round(46 * S.k);
    S.V.sq = sq; S.V.N = Math.max(1, Math.round(S.sw / sq)); S.V.H = S.sh;
    S.fx.style.setProperty('--sq', sq + 'px');
    S.groundKey = '';
    renderAll(true);
    if (measureTiles()) renderCmd();                                   // the buy widgets are redrawn at their new real size
  }
  function px(x, y) { return toStage(x, y, S.s, S.sx); }
  function tokPx(type) { var U = UI0.tokenPx; return Math.round((U[type] || 44) * S.k); }

  /* ---------------------------------------------------------------- the view adapter for BC.field */
  function view() {
    var V = {
      el: S.stage, fxLayer: S.fx, overlay: S.over, laneLayer: function () { return null; }, sq: 44, N: 9, H: 600, state: null, units: S.dom,
      /* the top of the figure's head (the dice go above it; under the feet near the top edge) */
      anchor: function (id) {
        if (!S || id == null) return null;
        var d = S.dom[id]; if (!d) return null;
        // measured on the figures (art8 v2): the head tops sit ~0.8 × size above the unit point (riders, the General a little
        // higher), so a die centred 0.4 sq above this line clears the face; near the top edge the die goes under the feet instead
        var top = d.cy - d.size * 0.86, edge = top < V.sq * 1.4;
        if (edge) top = d.cy - d.size * 0.5;
        var x = d.cx, o = S.pair && (S.pair[0] === id ? S.dom[S.pair[1]] : S.pair[1] === id ? S.dom[S.pair[0]] : null);
        if (o && dieOver(x, edge ? top + V.sq * 1.36 : top - V.sq * 0.4, V.sq * 0.4, o)) {
          // the two fighters stand one above the other: this die would sit on the foe's face, so it goes beside its own figure
          var sideK = d.cx < o.cx ? -1 : d.cx > o.cx ? 1 : (S.pair[0] === id ? -1 : 1);
          x = d.cx + sideK * (d.size * 0.42 + V.sq * 0.4);
          top = d.cy - d.size * 0.55 + V.sq * 0.4; edge = false;
        }
        return { x: x, y: top, r: edge ? 0 : 1, c: Math.round(x / V.sq), s: V.sq, sq: null };
      },
      unitFig: function (id) { var d = S && S.dom[id]; return d ? d.fig : null; },
      unitHpw: function () { return null; },
      unitPiece: function (id) { return S ? pieceFor(id) : null; },
      setState: function () { if (S) renderTokens(); },
      syncUnit: function () { /* tokens repaint from the display state after each event */ },
      lift: function (id, on) { var d = S && S.dom[id]; if (d) d.el.classList.toggle('lift', !!on); },
      flash: function (id) { var d = S && S.dom[id]; if (!d) return; d.el.classList.add('flash'); setTimeout(function () { if (d.el) d.el.classList.remove('flash'); }, 220); },
      sqClientRect: function (id) { var d = S && id != null && S.dom[id]; return d ? d.fig.getBoundingClientRect() : null; }
    };
    return V;
  }
  /** does a die centred (x, y) with half-size hs cover the figure d (its body box, the head included)? */
  function dieOver(x, y, hs, d) {
    var l = d.cx - d.size * 0.42, r = d.cx + d.size * 0.42, t = d.cy - d.size * 0.86, b = d.cy + d.size * 0.42;
    return x + hs > l && x - hs < r && y + hs > t && y - hs < b;
  }
  function pieceFor(id) {
    if (!S) return null;
    var p = null;
    try { p = TR().pseudo(S.ds, id) || TR().pseudo(S.rs, id); } catch (e) { p = null; }
    if (!p) return null;
    if (p.side === 'p1' || p.side === 'p2') p.army = p.army || S.rs.cfg.armies[p.side];
    p.maxHp = p.maxHp || (p.type ? hpMax(p.type) : 1);
    return p;
  }
  function shimState() {
    var sh = TR().shim(S.ds), ar = S.rs.cfg.armies;
    sh.players = { p1: { army: ar.p1 }, p2: { army: ar.p2 } };
    sh.cfg.seed = S.rs.cfg.seed; sh.ply = S.ds.ply;
    (S.ds.islands || []).forEach(function (isl) { ['p1', 'p2'].forEach(function (sd) { if (isl.owner === 'npc' && isl.guards[sd] > 0) { var g = pieceFor('gate:' + isl.id + ':' + sd); if (g) sh.board.push(g); } }); });
    return sh;
  }

  /* ---------------------------------------------------------------- the top bar (HUD r4, OWNER-FIX-2 ADDENDUM 14/17):
     ☰ · YOUR General (face, kills, Camp pips, elixir droplets) · the round · the ENEMY General (mirrored). Gold is NOT up here:
     it lives in the thin wallet strip above the buy widgets. The Generals' quips hang under their widgets. */
  function buildTop() {
    if (S.top && S.top.parentNode) S.top.parentNode.removeChild(S.top);
    clearTimeout(S.gT); S.gNow = null; S.gq = [];
    S.roundEl = h('div.tr-turn', { 'data-testid': 'tr-round' });
    S.gen = {};
    ['p1', 'p2'].forEach(function (sd) {
      var me = sd === ME, face = h('span.tr-gen-face', { 'aria-hidden': 'true' });
      try { face.innerHTML = ART().portrait({ army: army(sd), side: sd, size: 40 }); } catch (e) { /* old art */ }
      var kills = h('span.tr-kills', { 'data-testid': 'tr-kills-' + sd });
      var hp = h('span.tr-hp.' + (me ? 'me' : 'foe'), { 'data-testid': 'tr-camp-' + sd });
      var drops = h('span.tr-drops', { 'data-testid': me ? 'tr-elixir-top' : 'tr-elixir-' + sd });
      // ADDENDUM 19: the side's POINTS (score().total) as a gold pill hanging on the face medallion, next to the kills; the
      // morale-down marker (the General fell) as a small red badge on the medallion's other corner
      var pts = h('span.tr-pts', { 'data-testid': 'tr-pts-' + sd });
      var mor = h('span.tr-morale', { 'data-testid': 'tr-morale-' + sd, html: icon('down', 10) });
      face.appendChild(pts); face.appendChild(mor);
      // the bubble lies over the bar beside the face (UI-FIXES #3): the inner span clamps it to two lines
      var sayT0 = h('span.tr-gsay-t');
      var say = h('div.tr-gsay', { 'data-testid': 'tr-gsay-' + sd, 'aria-live': 'polite' }, sayT0);
      var el = h('div.tr-gen.' + (me ? 'me' : 'foe'), { 'data-testid': 'tr-gen-' + sd },
        face, h('span.tr-gen-info', h('span.tr-gen-r1', kills, hp), drops), say);
      S.gen[sd] = { el: el, face: face, kills: kills, hp: hp, drops: drops, say: say, sayT0: sayT0, pts: pts, mor: mor };
    });
    var menuB = ui().menuButton ? ui().menuButton(function () { return { kind: 'treasure', onQuit: quit, onHowto: function () { howto(false); } }; }) : null;
    if (menuB) menuB.classList.add('tr-menu');
    S.top = h('div.tr-top', menuB, S.gen[ME].el, S.roundEl, S.gen[FOE].el);
    S.root.insertBefore(S.top, S.root.firstChild);
    renderTop();
  }
  /** the elixir up top: BIG droplets (UI-FIXES #9 — the ten 7 px drops were unreadable), each worth 2 elixir, half-filled for
      an odd amount (like hearts) — one svg, no emoji. cap 10 → 5 droplets. */
  var dropSeq = 0;
  function dropsSvg(n, cap) {
    var per = 2, cnt = Math.max(1, Math.ceil(cap / per)), r = 4.6, dw = r * 2, gap = 2.8, W = cnt * dw + (cnt - 1) * gap, H = 13.6, s = '';
    var hid = 'trdh' + (++dropSeq);
    var on = '#D46CFF', off = 'rgba(255,255,255,.17)';
    s += '<defs><linearGradient id="' + hid + '" x1="0" y1="0" x2="1" y2="0"><stop offset=".5" stop-color="' + on + '"/><stop offset=".5" stop-color="' + off + '"/></linearGradient></defs>';
    for (var i = 0; i < cnt; i++) {
      var x = Math.round((i * (dw + gap) + r) * 10) / 10, v = n - i * per, yc = 0.6 + r * 1.72;
      var fill = v >= per ? on : v > 0 ? 'url(#' + hid + ')' : off;
      s += '<path class="tr-drop' + (v >= per ? ' full' : v > 0 ? ' half' : '') + '" d="M' + x + ' 0.6 Q' + (x + r) + ' ' + (0.6 + r) + ' ' + (x + r) + ' ' + yc + ' A' + r + ' ' + r + ' 0 0 1 ' + (x - r) + ' ' + yc +
        ' Q' + (x - r) + ' ' + (0.6 + r) + ' ' + x + ' 0.6Z" fill="' + fill + '"/>' +
        (v > 0 ? '<path d="M' + (x - r * 0.45) + ' ' + (yc + 0.6) + ' Q' + (x - r * 0.45) + ' ' + (yc - r * 0.5) + ' ' + (x - 0.1) + ' ' + (yc - r * 0.95) + '" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" fill="none" stroke-linecap="round"/>' : '');
    }
    return '<svg class="tr-ic" width="' + Math.round(W * 10) / 10 + '" height="' + H + '" viewBox="0 0 ' + Math.round(W * 10) / 10 + ' ' + H + '" aria-hidden="true">' + s + '</svg>';
  }
  function renderTop() {
    if (!S || !S.roundEl || !S.gen) return;
    var rs = S.rs;
    renderChip();
    var cm = S.ds.camps, max = (K().HP || {}).camp || 3, cap = (K().ELIXIR || {}).cap || 10, st = S.ds.stats || rs.stats || {};
    var dep = S.phase === 'deploy';
    ['p1', 'p2'].forEach(function (sd) {
      var g = S.gen[sd], n = (st[sd] && st[sd].kills) || 0;
      g.el.classList.toggle('on', !rs.over && !dep && rs.side === sd);
      g.el.title = T(sd === ME ? 'tr.gen.me' : 'tr.gen.foe');
      g.kills.innerHTML = icon('swords', 13) + '<b>' + n + '</b>';
      g.kills.title = T('tr.kills', { n: n });
      // ADDENDUM 19: the points (banked gold + 2 per kill + 10 for the enemy General) and the morale marker
      var sc = ptsOf(sd);
      if (g.pts.dataset.v !== String(sc.total)) { g.pts.dataset.v = String(sc.total); g.pts.innerHTML = icon('star', 10) + '<b>' + sc.total + '</b>'; }
      g.pts.title = T('tr.pts', { n: sc.total }) + ' · ' + T('tr.ptsTip');
      var fell = !!(S.fallen[sd] || (cm[sd] && cm[sd].fallen));
      g.el.classList.toggle('fallen', fell);
      g.mor.title = fell ? T('tr.moraleDown') : '';
      // the Camp's lives (= the General's): a small Camp tower names the pips (UI-FIXES #9), then one pip per life
      g.hp.innerHTML = icon('camp', 12);
      g.hp.setAttribute('aria-label', T('tr.campHp', { hp: cm[sd].hp }));
      g.hp.title = T('tr.campHp', { hp: cm[sd].hp }) + ' · ' + T('tr.campLives');
      var pp = pipsOf(cm[sd].hp, max);
      for (var k = 0; k < pp[1]; k++) g.hp.appendChild(h('i' + (k < pp[0] ? '' : '.off')));
      var ex = S.ds.elixir[sd] | 0;
      g.drops.innerHTML = dropsSvg(Math.min(ex, cap), cap);
      g.drops.title = sd === ME ? T('tr.elixirTip', { n: ex, cap: cap }) : T('tr.elixirFoe', { n: ex, cap: cap });
    });
    // the wallet strip (bottom, above the widgets): gold + elixir as numbers
    if (S.goldEl) {
      S.goldEl.innerHTML = icon('gold', 16) + '<b>' + S.ds.purse[ME] + '</b>';
      S.elxEl.innerHTML = icon('elixir', 16) + '<b>' + S.ds.elixir[ME] + '</b><small>/' + cap + '</small>';
      S.wallet.title = T('tr.purse', { n: S.ds.purse[ME] }) + ' · ' + T('tr.elixirTip', { n: S.ds.elixir[ME], cap: cap });
    }
    if (S.depBar) renderDepBar();
  }
  /** HP as a handful of pips: small pools (old 2-3 lives) one pip per life; the 100-HP model (ADDENDUM 20) as 4 quarters,
      a quarter lit while any of it is left (a cannonball takes a General's quarter, a melee hit half) */
  function pipsOf(hp, max) {
    hp = Math.max(0, hp | 0); max = Math.max(1, max | 0);
    if (max <= 6) return [Math.min(hp, max), max];
    return [Math.min(4, Math.ceil(hp * 4 / max)), 4];
  }
  function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  /** a side's points on the display state (ADDENDUM 19: banked gold + 2 per kill + 10 for the enemy General) */
  function ptsOf(sd) {
    try { return TR().score(S.ds, sd); } catch (e) { return { gold: 0, kills: 0, general: 0, total: 0 }; }
  }
  /** the turn chip (ADDENDUM 18 / 19), replacing the old «1/17»: during the deployment a ring that empties over the 30 s around
      the seconds left; in battle the 5:00 battle clock (mm:ss, red in the last 30 s) over a small «whose turn» line. Built once
      per mode, then only its numbers change (it repaints every tick). */
  function renderChip() {
    if (!S || !S.roundEl) return;
    var rs = S.rs, el = S.roundEl, U = UIK(), mode = S.phase === 'deploy' ? 'dep' : 'clk';
    if (el.dataset.mode !== mode) {
      el.dataset.mode = mode; el.innerHTML = '';
      if (mode === 'dep') {
        S.chipNum = h('b.tr-ring-n', { 'data-testid': 'tr-dep-left' });
        S.chipRing = h('span.tr-ring', h('i.tr-ring-arc'), S.chipNum);
        S.chipWho = h('span.tr-turn-w.dep', T('tr.dep.titleS'));
        el.appendChild(S.chipRing); el.appendChild(S.chipWho);
      } else {
        S.chipNum = h('b.tr-clock', { 'data-testid': 'tr-clock', role: 'timer' });
        S.chipWho = h('span.tr-turn-w');
        el.appendChild(h('span.tr-turn-n', S.chipNum)); el.appendChild(S.chipWho);
      }
    }
    if (mode === 'dep') {
      var left = Math.max(0, S.clk.dep), secs = Math.ceil(left / 1000);
      setText(S.chipNum, String(secs));
      S.chipRing.style.setProperty('--p', (clamp(left / U.deployMs, 0, 1) * 100).toFixed(1));
      el.classList.toggle('late', secs <= 5);
      el.title = T('tr.dep.title') + ' · ' + T('tr.dep.secs', { n: secs });
    } else {
      var ms = Math.max(0, S.clk.match), mine = rs.side === ME && !rs.over, who = rs.over ? '' : mine ? 'mine' : 'foe';
      setText(S.chipNum, fmtClock(ms));
      el.classList.toggle('late', ms <= U.lateMs);
      el.setAttribute('aria-label', T('tr.clock', { t: fmtClock(ms) }));
      if (S.chipWho.dataset.who !== who) {
        S.chipWho.dataset.who = who; S.chipWho.className = 'tr-turn-w ' + who; S.chipWho.innerHTML = '';
        if (who) { S.chipWho.appendChild(h('i.tr-dot.' + who)); S.chipWho.appendChild(h('span', mine ? T('tr.yourTurnS') : T('tr.foeTurnS'))); }
      }
      el.title = T('tr.clock', { t: fmtClock(ms) }) + (who ? ' · ' + (mine ? T('tr.yourTurn') : T('tr.foeTurn')) : '');
    }
    renderTurnBar();
  }
  /** the thin timer on the End widget: the deployment's 30 s, then each of your turns' 15 s (red in the last 5 s) */
  function renderTurnBar() {
    if (!S || !S.endBar) return;
    var U = UIK(), rs = S.rs, p = null, late = false;
    if (S.phase === 'deploy') { p = S.clk.dep / U.deployMs; late = S.clk.dep <= 5000; }
    else if (S.phase === 'plan' && rs.side === ME && !rs.over) { p = S.clk.turn / U.turnMs; late = S.clk.turn <= 5000; }
    S.endBar.classList.toggle('on', p != null);
    S.endBar.classList.toggle('late', late);
    if (p != null) S.endBarI.style.transform = 'scaleX(' + clamp(p, 0, 1).toFixed(3) + ')';
  }

  /* ---------------------------------------------------------------- the clocks (OWNER-FIX-2 ADDENDUM 18 / 19)
     One ticker (every tickMs) feeds three clocks, all paused while the ☰ menu, the how-to (or another non-game sheet) is open or
     the app is hidden:
       - the DEPLOYMENT countdown (TREASURE_V8.DEPLOY.seconds = 30 s): runs while you arrange; at 0 → beginBattle;
       - the 5:00 BATTLE clock (deployment excluded) = REAL time (owner's call after ADDENDUM 20): it runs through your turns,
         the enemy's and every animation, and all animations play at animMul (0.5 = twice as fast) to keep the match lively. A
         fight or march still playing when it hits 0 finishes first; the time-up lands at the next turn change (S.clkDue). At 0
         → timeUp → the normal end of match (points decide);
       - the 15 s TURN timer of each of your turns (thin bar on the End widget): at 0 → passTurn (standing orders still run).
     Time comes from clockNow() (injectable for the tests: _.setClock); _.tick(ms) advances the clocks by hand. */
  var clockFn = null;
  function clockNow() { return clockFn ? clockFn() : now(); }
  /** is the game paused for the clocks? the app hidden, or a sheet that is not part of play (the buy sheet and the character
      card are part of play: the clock keeps running under them) */
  function paused() {
    if (!S) return true;
    if (S.hidden) return true;
    if (typeof document === 'undefined' || !document.querySelectorAll) return false;
    var ls = document.querySelectorAll('.layer:not(.out)');
    for (var i = 0; i < ls.length; i++) {
      var c = ls[i].classList;
      if (!c.contains('tr-buy-sheet') && !c.contains('tr-cc-top') && !c.contains('cc-layer')) return true;
    }
    return false;
  }
  function tick() {
    if (!S) return;
    var t = clockNow(), dt = t - (S.tickLast || t);
    S.tickLast = t;
    advance(clamp(dt, 0, 1000));                                       // a throttled tab never jumps the clocks by more than 1 s
  }
  /** advance the clocks by dt ms (the ticker, or a test) */
  function advance(dt) {
    if (!S || S.done || !(dt > 0) || paused()) return;
    var rs = S.rs;
    if (S.phase === 'deploy') {
      S.clk.dep -= dt;
      if (S.clk.dep <= 0) { S.clk.dep = 0; finishDeploy(true); return; }
      renderChip();
      return;
    }
    if (rs.over) return;
    // the 5:00 runs in REAL time through the whole battle (your turn, the enemy's, every animation); a fight or a march that
    // is playing when it hits 0 finishes first — the time-up lands at the next turn change (S.clkDue)
    S.clk.match -= dt;
    if (S.clk.match <= 60000) voiceClock();
    var mineNow = S.phase === 'plan' && rs.side === ME;
    if (S.clk.match <= 0) { S.clk.match = 0; renderChip(); if (mineNow) clockOut(); else S.clkDue = true; return; }
    if (!mineNow) { renderChip(); return; }
    S.clk.turn -= dt;
    if (S.clk.turn <= 0) { S.clk.turn = 0; renderChip(); turnOut(); return; }
    renderChip();
  }
  /** cut short whatever the finger is doing (a drag, an aim, a held shop card) — a timer ran out under it */
  function dropGesture() {
    if (!S) return;
    if (S.ptr && S.ptr.holdT) clearTimeout(S.ptr.holdT);
    S.ptr = null; S.preview = null; S.fireSel = null;
    if (S.aim) { S.aimAngle[S.aim.cid] = 0; S.aim = null; }
    if (S.aimL) S.aimL.innerHTML = '';
    if (S.tileDrag) { clearTimeout(S.tileDrag.holdT); if (S.tileDrag.ghost && S.tileDrag.ghost.parentNode) S.tileDrag.ghost.parentNode.removeChild(S.tileDrag.ghost); S.tileDrag = null; }
    if (S.dep && S.dep.drag) depDragEnd(null, true);
    hidePlate();
  }
  /** the 15 s turn timer ran out: the turn passes (ADDENDUM 19 — passTurn; your standing orders still resolve) */
  function turnOut() {
    if (!S || S.phase !== 'plan' || S.rs.side !== ME || S.rs.over) return;
    dropGesture();
    toast(T('tr.turnOut'));
    endTurn(true);
  }
  /** the 5:00 battle clock ran out: timeUp → the match ends by points through the normal end-of-match flow */
  function clockOut() {
    if (!S || S.rs.over || S.done) return;
    dropGesture();
    if (S.shopSheet) { try { S.shopSheet.close(); } catch (e) { /* gone */ } }
    S.tok = {};                                                       // anything still playing stops here
    try { TR().timeUp(S.rs); } catch (e) { console.warn('treasure timeUp', e); }
    S.ds = TR().clone(S.rs);
    renderAll();
    banner(T('tr.timeUpB'), 'warn', 1400);
    sound('banner');
    if (S.rs.over) endMatch();
  }
  /* ---------------------------------------------------------------- the Generals' voice (UI-FIXES #3)
     A General speaks from his HUD widget: the bubble lies OVER the top bar, beside his face (never over the army on the field,
     never over the desktop side panel), at most two short lines. ONE bubble at a time for both Generals; priorities:
       3 = the big moments (the battle starts, a General falls, the clock runs out, the end) — always queued;
       2 = coaching (the old lane hints, now in your General's voice) — queued;
       1 = chatter (a kill, a loss, a big melee, gold banked) — dropped while anything shows or waits, at most one per side per
           turn and one every few seconds overall, so it never turns into noise. */
  var GEN_GAP_MS = 5200;
  /** genSay(side, text, ms, pri, key): queue a line for that General; false when it is dropped */
  function genSay(sd, text, ms, pri, key) {
    if (!S || !S.gen || !S.gen[sd] || !text) return false;
    pri = pri || 2;
    var Q = (S.gq = S.gq || []);
    if (pri <= 1) {
      if (S.gNow || Q.length) return false;
      if (S.gLast1 && now() - S.gLast1 < GEN_GAP_MS) return false;
      var sp = (S.gSpoke = S.gSpoke || {});
      if (sp[sd]) return false;
      sp[sd] = 1; S.gLast1 = now();
    }
    if ((S.gNow && S.gNow.text === text) || Q.some(function (r) { return r.text === text; })) return false;
    var rec = { sd: sd, text: text, ms: ms || (pri >= 2 ? 3000 : 2600), pri: pri, key: key || null };
    if (pri >= 3) { var at = 0; while (at < Q.length && Q[at].pri >= 3) at++; Q.splice(at, 0, rec); } else Q.push(rec);
    while (Q.length > 3) Q.splice(Q[Q.length - 1].pri >= 3 ? 0 : Q.length - 1, 1);
    genNext();
    return true;
  }
  function genNext() {
    if (!S || S.gNow) return;
    var rec = (S.gq || []).shift(); if (!rec) return;
    var g = S.gen && S.gen[rec.sd]; if (!g) return genNext();
    S.gNow = rec;
    g.sayT0.textContent = rec.text;
    g.say.classList.remove('on'); void g.say.offsetWidth; g.say.classList.add('on');
    g.el.classList.add('talk');
    clearTimeout(S.gT);
    S.gT = setTimeout(genEnd, S.fast ? 900 : rec.ms);
  }
  function genEnd() {
    if (!S || !S.gNow) return;
    var g = S.gen && S.gen[S.gNow.sd];
    if (g) { g.say.classList.remove('on'); g.el.classList.remove('talk'); }
    S.gNow = null;
    clearTimeout(S.gT);
    S.gT = setTimeout(genNext, 260);
  }
  /** drop the coaching line `key` (its action happened) — or, without a key, every coaching line of yours */
  function genHush(key) {
    if (!S) return;
    var hit = function (r) { return r.pri === 2 && (key == null ? r.sd === ME : r.key === key); };
    S.gq = (S.gq || []).filter(function (r) { return !hit(r); });
    if (S.gNow && hit(S.gNow)) genEnd();
  }
  /** voice(side, event, pri): that General's own in-character line for a battle event (BC.lines.trGen) */
  function voice(sd, ev, pri, salt) {
    if (!S || !BC.lines || !BC.lines.trGen || (sd !== 'p1' && sd !== 'p2')) return false;
    var t = BC.lines.trGen(army(sd), ev, S.rs.cfg.seed + ':' + (S.rs.ply | 0) + ':' + ev + ':' + sd + ':' + (salt || ''), lang());
    return t ? genSay(sd, t, null, pri || 1) : false;
  }
  /** a unit was felled: the winner's General crows or the loser's mourns (one of the two, picked by the seed) */
  function voiceKill(id) {
    var vs = String(id).slice(0, 2); if (vs !== 'p1' && vs !== 'p2') return;
    if (/:K$/.test(String(id))) { voiceGenFell(vs); return; }
    var ks = other(vs), h = 0, s = String(S.rs.cfg.seed) + ':' + id;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    if (h & 1) voice(ks, 'kill', 1, id); else voice(vs, 'loss', 1, id);
  }
  /** a General fell (ADDENDUM 19: not the end — a third of his army is routed, the rest lose heart): his parting words, then
      the other General's comment. Once per General. */
  function voiceGenFell(sd) {
    if (!S || (S.genFell = S.genFell || {})[sd]) return;
    S.genFell[sd] = 1;
    voice(sd, 'ownGenFell', 3); voice(other(sd), 'foeGenFell', 3);
  }
  /** the clock is running out: your General hurries you (once a match) */
  function voiceClock() {
    if (!S || S.clockSaid) return;
    S.clockSaid = true;
    voice(ME, 'clock', 3);
  }
  function pulse(el) { if (!el) return; el.classList.remove('ping'); void el.offsetWidth; el.classList.add('ping'); }

  /* ---------------------------------------------------------------- the command bar (HUD r4, ADDENDUM 14/17): a thin wallet
     strip (gold · elixir) over ONE row of tall widgets that fills the bottom — the 4 buy widgets + «End turn» as the 5th, far
     right under the thumb. The per-turn action budget is shown on the board (spent figures dim), not as a strip of numbers. */
  function buildCmd() {
    if (!S) return;
    var c = S.cmd; c.innerHTML = '';
    S.wingB = {}; S.typeB = {}; S.tileB = {};
    S.goldEl = h('span.tr-w-gold', { 'data-testid': 'tr-gold' });
    S.elxEl = h('span.tr-w-elx', { 'data-testid': 'tr-elixir' });
    S.wallet = h('button.tr-wallet', { type: 'button', 'data-testid': 'tr-wallet', 'aria-label': T('tr.gold') + ' · ' + T('tr.elixir') }, S.goldEl, S.elxEl);
    S.wallet.addEventListener('click', function () { sound('tap'); buySheet(); });
    S.shopRow = h('div.tr-shop', { role: 'group', 'aria-label': T('tr.shop'), 'data-testid': 'tr-shop' });
    S.shopRow.style.setProperty('--n', String(SHOP.length));   // ADDENDUM 20: 5 buy widgets (+ grenadier) and End turn, one row
    SHOP.forEach(function (t) {
      // OWNER-FIX-2 ADDENDUM 3/10: a price-split quick-buy tile (figure top, gold band + elixir chip bottom); the .tr-cost spans
      // stay (hidden) so renderCmd + the tests keep their hooks, but the visible price lives in the buyTile band
      var tile = h('button.tr-tile.bt', { type: 'button', 'data-unit': t, 'data-testid': 'tr-buy-' + t },
        h('span.tr-tile-pic', { 'aria-hidden': 'true' }), h('span.tr-tile-nm', T('tr.unit.' + t)),
        h('span.tr-cost.gold', { 'data-testid': 'tr-cost-' + t }), h('span.tr-cost.elx', { 'data-testid': 'tr-ecost-' + t }), h('span.tr-lock', { 'aria-hidden': 'true', html: LOCK_IC }));
      tile.querySelector('.tr-tile-pic').innerHTML = buyTileHtml(t, null, false);
      tile.addEventListener('pointerdown', function (e) { tileDown(e, t); });
      tile.addEventListener('click', function (e) {
        e.preventDefault();
        if (!S || (S.tileDrag && (S.tileDrag.moved || S.tileDrag.held))) return;
        tapTile(t);
      });
      tile.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      S.tileB[t] = tile; S.shopRow.appendChild(tile);
    });
    S.typeRow = h('div.tr-types', { role: 'group', 'aria-label': T('tr.types'), 'data-testid': 'tr-types' });
    TYPES.forEach(function (t) {
      var b = h('button.tr-type', { type: 'button', 'data-type': t, 'data-testid': 'tr-type-' + t, 'aria-pressed': String(t === 'all') },
        h('span.tr-type-pic', { 'aria-hidden': 'true' }), h('span.tr-type-l', T('tr.type.' + t)), h('i.tr-type-n'));
      b.querySelector('.tr-type-pic').innerHTML = typePic(t);
      b.addEventListener('click', function () { tapType(t); });
      S.typeB[t] = b; S.typeRow.appendChild(b);
    });
    // «End turn» = the 5th widget of the same row (same height, accent colour), far right under the thumb
    S.endBarI = h('i');
    S.endBar = h('span.tr-end-bar', { 'aria-hidden': 'true', 'data-testid': 'tr-turn-bar' }, S.endBarI);
    S.endB = h('button.tr-end', { type: 'button', 'data-testid': 'tr-end' }, h('span.tr-end-ic', { 'aria-hidden': 'true', html: END_IC }), h('span.tr-end-l'), S.endBar);
    S.endB.addEventListener('click', function () {
      if (!S) return;
      if (S.endHeld) { S.endHeld = false; return; }                   // the long press already arranged «as usual»
      sound('tap');
      if (S.phase === 'deploy') { finishDeploy(); return; }
      if (S.phase !== 'plan') { skip(); return; }
      endTurn();
    });
    // ADDENDUM 18: a long press on «В бой!» = «Как обычно» (the standard formation) — the chip in the strip does the same
    S.endB.addEventListener('pointerdown', function () {
      if (!S || S.phase !== 'deploy') return;
      clearTimeout(S.endHoldT); S.endHeld = false;
      S.endHoldT = setTimeout(function () { if (S && S.phase === 'deploy') { S.endHeld = true; haptic(12); depAuto(); } }, UIK().autoHoldMs);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { S.endB.addEventListener(k, function () { if (S) clearTimeout(S.endHoldT); }); });
    S.shopRow.appendChild(S.endB);
    // ADDENDUM 18: the deployment HAND — the same tall widgets, one per starting type (from hand(): any type the engine deals,
    // grenadiers included), each with its remaining count and «бесплатно»; End turn becomes «В бой!» (moved in by renderCmd)
    S.handRow = h('div.tr-hand', { role: 'group', 'aria-label': T('tr.dep.hand'), 'data-testid': 'tr-hand' });
    S.handB = {};
    // the strip above the widgets while deploying: how many are still to place + the «Как обычно» chip
    S.depLeft = h('span.tr-dep-n', { 'data-testid': 'tr-dep-count' });
    S.depAutoB = h('button.tr-dep-auto', { type: 'button', 'data-testid': 'tr-dep-auto', title: T('tr.dep.autoTip') }, T('tr.dep.auto'));
    S.depAutoB.addEventListener('click', function () { sound('tap'); depAuto(); });
    S.depBar = h('div.tr-depbar', { 'data-testid': 'tr-depbar' }, S.depLeft, S.depAutoB);
    // the troop-type filter (types-on) only ever showed while a WING was selected; BASH BATTLE exposes no wings (ADDENDUM 4),
    // so it stays built (an overlay over the buy widgets, End turn stays visible) but is unreachable in this mode
    S.row1 = h('div.tr-row1', S.shopRow, S.typeRow, S.handRow);
    S.wingB = {};
    WINGS.forEach(function (w) {   // kept (detached, hidden) so any legacy reference and the 'tr-wing-' test hook still resolve
      var b = h('button.tr-wing', { type: 'button', 'data-wing': w, 'data-testid': 'tr-wing-' + w, 'aria-pressed': 'false', title: T('tr.wing.' + w) }, h('span.tr-wing-l', T('tr.wingS.' + w)));
      S.wingB[w] = b;
    });
    S.hintEl = h('div.tr-cmd-hint', { 'data-testid': 'tr-cmd-hint' });
    S.sumEl = h('div.tr-sum', { 'data-testid': 'tr-sum', 'aria-live': 'polite' });   // desktop: the turn / economy summary
    c.appendChild(S.sumEl); c.appendChild(S.wallet); c.appendChild(S.depBar); c.appendChild(S.row1); c.appendChild(S.hintEl);
    S.tileWH = null; S.handWH = null;
  }
  var END_IC = '<svg class="tr-ic" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l7 7-7 7M12 5l7 7-7 7" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  /** the buy widgets' real pixel size (the tile svg is drawn at it, so the crop is exact for any aspect) */
  function measureTiles() {
    if (!S || !S.tileB) return false;
    var b = S.tileB[SHOP[0]]; if (!b || !b.getBoundingClientRect) return false;
    var r = b.getBoundingClientRect(), w = Math.round(r.width), hh = Math.round(r.height);
    if (!(w > 20 && hh > 20)) return false;
    if (S.tileWH && S.tileWH.w === w && S.tileWH.h === hh) return false;
    S.tileWH = { w: w, h: hh };
    return true;
  }
  var LOCK_IC = '<svg class="tr-ic" width="11" height="11" viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="9" rx="2.2" fill="currentColor"/><path d="M6.8 9V6.6a3.2 3.2 0 0 1 6.4 0V9" stroke="currentColor" stroke-width="2.2" fill="none"/></svg>';
  /** a shop card's picture: the culture's figure, big and cropped by the card (Addendum C). The cart is framed on the box and its
      four faces (the draft animal leaves the frame at its shoulder, never through the head); the cannon on the gun and gunner. */
  function tilePic(t, side, full) {
    var cu = culture(side), A8 = (K().ART || {})[cu] || {};
    var fA = ART().footArt || function (n) { return n; }, rA = ART().riderArt || function (n) { return n; };
    if (t === 'foot') return '<img alt="" draggable="false" src="' + ART().getBase() + 'assets/cut/' + fA((A8.foot || [])[1] || (A8.foot || [])[0] || 'jp-ashigaru') + '.webp">';
    if (t === 'archer') return '<img alt="" draggable="false" src="' + ART().getBase() + 'assets/cut/' + fA((A8.archer || [])[0] || 'jp-archer') + '.webp">';
    if (t === 'grenadier') return '<img alt="" draggable="false" src="' + ART().getBase() + 'assets/cut/' + fA((A8.grenadier || A8.foot || [])[0] || 'jp-dark-samurai') + '.webp">';
    if (t === 'horse') return '<img alt="" draggable="false" src="' + ART().getBase() + 'assets/cut/' + rA((A8.rider || [])[0] || 'jp-rider') + '.webp">';
    if (t === 'cart') return ART().figure({ type: 'cart', side: side, army: army(side), vb: full ? '-3 3 84 56' : '1 7 55 47', w: full ? 168 : 110, h: full ? 112 : 94 });
    // the gun with its ONE gunner beside the barrel (OWNER-FIX-2 ADDENDUM 2 #8), pointing at the enemy (up the field)
    var g = A8.gunner || [];
    return ART().figure({ type: 'cannon', side: side, army: army(side), dir: 1, art: 'assets/cut/' + fA(g[0] || 'jp-ashigaru') + '.webp',
      vb: full ? '-16 4 96 58' : '-12 8 88 54', w: full ? 168 : 120, h: full ? 102 : 74 });
  }
  /** buyTileHtml(t, row, full) → the price-split tile svg (OWNER-FIX-2 ADDENDUM 3/10): figure on team tint over a gold price
      band with an optional elixir chip. `row` (a shopRows entry) carries the live gold / elixir prices and the locked flag. */
  function buyTileHtml(t, row, full) {
    var P = K().PRICE || {}, PE = K().PRICE_ELIXIR || {};
    var A8g = ((K().ART || {})[culture(ME)] || {}).grenadier;
    var o = { type: t === 'gunner' || t === 'grenadier' ? 'foot' : t, side: ME, army: army(ME), name: T('tr.unit.' + t), label: T('tr.unit.' + t),
      art: t === 'grenadier' && A8g && A8g[0] ? 'assets/cut/' + A8g[0] + '.webp' : undefined,
      gold: row && row.price != null ? row.price : P[t],
      elixir: row && row.priceElixir != null ? row.priceElixir : (PE[t] != null ? PE[t] : null),
      locked: row ? !!(row.why && row.whyElixir) : false,
      w: full ? 116 : ((S && S.tileWH) ? S.tileWH.w : 72), h: full ? 150 : ((S && S.tileWH) ? S.tileWH.h : 100) };
    if (t === 'cannon' && S) { var gA = ((K().ART || {})[culture(ME)] || {}).gunner; if (gA && gA[0]) o.art = 'assets/cut/' + gA[0] + '.webp'; }   // the field gunner's figure
    try { return ART().buyTile(o); } catch (e) { return ''; }
  }
  /** readyNow(rs, u): can this own figure still DO something this turn (BASH BATTLE action budget, on the board)? A footman /
      rider / archer may still be (re)ordered when its type's move budget has room and it has not moved or fought; a cannon /
      archer may still shoot when canFire allows it; a gunner follows its gun; a figure bought this turn waits. Spent → dimmed. */
  function readyNow(rs, u) {
    var G = TR(); if (!u) return false;
    if (u.type === 'gunner') return readyNow(rs, G.unit(rs, u.cannon));
    if (G.fresh(rs, u)) return false;
    var fire = (u.type === 'cannon' || u.type === 'archer') && G.canFire(rs, u.id) == null;
    if (u.type === 'cannon') return fire;
    var move = !u.acted && !(rs.actIds && rs.actIds[u.uid]) && G.canAct(rs, u.id);
    return !!(move || fire);
  }
  /** spentWhy(rs, u) → null while the figure can still act this turn — ready, or already ordered and free to be re-ordered (its
      planned end shows on the field) — else why it cannot: 'budget' (its type's moves are used up), 'acted', 'fresh', or the
      cannon's canFire reason. Only these figures are dimmed, and a tap on one names the reason instead of selecting it. */
  function spentWhy(rs, u) {
    var G = TR(); if (!u) return null;
    if (u.type === 'gunner') return spentWhy(rs, G.unit(rs, u.cannon));
    if (readyNow(rs, u)) return null;
    if (G.fresh(rs, u)) return 'fresh';
    if (u.type === 'cannon') return G.canFire(rs, u.id) || 'fired';
    if (u.acted) return 'acted';
    if (G.mobile(u) && rs.actIds && rs.actIds[u.uid] && G.canAct(rs, u.id)) return null;   // ordered: may be re-ordered
    return G.mobile(u) ? 'budget' : 'input';
  }
  /** the toast for a spent figure: the type's own budget («Всадник уже ходил — 1 за ход»), else the plain reason */
  function spentText(u, why) {
    var B = (K().BUDGET || {}).move || {}, t = u && u.type;
    if (why === 'budget' && t && B[t] != null) return T('tr.spent.' + t, { n: B[t] });
    if (why === 'fresh') return T('tr.wait');
    return T('tr.reject.' + (why || 'input'));
  }
  /** the troop-type filter's picture: the type's figure, full-bleed; «All» = a rider and a footman side by side */
  function typePic(t) {
    var cu = culture(ME), A8 = (K().ART || {})[cu] || {}, base = ART().getBase() + 'assets/cut/';
    if (t === 'all') return '<span class="tr-type-all"><img alt="" draggable="false" src="' + base + ((A8.foot || [])[0] || 'jp-ashigaru') + '.webp"><img alt="" draggable="false" src="' + base + ART().riderArt((A8.rider || [])[0] || 'jp-rider') + '.webp"></span>';
    return tilePic(t, ME);
  }
  function renderCmd() {
    if (!S) return;
    var rs = S.rs, plan = S.phase === 'plan' && rs.side === ME && !rs.over, dep = S.phase === 'deploy';
    S.cmd.classList.toggle('deploy', dep);
    if (dep) {
      // ADDENDUM 18: the HAND instead of the shop (no buying while deploying); «В бой!» is the 5th widget
      S.cmd.classList.remove('locked'); S.cmd.classList.remove('types-on');
      if (S.endB.parentNode !== S.handRow) S.handRow.appendChild(S.endB);
      renderHand();
      S.endB.querySelector('.tr-end-l').textContent = T('tr.dep.go');
      S.endB.disabled = false; S.endB.classList.remove('foe'); S.endB.classList.add('go');
      S.endB.setAttribute('aria-disabled', 'false');
      S.endB.title = T('tr.dep.goTip');
      S.hintEl.textContent = T('tr.dep.hint');
      renderSum(); renderTop();
      return;
    }
    S.endB.classList.remove('go'); S.endB.title = '';
    if (S.endB.parentNode !== S.shopRow) S.shopRow.appendChild(S.endB);
    S.cmd.classList.toggle('locked', !plan);
    S.cmd.classList.toggle('types-on', !!S.sel.wing && plan);
    if (S.sel.wing) {
      var cnt = typeCounts(rs, ME, S.sel.wing);
      TYPES.forEach(function (t) {
        var b = S.typeB[t]; b.setAttribute('aria-pressed', String(S.sel.type === t)); b.disabled = !plan || !cnt[t];
        b.querySelector('.tr-type-n').textContent = cnt[t] ? String(cnt[t]) : '';
      });
    }
    var rows = shopRows(rs, ME), rowFor = {};
    rows.forEach(function (r) { rowFor[r.unit] = r; });
    SHOP.forEach(function (t) {
      var b = S.tileB[t]; if (!b) return;
      var r = rowFor[t];
      var g = b.querySelector('.tr-cost.gold'), x = b.querySelector('.tr-cost.elx'), pic = b.querySelector('.tr-tile-pic');
      if (r) {
        g.innerHTML = icon('gold', 14) + '<b>' + r.price + '</b>';
        x.innerHTML = icon('elixir', 12) + '<b>' + r.priceElixir + '</b>';
        g.classList.toggle('no', !!r.why); x.classList.toggle('no', !!r.whyElixir);
        b.classList.toggle('pay-elx', r.pay === 'elixir');
        b.classList.toggle('off', !r.pay);
        b.dataset.pay = r.pay || '';
        b.dataset.why = r.why || '';
        b.setAttribute('aria-disabled', String(!plan || !r.pay));
        b.title = T('tr.unit.' + t) + ' · ' + T('tr.info.' + t) + (r.pay ? '' : ' · ' + T('tr.reject.' + (r.why === 'gold' && r.whyElixir === 'elixir' ? 'gold' : r.why)));
      }
      b.disabled = !plan;
      // redraw the price-split tile with the live price / locked state / measured size (only when one of them changed)
      var tk = r ? [r.price, r.priceElixir, !!(r.why && r.whyElixir)].join() : '-';
      tk += S.tileWH ? '@' + S.tileWH.w + 'x' + S.tileWH.h : '';
      if (pic && pic.dataset.k !== tk) { pic.dataset.k = tk; pic.innerHTML = buyTileHtml(t, r, false); }
    });
    S.endB.querySelector('.tr-end-l').textContent = plan ? T('tr.endTurn') : (rs.over ? T('tr.reject.over') : S.phase === 'reveal' ? T('tr.dep.go') : T('tr.foeTurn'));
    S.endB.disabled = !plan && (rs.over || S.phase === 'over');
    S.endB.classList.toggle('foe', !plan && S.phase !== 'reveal');
    S.endB.setAttribute('aria-disabled', String(!plan));
    S.hintEl.textContent = plan ? (S.sel.unit ? T('tr.coach.wing') : T('tr.coach.pick')) : (!rs.over ? T('tr.skip') : '');
    renderSum();
    renderTop();
    if (S.shopSheet && S.shopSheet.refresh) S.shopSheet.refresh();
  }
  /** the desktop summary (hidden on phones): army size, gold brought home and islands held — you : foe — and the turns left */
  function renderSum() {
    if (!S || !S.sumEl) return;
    var rs = S.ds;
    // every figure on the field counts (cannons and their gunners too): «Army 16 : 16» matches what you see (UI-FIXES #9)
    var cnt = function (sd) { return rs.units.filter(function (u) { return u.side === sd && u.placed !== false; }).length; };
    var isl = function (sd) { return rs.islands.filter(function (i) { return i.owner === sd; }).length; };
    var row = function (lab, a, b) { return h('div.tr-sum-r', h('span', lab), h('b', h('i.me', String(a)), ' : ', h('i.foe', String(b)))); };
    S.sumEl.innerHTML = '';
    S.sumEl.appendChild(h('div.tr-sum-t', T('tr.sum.title')));
    S.sumEl.appendChild(row(T('tr.sum.army'), cnt(ME), cnt(FOE)));
    S.sumEl.appendChild(row(T('tr.sum.home'), (rs.banked || {})[ME] || 0, (rs.banked || {})[FOE] || 0));
    S.sumEl.appendChild(row(T('tr.sum.isles'), isl(ME), isl(FOE)));
    S.sumEl.appendChild(row(T('tr.sum.pts'), ptsOf(ME).total, ptsOf(FOE).total));      // ADDENDUM 19: the points (the clock is up top)
  }
  function tapWing(w) {
    if (!S || S.phase !== 'plan') return;
    sound('tap');
    S.sel.unit = null; S.fireSel = null; S.aimL.innerHTML = '';
    S.sel.wing = S.sel.wing === w ? null : w;
    S.sel.type = 'all';
    if (S.sel.wing) coach('wing', 'tr.coach.wing', true);
    renderAll(); renderCmd();
  }
  function tapType(t) {
    if (!S || S.phase !== 'plan') return;
    sound('tap');
    S.sel.type = S.sel.type === t ? 'all' : t;
    renderAll(); renderCmd();
  }
  /** the current selection's orderable ids (a wing with the type filter, or one unit) */
  function selIds(attack) {
    if (!S) return [];
    if (S.sel.unit) return [S.sel.unit];
    if (S.sel.wing) return wingIds(S.rs, ME, S.sel.wing, S.sel.type, attack).ids;
    return [];
  }

  /* ---------------------------------------------------------------- rendering the field */
  function renderAll(full) { if (!S) return; renderGround(full); renderTokens(); renderPlan(); }
  function renderGround(force) {
    var ds = S.ds, lateR = (K().TURNS || {}).sudden || 11, G = K().GOLD || {};
    var cracked = S.rs.round >= lateR;
    var isl = ds.islands.map(function (i) { return { id: i.id, x: i.x, y: i.y, r: i.r, gold: i.gold, max: i.id === 'big' ? (G.big || 12) : (G.small || 6), owner: i.owner }; });
    var key = JSON.stringify(isl) + cracked + S.sw;
    if (!force && key === S.groundKey) return;
    S.groundKey = key;
    S.ground.innerHTML = ART().field({ theme: S.theme || 'day', grid: true, islands: isl, camps: { p1: { cracked: cracked }, p2: { cracked: cracked } } });
  }
  /** every token on the field: units, the gate guards, the two Generals on their Camps, the dropped sacks */
  function entities() {
    var ds = S.ds, G = TR(), out = [], sel = S.sel, rs = S.rs, plan = S.phase === 'plan' && rs.side === ME;
    var wingSet = null, aimC = S.aim ? S.aim.cid : null;
    if (sel.wing && plan) { wingSet = {}; wingIds(rs, ME, sel.wing, sel.type, true).ids.forEach(function (id) { wingSet[id] = 1; }); }
    // ADDENDUM 18: while deploying, a unit still in the hand is not on the field, and the enemy army stays under the veil
    var deploying = S.phase === 'deploy', veiled = deploying || !!S.veiled;
    ds.units.forEach(function (u) {
      if (u.placed === false || u.x == null) return;
      if (veiled && u.side !== ME) return;
      var mine = u.side === ME, size = tokPx(u.type);
      var cann = u.type === 'cannon' ? u : (u.type === 'gunner' ? G.unit(ds, u.cannon) : null);
      var selNow = plan && mine && (sel.unit === u.id || (wingSet && wingSet[u.id]) || S.fireSel === u.id || (cann && (S.fireSel === cann.id || aimC === cann.id || sel.unit === cann.id)));
      var c = { size: size, sel: selNow, free: plan && mine && G.mobile(u) && !G.carrying(u) && !G.fresh(ds, u) && inContact(ds, u.id),
        fresh: G.fresh(ds, u), dim: !!(plan && mine && wingSet && !wingSet[u.id] && !(cann && wingSet[cann.id])),
        reload: u.type === 'cannon' && G.canFire(rs, u.id) === 'reload' && mine, angle: u.type === 'cannon' ? (S.aimAngle[u.id] || restAng(u)) : 0 };
      var e = { id: u.id, kind: 'unit', type: u.type, side: u.side, x: u.x, y: u.y, size: size, o: tokenOpts(u, c),
        state: u.type === 'cannon' ? G.cannonState(ds, u) : null, bought: (u.spawnRound | 0) > 0,
        // the action budget, on the board: ONLY your figure that can no longer act this turn is dimmed (a CSS class, no
        // re-draw); an ordered one stays bright — its planned path and end dot show where it goes (UI-FIXES #1)
        spent: !!(plan && mine && !rs.over && spentWhy(rs, G.unit(rs, u.id) || u) != null) };
      e.o.label = T('tr.unit.' + (u.type === 'gunner' ? 'gunner' : u.type));
      if (e.state === 'silenced') e.o.wrecked = true;                 // no gunners: the wreck look (a slumped barrel, a flat wheel)
      out.push(e);
    });
    // wrecked cannons stay on the field as scenery (no hit box, no card)
    (S.wrecks || []).forEach(function (w) {
      var sz = tokPx('wreck');
      out.push({ id: w.id, kind: 'wreck', type: 'cannon', side: w.side, x: w.x, y: w.y, size: sz, o: { type: 'cannon', side: w.side, army: army(w.side), gunner: false, wrecked: true, angle: w.angle || 0, size: sz } });
    });
    // the gate guards: one figure per guard, spread along the gate at SPACING (no clumps); the first keeps the plain gate id
    var SP = K().SPACING || 60;
    ds.islands.forEach(function (isl) {
      if (isl.owner !== 'npc') return;
      ['p1', 'p2'].forEach(function (sd) {
        var n = Math.min(4, isl.guards[sd] | 0); if (!(n > 0)) return;
        var g = isl.gates[sd], sz = tokPx('gate');
        for (var k = 0; k < n; k++) {
          var off = (k - (n - 1) / 2) * SP, gid = 'gate:' + isl.id + ':' + sd + (k ? ':' + k : '');
          out.push({ id: gid, kind: 'gate', type: 'guard', side: 'npc', x: g.x + off, y: g.y, size: sz, island: isl.id, facing: sd, main: 'gate:' + isl.id + ':' + sd,
            o: { island: isl.id, n: 1, facing: sd, size: sz, label: T('tr.island.' + isl.id) } });
        }
      });
    });
    // a unit inside a fort is drawn at its yard / gate (never on the building), spread along the gate line
    var inFort = {};
    out.forEach(function (e) {
      if (e.kind !== 'unit') return;
      var isl = G.islandAt(ds, e);
      if (!isl || dist(e, isl) > isl.r - 6) return;
      var key = isl.id + ':' + e.side; (inFort[key] = inFort[key] || { isl: isl, list: [] }).list.push(e);
    });
    Object.keys(inFort).forEach(function (key) {
      var f = inFort[key], gt = f.isl.gates[f.list[0].side], n = f.list.length, dy = f.list[0].side === 'p1' ? -14 : 14;
      f.list.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
      // r3: a small block at the gate (≤ 3 abreast, a second row toward the own side) instead of one long line that ran off the
      // mound onto the castle or off the field edge
      var exf = 10 / (S.sx || S.s), eyf = 10 / S.s, big = 0;
      f.list.forEach(function (e) { big = Math.max(big, e.size * (e.type === 'foot' ? 0.75 : 1)); });
      var cols = Math.min(n, 3), cwf = big * 0.8 * exf, rh = big * 0.5 * eyf;
      f.list.forEach(function (e, i) {
        var r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols), hw = e.size * 0.6 * exf;
        e.x = clamp(gt.x + (c - (inRow - 1) / 2 + (r % 2 ? 0.3 : 0)) * cwf, hw, 600 - hw);
        e.y = gt.y + dy + (f.list[0].side === 'p1' ? -1 : 1) * r * rh;
      });
    });
    Object.keys(inFort).forEach(function (key) { inFort[key].list.forEach(function (e) { e.inFort = inFort[key].isl.id; }); });
    ['p1', 'p2'].forEach(function (sd) {
      if (veiled && sd !== ME) return;
      var c = ds.camps[sd], sp = ART().campSpot ? ART().campSpot(sd) : c, sz = tokPx('general');
      if (deploying) sp = { x: c.x, y: c.y };                         // the deployment board: the General on his own cell
      out.push({ id: sd + ':K', kind: 'general', type: 'general', side: sd, x: sp.x, y: sp.y, size: sz, fallen: !!c.fallen,
        o: { type: 'general', side: sd, army: S.rs.cfg.armies[sd], slot: 'K', size: sz, hp: c.hp, hpMax: (K().HP || {}).camp || 3, label: T('tr.camp') } });
    });
    if (deploying) {
      // the deployment board: every own figure stands exactly on its cell (no General-line step, no pile-up passes)
      out.forEach(function (e) { if (e.kind === 'unit') { e.home = true; e.dep = true; if (e.o) e.o.defend = false; } });
    } else {
      homeOut(out);
      crewOut(out);
      spreadOut(out);
    }
    (ds.sacks || []).forEach(function (sk) {
      var sz = tokPx('sack');
      out.push({ id: sk.id, kind: 'sack', type: 'sack', side: 'npc', x: sk.x, y: sk.y, size: sz, o: { gold: sk.gold, size: sz } });
    });
    return out;
  }
  /* OWNER-FIX-2 ADDENDUM 17: the start formation is the ENGINE lineup itself (TREASURE_V8.LINEUP): a chess formation on the
     50 x 50 tile rows - row 1 the General + the 3 riders, row 2 the 4 archers + each gunner behind its gun, row 3 the 5
     infantry + a cannon on each flank. No remap of positions any more (the old HOME table is gone). What homeOut still does
     for a figure standing on its lineup spot:
       - it is drawn on the General's line: the art draws each General a fixed step off its engine Camp (campSpot - the enemy
         one a step lower so the heads stay on the field), and the whole start formation takes the same step, so row 1 reads
         as ONE line with the General and every row keeps the tile pitch;
       - it is marked `home`, so the pile-up passes (crewOut / spreadOut / freeSpots) leave the formation exactly as it is;
       - no defending shield: the whole start formation stands next to its own Camp, and a shield on every figure is clutter.
     Sizes (UI0.tokenPx): the archer is drawn as tall as the infantry (its cutout is drawn at 56 / 58 of the foot height inside
     the token, so its token is 56 vs 54), the rider a little smaller (60). Display only; once a figure moves it is drawn where the engine has it. */
  var HOME = {};
  function homeOut(out) {
    var L = K().LINEUP || [], H = (K().FIELD || {}).h || 1000, C = K().CAMP || { x: 300, y: 25 }, rows = {}, dy = { p1: 0, p2: 0 };
    L.forEach(function (r) { rows[r.key] = r; });
    ['p1', 'p2'].forEach(function (sd) {
      var g = null;
      out.forEach(function (e) { if (e.kind === 'general' && e.side === sd) g = e; });
      if (!g) { try { g = ART().campSpot(sd); } catch (e) { g = null; } }
      if (g) dy[sd] = g.y - (sd === 'p2' ? H - C.y : C.y);
    });
    out.forEach(function (e) {
      if (e.kind !== 'unit' || e.inFort) return;
      var key = String(e.id).split(':')[1], r = rows[key], ry = r ? (e.side === 'p2' ? H - r.y : r.y) : null;
      var onLine = r && Math.abs(e.x - r.x) <= 0.5 && Math.abs(e.y - ry) <= 0.5;
      // ADDENDUM 18: a figure the player (or the AI) DEPLOYED stands on a zone cell of its side — the whole custom formation
      // takes the same step as the lineup, so its rows stay on the tile pitch and the General's line
      if (!onLine && !onCell(e)) return;
      e.y = e.y + (dy[e.side] || 0); e.home = true;
      if (e.o) e.o.defend = false;
    });
  }
  /** does a drawn unit stand exactly on a deployment cell centre of its own zone (x = 50k, own rows 1..3)? */
  function onCell(e) {
    var D = K().DEPLOY || { cell: 50, rows: 3 }, W = (K().FIELD || {}).w || 600, H = (K().FIELD || {}).h || 1000;
    var oy = e.side === 'p2' ? H - e.y : e.y;
    if (!(e.x >= D.cell && e.x <= W - D.cell) || e.x % D.cell !== 0) return false;
    return oy > 0 && oy < D.rows * D.cell && (oy - D.cell / 2) % D.cell === 0;
  }
  /** r2: a gunner standing at its gun is drawn clear of the barrel — one each side, ~0.6 of the gun's width from its centre
      (display only; the engine keeps GUNNER.dx) */
  function crewOut(out) {
    var byId = {}, ex = 10 / (S.sx || S.s), gp = tokPx('gunner'), at = [];
    out.forEach(function (e) { if (e.kind === 'unit') byId[e.id] = e; });
    var home = [];
    out.forEach(function (e) {
      if (e.kind !== 'unit' || e.type !== 'gunner') return;
      var u = TR().unit(S.ds, e.id), c = u && byId[u.cannon];
      if (!c || dist(e, c) > 90) return;
      if (e.home) home.push({ e: e, c: c }); else at.push({ e: e, c: c });   // start gunners already stand BEHIND the gun (the lineup)
    });
    // UI-FIXES #6: YOUR gunner stands nearer the viewer than its gun (it is drawn in front of it), so straight behind it covers
    // the wheel — it steps back-and-aside to the breech (the outer side, away from the muzzle). The enemy's gunner stands behind
    // its gun on screen (drawn under it) and stays straight behind.
    // a gun in the edge column has no room on its outer side: then the gunner steps to the inner side (never off the field)
    var aside = function (g) {
      var dir = (g.c.o && g.c.o.dir) || (g.c.x < 300 ? 1 : -1), step = g.c.size * 0.44 * ex, hw = g.e.size * 0.4 * ex;
      var x = g.c.x - dir * step;
      if (x < hw || x > 600 - hw) x = g.c.x + dir * step;
      g.e.x = clamp(x, hw, 600 - hw);
    };
    home.forEach(function (g) { if (g.e.side === ME) aside(g); });
    // the whole group (gun + its gunner) stays on the field: a gun by the edge is drawn a little inward
    var done = {}, ey = 10 / S.s;
    at.forEach(function (g) {
      if (done[g.c.id]) return; done[g.c.id] = 1;
      var half = (g.c.size * 0.6 + 4) * ex;
      g.c.x = clamp(g.c.x, half, 600 - half);
    });
    // OWNER-FIX-2 ADDENDUM 13: the gunner stands BEHIND the cannon (toward its own edge), not beside it
    at.forEach(function (g) {
      var back = g.c.side === 'p1' ? -1 : 1; g.e.x = g.c.x; g.e.y = g.c.y + back * g.c.size * (g.e.side === ME ? 0.3 : 0.5) * ey;
      if (g.e.side === ME) aside(g);
    });
  }
  /** r2 P0: no pile-ups. Movable figures (infantry, riders, carts) that end in the same or a nearby spot — a group move, a buy
      at the Camp — are fanned into a small staggered formation (cells ≈ 0.6 of a figure, alternate rows shifted by half a cell)
      and then pushed off the fixed pieces (the Generals, cannons and their gunners, the gate guards, the wrecks): a bought
      figure stands on a free spot next to its Camp, never on the General. Display only, deterministic (sorted by id). */
  function spreadOut(out) {
    var ex = 10 / (S.sx || S.s), ey = 10 / S.s, mov = [], fix = [];
    out.forEach(function (e) {
      if (e.kind === 'sack') return;
      if (e.kind === 'unit' && (e.type === 'foot' || e.type === 'horse' || e.type === 'cart') && !e.inFort && !e.home) mov.push(e); else fix.push(e);
    });
    if (!mov.length) return;
    mov.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    var near = function (a, b) { var c = Math.max(a.size, b.size) * 0.6; return Math.abs(a.x - b.x) / ex < c && Math.abs(a.y - b.y) / ey < c * 0.7; };
    var used = {};
    mov.forEach(function (e) {
      if (used[e.id]) return;
      var grp = [e]; used[e.id] = 1;
      for (var q = 0; q < grp.length; q++) mov.forEach(function (o) { if (!used[o.id] && near(o, grp[q])) { used[o.id] = 1; grp.push(o); } });
      if (grp.length < 2) return;
      var n = grp.length, mx = 0, my = 0, cw = 0;
      grp.forEach(function (o) { mx += o.x / n; my += o.y / n; cw = Math.max(cw, o.size * (o.type === 'foot' ? 0.6 : 0.85)); });   // riders / carts are wider
      var cols = Math.min(n, Math.max(2, Math.ceil(Math.sqrt(n * 2)))), rows = Math.ceil(n / cols);
      grp.forEach(function (o, j) {
        var r = Math.floor(j / cols), c = j % cols, inRow = Math.min(cols, n - r * cols);
        var ox = (c - (inRow - 1) / 2 + (rows > 1 ? (r % 2 ? 0.25 : -0.25) : 0)) * cw, oy = (r - (rows - 1) / 2) * cw * 0.62;
        o.x = mx + ox * ex; o.y = my + oy * ey * (o.side === 'p1' ? 1 : -1);
      });
    });
    // r2 P0: the back corners. An own figure whose box comes within ~20 px of a cannon group's box (gun + both gunners) is moved
    // inward by up to one column (never more): the outer riders at the start step off the guns
    var gp = tokPx('gunner'), col = (S.V && S.V.sq) || 46, m20 = 20 * (S.k || 1);
    fix.forEach(function (f) {
      if (f.kind !== 'unit' || f.type !== 'cannon') return;
      var half = f.size * 0.6 + gp * 0.34, fy = (1000 - f.y) / ey, gTop = fy - Math.max(gp * 0.86, f.size * 0.62), gBot = fy + f.size * 0.12;
      mov.forEach(function (e) {
        if (e.side !== f.side || e.type === 'cart') return;   // the carts keep the back line the engine gives them
        var x = e.x / ex, fx = f.x / ex, y = (1000 - e.y) / ey, eTop = y - e.size * 0.86, eBot = y + e.size * 0.1;
        if (eBot < gTop - m20 || eTop > gBot + m20) return;
        var need = half + e.size * 0.3 + m20 - Math.abs(x - fx);
        if (need <= 0) return;
        var dir = fx < 300 / ex ? 1 : -1;
        e.x += dir * Math.min(col, need) * ex;
      });
    });
    // push off the fixed pieces, then a gentle pass between the movers (formation spacing survives), clamped to the stage
    for (var it = 0; it < 4; it++) {
      mov.forEach(function (e, i) {
        fix.forEach(function (f) {
          var dx = (e.x - f.x) / ex, dy = (e.y - f.y) / ey, need = (e.size + f.size) * 0.36, d = Math.sqrt(dx * dx + dy * dy);
          if (d >= need) return;
          if (d < 0.5) { dx = (i % 2 ? 1 : -1) * (e.x < 300 ? 1 : -1) || 1; dy = 0; d = 1; }
          var k = (need - d) / d; e.x += dx * k * ex; e.y += dy * k * ey;
        });
        mov.forEach(function (o, j) {
          if (j <= i) return;
          // a cart's art is ~1.3 × its box wide: two carts (or a cart and a figure) keep their full widths apart, side by side
          var cw2 = e.type === 'cart' && o.type === 'cart' ? 1.25 : e.type === 'cart' || o.type === 'cart' ? 0.8 : 0.5;
          var dx = (e.x - o.x) / ex, dy = (e.y - o.y) / ey, need = Math.max(e.size, o.size) * cw2, d = Math.sqrt(dx * dx + dy * dy);
          if (cw2 > 0.5 && Math.abs(dy) > Math.max(e.size, o.size) * 0.55) return;   // in different rows: depth already separates them
          if (d >= need) return;
          if (d < 0.5) { dx = 1; dy = 0; d = 1; }
          var k = (need - d) / d / 2; e.x += dx * k * ex; e.y += dy * k * ey; o.x -= dx * k * ex; o.y -= dy * k * ey;
        });
      });
      mov.forEach(function (e) {
        var hw0 = e.size * ((VBOX[e.type] || VBOX.foot)[0] * 0.5 + 0.04) * ex;   // the drawn half width (a cart's ox stays on the field)
        e.x = clamp(e.x, hw0, 600 - hw0);
        e.y = clamp(e.y, e.size * 0.12 * ey, 1000 - e.size * 0.82 * ey);
      });
    }
    // the figures drawn at a fort's gate line take part too (a cart and riders parked in a fort no longer stack on one spot)
    freeSpots(mov.concat(fix.filter(function (f) { return f.kind === 'unit' && f.inFort && f.type !== 'cannon' && f.type !== 'gunner'; })),
      fix.filter(function (f) { return !(f.kind === 'unit' && f.inFort); }), ex, ey, (S.ds && S.ds.islands) || []);
  }
  /* the drawn box of a figure in stage px around its unit point (measured on the art8 cutouts: head ~0.88 × size above it, feet
     ~0.5 below; carts are ~1.3 × wide) */
  var VBOX = { foot: [1, -0.88, 0.5], gunner: [1, -0.88, 0.5], guard: [1, -0.88, 0.5], horse: [1.1, -0.89, 0.49], cart: [1.32, -0.89, 0.49],
    cannon: [1, -0.88, 0.49], general: [1, -0.88, 0.49] };
  function vbox(e, ex, ey) {
    var f = VBOX[e.type] || VBOX.foot, x = e.x / ex, y = (1000 - e.y) / ey, w = e.size * f[0] / 2;
    return { l: x - w, r: x + w, t: y + e.size * f[1], b: y + e.size * f[2] };
  }
  function boxHit(a, b) { return Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t)); }
  /** r3 P0: a figure that still sits mostly on another one after the formation pass — a freshly bought figure on the carts or
      the General, a rider parked on a gun — steps to the nearest spot (rings of ~½ figure) where it covers the least, inside
      the field. Display only; deterministic. */
  function freeSpots(mov, fix, ex, ey, isl) {
    var all = mov.concat(fix.filter(function (f) { return f.kind === 'unit' || f.kind === 'general' || f.kind === 'gate'; }));
    var cover = function (e, b) {
      var worst = 0;
      all.forEach(function (o) {
        if (o === e) return;
        // what matters is the face / torso of whoever is drawn behind (the higher foot line): its top half
        var q = vbox(o, ex, ey), back = b.b <= q.b ? b : q, front = back === b ? q : b;
        var R = { l: back.l, r: back.r, t: back.t, b: back.t + (back.b - back.t) * 0.5 };
        var x = boxHit(R, front) / ((R.r - R.l) * (R.b - R.t));
        // a bought figure must stand clear, not merely show its face: the whole box counts
        if (e.bought) x = Math.max(x, boxHit(b, q) / Math.min((b.r - b.l) * (b.b - b.t), (q.r - q.l) * (q.b - q.t)));
        if (o.type === e.type && o.kind === e.kind) x *= 0.5;      // formation mates may stand shoulder to shoulder
        if (x > worst) worst = x;
      });
      return worst;
    };
    // a figure never steps onto a fort's building; outside its own fort it keeps off the mound as well
    isl = isl || [];
    function islandCost(e, x, y) {
      var c = 0;
      isl.forEach(function (I) {
        var d = Math.sqrt((x - I.x) * (x - I.x) + (y - I.y) * (y - I.y));
        if (d < I.r * 0.55) c += 1;
        else if (e.inFort === I.id) { if (d > I.r * 1.2) c += 0.6; }      // a fort's own men stay by its gate
        else if (d < I.r * 1.25) c += 0.6;                                // nobody else stands on a mound
      });
      return c;
    }
    // the same rule while fresh and after (no jump next turn); the order is the stable id order of mov
    mov.forEach(function (e) {
      var b0 = vbox(e, ex, ey), c0 = cover(e, b0) + islandCost(e, e.x, e.y), lim = e.bought ? 0.15 : e.inFort ? 0.35 : 0.4;   // a bought figure: a free spot; others: true pile-ups only
      if (c0 <= lim) return;
      var best = { c: c0, x: e.x, y: e.y }, st = e.size * 0.5, x0 = e.x, y0 = e.y;
      for (var ring = 1; ring <= 5 && best.c > lim; ring++) {
        var n = ring * 8;
        for (var k = 0; k < n; k++) {
          var a = k / n * Math.PI * 2, nx = x0 + Math.cos(a) * ring * st * ex, ny = y0 + Math.sin(a) * ring * st * 0.8 * ey;
          var hw = e.size * ((VBOX[e.type] || VBOX.foot)[0] * 0.5 + 0.06) * ex;
          nx = clamp(nx, hw, 600 - hw); ny = clamp(ny, e.size * 0.3 * ey, 1000 - e.size * 0.6 * ey);
          e.x = nx; e.y = ny;
          var c = cover(e, vbox(e, ex, ey)) + ring * 0.02 + islandCost(e, nx, ny);
          if (c < best.c) best = { c: c, x: nx, y: ny };
        }
      }
      e.x = best.x; e.y = best.y;
    });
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
        var art = h('div.tr-u-art');
        var fig = h('div.tr-u-fig', art);
        var el = h('div.tr-u', { 'data-id': e.id, 'data-kind': e.kind, 'data-type': e.type, 'data-side': e.side, 'data-testid': 'tr-u-' + e.id }, fig);
        d = { el: el, fig: fig, art: art, img: fig, key: '', id: e.id, cue: null, isNew: true };
        S.dom[e.id] = d; S.tokL.appendChild(el);
      }
      var p = px(e.x, e.y);
      d.cx = p.x; d.cy = p.y; d.size = e.size; d.e = e;
      d.el.style.width = e.size + 'px'; d.el.style.height = e.size + 'px';
      d.el.style.transform = 'translate(' + Math.round(p.x - e.size / 2) + 'px,' + Math.round(p.y - e.size / 2) + 'px)';
      d.el.style.zIndex = String(e.kind === 'sack' ? 1 : 10 + Math.round(p.y));
      d.el.dataset.side = e.side;
      d.el.dataset.type = e.type;
      var key = JSON.stringify(e.o);
      if (key !== d.key) { d.key = key; d.art.innerHTML = svgFor(e); }
      d.el.classList.toggle('mine', e.side === ME);
      d.el.classList.toggle('sel', !!(e.o && e.o.sel));
      // not in this wing's order: tinted (saturate + brightness) at full opacity — never ghosted
      d.el.classList.toggle('dim', !!(e.o && e.o.dim));
      d.el.classList.toggle('spent', !!e.spent && !(e.o && e.o.sel));
      d.el.classList.toggle('fallen', !!e.fallen);                    // ADDENDUM 19: a fallen General stays, greyed, on his Camp
      d.el.classList.toggle('dep', !!e.dep);                          // ADDENDUM 18: a figure you may still move on the board
      d.el.classList.toggle('picked', !!(e.dep && S.dep && S.dep.pick === e.id));
      d.el.classList.toggle('lifted', !!(S.dep && S.dep.drag && S.dep.drag.id === e.id));
      // the small cues, minimal: an anchor when a cannon can no longer move, a cross when silenced, an hourglass on your
      // freshly bought figure (it acts next turn)
      var st = e.state || (e.o && e.o.fresh && e.side === ME && S.phase === 'plan' ? 'fresh' : '');
      if (d.el.dataset.state !== st) {
        d.el.dataset.state = st;
        if (d.cue && d.cue.parentNode) d.cue.parentNode.removeChild(d.cue);
        d.cue = null;
        if (st === 'anchored' || st === 'silenced' || st === 'fresh') {
          d.cue = h('i.tr-cue.' + st, { 'data-testid': 'tr-cue-' + e.id, title: st === 'fresh' ? T('tr.wait') : T('tr.state.' + st) });
          d.cue.innerHTML = st === 'anchored' ? icon('anchor', 12) : st === 'fresh' ? icon('hourglass', 11) : '<b>×</b>';
          d.el.appendChild(d.cue);
        }
      }
      if (d.isNew) {
        d.isNew = false;
        if (S.revealIds && S.revealIds[e.id] != null) { var rd = S.revealIds[e.id]; delete S.revealIds[e.id]; revealPop(d, rd); }
        else if (S.popIds && S.popIds[e.id]) { delete S.popIds[e.id]; pop(d); }
      }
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
      // UI-FIXES #1: EVERY own standing order shows its path and end marker (an ordered figure stays home until End turn, so
      // the marker is the only sign of the plan); the selected figure's path is drawn full, the others quieter
      var only = {};
      if (S.sel.unit) only[S.sel.unit] = 1;
      else if (S.sel.wing) (G.wingUnits(rs, ME, S.sel.wing, null) || []).forEach(function (id) { only[id] = 1; });
      rs.units.forEach(function (u) {
        if (u.side !== ME || !u.order || !G.mobile(u)) return;
        if (S.preview && S.ptr && S.ptr.drag && (S.ptr.drag.ids || []).indexOf(u.id) >= 0) return;   // its live preview replaces it
        var o = u.order, dest = null, target = null;
        if (o.kind === 'attack') target = o.target;
        else if (o.kind === 'move' || o.kind === 'home') dest = o.to;
        else if (o.kind === 'loop') { var isl = G.island(rs, o.island); if (isl) dest = isl.yards[ME]; }
        if (!dest && !target) return;
        var wp = null; try { wp = G.walkPreview(rs, u.id, dest || { x: u.x, y: u.y }, target); } catch (e) { wp = null; }
        if (!wp || !wp.full || wp.full.length < 2) return;
        var atk = o.kind === 'attack';
        if (atk) { try { var pv0 = G.preview(rs, u.id, target); if (pv0 && pv0.walkIn) atk = false; } catch (e) { /* keep */ } }   // an empty castle: a plain march
        frags.push(a.path({ points: wp.full, reach: M[u.type] || 80, side: ME, attack: atk, carry: o.kind === 'home' && u.gold > 0, end: 'dot', quiet: !only[u.id] }));
      });
    }
    (S.ghosts || []).forEach(function (g) { frags.push(a.path({ points: g.points, reach: 0, side: g.side, ghost: true })); });
    if (S.preview) frags = frags.concat(S.preview);
    S.planL.innerHTML = frags.length ? a.overlay(frags) : '';
  }

  /* ---------------------------------------------------------------- pointer input */
  function bindPointer() {
    var st = S.stage;
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', onCancel);
    st.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    S.box.addEventListener('pointerdown', function (e) { if (e.target === S.box || e.target === S.coach || e.target === S.banner) { if (S.phase !== 'plan') skip(); } });
  }
  function local(e) { var r = S.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /** the figure's hit centre: a little above the unit point (the body, not the feet) */
  function hitC(d) { return { x: d.cx, y: d.cy - d.size * (d.e && d.e.kind === 'sack' ? 0 : 0.14) }; }
  function hitR(d) { return Math.max(UIK().hitPx / 2, d.size * 0.48); }
  /** the token under a stage point: {own: my unit} / {any: anything} / {target: an enemy unit, a gate facing me, the enemy Camp} */
  function hitAt(p, what) {
    var best = null, bd = Infinity, G = TR();
    Object.keys(S.dom).forEach(function (id) {
      var d = S.dom[id], e = d.e; if (!e || d.dying || e.kind === 'wreck') return;
      var c = hitC(d), dd = dist(c, p);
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
      var pt = fromStage(p.x, p.y, S.s, S.sx), isl = G.islandAt(S.rs, pt);
      if (isl && isl.owner !== ME) best = { id: 'gate:' + isl.id + ':' + ME, kind: 'gate', island: isl.id, side: 'npc', facing: ME };
      var cp = S.rs.camps[FOE];
      if (!best && dist(pt, cp) <= 80) best = { id: FOE + ':K', kind: 'general', side: FOE };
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
  /** a cannon's id for a tap / hold on the cannon itself or on one of its gunners */
  function cannonOf(e) {
    if (!e || e.kind !== 'unit') return null;
    if (e.type === 'cannon') return e.id;
    if (e.type === 'gunner') { var g = TR().unit(S.rs, e.id); return g && g.cannon ? g.cannon : null; }
    return null;
  }
  function onDown(e) {
    if (!S) return;
    try { A().firstGesture && A().firstGesture(); } catch (x) { /* audio */ }
    S.lastInput = now(); idleArm();
    if (S.phase === 'deploy') { depDown(e); return; }
    if (S.phase === 'reveal') return;
    if (S.phase !== 'plan') { skip(); return; }
    if (S.ptr) return;
    var p = local(e), own = hitAt(p, 'own'), any = hitAt(p, 'any');
    quiet();
    S.ptr = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: now(), own: own, any: any, mode: 'down', holdT: 0 };
    try { S.stage.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ }
    var cid = cannonOf(own);
    if (cid && S.rs.side === ME && TR().canFire(S.rs, cid) == null && TR().fireTargets(S.rs, cid).length) {
      var P = S.ptr;
      P.holdT = setTimeout(function () { if (S && S.ptr === P && P.mode === 'down') startAim(cid); }, UIK().holdMs);
    }
    e.preventDefault();
  }
  function onMove(e) {
    if (!S || !S.ptr || e.pointerId !== S.ptr.id) return;
    var P = S.ptr, p = local(e); P.x = p.x; P.y = p.y;
    if (P.dep) { depMove(P, e); return; }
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
    if (P.dep) { if (S.phase === 'deploy') depUp(P, e); return; }
    if (P.mode === 'aim') { endAim(P); return; }
    if (P.mode === 'drag') { endDrag(P); return; }
    if (P.mode === 'down') tap(P);
  }
  function onCancel(e) {
    if (!S || !S.ptr || e.pointerId !== S.ptr.id) return;
    if (S.ptr.dep) { S.ptr = null; if (S.dep && S.dep.drag) depDragEnd(null, true); return; }
    clearTimeout(S.ptr.holdT); S.ptr = null; S.preview = null;
    if (S.aim) { S.aimAngle[S.aim.cid] = 0; S.aim = null; }
    S.aimL.innerHTML = ''; hidePlate(); renderTokens(); renderPlan();
  }
  function tap(P) {
    var any = P.any, t = now();
    // double-tap on anything → its character card
    if (S.lastTap && any && S.lastTap.id === any.id && t - S.lastTap.t <= UIK().dblMs && Math.abs(P.x - S.lastTap.x) <= 26 && Math.abs(P.y - S.lastTap.y) <= 26) {
      S.lastTap = null; openCard(any); return;
    }
    S.lastTap = { t: t, x: P.x, y: P.y, id: any ? any.id : null };
    // a cannon picked by a tap, then a tap on a target: fire (the accessibility fallback)
    if (S.fireSel && !P.own) {
      var tgt = hitAt({ x: P.x, y: P.y }, 'target'), tg = targetOf(tgt);
      if (tg) {
        var cid0 = S.fireSel, ok = TR().fireTargets(S.rs, cid0).some(function (x) { return x.target === tg; });
        S.fireSel = null; S.aimL.innerHTML = '';
        if (ok) { act({ kind: 'fire', cannon: cid0, target: tg }); return; }
        toast(T('tr.reject.range')); renderAll(); return;
      }
    }
    if (P.own) {
      var cid = cannonOf(P.own), id = cid || P.own.id;
      // UI-FIXES #1: a figure that cannot act this turn is not selected — the toast names why (its type's budget, a reload …)
      var su = TR().unit(S.rs, id), sw = S.rs.side === ME ? spentWhy(S.rs, su) : null;
      if (sw) {
        sound('miss'); toast(spentText(su, sw));
        if (S.sel.unit || S.fireSel) { S.sel.unit = null; S.fireSel = null; S.aimL.innerHTML = ''; renderAll(); renderCmd(); }
        return;
      }
      sound('tap');
      S.sel.wing = null;
      if (S.sel.unit === id) { S.sel.unit = null; S.fireSel = null; S.aimL.innerHTML = ''; }
      else {
        S.sel.unit = id; S.fireSel = null; S.aimL.innerHTML = '';
        if (cid) {
          var why = TR().canFire(S.rs, cid);
          if (why == null) {
            S.fireSel = cid; coach('cannon', 'tr.coach.cannon', true);
            var u = TR().unit(S.rs, cid);
            S.aimL.innerHTML = ART().overlay([ART().rings({ at: { x: u.x, y: u.y }, side: ME })]);
          } else if (why === 'reload' || why === 'crew') toast(T('tr.reject.' + why));
        } else {
          // r2: a carrier keeps only its coin badge on the field; «Carrying N» shows while it is dragged (updateDrag)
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
      var cid = cannonOf(P.own), u = TR().unit(rs, cid || P.own.id);
      if (!u) { P.mode = 'none'; return; }
      var sw = spentWhy(rs, u);
      if (sw) { P.mode = 'none'; sound('miss'); toast(spentText(u, sw)); return; }   // a spent figure is not dragged
      if (cid) {
        var st = TR().cannonState(rs, u);
        if (st !== 'ready') { P.mode = 'none'; toast(T('tr.reject.' + (st === 'anchored' ? 'anchored' : 'crew'))); return; }
      }
      P.drag = { kind: 'unit', ids: [u.id], lead: u.id, cannon: !!cid };
    } else {
      var ids = selIds(true);
      if (!ids.length) {
        P.mode = 'none';
        if (S.sel.wing) toast(T('tr.reject.fresh'));
        else if (!hints().tr8wingTip) { hints().tr8wingTip = true; saveP(); showCoach(T('tr.coach.wing'), 'wing'); }
        return;
      }
      P.drag = { kind: 'group', ids: ids };
    }
    P.mode = 'drag';
    S.fireSel = null; S.aimL.innerHTML = '';
    updateDrag();
  }
  function leadOf(ids) {
    var G = TR(), us = ids.map(function (id) { return G.unit(S.rs, id); }).filter(function (u) { return u && G.mobile(u) && !G.carrying(u); });
    if (!us.length) return null;
    try { var l = G._.leadOf(us); return l ? l.id : us[0].id; } catch (e) { return us[0].id; }
  }
  /** a drop on an own cannon that misses a gunner by a foot unit next to it = re-crew it */
  function crewDrop(D, p) {
    if (D.kind !== 'unit' || D.cannon) return null;
    var G = TR(), u = G.unit(S.rs, D.lead); if (!u || u.type !== 'foot') return null;
    var on = hitAt(p, 'own'), cid = cannonOf(on); if (!cid) return null;
    return G.crewable(S.rs, cid).indexOf(u.id) >= 0 ? cid : null;
  }
  function updateDrag() {
    var P = S.ptr, D = P.drag, G = TR(), a = ART(), rs = S.rs, M = K().MOVE || {};
    var dest = fromStage(P.x, P.y, S.s, S.sx), tgtE = D.cannon ? null : hitAt({ x: P.x, y: P.y }, 'target'), target = targetOf(tgtE);
    var frags = [];
    D.dest = dest; D.target = target; D.tgtE = tgtE; D.crew = crewDrop(D, { x: P.x, y: P.y });
    // UI-FIXES #7: no fight there (an unguarded castle, empty ground) → a plain march: no odds, no crossed swords, a plain end dot
    var pvT = null;
    if (target) { try { pvT = G.preview(rs, D.kind === 'unit' ? D.lead : leadOf(selIds(true)), target); } catch (e) { pvT = null; } }
    var walk = !!(pvT && pvT.walkIn);
    if (D.kind === 'unit') {
      var u = G.unit(rs, D.lead), wp = null;
      try { wp = G.walkPreview(rs, D.lead, dest, target); } catch (e) { wp = null; }
      if (wp && wp.full) frags.push(a.path({ points: wp.full, reach: M[u.type] || 80, side: ME, attack: !!target && !walk, carry: u.gold > 0 && G.inBand(ME, dest), end: 'dot' }));
      D.turns = wp ? wp.turns : 0;
    } else {
      if (target) D.ids = selIds(true); else D.ids = selIds(false).length ? selIds(false) : D.ids;
      var lead = target ? leadOf(D.ids) : null;
      if (target && lead) {
        D.lead = lead;
        var lw = null; try { lw = G.walkPreview(rs, lead, dest, target); } catch (e) { lw = null; }
        if (lw && lw.full) frags.push(a.path({ points: lw.full, reach: M[G.unit(rs, lead).type] || 80, side: ME, attack: !walk, end: 'dot' }));
        D.turns = lw ? lw.turns : 0;
      } else {
        var fm = []; try { fm = G.formation(rs, D.ids, dest); } catch (e) { fm = []; }
        var mx = 0;
        fm.forEach(function (f) {
          var uu = G.unit(rs, f.id); if (!uu) return;
          var pw = null; try { pw = G.walkPreview(rs, f.id, f.to, null); } catch (e) { pw = null; }
          if (pw && pw.full) frags.push(a.path({ points: pw.full, reach: M[uu.type] || 80, side: ME, end: 'dot' }));
          if (pw) mx = Math.max(mx, pw.turns || 0);
          var sp = toStage(f.to.x, f.to.y, 10, 10 * (S.ax || 1));                       // the ghost spot (viewBox px: 600 × 1000): a soft shadow, no ring
          frags.push('<ellipse class="tr-ghost-dot" cx="' + Math.round(sp.x) + '" cy="' + Math.round(sp.y) + '" rx="15" ry="6" fill="#0E2208" fill-opacity=".22"/>');
        });
        D.turns = mx;
      }
    }
    S.preview = frags;
    renderPlan();
    if (D.crew) { showPlateText(P, T('tr.crewHint')); return; }
    if (target && walk) {
      // walking into an empty castle takes it: say so plainly (+ the turns it needs), never «100 % · You 0 vs 0»
      var tt = D.turns > 1 ? T('tr.turns', { n: D.turns }) : '';
      if (/^gate:/.test(target)) showPlateText(P, T('tr.pl.enter') + (tt ? ' · ' + tt : ''));
      else if (tt) showPlate(P, null, D.turns); else hidePlate();
    } else if (target) {
      var pv = null; try { pv = G.preview(rs, D.lead || leadOf(D.ids), target); } catch (e) { pv = null; }
      showPlate(P, pv, 0, tgtE);
    } else {
      var cu = D.kind === 'unit' ? G.unit(rs, D.lead) : null;      // r2: the «Carrying N» pill only while a carrier is dragged
      if (cu && G.carrying(cu)) showPlateText(P, T('tr.carry', { n: cu.gold }) + (D.turns > 1 ? ' · ' + T('tr.turns', { n: D.turns }) : ''));
      else showPlate(P, null, D.turns);
    }
  }
  /** r2: the odds pill is centred above the target's head — never over the target figure, at least 16 px inside the field's
      edges. Near the top it goes under the feet; when the finger (the dragged figure) would cover it, it rises above the finger
      (still centred on the target) instead of sliding sideways. */
  function placePlate(P, tgtE) {
    var el = S.plate, w = el.offsetWidth || 140, hh = el.offsetHeight || 44, M = 16;
    var d = tgtE && S.dom[tgtE.main || tgtE.id], ax = d ? d.cx : P.x, head = d ? d.cy - d.size * 0.98 : P.y - 64, foot = d ? d.cy + d.size * 0.46 : P.y + 40;
    var x = clamp(ax - w / 2, M, S.sw - w - M), y = head - hh - 8;
    var fx0 = P.x - 34, fx1 = P.x + 34, fy0 = P.y - 84, fy1 = P.y + 30;
    var hitF = function (yy) { return x < fx1 && x + w > fx0 && yy < fy1 && yy + hh > fy0; };
    if (hitF(y)) y = Math.min(y, fy0 - hh - 8);
    if (y < M) { y = foot + 8; if (hitF(y)) y = Math.max(y, fy1 + 8); }
    y = clamp(y, M, S.sh - hh - M);
    // r3: never over a face — of the target or of anyone else (a move pill over a gate guard): when the first spot covers a
    // figure's head, try beside it (left / right) and under the feet, and keep the spot that hides the least
    var faces = [];
    Object.keys(S.dom).forEach(function (id) { var q = S.dom[id]; if (!q || !q.size || q.e && q.e.kind === 'sack') return;
      faces.push({ l: q.cx - q.size * 0.32, r: q.cx + q.size * 0.32, t: q.cy - q.size * 0.9, b: q.cy - q.size * 0.4 }); });
    var cost = function (xx, yy) {
      var c = 0; faces.forEach(function (f) { c += Math.max(0, Math.min(xx + w, f.r) - Math.max(xx, f.l)) * Math.max(0, Math.min(yy + hh, f.b) - Math.max(yy, f.t)); });
      if (xx < fx1 && xx + w > fx0 && yy < fy1 && yy + hh > fy0) c += w * hh;                                 // under the finger
      return c;
    };
    var best = { x: x, y: y, c: cost(x, y) };
    if (best.c > 0) {
      [[ax - w - 30, y], [ax + 30, y], [x, y - hh - 10], [ax - w - 30, P.y - hh / 2], [ax + 30, P.y - hh / 2], [x, foot + 8]].forEach(function (c2) {
        var cx = clamp(c2[0], M, S.sw - w - M), cy = clamp(c2[1], M, S.sh - hh - M), cc = cost(cx, cy) + 1;
        if (cc < best.c) best = { x: cx, y: cy, c: cc };
      });
    }
    el.style.transform = 'translate(' + Math.round(best.x) + 'px,' + Math.round(best.y) + 'px)';
  }
  function showPlateText(P, text) {
    var el = S.plate; el.innerHTML = ''; el.appendChild(h('div.tr-plate-t', text)); el.className = 'tr-plate on'; placePlate(P);
  }
  var WALL_IC = '<svg class="tr-ic" width="13" height="13" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17V7h3v2h2V7h4v2h2V7h3v10z" fill="currentColor"/></svg>';
  var HELP_IC = '<svg class="tr-ic" width="13" height="13" viewBox="0 0 20 20" aria-hidden="true"><circle cx="7" cy="6" r="2.6" fill="currentColor"/><circle cx="13.4" cy="7" r="2.2" fill="currentColor" opacity=".8"/><path d="M2.6 16.4Q3 10.6 7 10.6Q11 10.6 11.4 16.4zM11.6 16.4Q11.8 11.8 13.4 11.6Q17 11.6 17.4 16.4z" fill="currentColor"/></svg>';
  /** r2: the odds pill in two rows — the big win chance on top, then a labelled line: «You 7 vs 1 · fort +2 · joiners +3»
      (a team chip per side, the walls / spear wall / helpers each with an icon); turns to reach when beyond this turn */
  function showPlate(P, pv, turns, tgtE) {
    var el = S.plate; el.innerHTML = '';
    if (pv) {
      var pc = Math.round(((pv.win || 0) + (pv.clash || 0) * 0.5) * 100);
      if (pv.walkIn) pc = 100;
      var tone = pc >= 60 ? 'good' : pc >= 40 ? 'mid' : 'bad';
      el.appendChild(h('div.tr-plate-p.' + tone, { 'data-testid': 'tr-odds-p' }, pc + '%'));
      var sub = h('div.tr-plate-s');
      var jA = (pv.joinA || []).length, jD = (pv.joinD || []).length;
      var dot = function () { sub.appendChild(h('i.tr-sep', '·')); };
      // r3: «You 7 vs 1» stays one group; the walls / joiners chips wrap under it (a compact pill, never the full width)
      sub.appendChild(h('span.tr-vsg', h('span.tr-f-l', T('tr.pl.you')), h('span.tr-f.me', String(pv.aF)), h('span.tr-v', T('tr.vs')), h('span.tr-f.foe', String(pv.dF))));
      if (pv.terrain) { dot(); var wl = h('span.tr-wall', { title: T('tr.badge.terrain', { n: pv.terrain }) }); wl.innerHTML = WALL_IC; wl.appendChild(document.createTextNode(T('tr.pl.fort', { n: pv.terrain }))); sub.appendChild(wl); }
      if (pv.spear) { dot(); sub.appendChild(h('span.tr-wall.spear', T('tr.badge.wall'))); }
      if (jA || jD) {
        dot(); var jj = h('span.tr-j'); jj.innerHTML = HELP_IC;
        jj.appendChild(document.createTextNode(T('tr.pl.join', { n: (jA ? '+' + jA : '0') + (jD ? ' / +' + jD : '') }))); sub.appendChild(jj);
      }
      el.appendChild(sub);
      if (pv.turns > 1 && !pv.reachable) el.appendChild(h('div.tr-plate-b', T('tr.turns', { n: pv.turns })));
      el.className = 'tr-plate on atk';
    } else if (turns > 1) {
      el.appendChild(h('div.tr-plate-t', T('tr.turns', { n: turns })));
      el.className = 'tr-plate on';
      tgtE = null;
    } else { el.className = 'tr-plate'; return; }
    placePlate(P, tgtE);
  }
  function hidePlate() { if (S) { S.plate.className = 'tr-plate'; S.plate.innerHTML = ''; } }
  function endDrag(P) {
    var D = P.drag; S.preview = null; hidePlate();
    if (!D) { renderPlan(); return; }
    var G = TR(), inp;
    if (D.crew) { act({ kind: 'crew', cannon: D.crew, id: D.lead }); renderPlan(); return; }
    if (D.kind === 'unit') {
      var u = G.unit(S.rs, D.lead);
      if (D.target && u && G.mobile(u)) {
        if (G.carrying(u)) { toast(T('tr.reject.carrying')); renderPlan(); return; }
        inp = { kind: 'attack', id: u.id, target: D.target };
      } else inp = { kind: 'order', ids: [D.lead], to: D.dest };
    } else {
      if (!D.ids || !D.ids.length) { renderPlan(); return; }
      inp = { kind: 'order', ids: D.ids, to: D.dest };
      if (D.target) inp.target = D.target;
    }
    act(inp);
    renderPlan();
  }

  /* ---------------------------------------------------------------- the cannon: hold, pull back, release */
  function startAim(cid) {
    var P = S.ptr, u = TR().unit(S.rs, cid); if (!u) return;
    P.mode = 'aim';
    haptic(12); sound('tap');
    S.sel.unit = u.id; S.sel.wing = null; S.fireSel = null;
    S.aim = { cid: u.id, from: { x: u.x, y: u.y }, list: TR().fireTargets(S.rs, u.id), lock: null };
    coach('cannon', 'tr.coach.cannon', true);
    renderTokens(); renderCmd();
    updateAim();
  }
  function updateAim() {
    var P = S.ptr, Ai = S.aim; if (!Ai) return;
    var d = S.dom[Ai.cid], cx = d ? d.cx : px(Ai.from.x, Ai.from.y).x, cy = d ? d.cy : px(Ai.from.x, Ai.from.y).y;
    var m = aimMap(P.x - (P.x0 != null ? P.x0 : cx), P.y - (P.y0 != null ? P.y0 : cy), ME, Ai.from), a = ART(), frags = [a.rings({ at: Ai.from, side: ME, aim: m.ok ? m.to : null })];
    var lock = m.ok ? snapTarget(Ai.list, m.to, UIK().snap) : null;
    if (lock && (!Ai.lock || Ai.lock.target !== lock.target)) { haptic(8); sound('tap'); }
    Ai.lock = lock; Ai.m = m;
    if (m.ok) {
      var to = lock ? { x: lock.x, y: lock.y } : m.to;
      var pp = lock ? lock.p : liveP(dist(to, Ai.from));
      frags.push(a.aim({ from: Ai.from, to: to, p: pp, locked: !!lock, label: pp + '%' }));
      S.aimL.setAttribute('data-p', String(pp)); S.aimL.setAttribute('data-locked', lock ? lock.target : '');
      var ang = aimAng({ x: Ai.from.x, y: Ai.from.y, side: ME }, to);
      if (S.aimAngle[Ai.cid] !== ang) { S.aimAngle[Ai.cid] = ang; renderTokens(); }
    }
    S.aimL.innerHTML = a.overlay(frags);
  }
  function endAim() {
    var Ai = S.aim; S.aim = null; S.aimL.innerHTML = '';
    if (!Ai) return;
    if (Ai.lock) { act({ kind: 'fire', cannon: Ai.cid, target: Ai.lock.target }); return; }
    S.aimAngle[Ai.cid] = 0;
    if (Ai.m && Ai.m.ok) toast(T('tr.reject.target'));
    renderTokens();
  }

  /* ---------------------------------------------------------------- the shop: tap a card (gold first), hold it / tap the pills
     for the buy sheet (both prices), or drag a card onto the base band */
  function tapTile(t) {
    if (!S || S.phase !== 'plan' || S.rs.side !== ME) return;
    var r = shopRows(S.rs, ME).filter(function (x) { return x.unit === t; })[0];
    if (!r) return;
    if (!r.pay) {
      sound('miss');
      var why = r.why === 'gold' && r.whyElixir === 'elixir' ? 'gold' : r.why;
      toast(T('tr.reject.' + why) + (why === 'gold' ? ' · ' + T('tr.need', { g: r.price, e: r.priceElixir }) : ''));
      var b = S.tileB[t]; if (b) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); }
      return;
    }
    buy(t, S.sel.wing, r.pay);
  }
  function tileDown(e, t) {
    if (!S || S.phase !== 'plan') return;
    var b = S.tileB[t]; if (!b) return;
    var D = { t: t, x0: e.clientX, y0: e.clientY, moved: false, held: false, ghost: null, id: e.pointerId, holdT: 0 };
    S.tileDrag = D;
    D.holdT = setTimeout(function () { if (S && S.tileDrag === D && !D.moved) { D.held = true; haptic(10); buySheet(t); } }, UIK().buyHoldMs);
    var mv = function (ev) {
      if (ev.pointerId !== D.id) return;
      var dx = ev.clientX - D.x0, dy = ev.clientY - D.y0;
      if (!D.moved && !D.held && Math.sqrt(dx * dx + dy * dy) > UIK().dragPx * 1.5) {
        D.moved = true; clearTimeout(D.holdT);
        D.ghost = h('div.tr-tile-ghost', { 'aria-hidden': 'true' }); D.ghost.innerHTML = tilePic(t, ME);
        document.body.appendChild(D.ghost);
      }
      if (D.ghost) D.ghost.style.transform = 'translate(' + (ev.clientX - 30) + 'px,' + (ev.clientY - 70) + 'px)';
    };
    var up = function (ev) {
      if (ev.pointerId !== D.id) return;
      clearTimeout(D.holdT);
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      if (D.ghost && D.ghost.parentNode) D.ghost.parentNode.removeChild(D.ghost);
      setTimeout(function () { if (S && S.tileDrag === D) S.tileDrag = null; }, 0);
      if (!D.moved || !S) return;
      var r = S.stage.getBoundingClientRect(), pt = fromStage(ev.clientX - r.left, ev.clientY - 40 - r.top, S.s, S.sx);
      if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY <= r.bottom && TR().inBand(ME, pt)) {
        var row = shopRows(S.rs, ME).filter(function (x) { return x.unit === t; })[0];
        if (row && row.pay) buy(t, nearestWing(pt.x), row.pay); else tapTile(t);
      }
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  function buy(t, wing, pay) {
    if (!S || S.phase !== 'plan') return null;
    var inp = { kind: 'buy', unit: t, pay: pay || 'gold' };
    if (wing) inp.wing = wing;
    return act(inp);
  }
  /** the buy sheet: the four units as big cards, each with its gold and its elixir price as two buy buttons (Addendum C) */
  function buySheet(focus) {
    if (!S || typeof document === 'undefined' || !ui() || !ui().sheet) return null;
    if (S.shopSheet) { try { S.shopSheet.close(); } catch (e) { /* gone */ } }
    var sh = ui().sheet({ cls: 'rt-sheet.tr-sheet.tr-buy-sheet', testid: 'tr-buy-sheet', onClose: function () { if (S && S.shopSheet === sh) S.shopSheet = null; } });
    S.shopSheet = sh;
    var head = h('div.tr-buy-head');
    sh.body.appendChild(head);
    var grid = h('div.tr-buy-grid');
    sh.body.appendChild(grid);
    sh.body.appendChild(h('p.tr-buy-note', T('tr.shop.note')));
    var cards = {};
    SHOP.forEach(function (t) {
      // r2 (Addendum C, the .sg-card language): the figure full-bleed, a caption plate, the gold coin pill pinned bottom-centre,
      // the elixir chip top-right; locked = the art at ~50 % with a small lock. Every card sits on the same line (no lift).
      var card = h('div.tr-card.sg-card.bt' + (t === focus ? '.focus' : ''), { 'data-testid': 'tr-card-' + t, 'data-unit': t },
        h('div.tr-card-pic.sg-pic', { 'aria-hidden': 'true' }),
        h('div.tr-card-cap.sg-nm', [h('b.tr-card-nm', T('tr.unit.' + t)), h('span.tr-card-info', T('tr.info.' + t))]));
      card.querySelector('.tr-card-pic').innerHTML = buyTileHtml(t, null, true);
      var lk = h('i.tr-card-lock', { 'aria-hidden': 'true' }); lk.innerHTML = LOCK_IC; card.appendChild(lk);
      var bg = h('button.tr-pay.gold', { type: 'button', 'data-testid': 'tr-pay-gold-' + t });
      var be = h('button.tr-pay.elx', { type: 'button', 'data-testid': 'tr-pay-elixir-' + t });
      bg.addEventListener('click', function () { if (buy(t, S && S.sel.wing, 'gold')) sound('tap'); });
      be.addEventListener('click', function () { if (buy(t, S && S.sel.wing, 'elixir')) sound('tap'); });
      card.appendChild(bg); card.appendChild(be);
      grid.appendChild(card);
      cards[t] = { card: card, bg: bg, be: be };
    });
    sh.refresh = function () {
      if (!S) return;
      var plan = S.phase === 'plan' && S.rs.side === ME && !S.rs.over, cap = (K().ELIXIR || {}).cap || 10;
      head.innerHTML = '';
      head.appendChild(h('h2.sheet-title', T('tr.shop')));
      var wal = h('div.tr-buy-wallet');
      wal.innerHTML = '<span class="tr-pill gold">' + icon('gold', 18) + '<b>' + S.ds.purse[ME] + '</b></span><span class="tr-pill elx">' + icon('elixir', 18) + '<b>' + S.ds.elixir[ME] + '</b><small>/' + cap + '</small></span>';
      head.appendChild(wal);
      shopRows(S.rs, ME).forEach(function (r) {
        var c = cards[r.unit]; if (!c) return;
        c.bg.disabled = !plan || !!r.why; c.be.disabled = !plan || !!r.whyElixir;
        c.bg.innerHTML = icon('gold', 18) + '<b>' + r.price + '</b>'; c.be.innerHTML = icon('elixir', 13) + '<b>' + r.priceElixir + '</b>';
        c.bg.title = r.why ? T('tr.reject.' + r.why) : T('tr.buyGold', { n: r.price });
        c.be.title = r.whyElixir ? T('tr.reject.' + r.whyElixir) : T('tr.buyElixir', { n: r.priceElixir });
        c.card.classList.toggle('off', !!(r.why && r.whyElixir));
        var pic = c.card.querySelector('.tr-card-pic'); if (pic) pic.innerHTML = buyTileHtml(r.unit, r, true);
      });
    };
    sh.refresh();
    return sh;
  }

  /* ---------------------------------------------------------------- applying an input (own turn) */
  function act(inp) {
    if (!S || S.phase !== 'plan' || S.rs.side !== ME || S.rs.over) return null;
    var res = TR().apply(S.rs, inp);
    if (!res.ok) {
      // a budget refusal names the type whose moves are used up («Всадник уже ходил — 1 за ход»), never a false «no actions left»
      var bu = res.why === 'budget' ? TR().unit(S.rs, inp.id || (inp.ids || [])[0]) : null;
      if (bu && inp.ids && inp.ids.length > 1) {
        var B0 = (K().BUDGET || {}).move || {}, acts = S.rs.acts || {}, over = {};
        inp.ids.forEach(function (id) { var x = TR().unit(S.rs, id); if (x && B0[x.type] != null && (acts[x.type] || 0) >= B0[x.type]) over[x.type] = x; });
        bu = over[Object.keys(over)[0]] || bu;
      }
      toast(bu ? spentText(bu, 'budget') : T('tr.reject.' + (res.why || 'input'))); sound('miss'); renderAll(); renderCmd(); return null;
    }
    S.lastInput = now();
    hintDone({ order: 'wing', attack: 'contact', fire: 'cannon', buy: 'shop', crew: 'cannon' }[inp.kind]);
    if (inp.kind === 'attack') hintDone('wing');
    if (inp.kind === 'order' || inp.kind === 'attack' || inp.kind === 'stop') {
      sound(inp.kind === 'attack' || inp.target ? 'tap' : 'tap');
      S.ds = TR().clone(S.rs);
      if (inp.kind !== 'order' || inp.ids.length === 1) S.sel.unit = null;
      renderAll(); renderCmd();
      if (inp.kind !== 'stop') usedUp(inp.id ? [inp.id] : inp.ids);
      return res;
    }
    if (inp.kind === 'crew') { S.ds = TR().clone(S.rs); sound('buy'); var cd = S.dom[inp.cannon]; if (cd) floatText(cd.cx, cd.cy - cd.size * 0.8, T('tr.crewDone'), 'gold'); renderAll(); renderCmd(); return res; }
    if (inp.kind === 'buy') { playBuy(res.events, ME); return res; }
    if (inp.kind === 'fire') { S.aimAngle[inp.cannon] = S.aimAngle[inp.cannon] || 0; runPlay(function (tok) { return playShot(res.events, tok); }); return res; }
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
      S.phase = 'plan'; S.fast = false; S.sel.unit = null; renderAll(); renderCmd();
    }, function (e) { console.warn('treasure play', e); if (alive(tok)) { S.ds = TR().clone(S.rs); S.phase = S.rs.over ? 'over' : 'plan'; renderAll(); renderCmd(); if (S.rs.over) endMatch(); } });
  }
  function playBuy(evs, side) {
    var b = evs.filter(function (e) { return e.t === 'buy'; })[0];
    S.ds = TR().clone(S.rs);
    if (b) [b.id].concat(b.gunners || []).forEach(function (id) { S.popIds[id] = 1; });
    renderAll(); renderCmd();
    if (!b) return;
    sound('buy');
    var d0 = S.dom[b.id];
    if (d0) floatText(d0.cx, d0.cy - d0.size * 0.8, '−' + b.cost, (b.pay === 'elixir' ? 'elx' : 'gold') + (side === ME ? '' : ' foe'), b.pay === 'elixir' ? 'elixir' : 'gold');
    pulse(b.pay === 'elixir' ? S.elxEl : S.goldEl);
  }

  /* ---------------------------------------------------------------- the shot (a 600 ms ball arc, smoke, the stamp) */
  function shotTargetId(target, side) { return dispId(target, side); }
  function playShot(evs, tok) {
    var f = evs.filter(function (e) { return e.t === 'fire'; })[0];
    if (!f) return Promise.resolve();
    var G = TR(), c = G.unit(S.ds, f.cannon), tp = null;
    try { tp = G.targetPoint(S.ds, c ? c.side : ME, f.target); } catch (e) { tp = null; }
    if (!tp) { var tu0 = G.unit(S.ds, f.target); if (tu0) tp = { x: tu0.x, y: tu0.y }; }
    if (!c || !tp) { S.ds = G.clone(S.rs); renderAll(); return Promise.resolve(); }
    var a = ART(), from = px(c.x, c.y), to = px(tp.x, tp.y);
    S.shotSide = c.side;
    S.aimAngle[c.id] = aimAng(c, tp);
    renderTokens();
    sound(f.hit ? 'cannon' : 'cannonMiss');
    fxFrag(a.impact({ at: { x: c.x, y: c.y + (c.side === 'p2' ? -22 : 22) }, kind: 'smoke' }), 900);
    var cd = S.dom[c.id]; if (cd && BC.anim) { try { BC.anim.hit(cd.fig, { sq: cd.size, tone: 'soft' }); } catch (e) { /* anim */ } }
    var ball = h('div.tr-ball', { 'aria-hidden': 'true' });
    S.over.appendChild(ball);
    var ms = S.fast || instant() ? 60 : Math.round(560 * AM()), lift = Math.min(56, Math.abs(to.y - from.y) * 0.22 + 18);   // a short, low arc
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
      stamp(to.x, to.y, f.hit, f.p, f.roll);
      try { BC.field.shake && BC.field.shake(f.hit ? 4 : 1.5, f.hit ? 160 : 100); } catch (e) { /* field */ }   // the screen nudge
      var td = S.dom[shotTargetId(f.target, c.side)];
      if (f.hit && td && BC.anim) { try { BC.anim.hit(td.fig, { sq: td.size }); } catch (e) { /* anim */ } }
      var q = quipFor(f); if (q) say(q, c.side);
      return wait(420).then(function () {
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
  /** the shot's word: HIT / MISS on a white plate, the chance and the roll under it (a hit = roll ≤ chance) */
  function stamp(x, y, hit, p, roll) {
    var w = h('div.tr-stamp' + (hit ? '.hit' : '.miss'), { 'data-testid': 'tr-stamp' });
    w.appendChild(h('b', T(hit ? 'tr.hit' : 'tr.miss')));
    if (p != null) w.appendChild(h('small', roll != null ? T('tr.shotRoll', { p: p, r: (roll | 0) + 1 }) : p + '%'));
    w.style.left = Math.round(clamp(x, 70, S.sw - 70)) + 'px'; w.style.top = Math.round(clamp(y - 52, 34, S.sh - 34)) + 'px';
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 1250);
  }
  function floatText(x, y, text, cls, ic) {
    if (!S) return;
    var w = h('div.tr-float' + (cls ? '.' + String(cls).split(' ').join('.') : ''), { 'aria-hidden': 'true' });
    if (ic) w.innerHTML = icon(ic, 16);
    w.appendChild(h('span', text));
    w.style.left = Math.round(clamp(x, 24, S.sw - 24)) + 'px'; w.style.top = Math.round(clamp(y, 12, S.sh - 12)) + 'px';
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 1650);
  }
  /** the barrel angle (BC.art8 cannon, deg; 0 = muzzle towards the enemy side) that points cannon c at the field point tp */
  function aimAng(c, tp) {
    var dx = (tp.x - c.x) * ((S && S.ax) || 1), dy = tp.y - c.y;      // on screen (the field may be stretched in x)
    return Math.round((c.side === 'p2' ? Math.atan2(-dx, -dy) : Math.atan2(dx, dy)) * 180 / Math.PI) || 0;
  }
  /** at rest a cannon leans towards the enemy Camp (not straight up the field) */
  function restAng(u) { var cp = S.rs.camps[other(u.side)]; return cp ? clamp(aimAng(u, cp), -40, 40) || 1 : 0; }
  /** the spawn: one clean pop (scale .6 → 1.08 → 1) and a dust puff at the feet — no trail frames */
  function pop(d) {
    if (!d || !d.fig || S.fast || reduced()) return;
    try { d.fig.animate([{ transform: 'scale(.6)', opacity: 0.3 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.34,1.4,.64,1)' }); } catch (e) { /* no WAAPI */ }
    var u = d.e; if (u) { try { fxFrag(ART().impact({ at: { x: u.x, y: u.y - 6 }, kind: 'splash' }), 700); } catch (e) { /* art */ } }
  }
  /** coins fly from a point on the field to the gold pill */
  function coinFly(x, y, n, kind) {
    if (!S || typeof document === 'undefined') return;
    var r0 = S.stage.getBoundingClientRect(), tgt = kind === 'elixir' ? S.elxEl : S.goldEl, r1 = tgt.getBoundingClientRect();
    var c = h('div.tr-coin', { 'aria-hidden': 'true' }); c.innerHTML = icon(kind === 'elixir' ? 'elixir' : 'gold', 22) + (n > 1 ? '<b>' + n + '</b>' : '');
    document.body.appendChild(c);
    var x0 = r0.left + x - 11, y0 = r0.top + y - 11, x1 = r1.left + 12, y1 = r1.top + r1.height / 2 - 11;
    var ms = S.fast ? 80 : Math.round(650 * AM());
    if (c.animate && !reduced()) c.animate([{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1)' }, { transform: 'translate(' + ((x0 + x1) / 2) + 'px,' + (Math.min(y0, y1) - 50) + 'px) scale(1.15)', offset: 0.45 },
      { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.7)' }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    else c.style.transform = 'translate(' + x1 + 'px,' + y1 + 'px)';
    setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); if (S) { renderTop(); pulse(tgt); } }, ms + 20);
  }

  /* ---------------------------------------------------------------- speech bubbles (≤ 1 per side per turn, never over faces) */
  function say(q, side) {
    if (!S || !q || !BC.lines || !BC.lines.trSay || !BC.field || !BC.field.quip) return false;
    if (q.event === 'missHigh' && !q.miss) return false;            // r2: a cannon-miss line only on an actual miss
    var sd = side || (String(q.id).indexOf('gate:') === 0 ? 'npc' : String(q.id).slice(0, 2));
    var cap = UIK().bubblesPerSideTurn || 1;
    if ((S.spoke[sd] || 0) >= cap) return false;
    // HUD r4: a General speaks from his HUD widget (face + bubble up top), not from the tiny figure on the Camp
    var gen = /^p[12]:K$/.test(String(q.id)) ? String(q.id).slice(0, 2) : null;
    if (gen) {
      var gt = BC.lines.trSay(q.event, S.rs.cfg.seed + ':' + S.rs.ply + ':' + q.event + ':' + q.id, lang());
      if (!gt || !genSay(gen, gt)) return false;
      S.spoke[sd] = (S.spoke[sd] || 0) + 1;
      return true;
    }
    if (!S.dom[q.id]) return false;
    // one text at a time: a bubble waits for the banner (or the duel) to clear, once; then it is dropped
    if ((laneBusy() || S.root.querySelector('.tr-duel:not(.out)')) && !S.fast) {
      if (q._wait) return false;
      var tk = S.tok; q._wait = 1;
      setTimeout(function () { if (S && S.tok === tk && !laneBusy()) say(q, side); }, 900);
      return false;
    }
    var text = BC.lines.trSay(q.event, S.rs.cfg.seed + ':' + S.rs.ply + ':' + q.event + ':' + q.id, lang());
    if (!text) return false;
    var ok = false;
    try { ok = !!BC.field.quip(q.id, text, { talk: true, kind: 'tr', pri: 3, ms: 2600, side: sd === 'npc' ? null : sd, edge: 8 }); } catch (e) { ok = false; }
    if (ok) S.spoke[sd] = (S.spoke[sd] || 0) + 1;
    return ok;
  }
  function firstWords() {
    if (!S || !BC.lines || !BC.lines.say || !BC.field || !BC.field.quip) return;
    var tok = S.tok, dep = S.phase === 'deploy';
    setTimeout(function () {
      if (!S || S.tok !== tok) return;
      var ar = S.rs.cfg.armies, t = BC.lines.say(ar.p2, 'matchStart', S.rs.cfg.seed + ':tr', lang());
      if (t) genSay(FOE, t, 3000, 3);                                   // the enemy General taunts from his HUD widget,
      if (dep && S.phase === 'deploy') {
        // ADDENDUM 18: while you deploy, your General gives a tactical hint in his own voice, and (the first matches) says how
        var hs0 = hints();
        if ((hs0.tr8deploy | 0) < 3) { hs0.tr8deploy = (hs0.tr8deploy | 0) + 1; saveP(); genSay(ME, T('tr.dep.hint'), 4200, 3, 'dephint'); }
        voice(ME, 'deploy', 3);
        return;
      }
      voice(ME, 'start', 3);                                            // yours answers in his own voice,
      battleCoach();
    }, 700);
  }
  /** the first matches: your General names the per-turn budget */
  function battleCoach() {
    if (!S) return;
    var hs = hints();
    if ((hs.tr8budget | 0) < 3) {
      hs.tr8budget = (hs.tr8budget | 0) + 1; saveP();
      var B = (K().BUDGET || {}).move || {};
      genSay(ME, T('tr.coach.budget', { h: B.horse != null ? B.horse : 1, f: B.foot != null ? B.foot : 2, a: B.archer != null ? B.archer : 1 }), 3600, 2, 'budget');
    }
  }

  /* ---------------------------------------------------------------- the DEPLOYMENT (OWNER-FIX-2 ADDENDUM 18)
     The match opens on the deployment board: your three rows lit as cells (free / taken), the rest of the field dimmed, the
     enemy half under a veil while the AI deploys behind it. The bottom strip DEALS the starting troops: one widget per type
     (figure, «×N», «бесплатно»). Drag a widget onto a cell (the cell under the figure lights green, or red with the reason), or
     tap a widget and then a cell; a placed figure can be dragged to another cell or back onto the strip; tap a figure, then a
     cell, to move it. «Как обычно» (the chip in the strip, or a long press on «В бой!») sets the standard formation. «В бой!» —
     or the 30 s running out — calls beginBattle (the engine places whatever is left), the veil lifts and the enemy appears row
     by row; then the widgets are the paid shop again. */
  function handOf() { try { return TR().hand(S.rs, ME) || {}; } catch (e) { return {}; } }
  /** the hand's types in the shop's order (cannon, archer, horse, foot), any type the engine adds (grenadiers …) after them */
  function handTypes(hd) {
    return Object.keys(hd || handOf()).sort(function (a, b) { var ia = SHOP.indexOf(a), ib = SHOP.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (a < b ? -1 : 1); });
  }
  function handLeft(hd) { hd = hd || handOf(); var n = 0; Object.keys(hd).forEach(function (t) { n += hd[t] | 0; }); return n; }
  /** the next own unit of this type still in the hand (a gunner is never dealt: it comes with its cannon) */
  function unitOfType(t) {
    var us = S.rs.units;
    for (var i = 0; i < us.length; i++) if (us[i].side === ME && us[i].placed === false && us[i].type === t) return us[i].id;
    return null;
  }
  function startDeploy() {
    S.phase = 'deploy'; S.veiled = true;
    S.dep = { sel: null, pick: null, drag: null, hover: null, press: null, allSaid: false };
    S.clk.dep = UIK().deployMs;
    // the enemy deploys at once — hidden behind the veil until the battle starts
    try { var ai = AI(); if (ai && ai.deploy) ai.deploy(S.rs, FOE, { level: S.meta.opponent || 'veteran' }); } catch (e) { console.warn('treasure ai deploy', e); }
    S.ds = TR().clone(S.rs);
    if (S.stage && !S.veil) {
      S.veil = h('div.tr-veil', { 'data-testid': 'tr-veil', 'aria-live': 'polite' }, h('span.tr-veil-t', T('tr.dep.veil')));
      S.stage.appendChild(S.veil);
    }
    renderAll(true); renderCmd(); renderDeploy();
  }
  /** the deployment layer: the dimmed field outside your zone, the zone cells (free / taken), the snap cell under a dragged or
      armed figure (green = it goes there, red = it cannot) with a faint preview of the figure standing on it */
  function renderDeploy() {
    if (!S || !S.depL) return;
    var on = S.phase === 'deploy';
    S.depL.classList.toggle('on', on);
    S.depL.classList.toggle('armed', !!(on && S.dep && (S.dep.sel || S.dep.pick)));
    if (S.veil) S.veil.classList.toggle('on', on || S.phase === 'reveal');
    if (!on) { if (S.depL.innerHTML) S.depL.innerHTML = ''; return; }
    var D = K().DEPLOY || { cell: 50, rows: 3 }, cs = D.cell, AX = S.ax || 1, W = 600 * AX, g = 3, frags = [];
    var cells = []; try { cells = TR().deployCells(S.rs, ME); } catch (e) { cells = []; }
    var zone = D.rows * cs, vy0 = ME === 'p2' ? zone : 1000 - zone;                       // the zone band in viewBox y
    frags.push('<path class="tr-dep-dim" d="M0 0H' + W + 'V1000H0Z M0 ' + vy0 + 'V' + (vy0 + zone) + 'H' + W + 'V' + vy0 + 'Z" fill-rule="evenodd"/>');
    frags.push('<rect class="tr-dep-zone" x="1" y="' + (vy0 + 1) + '" width="' + (W - 2) + '" height="' + (zone - 2) + '" rx="10"/>');
    var rect = function (c, cls) {
      return '<rect class="' + cls + '" x="' + ((c.x - cs / 2) * AX + g).toFixed(1) + '" y="' + (1000 - c.y - cs / 2 + g) + '" width="' + (cs * AX - 2 * g).toFixed(1) + '" height="' + (cs - 2 * g) + '" rx="7"/>';
    };
    cells.forEach(function (c) { frags.push(rect(c, 'tr-cell ' + (c.free ? 'free' : 'taken'))); });
    var hv = S.dep && S.dep.hover;
    if (hv && hv.cell) frags.push(rect(hv.cell, 'tr-cell hover ' + (hv.why ? 'bad' : 'ok')));
    var html = ART().overlay(frags);
    // the snap preview: a faint copy of the dragged figure standing on its cell
    var dr = S.dep && S.dep.drag;
    if (hv && hv.cell && !hv.why && dr && dr.type) {
      var sz = tokPx(dr.type), p = px(hv.cell.x, hv.cell.y);
      html += '<div class="tr-dep-pre" style="width:' + sz + 'px;height:' + sz + 'px;transform:translate(' + Math.round(p.x - sz / 2) + 'px,' + Math.round(p.y - sz / 2) + 'px)">' + depFigure(dr.type, sz, hv.cell.x) + '</div>';
    }
    S.depL.innerHTML = html;
  }
  /** a figure of your army for the drag ghost / the snap preview (a cannon without its gunner, facing inward like on the field) */
  function depFigure(type, sz, x) {
    var o = { type: type === 'gunner' ? 'foot' : type, side: ME, army: army(ME), size: sz };
    if (type === 'gunner') o.crewman = true;
    if (type === 'cannon') { o.gunner = false; o.dir = (x != null ? x : 300) < 300 ? 1 : -1; }
    try { return ART().token(o); } catch (e) { return ''; }
  }
  /** a hand widget's picture: the buy-tile figure at the widget's real size (its price band is covered by «бесплатно») */
  function handTileHtml(t) {
    var wh = S.handWH || S.tileWH || { w: 72, h: 100 };
    var o = { type: t === 'gunner' ? 'foot' : t, side: ME, army: army(ME), name: T('tr.unit.' + t), label: T('tr.unit.' + t), gold: '', elixir: null, w: wh.w, h: wh.h };
    if (t === 'cannon') { var gA = ((K().ART || {})[culture(ME)] || {}).gunner; if (gA && gA[0]) o.art = 'assets/cut/' + gA[0] + '.webp'; }
    try { return ART().buyTile(o); } catch (e) { return ''; }
  }
  function renderHand() {
    if (!S || !S.handRow) return;
    var hd = handOf(), types = handTypes(hd), key = types.join(',');
    if (S.handRow.dataset.k !== key) {
      S.handRow.dataset.k = key;
      Object.keys(S.handB || {}).forEach(function (t) { var b = S.handB[t]; if (b.parentNode) b.parentNode.removeChild(b); });
      S.handB = {};
      types.forEach(function (t) {
        var band = h('span.tr-hand-free', T('tr.dep.free'));
        var b = h('button.tr-tile.bt.tr-htile', { type: 'button', 'data-unit': t, 'data-testid': 'tr-hand-' + t, 'aria-pressed': 'false' },
          h('span.tr-tile-pic', { 'aria-hidden': 'true' }), h('span.tr-hand-n', { 'data-testid': 'tr-hand-n-' + t }), band);
        b.addEventListener('pointerdown', function (e) { handDown(e, t); });
        b.addEventListener('click', function (e) { e.preventDefault(); if (S && S.dep && S.dep.press && S.dep.press.moved) return; handTap(t); });
        b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        S.handB[t] = b;
        S.handRow.insertBefore(b, S.endB && S.endB.parentNode === S.handRow ? S.endB : null);
      });
      S.handRow.style.setProperty('--n', String(types.length || 1));
    }
    // the widgets are drawn at their real size (measured), like the buy widgets
    var b0 = S.handB[types[0]];
    if (b0 && b0.getBoundingClientRect) {
      var r = b0.getBoundingClientRect(), w = Math.round(r.width), hh = Math.round(r.height);
      if (w > 20 && hh > 20 && (!S.handWH || S.handWH.w !== w || S.handWH.h !== hh)) S.handWH = { w: w, h: hh };
    }
    var bandH = Math.round(clamp(((S.handWH || {}).h || 100) * 0.22, 20, 32));
    types.forEach(function (t) {
      var b = S.handB[t], n = hd[t] | 0, pic = b.querySelector('.tr-tile-pic');
      b.classList.toggle('off', !n);
      b.setAttribute('aria-pressed', String(!!(S.dep && S.dep.sel === t)));
      b.setAttribute('aria-label', T('tr.unit.' + t) + ' ×' + n + ' · ' + T('tr.dep.free'));
      b.title = T('tr.unit.' + t) + ' · ' + T('tr.info.' + t);
      setText(b.querySelector('.tr-hand-n'), '×' + n);
      b.querySelector('.tr-hand-free').style.height = bandH + 'px';
      var tk = S.handWH ? S.handWH.w + 'x' + S.handWH.h : '-';
      if (pic && pic.dataset.k !== tk) { pic.dataset.k = tk; pic.innerHTML = handTileHtml(t); }
    });
    S.endB.classList.toggle('ready', !handLeft(hd));
  }
  /** the strip over the widgets while deploying: «Осталось: N» (or «Все на местах») and the «Как обычно» chip */
  function renderDepBar() {
    if (!S || !S.depBar) return;
    var n = handLeft();
    setText(S.depLeft, n ? T('tr.dep.left', { n: n }) : T('tr.dep.all'));
    S.depLeft.classList.toggle('done', !n);
    setText(S.depAutoB, T('tr.dep.auto'));
  }
  function handTap(t) {
    if (!S || S.phase !== 'deploy') return;
    if (!(handOf()[t] > 0)) { depReject({ src: 'hand', type: t }, 'none'); return; }
    sound('tap');
    S.dep.pick = null;
    S.dep.sel = S.dep.sel === t ? null : t;
    if (S.dep.sel) coach('depcell', 'tr.dep.pickCell');
    renderTokens(); renderHand(); renderDeploy();
  }
  /** a press on a hand widget: a tap selects it (handTap), a drag carries one of its figures onto the board */
  function handDown(e, t) {
    if (!S || S.phase !== 'deploy' || !S.dep) return;
    var D = { src: 'hand', type: t, id: null, x0: e.clientX, y0: e.clientY, pid: e.pointerId, moved: false, lift: e.pointerType === 'mouse' ? 18 : 44 };
    S.dep.press = D;
    var mv = function (ev) {
      if (ev.pointerId !== D.pid || !S || !S.dep) return;
      var dx = ev.clientX - D.x0, dy = ev.clientY - D.y0;
      if (!D.moved && !D.dead && Math.sqrt(dx * dx + dy * dy) > UIK().dragPx * 1.2) {
        D.id = unitOfType(t);
        if (!D.id) { D.dead = true; depReject(D, 'none'); return; }
        D.moved = true; depDragStart(D);
      }
      if (D.moved) depDragMove(ev.clientX, ev.clientY);
    };
    var up = function (ev) {
      if (ev.pointerId !== D.pid) return;
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      if (D.moved && S && S.dep && S.dep.drag === D) { if (ev.type === 'pointercancel') depDragEnd(null, true); else depDragDrop(ev.clientX, ev.clientY); }
      setTimeout(function () { if (S && S.dep && S.dep.press === D) S.dep.press = null; }, 0);
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  function depDragStart(D) {
    S.dep.drag = D; S.dep.sel = null; S.dep.pick = null;
    var sz = tokPx(D.type);
    D.size = sz;
    if (typeof document !== 'undefined' && document.body) {
      D.ghost = h('div.tr-dep-ghost', { 'aria-hidden': 'true' });
      D.ghost.style.width = sz + 'px'; D.ghost.style.height = sz + 'px';
      D.ghost.innerHTML = depFigure(D.type, sz, D.src === 'board' ? (TR().unit(S.rs, D.id) || {}).x : 300);
      document.body.appendChild(D.ghost);
    }
    haptic(8);
    renderTokens(); renderHand();
  }
  /** where a drag would land: { strip } over the command bar, { out } off the field, else the snapped zone cell and the engine's
      why (null = it goes there; 'zone' = outside your three rows; 'taken') */
  function depTarget(cx, cy, D) {
    // the lifted figure (not the finger under it) decides: your bottom row borders the command bar, the finger sits below it
    var cr = S.cmd.getBoundingClientRect(), r = S.stage.getBoundingClientRect(), fx = cx, fy = cy - (D.lift || 0);
    if (fx >= cr.left && fx <= cr.right && fy >= cr.top && fy <= cr.bottom && fy > r.bottom) return { strip: true };
    if (fx < r.left || fx > r.right || fy < r.top || fy > r.bottom) return { out: true };
    return depCellAt(fx - r.left, fy - r.top, D.id);
  }
  /** the zone cell under a stage point and whether unit `id` may go there (TR.check, no mutation) */
  function depCellAt(sx, sy, id) {
    var p = fromStage(sx, sy, S.s, S.sx), c = TR().snapCell(ME, p.x, p.y);
    if (!c) return { why: 'zone', at: p };
    var why = id ? TR().check(S.rs, { kind: 'place', side: ME, id: id, x: c.x, y: c.y }) : 'unknown';
    return { cell: c, why: why || null };
  }
  function depDragMove(cx, cy) {
    var D = S.dep && S.dep.drag; if (!D) return;
    if (D.ghost) D.ghost.style.transform = 'translate(' + Math.round(cx - D.size / 2) + 'px,' + Math.round(cy - (D.lift || 0) - D.size / 2) + 'px)';
    var t = depTarget(cx, cy, D);
    S.cmd.classList.toggle('drop', !!(t.strip && D.src === 'board'));
    var hv = t.cell ? { cell: t.cell, why: t.why } : null, k = hv ? hv.cell.x + ',' + hv.cell.y + ',' + hv.why : '';
    if (k !== D.hk) { D.hk = k; S.dep.hover = hv; renderDeploy(); }
  }
  function depDragDrop(cx, cy) {
    var D = S.dep && S.dep.drag; if (!D) return;
    var t = depTarget(cx, cy, D);
    depDragEnd(null, false);
    if (t.strip) { if (D.src === 'board') depUnplace(D.id); return; }
    if (t.out) { if (D.src === 'board') sound('miss'); return; }        // back where it was / back in the hand
    if (t.why) { depReject(D, t.why); return; }
    depPlaceAt(D.id, t.cell);
  }
  function depDragEnd(t, cancel) {
    if (!S || !S.dep) return;
    var D = S.dep.drag; S.dep.drag = null; S.dep.hover = null;
    if (D && D.ghost && D.ghost.parentNode) D.ghost.parentNode.removeChild(D.ghost);
    if (S.cmd) S.cmd.classList.remove('drop');
    void t; void cancel;
    renderTokens(); renderHand(); renderDeploy();
  }
  /** a refused placement: the widget (or the figure) shakes and the reason shows in the lane */
  function depReject(D, why) {
    sound('miss'); haptic(20);
    toast(why === 'none' ? T('tr.dep.none') : T('tr.reject.' + (why || 'zone')));
    var el = D && D.src === 'hand' ? S.handB && S.handB[D.type] : (D && S.dom[D.id] ? S.dom[D.id].el : null);
    if (el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
    renderDeploy();
  }
  /** place (or move) one of your figures on a cell through the engine; a cannon brings its gunner */
  function depPlaceAt(id, c) {
    if (!S || S.phase !== 'deploy' || !id || !c) return null;
    var r = TR().place(S.rs, ME, id, c.x, c.y);
    if (!r.ok) { depReject({ src: 'board', id: id, type: (TR().unit(S.rs, id) || {}).type }, r.why); return r; }
    sound('tap'); haptic(8);
    (r.events || []).forEach(function (ev) { if (ev.t === 'place' && !S.dom[ev.id]) S.popIds[ev.id] = 1; });
    depChanged();
    return r;
  }
  /** a figure back into the hand (a cannon takes its gunner along; a gunner dropped on the strip brings his cannon too) */
  function depUnplace(id) {
    if (!S || S.phase !== 'deploy' || !id) return null;
    var u = TR().unit(S.rs, id); if (!u) return null;
    if (u.type === 'gunner' && u.cannon) id = u.cannon;
    var r = TR().unplace(S.rs, ME, id);
    if (!r.ok) { depReject({ src: 'board', id: id }, r.why); return r; }
    sound('tap');
    if (S.dep.pick === id) S.dep.pick = null;
    depChanged();
    return r;
  }
  /** «Как обычно»: the standard formation (every figure back on its lineup cell) */
  function depAuto() {
    if (!S || S.phase !== 'deploy') return;
    dropGesture();
    S.rs.units.forEach(function (u) { if (u.side === ME && u.placed !== false && u.type !== 'gunner') TR().unplace(S.rs, ME, u.id); });
    S.rs.units.forEach(function (u) { if (u.side === ME && u.placed !== false) TR().unplace(S.rs, ME, u.id); });
    var evs = TR().autoDeploy(S.rs, ME) || [];
    evs.forEach(function (ev) { if (ev.t === 'place') S.popIds[ev.id] = 1; });
    S.dep.sel = null; S.dep.pick = null;
    sound('buy');
    Object.keys(S.dom).forEach(function (id) { var d = S.dom[id]; if (d.e && d.e.kind === 'unit' && d.e.side === ME) { if (d.el.parentNode) d.el.parentNode.removeChild(d.el); delete S.dom[id]; } });
    depChanged();
  }
  function depChanged() {
    S.ds = TR().clone(S.rs);
    var hd = handOf();
    if (S.dep.sel && !(hd[S.dep.sel] > 0)) S.dep.sel = null;
    renderAll(); renderCmd(); renderDeploy();
    if (!handLeft(hd) && !S.dep.allSaid) { S.dep.allSaid = true; genSay(ME, T('tr.dep.allSet'), 2600, 2, 'depall'); pulse(S.endB); }
  }
  /** a press on the board while deploying: drag an own figure, or a tap (pick a figure / put the armed one on a cell) */
  function depDown(e) {
    if (S.ptr || !S.dep) return;
    var p = local(e), own = hitAt(p, 'own');
    S.ptr = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: now(), own: own, any: hitAt(p, 'any'), mode: 'down', dep: true, lift: e.pointerType === 'mouse' ? 0 : 30 };
    try { S.stage.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ }
    if (e.preventDefault) e.preventDefault();
  }
  function depMove(P, e) {
    if (P.mode === 'down') {
      var dx = P.x - P.x0, dy = P.y - P.y0;
      if (Math.sqrt(dx * dx + dy * dy) <= UIK().dragPx) return;
      if (!P.own || P.own.kind !== 'unit') { P.mode = 'none'; return; }
      var u = TR().unit(S.rs, P.own.id); if (!u) { P.mode = 'none'; return; }
      P.mode = 'drag';
      P.drag = { src: 'board', id: u.id, type: u.type, lift: P.lift };
      depDragStart(P.drag);
    }
    if (P.mode === 'drag') depDragMove(e.clientX, e.clientY);
  }
  function depUp(P, e) {
    if (P.mode === 'drag') { depDragDrop(e.clientX, e.clientY); return; }
    if (P.mode === 'down') depTap(P);
  }
  function depTap(P) {
    var t = now(), any = P.any;
    if (S.lastTap && any && S.lastTap.id === any.id && t - S.lastTap.t <= UIK().dblMs) { S.lastTap = null; openCard(any); return; }
    S.lastTap = { t: t, x: P.x, y: P.y, id: any ? any.id : null };
    if (P.own && P.own.kind === 'unit') {
      sound('tap');
      S.dep.sel = null;
      S.dep.pick = S.dep.pick === P.own.id ? null : P.own.id;
      if (S.dep.pick) coach('depcell', 'tr.dep.pickCell');
      renderTokens(); renderHand(); renderDeploy();
      return;
    }
    var c = depCellAt(P.x, P.y, S.dep.pick || (S.dep.sel ? unitOfType(S.dep.sel) : null));
    if (S.dep.pick || S.dep.sel) {
      var id = S.dep.pick || unitOfType(S.dep.sel);
      if (c.why || !c.cell) { depReject(S.dep.pick ? { src: 'board', id: id } : { src: 'hand', type: S.dep.sel }, c.why || 'zone'); return; }
      S.dep.pick = null;
      depPlaceAt(id, c.cell);
      return;
    }
    if (c.cell && !hints().tr8deptap) { hints().tr8deptap = true; saveP(); showCoach(T('tr.dep.hint'), 'dephint'); }
  }
  /** «В бой!» or the countdown at 0: beginBattle (the engine places what is left), the veil lifts, the enemy appears row by
      row, your General reacts — then your first turn. → a promise (the tests wait for it) */
  function finishDeploy(auto) {
    if (!S || S.phase !== 'deploy') return Promise.resolve();
    dropGesture();
    S.dep.sel = null; S.dep.pick = null;
    var evs = [];
    try { evs = TR().beginBattle(S.rs) || []; } catch (e) { console.warn('treasure beginBattle', e); }
    if (S.rs.phase === 'deploy') return Promise.resolve();
    var tok = S.tok = {};
    S.phase = 'reveal';
    S.ds = TR().clone(S.rs);
    evs.forEach(function (ev) { if (ev.t === 'place' && ev.side === ME) S.popIds[ev.id] = 1; });
    if (S.root) S.root.classList.add('revealing');                    // the formation steps onto the General's line smoothly
    S.handRow.dataset.k = '';
    renderAll(true); renderCmd(); renderDeploy();
    sound('banner');
    banner(T(auto ? 'tr.dep.timeUp' : 'tr.dep.goB'), 'mine', 1200);
    if (S.veil) S.veil.classList.add('lift');
    var quick = reduced() || instant();
    return wait(quick ? 0 : 380).then(function () {
      if (!alive(tok)) return;
      S.veiled = false;
      // the enemy army appears from its edge, row by row (front rows last)
      S.revealIds = {};
      var H = (K().FIELD || {}).h || 1000;
      S.ds.units.forEach(function (u) { if (u.side === FOE) S.revealIds[u.id] = quick ? 0 : Math.round(Math.max(0, (H - u.y - 25) / 50) * 130 + u.x / 600 * 140); });
      S.revealIds[FOE + ':K'] = 0;
      renderTokens();
      return wait(quick ? 0 : 950);
    }).then(function () {
      if (!alive(tok)) return;
      if (S.veil && S.veil.parentNode) S.veil.parentNode.removeChild(S.veil);
      S.veil = null; S.revealIds = null;
      if (S.root) S.root.classList.remove('revealing');
      startPlayerTurn(true);
      voice(ME, 'reveal', 3);
      battleCoach();
    });
  }
  /** a figure of the revealed enemy army appears (fades in, drops onto its cell) */
  function revealPop(d, delay) {
    if (!d || !d.fig || S.fast || reduced()) return;
    try { d.fig.animate([{ opacity: 0, transform: 'translateY(-16px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: delay || 0, easing: 'cubic-bezier(.34,1.3,.64,1)', fill: 'backwards' }); } catch (e) { /* no WAAPI */ }
  }

  /* ---------------------------------------------------------------- the turn: end turn → playback → the enemy → your turn */
  /** End turn (auto = the 15 s turn timer ran out → TR.passTurn, ADDENDUM 19) */
  function endTurn(auto) {
    if (!S || S.phase !== 'plan' || S.rs.side !== ME || S.rs.over) return;
    S.sel.unit = null; S.sel.wing = null; S.fireSel = null; S.preview = null; hidePlate(); S.aimL.innerHTML = '';
    if (S.shopSheet) { try { S.shopSheet.close(); } catch (e) { /* gone */ } }
    clearTimeout(S.idleT);
    var res = auto === true ? { ok: true, events: TR().passTurn(S.rs) || [] } : TR().apply(S.rs, { kind: 'endTurn' });
    if (res.ok && auto === true && res.events.length === 1 && res.events[0].t === 'reject') res = { ok: false, why: res.events[0].why };
    if (!res.ok) { toast(T('tr.reject.' + res.why)); return; }
    var tok = S.tok = {};
    S.phase = 'play'; S.fast = false; S.ghosts = []; renderAll(); renderCmd();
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
    S.phase = 'ai'; S.fast = false; S.ghosts = []; S.spoke = {}; S.gSpoke = {};
    // the battle clock charges the enemy's turn a flat aiChargeMs (its animations never eat the match; see the clocks section)
    S.clk.match -= UIK().aiChargeMs;
    if (S.clkDue || S.clk.match <= 0) { S.clk.match = 0; renderChip(); clockOut(); return; }
    renderAll(); renderCmd();
    banner(T('tr.foeTurn'), 'foe', 800);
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
        if (!tp) { var tu = TR().unit(S.ds, inp.target); if (tu) tp = { x: tu.x, y: tu.y }; }
        if (c && tp && !S.fast && !late) {
          var so = res.events.filter(function (e) { return e.t === 'fire'; })[0];
          S.aimAngle[c.id] = aimAng(c, tp); renderTokens();
          S.aimL.innerHTML = ART().overlay([ART().aim({ from: { x: c.x, y: c.y }, to: tp, p: so ? so.p : 50, locked: true, label: (so ? so.p : 50) + '%' })]);
          return wait(550).then(function () { if (!alive(tok)) return; S.aimL.innerHTML = ''; return playShot(res.events, tok); }).then(function () { if (alive(tok)) { S.ds = TR().clone(S.rs); renderAll(); } return next(); });
        }
        return playShot(res.events, tok).then(function () { if (alive(tok)) { S.ds = TR().clone(S.rs); renderAll(); } return next(); });
      }
      if (inp.kind === 'buy') { playBuy(res.events, FOE); return wait(late ? 40 : 320).then(next); }
      if (inp.kind === 'crew') { S.ds = TR().clone(S.rs); renderAll(); return next(); }
      return next();
    }
    return wait(450).then(next).then(function () {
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
    S.phase = 'plan'; S.fast = false; S.spoke = {}; S.gSpoke = {};
    S.ds = TR().clone(S.rs);
    S.aimAngle = {};
    S.clk.turn = UIK().turnMs;                                         // a fresh 15 s for this turn (ADDENDUM 19)
    S.tickLast = clockNow();
    if (S.clkDue || S.clk.match <= 0) { S.clk.match = 0; renderAll(); renderCmd(); clockOut(); return; }   // time ran out during the last animation
    renderAll(); renderCmd();
    if (!first) banner(T('tr.yourTurn'), 'mine', 800);
    clearTimeout(S.ghostT);
    if (S.ghosts && S.ghosts.length) { var gtok = S.tok; S.ghostT = setTimeout(function () { if (S && S.tok === gtok) { S.ghosts = []; renderPlan(); } }, 1800); }
    var G = TR(), rs = S.rs;
    var eng = rs.units.filter(function (u) { return u.side === ME && G.mobile(u) && !G.fresh(rs, u) && !G.carrying(u) && inContact(rs, u.id); });
    if (S.clk.match <= 60000 || rs.round >= ((K().TURNS || {}).limit || 40) - 1) voiceClock();   // the time is running out: your General hurries you
    if (eng.length) coach('contact', 'tr.coach.contact');
    else if (!first) {
      if (shopRows(rs, ME).some(function (r) { return r.pay; }) && !hints().tr8shop2) { hints().tr8shop2 = true; saveP(); showCoach(T('tr.coach.shop'), 'shop'); }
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
    var anyMove = moves.some(function (e) { return e.t === 'move'; });
    var ms = S.fast || instant() ? 0 : Math.round((anyMove ? UIK().marchMs : 380) * AM());
    moves.forEach(function (e) { var u = G.unit(ds, e.id); if (u) { u.x = e.to.x; u.y = e.to.y; } });
    renderTokens(); renderPlan();
    if (ms > 0 && BC.anim) {
      moves.forEach(function (e) {
        var d = S.dom[e.id]; if (!d) return;
        var pts = (e.path && e.path.length > 1 ? e.path : [e.from, e.to]).map(function (q) { return px(q.x, q.y); });
        pts = densify(pts, Math.max(20, d.size * 0.9));
        // the walk ends on the figure's display spot (its place in the formation), not on the bare engine point
        var dest = { x: d.cx, y: d.cy }, off = pts.map(function (q) { return { x: q.x - dest.x, y: q.y - dest.y }; });
        off.push({ x: 0, y: 0 });
        try { BC.anim.walk(d.fig, off, { ms: ms, face: 1, sq: d.size }); } catch (x) { /* anim */ }
      });
      if (anyMove) sound('dust');
      depthLoop(ms + 80);
    }
    return wait(ms ? ms + 60 : 0);
  }
  /** r2: figures are drawn in y order EVERY frame while they walk (a walker passing behind another goes behind it): each
      token's z-index follows the live foot line of its figure */
  function depthLoop(ms) {
    if (!S || typeof requestAnimationFrame === 'undefined') return;
    var tok = S.tok, t0 = now();
    if (S.depthRaf) cancelAnimationFrame(S.depthRaf);
    var frame = function () {
      if (!alive(tok)) return;
      var sr = S.stage.getBoundingClientRect();
      Object.keys(S.dom).forEach(function (id) {
        var d = S.dom[id]; if (!d || !d.e || d.e.kind === 'sack') return;
        var r = d.fig.getBoundingClientRect(); if (!r.height) return;
        d.el.style.zIndex = String(10 + Math.round(r.bottom - sr.top - d.size / 2));
      });
      S.depthRaf = now() - t0 < ms ? requestAnimationFrame(frame) : 0;
    };
    S.depthRaf = requestAnimationFrame(frame);
  }
  function syncUnitFromRs(id) {
    var G = TR(), ru = G.unit(S.rs, id), ds = S.ds;
    if (!ru) return null;
    var du = G.unit(ds, id), cp = G.clone(ru);
    if (du) { Object.keys(cp).forEach(function (k) { if (k !== 'x' && k !== 'y') du[k] = cp[k]; }); return du; }
    ds.units.push(cp); return cp;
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
        if (e.killed) { removeUnit(e.id, true); voiceKill(e.id); }
        return null;
      }
      case 'damage': {
        var tg = e.target;
        if (/^gate:/.test(tg)) { var is2 = G.island(ds, tg.slice(5)); if (is2 && is2.owner === 'npc' && S.shotSide) is2.guards[S.shotSide] = e.hp; return null; }
        if (/^camp:/.test(tg)) { var cs = tg.slice(5); if (ds.camps[cs]) ds.camps[cs].hp = e.hp; return null; }
        var tu = G.unit(ds, tg); if (!tu) return null;
        tu.hp = e.hp;
        if (e.killed) { removeUnit(tg, true); voiceKill(tg); }
        return null;
      }
      case 'bounty': {
        ds.purse[e.side] = e.purse;
        var bp = bountyAt(e.from);
        if (bp) floatText(bp.x, bp.y - 34 * S.k, '+' + e.gold, 'gold' + (e.side === ME ? '' : ' foe'), 'gold');
        if (e.side === ME && bp) coinFly(bp.x, bp.y - 20, e.gold, 'gold');
        else renderTop();
        sound('gold');
        return wait(160);
      }
      case 'elixir': {
        ds.elixir[e.side] = e.elixir;
        if (S.gen) { renderTop(); pulse(S.gen[e.side].drops); if (e.side === ME) pulse(S.elxEl); }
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
        banner(T(e.side === ME ? 'tr.taken' : 'tr.lost', { island: nm }), e.side === ME ? 'mine' : 'foe', 1300);
        var q = quipFor(e); if (q) say(q, e.side);
        return wait(650);
      }
      case 'surrender': {
        var si = G.island(ds, e.island), gid = null;
        if (si) { ['p1', 'p2'].forEach(function (sd) { if (si.guards[sd] > 0 && S.dom['gate:' + si.id + ':' + sd]) gid = 'gate:' + si.id + ':' + sd; }); }
        var sq = quipFor(e, { gateId: gid }); if (sq) say(sq, 'npc');
        if (si) { var gs = gid ? si.gates[gid.split(':')[2]] : si; fxFrag(ART().flag({ at: { x: gs.x, y: gs.y }, white: true }), 1600); }
        // r3: the notice goes to the message lane under the top bar — never a second text over the field beside the guard's bubble
        if (e.guards > 0 && si) toast(T('tr.guardsGo'));
        return wait(380);
      }
      case 'load': {
        var lu = G.unit(ds, e.id), li = G.island(ds, e.island);
        if (lu) lu.gold = (lu.gold || 0) + e.gold;
        if (li) li.gold = e.left;
        renderGround();
        d = S.dom[e.id];
        if (d) floatText(d.cx, d.cy - d.size * 0.8, '+' + e.gold, 'gold' + (lu && lu.side === ME ? '' : ' foe'), 'gold');
        if (lu && lu.side === ME) coach('gold', 'tr.coach.gold');
        sound('gold');
        return wait(260);
      }
      case 'unload': {
        var uu = G.unit(ds, e.id), sd0 = uu ? uu.side : String(e.id).slice(0, 2), first = (S.banked0[sd0] || 0) === 0 && (ds.banked[sd0] || 0) === 0;
        if (uu) uu.gold = 0;
        ds.purse[sd0] = e.purse; ds.banked[sd0] = (ds.banked[sd0] || 0) + e.gold;
        d = S.dom[e.id];
        if (d) { floatText(d.cx, d.cy - d.size * 0.8, T('tr.unload', { n: e.gold }), 'gold' + (sd0 === ME ? '' : ' foe'), 'gold'); if (sd0 === ME) coinFly(d.cx, d.cy - d.size * 0.4, e.gold, 'gold'); }
        sound('gold');
        var uq = quipFor(e, { first: first }); if (uq) { S.banked0[sd0] = 1; say(uq, sd0); } else voice(sd0, 'gold', 1, e.id);
        renderCmd();
        return wait(340);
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
        d = S.dom[e.id]; if (d) floatText(d.cx, d.cy - d.size * 0.8, T('tr.pickup'), 'gold' + (pu && pu.side === ME ? '' : ' foe'), 'gold');
        var pq = quipFor(e); if (pq) say(pq);
        sound('gold');
        return null;
      }
      case 'wreck': {
        var wc = G.unit(ds, e.cart), at = e.at || (wc ? { x: wc.x, y: wc.y } : null);
        if (wc) removeUnit(e.cart, true);
        (e.crew || (e.crewId ? [e.crewId] : [])).forEach(function (id) { syncUnitFromRs(id); S.popIds[id] = 1; });
        if (at) toast(T('tr.wreck'));                                // the lane, not over the offloaded crew's faces
        renderTokens();
        var wq = quipFor(e); if (wq) say(wq);
        sound('hit');
        return wait(360);
      }
      case 'cannonWreck': {
        var cw = G.unit(ds, e.cannon), cat = e.at || (cw ? { x: cw.x, y: cw.y } : null);
        if (cw) removeUnit(e.cannon, true);
        if (cat && cw) S.wrecks.push({ id: 'wreck:' + e.cannon, x: cat.x, y: cat.y, side: cw.side, angle: S.aimAngle[e.cannon] || restAng(cw) });
        (e.freed || []).forEach(function (id) { syncUnitFromRs(id); });
        renderTokens();
        if (cat) { fxFrag(ART().impact({ at: cat, kind: 'hit' }), 900); toast(T('tr.cannonWreck')); }
        var cq = quipFor(e, { speaker: (e.freed || [])[0] || nearestUnit(cat || { x: 300, y: 500 }, 200, e.side === ME ? FOE : ME) }); if (cq) say(cq);
        sound('hit');
        return wait(380);
      }
      case 'anchored': case 'silenced': {
        var an = G.unit(ds, e.cannon);
        renderTokens();
        d = S.dom[e.cannon];
        if (d) floatText(d.cx, d.cy - d.size * 0.9, T('tr.state.' + e.t), e.side === ME ? 'foe' : 'npc');
        var sp = (e.gunners || []).filter(function (id) { return S.dom[id]; })[0];
        var aq = quipFor(e, { speaker: e.t === 'anchored' ? sp : null }); if (aq) say(aq, e.side);
        void an;
        return wait(240);
      }
      case 'crew': {
        if (e.id) syncUnitFromRs(e.id);
        if (e.cannon) syncUnitFromRs(e.cannon);
        renderTokens();
        return null;
      }
      case 'campHit': {
        if (ds.camps[e.side]) ds.camps[e.side].hp = e.hp;
        d = S.dom[e.side + ':K'];
        if (d) { floatText(d.cx, d.cy - d.size, '−1', 'dmg'); if (BC.anim) { try { BC.anim.hit(d.fig, { sq: d.size }); } catch (x) { /* anim */ } } }
        try { BC.field.shake && BC.field.shake(4, 180); } catch (x) { /* field */ }
        sound('hit');
        if (e.hp <= 0) voiceGenFell(e.side);                           // the Camp broken = the General struck down (ADDENDUM 19)
        else { var hq = quipFor(e); if (hq) say(hq, e.side); }
        renderTop(); if (S.gen && S.gen[e.side]) pulse(S.gen[e.side].hp);
        return wait(380);
      }
      case 'walls': renderGround(true); banner(T('tr.walls'), 'warn', 1400); sound('banner'); var wq2 = quipFor(e); if (wq2) say(wq2, ME); return wait(560);
      case 'drums': banner(T('tr.drums'), 'warn', 1400); sound('banner'); voiceClock(); return wait(560);
      case 'overtime': banner(T('tr.overtime'), 'warn', 1400); sound('banner'); return wait(560);
      case 'generalFall': return playGeneralFall(e, tok);
      case 'routed': {
        // ADDENDUM 19: the routed third of a fallen General's army (ids[]) runs off the field; a single routed id is a unit the
        // casualty already took off
        if (e.ids && e.ids.length) e.ids.forEach(function (id, k) { runOff(id, k); });
        else if (e.id && G.unit(ds, e.id) && !G.unit(S.rs, e.id)) removeUnit(e.id, true);
        return null;
      }
      case 'timeUp': return null;
      case 'turnStart': S.spoke = {}; if (e.gold != null) ds.purse[e.side] = e.gold; if (e.elixir != null) ds.elixir[e.side] = e.elixir; return null;
      case 'buy': return null;
      case 'over': return null;
    }
    // a General struck down (ADDENDUM 19 — the engine's own event name): his last words, the other General's comment
    if (/^(general|gen|king)(Fell|Fall|Down|Dead|Killed)$/i.test(String(e.t))) { var gs0 = e.side || String(e.id || '').slice(0, 2); if (gs0 === 'p1' || gs0 === 'p2') voiceGenFell(gs0); }
    return null;
  }
  /** ADDENDUM 19: a General fell — NOT the end: the banner «Полководец пал! Треть войска бежит, боевой дух упал», his widget
      greys with the morale-down marker, his figure stays greyed on the Camp, the routed third runs off the field, the two
      Generals speak (his parting words, the other's comment) */
  function playGeneralFall(e, tok) {
    var sd = e.side; if (sd !== 'p1' && sd !== 'p2') return null;
    S.fallen[sd] = 1;
    var ds = S.ds;
    if (ds.camps[sd]) { ds.camps[sd].hp = 0; ds.camps[sd].fallen = true; }
    if ((e.by === 'p1' || e.by === 'p2') && ds.stats && ds.stats[e.by]) ds.stats[e.by].general = 1;
    renderTokens(); renderTop();
    if (S.gen && S.gen[sd]) { pulse(S.gen[sd].mor); pulse(S.gen[sd].face); }
    if (S.gen && (e.by === 'p1' || e.by === 'p2')) pulse(S.gen[e.by].pts);
    var d = S.dom[sd + ':K'];
    if (d && BC.anim) { try { BC.anim.hit(d.fig, { sq: d.size }); } catch (x) { /* anim */ } }
    banner(T('tr.genFall.t'), sd === ME ? 'loss' : 'win', 2800, T('tr.genFall.s'));
    sound('banner');
    try { BC.field.shake && BC.field.shake(5, 220); } catch (x) { /* field */ }
    voiceGenFell(sd);
    (e.ids || []).forEach(function (id, k) { runOff(id, k); });
    void tok;
    return wait(1500);
  }
  /** a routed figure turns and runs off toward its own edge, fading (display only; the engine already removed it) */
  function runOff(id, k) {
    var ds = S.ds, u = TR().unit(ds, id), d = S.dom[id];
    ds.units = ds.units.filter(function (x) { return x.id !== id; });
    if (!d || d.dying) return;
    d.dying = true;
    var fin = function () { if (d.el.parentNode) d.el.parentNode.removeChild(d.el); if (S && S.dom[id] === d) delete S.dom[id]; };
    if (S.fast || reduced() || !d.fig.animate) { fin(); return; }
    var away = ((u && u.side) || String(id).slice(0, 2)) === 'p2' ? -1 : 1, dx = (k % 2 ? 1 : -1) * (8 + (k % 3) * 5), dl = (k | 0) * 80;
    d.el.classList.add('routed');
    try {
      d.fig.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + (dx * 0.2) + 'px,' + (-away * 6) + 'px) scaleX(-1)', opacity: 1, offset: 0.18 },
        { transform: 'translate(' + dx + 'px,' + (away * 80) + 'px) scaleX(-1)', opacity: 0 }], { duration: Math.round(950 * AM()), delay: dl, easing: 'ease-in', fill: 'forwards' });
    } catch (x) { fin(); return; }
    setTimeout(fin, 1000 + dl);
  }
  /** where a bounty was earned: the killed unit's last spot (it may be gone already), a gate, a Camp */
  function bountyAt(from) {
    if (!from) return null;
    var d = S.dom[dispId(from, S.shotSide)] || S.dom[from];
    if (d) return { x: d.cx, y: d.cy };
    var G = TR(), m = /^gate:([a-z]+)/.exec(from);
    if (m) { var isl = G.island(S.ds, m[1]); if (isl) return px(isl.x, isl.y); }
    if (S.lastDead && S.lastDead[from]) return S.lastDead[from];
    return null;
  }
  function nearestUnit(pt, R, side) {
    var best = null, bd = R || 9999;
    S.ds.units.forEach(function (u) { if (side && u.side !== side) return; var dd = dist(u, pt); if (dd < bd && S.dom[u.id]) { bd = dd; best = u.id; } });
    return best;
  }
  function removeUnit(id, anim) {
    var ds = S.ds, d = S.dom[id];
    ds.units = ds.units.filter(function (u) { return u.id !== id; });
    if (!d) return;
    S.lastDead = S.lastDead || {}; S.lastDead[id] = { x: d.cx, y: d.cy };
    if (anim && !d.ko && BC.anim && !S.fast) {
      d.dying = true;
      try { BC.anim.ko(d.fig, { sq: d.size, away: 1 }); } catch (e) { /* anim */ }
      setTimeout(function () { if (d.el.parentNode) d.el.parentNode.removeChild(d.el); if (S && S.dom[id] === d) delete S.dom[id]; }, 520);
    } else if (d.ko && !S.fast) {
      d.dying = true;
      setTimeout(function () { if (d.el.parentNode) d.el.parentNode.removeChild(d.el); if (S && S.dom[id] === d) delete S.dom[id]; }, 420);
    } else {
      if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
      delete S.dom[id];
    }
  }
  /** the side colours of the duel dice: you blue, the enemy red, the island guards a neutral stone */
  var DUEL_COL = { me: '#3D7BF0', foe: '#E5483A', npc: '#8A8072' };
  function duelCol(side) { return side === 'npc' ? DUEL_COL.npc : side === ME ? DUEL_COL.me : DUEL_COL.foe; }
  /** the short name of a fighter for the duel caption */
  function duelName(id, side) {
    id = String(id || '');
    if (/^gate:/.test(id)) return T('tr.unit.guard');
    if (/^camp:|:K$/.test(id)) return T('tr.camp');
    var u = TR().unit(S.ds, id) || TR().unit(S.rs, id);
    return u ? T('tr.unit.' + u.type) : '';
  }
  /** the result word from your point of view (a fight between the enemy and the guards reads as theirs) */
  function duelWord(e) {
    var res = e.result || e.winner || 'clash', mine = e.attSide === ME || e.defSide === ME;
    if (res === 'clash') return { t: T('tr.duel.clash'), cls: 'clash' };
    if (mine) { var won = (res === 'att') === (e.attSide === ME); return { t: T(won ? 'tr.duel.win' : 'tr.duel.lose'), cls: won ? 'win' : 'lose' }; }
    return res === 'att' ? { t: T('tr.duel.foeWin'), cls: 'lose' } : { t: T('tr.duel.guardsHold'), cls: 'clash' };
  }
  /** the duel moment (r2): each fighter's own figure beside its d20 (≥ 56 px, coloured by side), the bonus chip and the total
      under it, crossed swords between; the result word lands on the panel's lower edge (no empty band kept for it). The panel is
      placed where it covers neither fighter, their helpers nor either Camp / General. ≤ 2.5 s; a tap skips. → {el, done} */
  function duel(e, fv) {
    var rm = reduced(), box = S.box, bw = box.clientWidth || 320, bh = box.clientHeight || 480;
    var dsz = Math.round(clamp(bw * 0.15, 56, 70)), fsz = Math.round(dsz * 0.92);
    var cols = [{ side: e.attSide, id: e.att, face: e.faces[0], b: fv.mods.att, tot: e.totals.att },
                { side: e.defSide, id: e.def, face: e.faces[1], b: fv.mods.def, tot: e.totals.def }];
    if (e.defSide === ME) cols.reverse();                       // your fighter is always on the left
    // one text layer: a bubble said a moment ago never shows through (or beside) the panel
    if (BC.field && BC.field.hush) { try { BC.field.hush(); } catch (x) { /* field */ } }
    var el = h('div.tr-duel', { 'data-testid': 'tr-duel', role: 'status' });
    var row = h('div.tr-duel-row'), dice = [], sums = [];
    cols.forEach(function (c, i) {
      var tone = c.side === 'npc' ? 'npc' : c.side === ME ? 'me' : 'foe';
      var col = h('div.tr-duel-col.' + tone);
      var nm = h('div.tr-duel-nm', duelName(c.id, c.side));
      var slot = h('div.tr-duel-die');
      var die = null;
      try { die = BC.d20.create({ size: dsz, color: duelCol(c.side), testid: 'tr-duel-die-' + i }); slot.appendChild(die.el); } catch (x) { die = null; }
      // the fighter's own figure (its token art), on the outer side of its die
      var dF = S.dom[dispId(c.id, e.attSide)] || S.dom[c.id], fig = h('div.tr-duel-fig' + (i ? '.r' : ''), { 'data-testid': 'tr-duel-fig-' + i });
      fig.style.width = fsz + 'px'; fig.style.height = fsz + 'px';
      // OWNER-FIX-2 #3/#9: the HP bar shows ONLY during the duel → render a fresh fight-token (o.fight) for the fighter
      var fu = TR().unit(S.ds, c.id) || TR().unit(S.rs, c.id);
      if (fu) { try { fig.innerHTML = ART().token(tokenOpts(fu, { size: fsz, fight: true })); } catch (x) { if (dF && dF.art) fig.innerHTML = dF.art.innerHTML; } }
      else if (dF && dF.art) fig.innerHTML = dF.art.innerHTML;
      var pair = h('div.tr-duel-pair', i ? [slot, fig] : [fig, slot]);
      var sum = h('div.tr-duel-sum', [h('span.tr-duel-b', (c.b >= 0 ? '+' : '−') + Math.abs(c.b)), h('b.tr-duel-t', '= ' + c.tot)]);
      col.appendChild(nm); col.appendChild(pair); col.appendChild(sum);
      if (i === 0) row.appendChild(col);
      else { var vs = h('div.tr-duel-vs', { title: T('tr.vs'), 'aria-label': T('tr.vs') }); vs.innerHTML = icon('swords', 22); row.appendChild(vs); row.appendChild(col); }
      dice.push({ die: die, c: c, col: col }); sums.push(sum);
    });
    var wd = duelWord(e), word = h('div.tr-duel-w.' + wd.cls, wd.t);
    el.appendChild(row); el.appendChild(word);
    el.style.visibility = 'hidden';
    box.appendChild(el);
    placeDuel(el, e);
    el.style.visibility = '';
    var k = Math.max(0.24, 0.42 * AM()), rollMs = rm ? 0 : Math.round(3070 * k), tok = S.tok, done;
    sound('dieThrow');
    var rolls = dice.map(function (d, i) {
      if (!d.die) return Promise.resolve();
      if (rm) { d.die.show(d.c.face); return Promise.resolve(); }
      try { return Promise.resolve(d.die.roll({ face: d.c.face, seed: ((e.id | 0) * 7 + i * 13 + (S.rs.ply | 0)) || 1, k: k })); } catch (x) { d.die.show(d.c.face); return Promise.resolve(); }
    });
    done = Promise.all(rolls).then(function () {
      if (!S || S.tok !== tok) return;
      sums.forEach(function (s) { s.classList.add('on'); });
      sound('dieSettle');
      return wait(260);
    }).then(function () {
      if (!S || S.tok !== tok) return;
      word.classList.add('on');
      el.classList.add('res');
      var cA = dice[0].c.tot, cB = dice[1].c.tot;
      if (cA !== cB) dice[cA > cB ? 1 : 0].col.classList.add('lost');
      sound(wd.cls === 'win' ? 'hit' : wd.cls === 'lose' ? 'miss' : 'tap');
      return wait(rm ? 900 : 760);
    });
    return { el: el, done: done, dice: dice, impactMs: rollMs, resultMs: rollMs + 260 };
  }
  /** r2: the duel panel's spot — the vertical position (in the field box) that covers the least of the fighters, their helpers
      and both Generals on their Camps; ties go to the spot nearest the field's middle. Never over the fight. */
  function placeDuel(el, e) {
    var box = S.box, bh = box.clientHeight || 480, ph = el.offsetHeight || 150, oy = S.stage.offsetTop || 0;
    var ids = [e.att, dispId(e.def, e.attSide), 'p1:K', 'p2:K'].concat(e.joinA || [], e.joinD || []), rects = [];
    ids.forEach(function (id, i) {
      var d = S.dom[id]; if (!d) return;
      rects.push({ t: oy + d.cy - d.size * 1.0, b: oy + d.cy + d.size * 0.42, w: i < 2 ? 4 : i < 4 ? 3 : 1 });
    });
    var best = null, M = 8, mid = bh / 2 - ph / 2;
    for (var y = M; y <= bh - ph - M - 16; y += 6) {
      var cost = 0;
      rects.forEach(function (r) { var ov = Math.min(y + ph, r.b) - Math.max(y, r.t); if (ov > 0) cost += ov * r.w; });
      cost = cost * 100 + Math.abs(y - mid);
      if (!best || cost < best.c) best = { y: y, c: cost };
    }
    el.style.top = Math.round(best ? best.y : M) + 'px';
  }
  /** one fight: the centred duel moment (two d20 coloured by side, both bonuses, the totals, the result word; ≤ 2.5 s, a tap
      skips), BC.anim on the figures (the lunge at the dice landing, the hit / K.O. at the result), the helpers pulse; the casualty
      events that follow apply the losses */
  /** the General widgets' kill counts tick up as each fight lands (the display state; the final clone settles the exact tally) */
  function bumpKills(e) {
    var st = S.ds.stats; if (!st) return;
    var defSide = e.attSide === 'p1' ? 'p2' : 'p1', kD = (e.killedDef || []).length, kA = (e.killedAtt || []).length;
    if (kD && st[e.attSide]) { st[e.attSide].kills = (st[e.attSide].kills || 0) + kD; }
    if (kA && st[defSide]) { st[defSide].kills = (st[defSide].kills || 0) + kA; }
    if (!kD && !kA) return;
    renderTop();
    if (kD && S.gen) pulse(S.gen[e.attSide].kills);
    if (kA && S.gen) pulse(S.gen[defSide].kills);
  }
  /** a BIG melee (helpers joined, or two or more fell): the winner's General crows, or the loser's sighs */
  function voiceFight(e) {
    var men = (e.joinA || []).length + (e.joinD || []).length, kos = (e.killedDef || []).length + (e.killedAtt || []).length;
    if (men < 2 && kos < 2) return;
    var res = e.result || e.winner, ds0 = e.defSide || other(e.attSide);
    var win = res === 'att' ? e.attSide : res === 'def' ? ds0 : null; if (!win) return;
    var lose = win === e.attSide ? ds0 : e.attSide;
    if ((win === ME || lose === 'npc' || ds0 === 'npc') && win !== 'npc') voice(win, 'bigWon', 1, e.id);
    else if (lose === 'p1' || lose === 'p2') voice(lose, 'bigLost', 1, e.id);
  }
  function playFight(e, evs, idx, tok) {
    S.fought = true;
    var q = quipFor(e);
    var defId = dispId(e.def, e.attSide);
    if (!BC.d20 || !BC.d20.create || S.fast || instant() || typeof document === 'undefined') { bumpKills(e); if (q) say(q); voiceFight(e); return null; }
    var fv = fightView(e), dl = null;
    var dA = S.dom[e.att], dD = S.dom[defId];
    var joins = (e.joinA || []).concat(e.joinD || []);
    joins.forEach(function (id) { var dj = S.dom[id]; if (dj) dj.el.classList.add('tr-join'); });
    if (dA) dA.el.classList.add('tr-fighting'); if (dD) dD.el.classList.add('tr-fighting');
    try { dl = duel(e, fv); } catch (x) { console.warn('treasure duel', x); dl = null; }
    var tImp = dl ? dl.impactMs : 600, tResMs = dl ? dl.resultMs : 800;
    if (BC.anim && dA) {
      var vx = dD ? dD.cx - dA.cx : 0, vy = dD ? dD.cy - dA.cy : -1, L = Math.sqrt(vx * vx + vy * vy) || 1;
      try { BC.anim.attack(dA.fig, dD ? dD.fig : null, 'melee', { contactAt: tImp, vec: { x: vx / L, y: vy / L }, sq: dA.size }); } catch (x) { /* anim */ }
    }
    var tRes = setTimeout(function () {
      if (!S || S.fast) return;
      var A2 = BC.anim; if (!A2) return;
      (e.killedDef || []).concat(e.killedAtt || []).forEach(function (id) { var dk = S.dom[dispId(id, e.attSide)] || S.dom[id]; if (dk) { dk.ko = true; try { A2.ko(dk.fig, { sq: dk.size, away: 1 }); } catch (x) { /* anim */ } } });
      var hurt = (e.result || e.winner) === 'att' ? dD : dA;
      if (hurt && !hurt.ko) { try { A2.hit(hurt.fig, { sq: hurt.size }); } catch (x) { /* anim */ } }
    }, tResMs);
    return skippable(dl ? dl.done : wait(1200)).then(function () {
      clearTimeout(tRes);
      if (dl) {
        dl.dice.forEach(function (d) { try { if (d.die) d.die.snap(); } catch (x) { /* done */ } });
        var gone = dl.el; gone.classList.add('out');
        setTimeout(function () { if (gone.parentNode) gone.parentNode.removeChild(gone); }, 160);
      }
      joins.forEach(function (id) { var dj = S && S.dom[id]; if (dj) dj.el.classList.remove('tr-join'); });
      if (dA) dA.el.classList.remove('tr-fighting'); if (dD) dD.el.classList.remove('tr-fighting');
      if (!alive(tok)) return;
      bumpKills(e);
      if (q) say(q);
      voiceFight(e);
      return wait(90);
    });
  }
  /* ---------------------------------------------------------------- banners, coach marks, the idle hint */
  /* the one message lane, just under the top bar: a banner wins it; a hint or a toast waits for the banner; one at a time, each
     on a solid plate. Speech bubbles wait while a banner is up (no stacked text). */
  function laneBusy() { return !!(S && S.laneNow); }
  /* r2: ONE queue for every announcement — the turn banner, a toast, a coach hint: one shows at a time (~1.2 s each; a coach
     hint a little longer to be read), the next follows; a repeat of a queued text is dropped and the queue never grows past 3 */
  function laneQ() { return (S.laneQ = S.laneQ || []); }
  function lanePush(rec) {
    if (!S) return;
    var Q = laneQ();
    if ((S.laneNow && S.laneNow.text === rec.text) || Q.some(function (r) { return r.text === rec.text; })) return;
    if (rec.kind === 'banner') { for (var i = Q.length - 1; i >= 0; i--) if (Q[i].kind === 'toast') Q.splice(i, 1); Q.unshift(rec); }
    else Q.push(rec);
    while (Q.length > 3) Q.splice(Q[0].kind === 'banner' ? 1 : 0, 1);
    laneNext();
  }
  function laneNext() {
    if (!S || S.laneNow) return;
    var rec = laneQ().shift(); if (!rec) return;
    if (rec.kind === 'hint' && S.phase !== 'plan') return laneNext();
    S.laneNow = rec;
    // HUD r4: the lane now floats over the field — one text layer: live speech bubbles on the field step aside while it shows
    try { if (BC.field && BC.field.hush) BC.field.hush(); } catch (e) { /* field */ }
    var el = rec.kind === 'banner' ? S.banner : S.coach;
    if (rec.kind === 'banner') {
      if (rec.sub) { el.innerHTML = ''; el.appendChild(h('b', rec.text)); el.appendChild(h('small', rec.sub)); }   // a two-line banner
      else el.textContent = rec.text;
      el.className = 'tr-banner on ' + (rec.cls || '') + (rec.sub ? ' two' : '');
    }
    else { el.textContent = rec.text; el.className = 'tr-coach on' + (rec.kind === 'toast' ? ' toast' : '') + (rec.cls && rec.cls !== 'toast' ? ' ' + rec.cls : ''); }
    clearTimeout(S.laneT);
    S.laneT = setTimeout(laneEnd, S.fast ? 300 : rec.ms);
  }
  function laneEnd() {
    if (!S || !S.laneNow) return;
    var rec = S.laneNow; S.laneNow = null;
    if (rec.kind === 'banner') S.banner.className = 'tr-banner'; else S.coach.classList.remove('on');
    S.laneT = setTimeout(laneNext, 160);
  }
  function banner(text, cls, ms, sub) { lanePush({ kind: 'banner', text: text, cls: cls || '', ms: ms || 1200, sub: sub || null }); }
  function coach(key, textKey) {
    if (!S) return;
    var hs = hints(), hk = 'tr8' + key;
    if (hs[hk]) return;
    hs[hk] = true; saveP();
    showCoach(T(textKey), key);
  }
  /** the hint `key` is done (its action happened): it leaves the lane — and your General stops saying it — at once */
  function hintDone(key) {
    if (!S) return;
    S.laneQ = laneQ().filter(function (r) { return r.key !== key; });
    if (S.laneNow && S.laneNow.key === key) { clearTimeout(S.laneT); laneEnd(); }
    if (key) genHush(key);
  }
  /** the first touch of your turn clears the stage: the turn banner, the coach line, the enemy's faint trails */
  function quiet() {
    if (!S) return;
    S.laneQ = laneQ().filter(function (r) { return r.kind === 'toast'; });
    if (S.laneNow && S.laneNow.kind !== 'toast') { clearTimeout(S.laneT); laneEnd(); }
    if (S.ghosts && S.ghosts.length) { S.ghosts = []; renderPlan(); }
  }
  /** a coaching hint is spoken by YOUR General from his widget (UI-FIXES #3); a toast (a refusal, a notice) stays in the lane */
  function showCoach(text, key, cls, ms) {
    if (!S) return;
    var toastK = cls === 'toast';
    if (!toastK && S.gen && S.gen[ME]) { genSay(ME, text, ms || 3400, 2, key || 'hint'); return; }
    lanePush({ kind: toastK ? 'toast' : 'hint', text: text, key: key || null, cls: cls || '', ms: ms || (toastK ? 1200 : 2600) });
  }
  /** an order just used up its type's moves for this turn: the first times, your General says that the rest wait */
  function usedUp(ids) {
    if (!S || !ids || !ids.length) return;
    var B = (K().BUDGET || {}).move || {}, acts = S.rs.acts || {}, hs = hints(), done = {};
    ids.forEach(function (id) {
      var u = TR().unit(S.rs, id); if (!u || done[u.type] || B[u.type] == null) return;
      done[u.type] = 1;
      if ((acts[u.type] || 0) < B[u.type]) return;
      var waiting = S.rs.units.some(function (o) { return o.side === ME && o.type === u.type && spentWhy(S.rs, o) === 'budget'; });
      var hk = 'tr8used' + u.type;
      if (!waiting || (hs[hk] | 0) >= 2 || (S.usedSaid = S.usedSaid || {})[u.type]) return;
      S.usedSaid[u.type] = 1; hs[hk] = (hs[hk] | 0) + 1; saveP();
      genSay(ME, T('tr.gc.used.' + u.type), 2800, 2, 'used');
    });
  }
  /** a short notice (a rejected move, a carrier's load) in the same lane, queued behind what is showing (~1.2 s) */
  function toast(t) {
    if (!S || !S.coach) { try { A().toast(t); } catch (e) { /* none */ } return; }
    showCoach(t, null, 'toast', 1200);
  }
  function idleArm() {
    if (!S) return;
    clearTimeout(S.idleT);
    if (S.phase !== 'plan') return;
    var U = UIK();
    function fire() {
      if (!S || S.phase !== 'plan') return;
      if (now() - S.lastInput >= U.idleHintMs - 50 && !S.ptr && !document.querySelector('.layer:not(.out)')) showCoach(T('tr.idle'));
      S.idleT = setTimeout(fire, U.idleEveryMs);
    }
    S.idleT = setTimeout(fire, U.idleHintMs);
  }

  /* ---------------------------------------------------------------- the character card (double-tap) */
  /** a V8 fact chip: label + value (+ optional HP pips) */
  var STEP_IC = '<svg class="tr-ic" width="13" height="13" viewBox="0 0 20 20" aria-hidden="true"><ellipse cx="6.4" cy="12.6" rx="2.6" ry="3.8" fill="currentColor"/><ellipse cx="13.6" cy="6.4" rx="2.6" ry="3.8" fill="currentColor"/><circle cx="6.4" cy="18" r="1.4" fill="currentColor"/><circle cx="13.6" cy="11.8" r="1.4" fill="currentColor"/></svg>';
  function ccFact(label, val, pips) {
    var c = h('div.tr-cc-f');
    c.appendChild(h('small', label));
    if (pips) {
      var pw = h('span.tr-cc-pips', { 'aria-label': pips[0] + '/' + pips[1] });
      var pp = pipsOf(pips[0], pips[1]);
      for (var i = 0; i < pp[1]; i++) pw.appendChild(h('i' + (i < pp[0] ? '' : '.off')));
      c.appendChild(pw);
    } else c.appendChild(val && val.nodeType ? h('b', val) : h('b', String(val)));
    return c;
  }
  /** the character card: the shared card (name, figure, bio, history) without the chess-era rows (role chip, «moves like» and
      its grid, the class stats, the strengths line) and with the V8 facts: lives as pips, gold it can carry, its move per turn,
      the bounty it pays, a cannon's crew state */
  function openCard(ent) {
    if (!S || !ent || !BC.hud || !BC.hud.openCharCard) return null;
    var id = ent.main || ent.id, p = pieceFor(id); if (!p) return null;
    var st = S.V.state || shimState(), sh = null;
    try { sh = BC.hud.openCharCard(BC.hud.infoForPiece(p, st), null); } catch (e) { console.warn('treasure card', e); return null; }
    if (!sh || !sh.body) return sh;
    // OWNER-FIX-2 #10: the card SLIDES IN FROM THE TOP and closes on a SINGLE TAP anywhere on the screen
    try {
      var layer = (sh.body.closest && sh.body.closest('.layer')) || document.querySelector('.cc-layer:not(.out)');
      if (layer) {
        layer.classList.add('tr-cc-top');
        var tapClose = function () { try { if (layer._close) layer._close(); else sh.close(); } catch (x) { /* gone */ } };
        setTimeout(function () {   // defer so the double-tap that opened the card does not immediately close it
          if (!layer || layer.classList.contains('out')) return;
          layer.addEventListener('pointerdown', tapClose, { capture: true, once: true });
        }, 80);
      }
    } catch (e) { /* animation is a nicety */ }
    var root = sh.body.querySelector('.cc') || sh.body;
    ['.role-chip', '.cc-stats', '.cc-moves', '.lp-ach', '.lp-sw', '.cc-hearts'].forEach(function (q) { root.querySelectorAll(q).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); }); });
    var G = TR(), facts = [], C = K().CARRY || {}, M = K().MOVE || {}, B = K().BOUNTY || {};
    // r2: the move is a number with a step icon (no «шаг.» abbreviation)
    var steps = function (t) { var sp = h('span.tr-cc-step', String(Math.max(1, Math.round((M[t] || 0) / 10)))); sp.insertAdjacentHTML('afterbegin', STEP_IC); return sp; };
    var gold = function (n) { return T('tr.cc.goldN', { n: n }); };
    if (ent.kind === 'unit') {
      var u = G.unit(S.ds, id);
      if (u) {
        facts.push(ccFact(T('tr.cc.hp'), null, [Math.max(0, u.hp), hpMax(u.type)]));
        var ck = u.type === 'horse' ? 'rider' : u.type;
        if (C[ck] != null) facts.push(ccFact(T('tr.cc.carry'), u.gold > 0 ? u.gold + ' / ' + C[ck] : gold(C[ck])));
        if (u.type === 'cannon') facts.push(ccFact(T('tr.cc.move'), G.cannonState(S.ds, u) === 'ready' ? steps('cannon') : '—'));
        else if (u.type !== 'gunner') facts.push(ccFact(T('tr.cc.move'), steps(u.type)));
        if (B[u.type] != null) facts.push(ccFact(T('tr.cc.bounty'), gold(B[u.type])));
        if (u.type === 'cannon') {
          var cs = G.cannonState(S.ds, u);
          facts.push(ccFact(T('tr.cc.crew'), T('tr.cc.crew.' + cs)));
          if (G.canFire(S.rs, id) === 'reload') facts.push(ccFact(T('tr.cc.gun'), T('tr.reload')));
        }
        if (u.type === 'gunner') facts.push(ccFact(T('tr.cc.crew'), T('tr.cc.gunner')));
      }
    } else if (ent.kind === 'general') {
      var cp = S.ds.camps[ent.side];
      facts.push(ccFact(T('tr.camp'), null, [cp.hp, (K().HP || {}).camp || 3]));
    } else if (ent.kind === 'gate') {
      var isl = G.island(S.ds, ent.island);
      if (isl) {
        facts.push(ccFact(T('tr.cc.guards'), isl.guards[ent.facing] || 0));
        facts.push(ccFact(T('tr.cc.inside'), gold(isl.gold)));
        facts.push(ccFact(T('tr.cc.bounty'), gold(B.guard || 1)));
      }
    }
    // r2: the unit-type label (Footman / Rider / Cart / Cannon / Gunner, the General, a Guard) above the facts
    var tk = ent.kind === 'unit' ? (G.unit(S.ds, id) || {}).type : ent.kind === 'general' ? 'general' : ent.kind === 'gate' ? 'guard' : null;
    var typeL = tk ? h('div.tr-cc-type', { 'data-testid': 'tr-cc-type' }, tk === 'general' ? T('tr.camp') : T('tr.unit.' + tk)) : null;
    if (facts.length || typeL) {
      var box = h('div.tr-cc-extra', { 'data-testid': 'tr-cc-extra' }, [typeL].concat(facts));
      var fig = root.querySelector('.cc-fig');
      if (fig && fig.parentNode) fig.parentNode.insertBefore(box, fig.nextSibling); else root.insertBefore(box, root.firstChild);
    }
    return sh;
  }
  /* ---------------------------------------------------------------- quit, the end */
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
    var rk = o.reason === 'wipe' && o.winner && !won ? 'wipeLost' : (o.reason || 'surrender');
    var txt = T('tr.reason.' + rk), sc = o.score || {};
    // ADDENDUM 19: a match decided by points says the score under the reason
    var sub = (o.reason === 'time' || o.reason === 'limit' || o.reason === 'draw') && sc.p1 && sc.p2 ? T('tr.ptsVs', { a: sc[ME].total, b: sc[FOE].total }) : null;
    banner(txt, won ? 'win' : (o.winner ? 'loss' : 'draw'), 2600, sub);
    sound(won ? 'banner' : 'tap');
    if (BC.anim && o.winner) {
      var figs = [];
      Object.keys(S.dom).forEach(function (id) { var d = S.dom[id]; if (d.e && d.e.side === o.winner) figs.push(d.fig); });
      try { BC.anim.cheer(figs, {}); } catch (e) { /* anim */ }
    }
    try {
      if (BC.lines && BC.lines.say && BC.field && BC.field.quip) {
        var ar = rs.cfg.armies, t = BC.lines.say(ar[ME], won ? 'victory' : 'defeat', rs.cfg.seed + ':end', lang());
        if (t) { S.gq = (S.gq || []).filter(function (r) { return r.pri >= 3; }); genSay(ME, t, 2400, 3); }
      }
    } catch (e) { /* field */ }
    setTimeout(function () {
      if (!S || S.tok !== tok) return;
      if (BC.match && BC.match.finishTreasure) BC.match.finishTreasure(rs, S.meta);
      else A().go('hub', {}, { replace: true });
    }, fast ? 200 : (o.reason === 'surrender' ? 900 : 2400));
  }

  /* ---------------------------------------------------------------- «Как играть в Сокровища» (first match + ☰): five short lines */
  var HOWTO = [['deploy', 'tr.howto.0'], ['wing', 'tr.howto.1'], ['gold', 'tr.howto.2'], ['shop', 'tr.howto.3'], ['cannon', 'tr.howto.4'], ['dice', 'tr.howto.5']];
  function howtoPic(kind, side, ar) {
    var a = ART();
    if (kind === 'deploy') return a.figure({ type: 'foot', side: side, army: ar, size: 44 });
    if (kind === 'wing') return a.figure({ type: 'horse', side: side, army: ar, size: 44 });
    if (kind === 'gold') return icon('gold', 30);
    if (kind === 'shop') return icon('elixir', 30);
    if (kind === 'cannon') return a.figure({ type: 'cannon', side: side, army: ar, size: 44 });
    return '<span class="tr-howto-die">20</span>';
  }
  function howtoNode() {
    var D = K(), ar = (S && S.rs && S.rs.cfg.armies.p1) || 'tokugawa';
    var list = h('ol.tr-howto-l');
    HOWTO.forEach(function (x) {
      var pic = h('span.tr-howto-pic', { 'aria-hidden': 'true' }); pic.innerHTML = howtoPic(x[0], 'p1', ar);
      list.appendChild(h('li', pic, h('span.tr-howto-t', T(x[1], { hp: (D.HP || {}).camp || 3, n: (D.TURNS || {}).limit || 17, s: (D.DEPLOY || {}).seconds || 30 }))));
    });
    return h('div.tr-howto', { 'data-testid': 'tr-howto' }, list, h('p.tr-howto-win', T('tr.howto.win', { hp: (D.HP || {}).camp || 3, n: (D.TURNS || {}).limit || 17 })));
  }
  function howto(first) {
    if (typeof document === 'undefined' || !ui() || !ui().sheet) return null;
    var sh = ui().sheet({ cls: 'rt-sheet.tr-sheet.tr-howto-sheet', testid: 'tr-howto-sheet', onClose: function () { if (first && S) { firstWords(); setTimeout(function () { if (S && S.phase === 'plan') coach('wing', 'tr.coach.wing'); }, 400); } } });
    sh.body.appendChild(h('h2.sheet-title', T('tr.howto.title')));
    sh.body.appendChild(howtoNode());
    sh.body.appendChild(h('div.rt-sheet-row', ui().btn('orange', T(first ? 'tr.howto.ok' : 'btn.resume'), function () { sh.close(); }, { 'data-testid': 'tr-howto-ok' })));
    return sh;
  }

  return { treasureui: { screen: screen, howto: howto, buySheet: function (t) { return buySheet(t); }, _: { fit: fit, toStage: toStage, fromStage: fromStage, aimMap: aimMap,
    snapTarget: snapTarget, homeOut: homeOut, freeSpots: freeSpots, vbox: vbox, HOME: HOME, scales: scales, liveP: liveP, nearestWing: nearestWing, wingIds: wingIds, typeCounts: typeCounts, inContact: inContact, tokenOpts: tokenOpts, hpMax: hpMax,
    fightView: fightView, quipFor: quipFor, shopRows: shopRows, resultState: resultState, densify: densify, clsOfSlot: clsOfSlot, slotType: slotType, dispId: dispId, icon: icon,
    TYPES: TYPES, SHOP: SHOP, WINGS: WINGS, UIK: UIK, readyNow: readyNow, spentWhy: spentWhy, spentText: spentText, dropsSvg: dropsSvg, howtoNode: howtoNode, HOWTO: HOWTO,
    S: function () { return S; }, renderAll: function (f) { if (S) { renderAll(f); renderCmd(); } }, act: function (inp) { return act(inp); }, endTurn: function () { endTurn(); }, skip: function () { skip(); },
    openCard: function (id) { var d = S && S.dom[id]; return d ? openCard(d.e) : null; },
    // ADDENDUM 18 / 19: the deployment handlers, the clocks, the points
    fmtClock: fmtClock, onCell: onCell, handTypes: handTypes,
    setClock: function (fn) { clockFn = typeof fn === 'function' ? fn : null; }, tick: function () { tick(); }, advance: function (ms) { advance(ms); },
    paused: function () { return paused(); }, ptsOf: function (sd) { return S ? ptsOf(sd) : null; },
    hand: function () { return S ? handOf() : null; }, handTap: function (t) { handTap(t); }, cellTap: function (x, y) { if (!S) return; var p = px(x, y); depTap({ x: p.x, y: p.y, own: null, any: null }); },
    unitTap: function (id) { var d = S && S.dom[id]; if (d) depTap({ x: d.cx, y: d.cy, own: d.e, any: d.e }); },
    place: function (id, x, y) { return S ? depPlaceAt(id, TR().snapCell(ME, x, y)) : null; }, unplace: function (id) { return depUnplace(id); },
    auto: function () { depAuto(); }, go: function () { return finishDeploy(false); }, turnOut: function () { turnOut(); }, clockOut: function () { clockOut(); },
    play: function (evs) { if (!S) return Promise.resolve(); var tok = S.tok = {}; return playEvents(evs, tok, {}); } } } };
});
