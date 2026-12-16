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
  // COMMANDER IV renames: the shield type is the Rook, the skirmisher a light rider (bal.rook / bal.lightMounted)
  var T_IV = { 'tr.unit.shield': 'tr.unit.rook', 'tr.type.shield': 'tr.type.rook', 'tr.info.shield': 'tr.info.rook',
    'tr.unit.skirmisher': 'tr.unit.light', 'tr.type.skirmisher': 'tr.type.light', 'tr.info.skirmisher': 'tr.info.light' };
  function T(k, v) {
    var B = S && S.rs && S.rs.cfg && S.rs.cfg.bal;
    if (B && T_IV[k] && ((B.rook && /shield/.test(k)) || (B.lightMounted && /skirmisher/.test(k)))) k = T_IV[k];
    try { return BC.ui.T(k, v); } catch (e) { return k; }
  }
  function TR() { return BC.treasure; }
  function AI() { return (BC.ai && BC.ai.treasure) || BC.aitreasure || null; }
  function ART() { return BC.art8; }
  function LIFE() { return BC.trlife || (typeof global !== 'undefined' && global.BC && global.BC.trlife) || null; }   // ADDENDUM 27 C (js/ui-treasure-life.js)
  function h() { return BC.ui.h.apply(null, arguments); }
  function K() { return (BC.data && BC.data.TREASURE_V8) || {}; }
  function AIBX() { return BC.aibattle || null; }                    // the AI BATTLE brain/config layer (js/aibattle.js)
  function AIBD() { return (BC.data && BC.data.AIB) || {}; }         // the AI BATTLE knobs
  var UI0 = { tokenPx: { foot: 40, archer: 41, grenadier: 44, horse: 46, cart: 78, cannon: 56, gunner: 38, general: 48, gate: 56, sack: 34, wreck: 70, debris: 34 }, hitPx: 48, dragPx: 8, dblMs: 320,
    holdMs: 220, pull: [20, 110], aimRange: [100, 666], aimDeg: 70, snap: 50, marchMs: 1100, aiMaxMs: 2600, idleHintMs: 6000, idleEveryMs: 9000,
    fightMs: 2300, buyHoldMs: 450, bubblesPerSideTurn: 1,
    // real time: at most one speech bubble per side (a General, his soldiers) every sayGapMs; the aim long-press (longer than a
    // drag start, so a command drag never turns into an aim); the power meter: one sweep yellow → green → red in meterMs, then
    // it starts again; the zone edges (share of the sweep) and the release quality q at the sweep's start / green centre / end
    sayGapMs: 8000, aimHoldMs: 380, aimLift: 34, chargePx: 30, chargeDx: 46,
    meterMs: 1050, meterGreen: [0.52, 0.74], meterQ: [0.2, 1, 0.1],
    // OWNER-FIX-2 ADDENDUM 19: the 5:00 battle clock, ~15 s per human turn, a flat charge per enemy turn (see the clock section);
    // ADDENDUM 18: the deployment countdown comes from TREASURE_V8.DEPLOY.seconds (30)
    clockMs: 240000, turnMs: 15000, aiChargeMs: 0, lateMs: 30000, tickMs: 200, autoHoldMs: 650,   // owner V10: a 4:00 battle (was 5:00)
    // owner (after ADDENDUM 20): the 5:00 is REAL time, animations included — so every animation plays twice as fast
    animMul: 0.5 };
  /** the UI knobs: UI0, with TREASURE_V8.UI timing values on top (token sizes stay the full-figure ones of BC.art8.SIZE) */
  /** the animation speed factor (0.5 = twice as fast: the 5:00 battle clock counts real time) */
  function AM() { var m = UI0.animMul; return m > 0 && m <= 1 ? m : 1; }
  function UIK() {
    var u = K().UI || {}, o = {};
    Object.keys(UI0).forEach(function (k) { o[k] = k !== 'tokenPx' && k !== 'marchMs' && k !== 'aiMaxMs' && k !== 'idleHintMs' && k !== 'idleEveryMs' && k !== 'dblMs' && k !== 'holdMs' && u[k] != null ? u[k] : UI0[k]; });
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
  // ADDENDUM 30 §2: V9 real-time adds three roles — the tank «Щитоносец», the long-range anti-blob «Мортира» and the fast
  // flanker «Застрельщик». Up to 8 live cards (the tray scrolls at this width); they start PAUSED in rs.spawnAuto (opt-in).
  var SHOP9 = ['cannon', 'mortar', 'archer', 'skirmisher', 'horse', 'grenadier', 'shield', 'foot'];
  var NEW9 = { shield: 1, mortar: 1, skirmisher: 1 };
  function shopTypes() { return S && S.v9 ? SHOP9 : SHOP; }
  /** V92 owner «командование флангами уходит»: COMMANDER IV's bottom cards are the army's роды войск — a tap selects every
   *  figure of that type on the field; a BLINKING card (gold rim: paid in gold, purple rim: elixir) also calls a reinforcement wave */
  function typeCards4() { return !!(S && S.rs && S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.typeCards); }
  var HPK = { foot: 'foot', horse: 'rider', cart: 'cart', gunner: 'gunner', cannon: 'cannon', grenadier: 'grenadier', archer: 'archer', general: 'camp' };
  var MARCH = { move: 1, zoc: 1, order: 1 };
  function other(s) { return s === 'p1' ? 'p2' : 'p1'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function now() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
  function lang() { try { return BC.ui.lang(); } catch (e) { return 'en'; } }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }

  // ================================================================== pure helpers (exported in _)
  /** fit(W, H) → the size table: {desk, low, top, cmd, side, boxW, boxH, s (px per step), stageW, stageH, k (token scale)} */
  function fit(W, H, o) {
    var desk = W >= 900 && H >= 560, low = !desk && H <= 700;
    // HUD r4: the top bar carries the two General widgets (face + kills + Camp + elixir); the command bar = the wallet strip +
    // one row of tall widgets (4 buy + End turn)
    // JUDGE §2.6: + the flank strip (36 px; 32 on a low phone) and its gap right above the cards — the cards keep their height
    // V9 (ADDENDUM 29 §7): the flank strip is gone — the field grows into its 36 / 42 px
    var noFl = !!(o && o.v9);
    var top = desk ? 60 : (low ? 50 : 58), cmd = desk ? 0 : (low ? 116 + (noFl ? 0 : 36) : 148 + (noFl ? 0 : 42)), side = desk ? 320 : 0;
    if (o && o.tc4 && !desk) cmd += low ? 22 : 30;                     // V92 COMMANDER: the type cards sit in two rows (the lane rail is gone)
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
    var C = K().CANNON || {}, rm = S && S.rs && S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.rangeMul;
    if (d > (rm && rm.cannon ? Math.round(C.range * rm.cannon) : C.range)) return 0;   // owner COMMANDER: the shortened reach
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
  /** ADDENDUM 21: the march lanes — TREASURE_V8.LANES {L, C, R} (x of each lane) and the two column cuts (x < 200 left flank,
      x > 400 right flank, else the centre); the engine's laneOf(x) when it has one */
  function lanes() {
    var L = K().LANES || {}, x = { L: L.L != null ? L.L : 100, C: L.C != null ? L.C : 300, R: L.R != null ? L.R : 500 };
    return { x: x, cut: [Math.round((x.L + x.C) / 2), Math.round((x.C + x.R) / 2)] };
  }
  function laneOf(x) {
    try { if (BC.treasure && BC.treasure.laneOf) { var w = BC.treasure.laneOf(x); if (w === 'L' || w === 'C' || w === 'R') return w; } } catch (e) { /* old engine */ }
    var c = lanes().cut; return x < c[0] ? 'L' : x > c[1] ? 'R' : 'C';
  }
  /** a unit's lane: its engine wing when it is one of L / C / R, else from where it stands */
  function wingOf(u) { return u && (u.wing === 'L' || u.wing === 'C' || u.wing === 'R') ? u.wing : laneOf(u ? u.x : 300); }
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
    var t = u.type === 'gunner' || u.type === 'grenadier' ? 'foot' : u.light ? 'horse' : u.type;   // COMMANDER IV: a light rider draws as a rider
    var hmx = (u.hero || u.eleph || u.rook) && TR()._ && TR()._.hpMaxU && S && S.rs ? TR()._.hpMaxU(S.rs, u) : hpMax(u.type);
    var mh = heroMulti();
    var o = { type: t, side: u.side, army: u.army, slot: u.slot, size: Math.round((c.size || UI0.tokenPx[u.type] || 44) * (u.hero && !mh ? 1.25 : 1)), hp: u.hp, hpMax: c.hpMax || hmx, gold: u.gold || 0 };
    if (u.light) o.light = true;
    if (u.hero) o.hero = true;
    if (u.hero && mh) { o.heroMulti = true; if (u.named) o.heroName = shortName(rosterName(u.army || armyOf(u.side), u.named)); }   // owner: a hero looks like everyone — crown + his name
    if (u.art && (t === 'foot' || t === 'horse')) o.art = 'assets/cut/' + u.art + '.webp';
    if (u.type === 'gunner') o.crewman = true;                         // UI-FIXES #2: the gunner carries his linstock
    if (u.type === 'grenadier') o.gren = true;                         // owner V10: the grenadier holds a lit grenade (so he is not just a samurai)
    if (t === 'cart') { o.crew = (u.passengers || []).slice(0, 4); o.men = o.crew.length || 4; }
    // OWNER-FIX-2 ADDENDUM 12/13: a cannon faces INWARD — toward the centre/castle. Left flank (x<300) points right, right flank
    // points left, so the two guns face each other. Elevation still follows the aim angle.
    if (t === 'cannon') { o.gunner = false; o.dir = (u.x < ((K().FIELD || {}).w || 600) / 2) ? 1 : -1; if (c.reload) o.reload = true; if (c.angle) o.angle = Math.round(c.angle); }
    if (c.sel) o.sel = true;
    if (c.free) o.free = true;
    if (c.fresh) o.fresh = true;
    if (c.dim) o.dim = true;
    if (c.fight) { o.fight = true; }                                // the token's own segment bar in a duel; ADDENDUM 27 C: the field draws an always-on thin bar (renderHp)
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
  /** shopRows(rs, side) → [{unit, price, priceElixir, why, whyElixir, pay}] — OWNER-FIX-2 ADDENDUM 24: troops are bought ONLY
      with elixir in battle (gold is never spent: it is the treasure that scores and goes home). pay = 'elixir' when the elixir
      is enough, else null; why = the elixir reason (the gold price stays in the row for old callers, never offered) */
  function shopRows(rs, side) {
    return TR().shop(rs, side).map(function (r) {
      var o = Object.assign({}, r); o.pay = !r.whyElixir ? 'elixir' : null; o.why = r.whyElixir || null;
      o.n = r.n > 1 ? r.n | 0 : 1;                     // design21 V2 squad card: the engine's row says how many one card places
      o.cap = capWhy(rs, side, r.unit, r);             // design21 V2 per-type caps: «макс» on the card (whatever the elixir)
      return o;
    });
  }
  /** capWhy(rs, side, t, row?) → 'typeCap' | 'cap' | 'cannonCap' | null: is card t at its limit? The engine's refusal reason
      when it gives one (a per-type 'cap' is told apart from the army limit); else counted against TREASURE_V8.CAPS (type{} /
      cannons / units), so the card greys out even while the elixir is short (the engine checks the price first) */
  var CAP_WHY = { cap: 1, typeCap: 1, cannonCap: 1 };
  function capWhy(rs, side, t, row) {
    var C = K().CAPS || {}, CT = C.type || {}, G = TR();
    var mine = (rs.units || []).filter(function (u) { return u.side === side && u.hp > 0 && u.placed !== false && !u.wrecked; });
    var lim = CT[t] != null ? CT[t] : (t === 'cannon' ? C.cannons : null);
    var full = lim != null && mine.filter(function (u) { return u.type === t; }).length >= lim;
    var w = row && (CAP_WHY[row.whyElixir] ? row.whyElixir : CAP_WHY[row.why] ? row.why : null);
    if (w) return w === 'cap' && full ? 'typeCap' : w;
    if (full) return t === 'cannon' && CT[t] == null ? 'cannonCap' : 'typeCap';
    if (C.units != null && t !== 'cannon' && G && typeof G.mobile === 'function' && mine.filter(function (u) { return G.mobile(u); }).length >= C.units) return 'cap';
    return null;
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
        var ty = slotType(rs, sd, slot), ros = ((BC.data && BC.data.ROSTER) || {})[ar[sd]] || {};
        var u0 = null; (rs.units || []).forEach(function (u) { if (u.side === sd && u.slot === slot) u0 = u; });
        var MH = rs.cfg && rs.cfg.bal && rs.cfg.bal.heroes && rs.cfg.bal.heroes.multi;
        if (MH) {
          // owner «в лучшем бойце — реальный боец и его настоящее имя»: the figure exactly as it stood on the field (its cutout)
          // and the roster name it carried (named units), else its troop type — never a slot's stranger
          var f0 = u0 || x, nm = (u0 && u0.named) || x.named || null, fty = f0.type || ty, src = null;
          try { src = ART() && ART().figSrc ? ART().figSrc({ type: fty, army: ar[sd], art: f0.art, slot: slot, id: u0 ? u0.id : sd + ':' + slot, light: f0.light, rook: f0.rook }) : null; } catch (e) { src = null; }
          var rn = nm && ros[nm];
          var pm = { id: sd + '-' + slot, side: sd, army: ar[sd], cls: nm ? clsOfSlot(nm) : clsOfSlot(slot), rid: nm ? ar[sd] + '.' + nm : ar[sd] + '.tr-' + slot, hp: x.routed ? 0 : 1, maxHp: 1, kos: x.kills, blocks: 0, type: fty };
          if (src) { pm.skin = src; if (rn) pm.name = rn.name; }
          board.push(pm);
          return;
        }
        // a roster character only when the slot's troop IS that chess piece (the archers' R slots are not the Rooks, the guns' B
        // slots not the Bishops): otherwise the hero shows as his own figure and troop name
        var FIT = { horse: /^(N|Q)/, foot: /^P/, archer: /^B/, shield: /^R/ };
        var own = ros[slot] && ty !== 'grenadier' && (!FIT[ty] || FIT[ty].test(slot)) && (ty !== 'cannon' && ty !== 'gunner');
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
    if (kind === 'flag') return '<svg class="tr-ic tr-ic-flag" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 18V2.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M6 3h9.4l-2.4 3.4 2.4 3.4H6z" fill="currentColor"/></svg>';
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
    if (!S || S.phase === 'live' || S.phase === 'over' || S.phase === 'deploy') return;
    if (S.fast) return;
    S.fast = true;
    S.waits.forEach(function (w) { clearTimeout(w.t); w.res(); }); S.waits = [];
    (S.skips || []).forEach(function (f) { try { f(); } catch (e) { /* done */ } }); S.skips = [];
    try { if (BC.field && BC.field.clear) BC.field.clear(); } catch (e) { /* field */ }
    (S.fdice || []).forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); }); S.fdice = [];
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
    try { if (ART().setRook) ART().setRook(!!(rs.cfg && rs.cfg.bal && rs.cfg.bal.rook)); } catch (e) { /* art */ }
    try { if (ART().setCmdArt) ART().setCmdArt(!!(rs.cfg && rs.cfg.bal)); } catch (e) { /* art */ }   // COMMANDER: new India cutouts
    try { if (ART().setFortScale) ART().setFortScale((rs.cfg && rs.cfg.bal && rs.cfg.bal.fortScale) || 1); } catch (e) { /* art */ }   // COMMANDER: smaller forts   // COMMANDER IV: shields draw as Rooks
    S = { el: el, rs: rs, ds: TR().clone(rs), meta: p.meta || {}, tok: {}, dom: {}, phase: 'live', fast: false, waits: [], skips: [],
      sel: { wing: null, type: 'all', unit: null }, ptr: null, lastTap: null, fireSel: null, ghosts: [], spoke: {}, fought: false,
      groundKey: '', laneT: 0, laneQ: [], laneNow: null, idleT: 0, lastInput: now(), banked0: { p1: rs.banked.p1, p2: rs.banked.p2 }, done: false, aimAngle: {}, wrecks: [], debris: [], popIds: {},
      clk: { match: UIK().clockMs }, dep: null, fallen: {}, hidden: false,
      flEmu: {}, flChg: {}, flHorn: {}, flW: {}, flSaid: {}, flMode: null, fan: null, assist: false,
      // V9 (ADDENDUM 29): fixed for the whole match; the screen's own memory of what an older engine cannot keep yet
      v9: v9On(rs), auto9: {}, spawn9: {}, star9: {}, genSaid9: {}, whoosh9Log: [], spPop9: 0 };
    // the voice mic's place in the top bar, beside ☰ (kept across buildTop rebuilds)
    S.micSlot = h('span.tr-mic-slot', { 'data-testid': 'tr-mic-slot' });
    var root = h('div.tr8.match' + (S.v9 ? '.v9' : ''), { 'data-testid': 'treasure' });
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
    S.winL = h('div.tr-wins', { 'aria-hidden': 'true', 'data-testid': 'tr-wins' });   // the capturers' faces in the fort windows
    S.flL = h('div.tr-flL', { 'data-testid': 'tr-flL' });   // JUDGE §2.6: the flank banners, the enemy's command marks, capture rings
    // ADDENDUM 27 B: the Ставка + towers stand in S.tokL (renderStructs: depth-sorted with the figures)
    // V9: the areas (forest / village / rice field) and the lane lines lie on the ground; the spawn markers and the hold flags
    // stand under the figures
    var lay = [S.ground];
    if (S.v9) {
      S.areaL = h('div.tr-areas9', { 'aria-hidden': 'true', 'data-testid': 'tr-areas9' });
      S.laneEl = h('div.tr-lanes9', { 'data-testid': 'tr-lanes' }); S.areaSvg = h('div.tr-areas9-svg'); S.areaB = {};
      S.areaL.appendChild(S.laneEl); S.areaL.appendChild(S.areaSvg);
      S.spawnL = h('div.tr-spawn9', { 'aria-hidden': 'true', 'data-testid': 'tr-spawn9' });
      S.flagL = h('div.tr-flags9', { 'aria-hidden': 'true', 'data-testid': 'tr-flags9' });
      S.workL = h('div.tr-works9', { 'aria-hidden': 'true', 'data-testid': 'tr-works9' });   // V14: the palisades
      S.canL = h('div.tr-canopy9', { 'aria-hidden': 'true', 'data-testid': 'tr-canopy9' });   // the forest tops over own figures inside
      lay.push(S.areaL);
    }
    lay = lay.concat([S.winL, S.depL, S.planL, S.flL]);
    if (S.v9) lay.push(S.workL, S.spawnL, S.flagL);
    lay = lay.concat([S.tokL]);
    if (S.v9) lay.push(S.canL);
    lay.concat([S.aimL, S.fx, S.over, S.plate]).forEach(function (x) { S.stage.appendChild(x); });
    S.box.appendChild(S.stage);
    S.coach = h('div.tr-coach', { 'data-testid': 'tr-coach', 'aria-live': 'polite' });
    root.appendChild(S.coach);           // r2: the message lane lives in the top bar row — never over the enemy Camp / General
    S.banner = h('div.tr-banner', { 'data-testid': 'tr-banner' });
    root.appendChild(S.banner);
    root.appendChild(S.box);
    // COMMANDER IV: the hero's skill card — the FIRST card of the battle deck (never over the field); a tap casts his battle
    // skill, a count shows the recharge
    renderHero();   // (built lazily there: the deck row may be rebuilt after mount)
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
    if (rs.phase === 'deploy') startDeploy(); else startLive();
    if (S.meta.aib) aibMount();                                       // AI BATTLE: the command-freeze layer (lanes + Commands + STOP)
    // owner «автодеплой, ручной — опцией»: COMMANDER places the whole army itself and starts the battle (settings.cmdDeploy
    // 'manual' keeps the hand-by-hand placement; startAiBattle passes meta.autoDep)
    if (S.meta.aib && S.meta.autoDep && rs.phase === 'deploy') {
      var me9 = S;
      setTimeout(function () { if (S === me9 && S.phase === 'deploy') { depAuto(); finishDeploy(true); } }, 150);
    }
    // ADDENDUM 25b: voice commands (js/voice.js) — the mic button on the field; a spoken order goes through act() like a drag
    if (BC.voice && BC.voice.attach) try { BC.voice.attach({ rs: function () { return S && S.rs; }, side: ME, apply: act, toast: toast, lang: lang, root: S.root, box: S.box, stage: S.stage, micHost: S.micSlot, onFlank: onFlank,
      // ADDENDUM 28: a deploy order (dep) also runs in the deployment («лучника на левый») and places through depPlaceAt
      paused: function (dep) { return !S || (S.phase !== 'live' && !(dep && S.phase === 'deploy')) || S.hidden || !!S.rs.over || !!document.querySelector('.layer:not(.out)'); },
      place: function (id, x, y) { return S ? depPlaceAt(id, TR().snapCell(ME, x, y, S.rs)) : null; },
      // ADDENDUM 29 V9: «высади конницу справа» — in the deployment the group drop of a card drag (the whoosh, the spawn mark);
      // in the battle it moves that type's spawn point
      dropGroup: function (t, x, y) { if (!S) return null; if (S.phase === 'deploy') return dropGroup9(t, { x: x, y: y });
        var r = act({ kind: 'dropGroup', type: t, x: x, y: y }); if (r && r.ok !== false) { S.spawn9[t] = { x: x, y: y }; try { renderSpawnMarks9(); } catch (e) { /* marks */ } } return r; } }); } catch (e) { /* voice */ }
    var hs = hints();
    if (S.meta && S.meta.aib) { firstWords(); }                       // AI BATTLE has its own coach (aibMount) — never the BASH BATTLE how-to
    else if (!hs.treasureHowto2) { hs.treasureHowto2 = true; hs.treasureHowto = true; saveP(); howto(true); }
    else firstWords();
  };
  screen.unmount = function () {
    if (!S) return;
    try { if (BC.voice && BC.voice.detach) BC.voice.detach(); } catch (e) { /* voice */ }
    window.removeEventListener('resize', S.onResize);
    if (S.rowRO) { S.rowRO.disconnect(); S.rowRO = null; }
    clearInterval(S.tickT);
    if (S.raf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(S.raf);
    S.raf = 0;
    (S.fdice || []).forEach(function (x) { if (x.parentNode) x.parentNode.removeChild(x); });
    if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', S.onVis);
    if (S.dep && S.dep.drag && S.dep.drag.ghost && S.dep.drag.ghost.parentNode) S.dep.drag.ghost.parentNode.removeChild(S.dep.drag.ghost);
    clearTimeout(S.idleT); clearTimeout(S.laneT); clearTimeout(S.ghostT); if (S.depthRaf && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(S.depthRaf);
    S.waits.forEach(function (w) { clearTimeout(w.t); }); S.waits = [];
    if (S.ptr && S.ptr.holdT) clearTimeout(S.ptr.holdT);
    if (S.shopSheet) { try { S.shopSheet.close(); } catch (e) { /* gone */ } }
    closeFan(); if (S.flPtr) clearTimeout(S.flPtr.holdT);
    try { if (BC.field && BC.field.detach) BC.field.detach(); } catch (e) { /* field */ }
    try { if (BC.anim) BC.anim.clear(); } catch (e) { /* anim */ }
    clearTimeout(S.tap9T); clearTimeout(S.merge9T);                    // V9: the deferred deselect, the merge mode
    try { ART().setAspect(1); } catch (e) { /* old art */ }            // the field's stretch belongs to this screen only
    document.documentElement.classList.remove('tr8-on');
    S = null;
  };
  screen.onLang = function () { if (!S) return; buildTop(); buildCmd(); renderCmd(); };
  screen.onKey = function (e) {
    if (!S) return false;
    if (e.key === 'Enter' && S.phase === 'deploy') { finishDeploy(); return true; }
    if (e.key === 'Escape' && S.fan) { closeFan(); return true; }
    if (e.key === 'Escape' && S.buySel) { S.buySel = null; markTiles(); renderZone(); return true; }
    if (e.key === 'Escape' && (S.sel.wing || S.sel.unit || S.sel.ids)) { S.sel.wing = null; S.sel.unit = null; S.sel.ids = null; S.fireSel = null; hideOrderPill(); renderAll(); renderCmd(); return true; }
    // BASH BATTLE is a single manual mode: no wing keyboard shortcuts (wings are not exposed)
    return false;
  };

  /* ---------------------------------------------------------------- layout */
  function layout() {
    if (!S) return;
    var W = window.innerWidth, H = window.innerHeight, z = fit(W, H, { v9: S.v9, tc4: typeCards4() }), st = S.root.style;
    S.root.classList.toggle('desk', z.desk);
    S.root.classList.toggle('low', z.low);
    st.setProperty('--tr-top', z.top + 'px'); st.setProperty('--tr-cmd', z.cmd + 'px'); st.setProperty('--tr-side', z.side + 'px');
    if (z.desk) { var tot = Math.round(z.stageW + z.side + 40), pad = Math.max(0, Math.round((W - tot) / 2)); st.paddingLeft = pad + 'px'; st.paddingRight = pad + 'px'; }
    else { st.paddingLeft = ''; st.paddingRight = ''; }
    var bw = S.box.clientWidth || z.boxW, bh = S.box.clientHeight || z.boxH;
    // AI BATTLE: reserve a slim band at the bottom of the field for the lane rail, so the map is trimmed just above the buttons
    // instead of sitting underneath them (keep AIB_RAIL_H in sync with --aib-rail in css/aibattle.css)
    // the lane rail (bottom) + the spell tray band floating just above it — keep these in sync with --aib-rail / --aib-tray in css/aibattle.css
    // V14: no lane rail during the pre-battle deployment → no empty band above the cards (the field takes that room back)
    var aibInset = (S.meta && S.meta.aib && S.phase !== 'deploy' && !typeCards4()) ? (z.low ? 50 : 56) : 0;   // V92: no lane rail with the type cards   // owner V12: the field reserves only the lane rail (the spell-tray band is gone)
    var bhUse = bh - aibInset;
    var sc = scales(bw, bhUse);
    S.s = sc.s; S.sx = sc.sx; S.k = sc.k; S.ax = sc.ax;
    S.sw = sc.stageW; S.sh = sc.stageH;
    try { ART().setAspect(S.ax); } catch (e) { /* old art */ }
    var ss = S.stage.style;
    ss.width = S.sw + 'px'; ss.height = S.sh + 'px'; ss.left = Math.round((bw - S.sw) / 2) + 'px'; ss.top = Math.round((S.meta && S.meta.aib && S.phase === 'deploy' ? (bhUse - S.sh) : (bhUse - S.sh) / 2)) + 'px';   // V14: deploying, the field sits on the cards (no empty band between)
    var sq = Math.round(46 * S.k);
    S.V.sq = sq; S.V.N = Math.max(1, Math.round(S.sw / sq)); S.V.H = S.sh;
    S.fx.style.setProperty('--sq', sq + 'px');
    S.groundKey = '';
    closeFan();
    renderAll(true); renderFlankField();
    if (S.phase === 'deploy') renderDeploy();                         // V14: a resize while deploying — the dim + zone grid follow the new field width
    if (S.v9) v9Layout();
    if (measureTiles()) renderCmd();                                   // the buy widgets are redrawn at their new real size
  }
  function px(x, y) { return toStage(x, y, S.s, S.sx); }
  function tokPx(type) {
    var U = UI0.tokenPx, M = S.rs && S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.mass;   // COMMANDER II: figures ~10% smaller
    return Math.round((U[type] || 44) * S.k * (M && M.scale > 0 ? M.scale : 1));
  }

  /* ---------------------------------------------------------------- the view adapter for BC.field */
  function view() {
    var V = {
      el: S.stage, fxLayer: S.fx, overlay: S.over, laneLayer: function () { return null; }, sq: 44, N: 9, H: 600, state: null, units: S.dom,
      busyRects: function () { var b = structBoxes(); if (S && S.act9Box) b.push(S.act9Box); return b; },   // V9: never over the action list               // merge pass: a figure's bubble never covers a tower / the Ставка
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
      // owner V10: the portrait lives in its own slot so a quip can briefly swap the General's head for the character who speaks
      var pic = h('span.tr-gen-pic');
      try { pic.innerHTML = ART().portrait({ army: army(sd), side: sd, size: 40 }); } catch (e) { /* old art */ }
      face.appendChild(pic);
      var face0 = pic.innerHTML;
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
      S.gen[sd] = { el: el, face: face, pic: pic, face0: face0, kills: kills, hp: hp, drops: drops, say: say, sayT0: sayT0, pts: pts, mor: mor };
    });
    var menuB = ui().menuButton ? ui().menuButton(function () { return { kind: 'treasure', onQuit: quit, onHowto: function () { howto(false); } }; }) : null;
    if (menuB) menuB.classList.add('tr-menu');
    S.top = h('div.tr-top', menuB, S.micSlot, S.gen[ME].el, S.roundEl, S.gen[FOE].el);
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
      g.el.classList.toggle('on', false);   // ADDENDUM 22: real time, no «whose turn»
      g.el.title = T(sd === ME ? 'tr.gen.me' : 'tr.gen.foe');
      g.kills.innerHTML = icon('swords', 13) + '<b>' + n + '</b>';
      g.kills.title = T('tr.kills', { n: n });
      // ADDENDUM 19: the points (banked gold + 2 per kill + 10 for the enemy General) and the morale marker
      var sc = ptsOf(sd);
      if (g.pts.dataset.v !== String(sc.total)) { g.pts.dataset.v = String(sc.total); g.pts.innerHTML = icon('star', 10) + '<b>' + sc.total + '</b>'; }
      g.pts.title = T('tr.pts', { n: sc.total }) + ' · ' + T('tr.ptsTip');
      var fell = !!(S.fallen[sd] || (cm[sd] && cm[sd].fallen));
      // the fallen General: the medallion greys under a dark mourning band (CSS); the red «morale down» badge while morale is
      // broken, then «Знамя поднято» — a green flag badge (camp.rallied, design21 §3 MORALE.ms)
      var rallied = fell && !!((cm[sd] && cm[sd].rallied) || (rs.camps && rs.camps[sd] && rs.camps[sd].rallied));
      g.el.classList.toggle('fallen', fell);
      g.el.classList.toggle('rallied', rallied);
      if (g.mor.dataset.k !== (rallied ? 'flag' : 'down')) { g.mor.dataset.k = rallied ? 'flag' : 'down'; g.mor.innerHTML = icon(rallied ? 'flag' : 'down', 10); }
      g.mor.title = rallied ? T('tr.rally') : fell ? T('tr.moraleDown') : '';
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
    if (S.goldEl && !S.v9) {
      S.goldEl.innerHTML = icon('gold', 16) + '<small>' + T('tr.treasure') + '</small><b>' + S.ds.purse[ME] + '</b>';   // ADDENDUM 24: the treasure (scores), not money
      setText(S.elxCap, '/' + cap);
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
  /** owner «герои — все»: COMMANDER IV names every officer (bal.heroes.multi) — no hero card, a crown + a name on the figure */
  function heroMulti() { var B = S && S.rs && S.rs.cfg && S.rs.cfg.bal; return !!(B && B.heroes && B.heroes.multi); }
  function armyOf(sd) { return ((S && S.rs && S.rs.cfg.armies) || {})[sd] || 'tokugawa'; }
  function rosterName(army, key) {
    var r = (((BC.data && BC.data.ROSTER) || {})[army] || {})[key], n = r && r.name;
    return n ? (n[lang()] || n.en || '') : '';
  }
  /** the label over a hero: the whole name when short, else its longest word (ties: the last — the given name) */
  function shortName(n) {
    n = String(n || ''); if (n.length <= 11) return n;
    var best = ''; n.split(/\s+/).forEach(function (w) { if (w.length >= best.length) best = w; });
    return best || n;
  }
  function heroName(sd) { return T('tr.hero.' + ((S.rs.cfg.armies || {})[sd] || 'tokugawa')); }
  function renderHero() {
    if (!S || !S.rs || !S.rs.heroes || !S.shopRow) return;
    if (heroMulti()) { if (S.heroBtn && S.heroBtn.parentNode) S.heroBtn.parentNode.removeChild(S.heroBtn); return; }
    if (!S.heroBtn) {
      S.heroBtn = h('button.tr-hero', { type: 'button', 'data-testid': 'tr-hero', 'aria-label': T('tr.hero.btn') });
      S.heroBtn.addEventListener('click', function (ev) { ev.stopPropagation(); heroTap(); });
    }
    if (S.heroBtn.parentNode !== S.shopRow) {
      S.shopRow.insertBefore(S.heroBtn, S.shopRow.firstChild);
      // the scroll-snapped deck re-snaps to its old first card after the insert: bring the hero card into view
      var row9 = S.shopRow; row9.scrollLeft = 0; setTimeout(function () { try { row9.scrollLeft = 0; } catch (e) { /* gone */ } }, 60);
    }
    var st = S.rs.heroes[ME], t = S.rs.t || 0, alive = S.rs.units.some(function (u) { return u.side === ME && u.hero && u.hp > 0; });
    var cd = st.deadT != null ? Math.max(0, st.deadT + ((S.rs.cfg.bal.heroes || {}).reviveMs || 30000) - t) : Math.max(0, st.cdT - t);
    var n = cd > 0 ? Math.ceil(cd / 1000) : 0, key = (alive ? 'a' : 'd') + n;
    if (S.heroKey === key) return;
    S.heroKey = key;
    var army = (S.rs.cfg.armies || {})[ME], src = '';
    try { src = ART() && ART().unitArt ? ART().unitArt({ type: 'horse', army: army, slot: 'H-CL' }) : ''; } catch (e) { src = ''; }
    S.heroBtn.className = 'tr-hero' + (n || !alive ? ' cd' : ' ready') + (!alive ? ' dead' : '');
    S.heroBtn.innerHTML = '';
    if (src) S.heroBtn.appendChild(h('img', { src: src, alt: '' }));
    S.heroBtn.title = heroName(ME) + ' · ' + T('tr.heroSk.' + (army || 'tokugawa'));
    S.heroBtn.appendChild(h('b.tr-hero-n', T('tr.hero.cap')));
    if (n) S.heroBtn.appendChild(h('i.tr-hero-cd', String(n)));
  }
  function heroTap() {
    if (!S || !S.rs || !S.rs.heroes) return;
    if (S.heroBtn && /\bcd\b/.test(S.heroBtn.className)) { toast(T('tr.heroWait')); return; }
    if (act({ kind: 'hero', side: ME })) { banner(heroName(ME), 'x2', 1600, T('tr.heroSk.' + ((S.rs.cfg.armies || {})[ME] || 'tokugawa'))); sound('banner'); renderHero(); }
  }
  function renderChip() {
    renderHero();
    if (!S || !S.roundEl) return;
    var rs = S.rs, el = S.roundEl, U = UIK(), mode = S.phase === 'deploy' ? 'dep' : 'clk';
    if (el.dataset.mode !== mode) {
      el.dataset.mode = mode; el.innerHTML = '';
      if (mode === 'dep') {
        // ADDENDUM 21: no deployment countdown — the chip counts the figures still to place
        S.chipNum = h('b.tr-dep-cnt', { 'data-testid': 'tr-dep-left' });
        S.chipWho = h('span.tr-turn-w.dep', T('tr.dep.titleS'));
        el.appendChild(h('span.tr-turn-n', S.chipNum)); el.appendChild(S.chipWho);
      } else {
        S.chipNum = h('b.tr-clock', { 'data-testid': 'tr-clock', role: 'timer' });
        S.chipWho = null;
        el.appendChild(h('span.tr-turn-n', S.chipNum));
      }
    }
    if (mode === 'dep') {
      var nLeft = handLeft();
      setText(S.chipNum, String(nLeft));
      el.classList.remove('late');
      el.classList.toggle('done', !nLeft);
      el.title = T('tr.dep.title') + ' · ' + (nLeft ? T('tr.dep.left', { n: nLeft }) : T('tr.dep.all'));
    } else {
      // ADDENDUM 22: real time — the 5:00 clock alone (no «whose turn» line)
      var ms = Math.max(0, S.clk.match);
      setText(S.chipNum, fmtClock(ms));
      // ADDENDUM 27 B: an overtime shows its minute with a small «ОТ1» / «ОТ2» line under the clock
      el.classList.toggle('ot', !!rs.ot);
      if (rs.ot) {
        if (!S.chipOt || !S.chipOt.parentNode) { S.chipOt = h('span.tr-turn-w.tr-ot-tag', { 'data-testid': 'tr-ot' }); el.appendChild(S.chipOt); }
        setText(S.chipOt, T('tr.ot.chip', { n: rs.ot.n }) + ' · ×' + rs.ot.mul);
      } else if (S.chipOt && S.chipOt.parentNode) { S.chipOt.parentNode.removeChild(S.chipOt); S.chipOt = null; }
      el.classList.toggle('late', ms <= U.lateMs);
      el.setAttribute('aria-label', T('tr.clock', { t: fmtClock(ms) }));
      el.title = T('tr.clock', { t: fmtClock(ms) });
    }
    renderTurnBar();
  }
  /** the thin timer on the End widget: the deployment's 30 s, then each of your turns' 15 s (red in the last 5 s) */
  function renderTurnBar() {
    if (!S || !S.endBar) return;
    var U = UIK(), rs = S.rs, p = null, late = false;
    void U; void rs;                                                   // ADDENDUM 22: real time — no turn timer any more
    S.endBar.classList.toggle('on', p != null);
    S.endBar.classList.toggle('late', late);
    if (p != null) S.endBarI.style.transform = 'scaleX(' + clamp(p, 0, 1).toFixed(3) + ')';
  }

  /* ---------------------------------------------------------------- the clock and the live battle's time (ADDENDUM 21 / 22)
     The deployment has no time limit (ADDENDUM 21). The battle is REAL TIME (ADDENDUM 22): the requestAnimationFrame loop (and
     a slow interval as a backstop) calls tick() → advance(real dt): the 5:00 battle clock runs down (at 0 → timeUp → the normal
     end of match, points decide) and liveStep(dt) ticks the engine. Everything pauses while the ☰ menu, the how-to (or another
     non-game sheet) is open or the app is hidden. No turns, no turn timer.
     Time comes from clockNow() (injectable for the tests: _.setClock); _.tick(ms) advances the clock by hand. */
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
    if (S.phase === 'deploy') return;                                  // ADDENDUM 21: no deployment time limit
    if (S.phase !== 'live') return;
    if (S.aib && S.aib.frozen) return;                                 // AI BATTLE: the COMMAND FREEZE halts time — the engine and the clock stop; resume is bit-exact
    // owner «слишком быстро»: COMMANDER runs the whole battle slower — scale the tick so movement, fights, charge AND the clock all ease off together (a readable, deliberate clash)
    // owner «3 минуты — жёсткий стоп»: the 3:00 clock counts REAL time (rdt); only the engine runs at paceMul
    var rdt = dt;
    if (S.aib) { var pm = S.rs.cfg.bal && S.rs.cfg.bal.paceMul != null ? S.rs.cfg.bal.paceMul : AIBD().paceMul; if (pm > 0 && pm < 1) dt = dt * pm; }
    if (rs.over) { endMatch(); return; }                               // over from outside the tick (a surrender, a time-up input)
    // ADDENDUM 27 B: an overtime runs on the ENGINE's clock (rs.ot.endT); the engine starts the next one / ends the match itself
    if (rs.ot) {
      liveStep(dt);
      if (!S || S.done) return;
      if (S.rs.ot) S.clk.match = Math.max(0, S.rs.ot.endT - S.rs.t);
      if (S.chipNum) { var os = Math.ceil(S.clk.match / 1000); if (S.chipSec !== os) { S.chipSec = os; renderChip(); } }
      return;
    }
    // ADDENDUM 22: the battle is REAL TIME — the 5:00 runs, the engine ticks, the events play as they come
    S.clk.match -= rdt;
    if (S.clk.match <= 60000) voiceClock();
    if (S.clk.match <= 0) { S.clk.match = 0; renderChip(); clockOut(); return; }
    liveStep(dt);
    if (S && S.chipNum) { var sec = Math.ceil(S.clk.match / 1000); if (S.chipSec !== sec) { S.chipSec = sec; renderChip(); } }
  }
  /** cut short whatever the finger is doing (a drag, an aim, a held shop card) — a timer ran out under it */
  function dropGesture() {
    if (!S) return;
    if (S.ptr && S.ptr.holdT) clearTimeout(S.ptr.holdT);
    S.ptr = null; S.preview = null; S.fireSel = null;
    if (S.aim) cancelAim();
    if (S.aimL) S.aimL.innerHTML = '';
    if (S.tileDrag) { clearTimeout(S.tileDrag.holdT); if (S.tileDrag.ghost && S.tileDrag.ghost.parentNode) S.tileDrag.ghost.parentNode.removeChild(S.tileDrag.ghost); S.tileDrag = null; }
    if (S.dep && S.dep.drag) depDragEnd(null, true);
    if (S.boxEl && S.boxEl.parentNode) S.boxEl.parentNode.removeChild(S.boxEl);
    S.boxIds = null; S.boxKey = '';
    hideOrderPill();
    hidePlate();
  }
  /** the 5:00 battle clock ran out: timeUp → the match ends by points through the normal end-of-match flow */
  function clockOut() {
    if (!S || S.rs.over || S.done) return;
    dropGesture();
    if (S.shopSheet) { try { S.shopSheet.close(); } catch (e) { /* gone */ } }
    S.tok = {};                                                       // anything still playing stops here
    var tev = [];
    try { tev = TR().timeUp(S.rs) || []; } catch (e) { console.warn('treasure timeUp', e); }
    S.ds = TR().clone(S.rs);
    renderAll();
    sound('banner');
    if (S.rs.over) { banner(T('tr.timeUpB'), 'warn', 1400); endMatch(); return; }
    // ADDENDUM 27 B: an even tower count at 5:00 → overtime 1 (×2 elixir, the first structure destroyed wins); the battle goes on
    if (S.rs.ot) {
      S.clk.match = Math.max(0, S.rs.ot.endT - S.rs.t);
      tev.forEach(function (e) { if (e && e.t === 'overtime') one(e, tev, 0, S.tok, { rt: true }); });
      renderChip();
      return;
    }
    banner(T('tr.timeUpB'), 'warn', 1400);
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
  function genSay(sd, text, ms, pri, key, face) {
    if (!S || !S.gen || !S.gen[sd] || !text) return false;
    pri = pri || 2;
    var Q = (S.gq = S.gq || []);
    if (pri <= 1) {
      if (S.gNow || Q.length) return false;
      var tn = clockNow();
      if (S.gLast1 && tn - S.gLast1 < GEN_GAP_MS) return false;
      var sp = (S.gSpoke = S.gSpoke || {});
      if (sp[sd] != null && tn - sp[sd] < UIK().sayGapMs) return false;
      sp[sd] = tn; S.gLast1 = tn;
    }
    if ((S.gNow && S.gNow.text === text) || Q.some(function (r) { return r.text === text; })) return false;
    var rec = { sd: sd, text: text, ms: ms || (pri >= 2 ? 3000 : 2600), pri: pri, key: key || null, face: face || null };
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
    // owner V10: swap the General's portrait for the speaking character while the line shows (reverted in genEnd)
    if (g.pic) { try { g.pic.innerHTML = rec.face || g.face0; } catch (e) { /* art */ } }
    placeGsay(g);
    g.say.classList.remove('on'); void g.say.offsetWidth; g.say.classList.add('on');
    g.el.classList.add('talk');
    clearTimeout(S.gT);
    S.gT = setTimeout(genEnd, S.fast ? 900 : rec.ms);
  }
  /* merge pass (Stage B): on a phone a General's quip hangs under his widget — right over the far side's towers and Ставка. It
     keeps its lane under the bar but slides sideways into the widest free gap between the far structures on the speaker's
     half (or the whole width when none is wide enough there), so it never covers a structure; no structures → the CSS place. */
  function placeGsay(g) {
    var el = g && g.say; if (!el) return;
    el.classList.remove('st-gap'); el.style.left = ''; el.style.right = ''; el.style.maxWidth = ''; el.style.top = '';
    // owner V10: the General speaks from the TOP, beside his face — the bubble stays in its CSS lane under the HUD widget and is
    // NEVER dropped down onto the battlefield (the old structure-avoidance slid it over the field). Nothing more to place.
    return;
    /* eslint-disable no-unreachable */
    if (!S || !S.root || S.root.classList.contains('desk') || !S.stage) return;
    var boxes = structBoxes(); if (!boxes.length) return;
    try {
      var host = el.offsetParent || g.el, hr = host.getBoundingClientRect(), br = el.getBoundingClientRect(), sr = S.stage.getBoundingClientRect();
      var top = br.top - sr.top, bot = top + Math.max(br.height, 44) + 12, W = sr.width, foe = g.el.classList.contains('foe');
      var near = boxes.filter(function (b) { return b.top < bot && b.top + b.h > top; });
      if (!near.length) return;
      var pick = function (L) { return L.reduce(function (a, b) { return !a || b[1] - b[0] > a[1] - a[0] ? b : a; }, null); };
      var gapsOf = function (list, half) {
        var cuts = list.map(function (b) { return [b.left - 4, b.left + b.w + 4]; }).sort(function (a, b) { return a[0] - b[0]; }), gaps = [], x = 4;
        cuts.forEach(function (c) { if (c[0] - x > 0) gaps.push([x, c[0]]); x = Math.max(x, c[1]); });
        if (W - 4 - x > 0) gaps.push([x, W - 4]);
        var mine = half ? gaps.filter(function (q) { var m = (q[0] + q[1]) / 2; return foe ? m >= W / 2 : m <= W / 2; }) : gaps;
        return pick(mine.filter(function (q) { return q[1] - q[0] >= 96; }));
      };
      // clear of every structure: a gap on the speaker's half, else anywhere along the row; with no gap wide enough (a phone:
      // the corner towers and the Ставка fill the row) the bubble drops BELOW the far structures — it never covers one
      // (HQ FIX item 5: it used to fall back to clearing only the Ставка and sat on the far corner tower)
      var gp = gapsOf(near, true) || gapsOf(near, false);
      if (!gp) {
        var low = 0; near.forEach(function (b) { low = Math.max(low, b.top + b.h); });
        el.classList.add('st-gap');
        el.style.top = Math.round(low + 6 - (hr.top - sr.top)) + 'px';
        return;
      }
      var w = Math.min(230, gp[1] - gp[0]), ox = sr.left - hr.left;
      el.classList.add('st-gap');
      el.style.maxWidth = Math.floor(w) + 'px';
      if (foe) { el.style.left = 'auto'; el.style.right = Math.round(hr.right - (sr.left + gp[1])) + 'px'; }
      else el.style.left = Math.round(gp[0] + ox) + 'px';
    } catch (e) { /* layout */ }
  }
  function genEnd() {
    if (!S || !S.gNow) return;
    var g = S.gen && S.gen[S.gNow.sd];
    if (g) { g.say.classList.remove('on'); g.el.classList.remove('talk'); if (g.pic && S.gNow.face) { try { g.pic.innerHTML = g.face0; } catch (e) { /* art */ } } }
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
  /** drop every line with these keys, whatever its priority (the deployment hints must not carry into the battle) */
  function genDrop(keys) {
    if (!S) return;
    var hit = function (r) { return !!r.key && keys.indexOf(r.key) >= 0; };
    S.gq = (S.gq || []).filter(function (r) { return !hit(r); });
    if (S.gNow && hit(S.gNow)) genEnd();
    S.laneQ = laneQ().filter(function (r) { return !hit(r); });
    if (S.laneNow && hit(S.laneNow)) { clearTimeout(S.laneT); laneEnd(); }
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
  /** a small «ping» on a HUD element. Real time: pings come every second, so no forced layout (no offsetWidth read) — a WAAPI
      scale bump, or the .ping class re-added on the next frame */
  function pulse(el) {
    if (!el) return;
    if (el.animate && !reduced()) { try { el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' }); return; } catch (e) { /* no WAAPI */ } }
    el.classList.remove('ping');
    if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(function () { el.classList.add('ping'); }); else el.classList.add('ping');
  }

  /* ---------------------------------------------------------------- the command bar (HUD r4, ADDENDUM 14/17): a thin wallet
     strip (gold · elixir) over ONE row of tall widgets that fills the bottom — the 4 buy widgets + «End turn» as the 5th, far
     right under the thumb. The per-turn action budget is shown on the board (spent figures dim), not as a strip of numbers. */
  function buildCmd() {
    if (!S) return;
    var c = S.cmd; c.innerHTML = '';
    S.wingB = {}; S.typeB = {}; S.tileB = {};
    S.goldEl = h('span.tr-w-gold', { 'data-testid': 'tr-gold' });
    // owner: the slim bottom line under the cards — a THIN elixir bar (one segment per elixir, fills continuously) with its number
    // on the left / most of the width, «Казна» (the treasure) on the right
    S.elxFill = h('i.tr-elxw-f');
    S.elxN = h('b.tr-elxw-n', { 'data-testid': 'tr-elxw-n' });
    S.elxCap = h('small.tr-elxw-cap');
    S.elxW = h('span.tr-elxw', { 'data-testid': 'tr-elxw', role: 'meter', 'aria-label': T('tr.elixir'), 'aria-valuemin': '0' }, S.elxFill);
    S.elxEl = h('span.tr-w-elx', { 'data-testid': 'tr-elixir' }, h('span.tr-elxw-ic', { 'aria-hidden': 'true', html: icon('elixir', 14) }), S.elxW, S.elxN, S.elxCap);
    // V9 (hybrid economy): the elixir bar as before V9 + gold with its rate (no buy sheet: the troops come on their own)
    if (S.v9) { S.wallet = buildRes9(); S.wallet.insertBefore(S.elxEl, S.wallet.firstChild); }
    else {
      S.wallet = h('button.tr-wallet', { type: 'button', 'data-testid': 'tr-wallet', 'aria-label': T('tr.elixir') + ' · ' + T('tr.treasure') }, S.elxEl, S.goldEl);
      S.wallet.addEventListener('click', function () { sound('tap'); buySheet(); });
    }
    S.shopRow = h('div.tr-shop', { role: 'group', 'aria-label': T('tr.shop'), 'data-testid': 'tr-shop' });
    var shopT = shopTypes();
    S.shopRow.style.setProperty('--n', String(SHOP.length));   // ADDENDUM 20: 5 buy widgets (+ grenadier) and End turn, one row
    if (shopT.length !== SHOP.length) S.shopRow.style.setProperty('--n', String(shopT.length));   // ADDENDUM 30 V9: up to 8 cards
    S.shopRow.classList.toggle('many9', shopT.length > 6 && !typeCards4());      // ADDENDUM 30: a horizontally scrolling tray keeps the cards tappable at 390
    S.shopRow.classList.toggle('tc4', typeCards4());           // V92: all the cards in two rows, no scrolling
    shopT.forEach(function (t) {
      // OWNER-FIX-2 ADDENDUM 3/10: a price-split quick-buy tile (figure top, gold band + elixir chip bottom); the .tr-cost spans
      // stay (hidden) so renderCmd + the tests keep their hooks, but the visible price lives in the buyTile band
      var tile = h('button.tr-tile.bt', { type: 'button', 'data-unit': t, 'data-testid': 'tr-buy-' + t },
        h('span.tr-tile-pic', { 'aria-hidden': 'true' }), h('span.tr-tile-nm', T('tr.unit.' + t)),
        h('span.tr-cost.elx', { 'data-testid': 'tr-ecost-' + t }), h('span.tr-lock', { 'aria-hidden': 'true', html: LOCK_IC }),
        h('span.tr-tile-fill', { 'aria-hidden': 'true', 'data-testid': 'tr-fill-' + t }),   // ADDENDUM 24: how close the elixir is
        h('span.tr-tile-max', { 'aria-hidden': 'true', 'data-testid': 'tr-max-' + t }, T('tr.max')));   // design21 V2: at its cap
      tile.querySelector('.tr-tile-pic').innerHTML = buyTileHtml(t, null, false);
      if (S.v9) buildSpawnCard(tile, t);                                // V9: cost · progress ring to the next spawn · on / paused
      // owner: DRAG a ready live card onto the field to PLACE the wave where you drop it; a plain TAP still deploys at the remembered spawn.
      tile.addEventListener('pointerdown', function (e) { if (!S) return; if (S.v9) { if (S.rs.cfg && S.rs.cfg.handDeploy) liveDown9(e, t); return; } tileDown(e, t); });
      tile.addEventListener('click', function (e) {
        e.preventDefault();
        if (S && S.v9) { if (S.liveDrag9 && S.liveDrag9.moved) return; if (typeCards4()) cardTap4(t); else cardTap9(t); return; }   // V9: a tap deploys / pauses; a drag that already placed the wave swallows its click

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
    S.endSub = h('span.tr-end-sub', { 'data-testid': 'tr-end-sub' });    // ADDENDUM 21: «Расставь всё войско» while «В бой!» waits
    S.endB = h('button.tr-end', { type: 'button', 'data-testid': 'tr-end' }, h('span.tr-end-ic', { 'aria-hidden': 'true', html: END_IC }), h('span.tr-end-l'), S.endSub, S.endBar);
    S.endB.addEventListener('click', function () {
      if (!S) return;
      sound('tap');
      if (S.phase === 'deploy') { finishDeploy(); return; }
      if (S.phase !== 'live') skip();
    });
    // owner: the 5 fighter cards take the whole row in battle (the elixir moved to the slim line under them)
    // ADDENDUM 18: the deployment HAND — the same tall widgets, one per starting type (from hand(): any type the engine deals,
    // grenadiers included), each with its remaining count and «бесплатно»; End turn becomes «В бой!» (moved in by renderCmd)
    S.handRow = h('div.tr-hand', { role: 'group', 'aria-label': T('tr.dep.hand'), 'data-testid': 'tr-hand' });
    S.handB = {};
    // the strip above the widgets while deploying: how many are still to place (ADDENDUM 21: no «Как обычно», no countdown)
    S.depLeft = h('span.tr-dep-n', { 'data-testid': 'tr-dep-count' });
    S.depHint = h('span.tr-dep-h', { 'data-testid': 'tr-dep-hint' });
    S.depBar = h('div.tr-depbar', { 'data-testid': 'tr-depbar' }, S.depLeft, S.depHint);
    // the troop-type filter (types-on) only ever showed while a WING was selected; BASH BATTLE exposes no wings (ADDENDUM 4),
    // so it stays built (an overlay over the buy widgets, End turn stays visible) but is unreachable in this mode
    S.row1 = h('div.tr-row1', S.shopRow, S.typeRow, S.handRow);
    // the card row can change height without a window resize (the flank row filling / collapsing): redraw the cards at their size
    if (S.rowRO) S.rowRO.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      S.rowRO = S.rowRO || new ResizeObserver(function () { if (S && measureTiles()) renderCmd(); });
      S.rowRO.observe(S.row1);
    }
    S.wingB = {};
    WINGS.forEach(function (w) {   // kept (detached, hidden) so any legacy reference and the 'tr-wing-' test hook still resolve
      var b = h('button.tr-wing', { type: 'button', 'data-wing': w, 'data-testid': 'tr-wing-' + w, 'aria-pressed': 'false', title: T('tr.wing.' + w) }, h('span.tr-wing-l', T('tr.wingS.' + w)));
      S.wingB[w] = b;
    });
    S.hintEl = h('div.tr-cmd-hint', { 'data-testid': 'tr-cmd-hint' });
    S.sumEl = h('div.tr-sum', { 'data-testid': 'tr-sum', 'aria-live': 'polite' });   // desktop: the turn / economy summary
    // owner: a reserved slot for the 3 flank commands (L / C / R) — a slim row just above the cards. Empty (and collapsed) until
    // the commands are built; when filled, the cards give up its height, never the field (the command bar keeps its size)
    S.flankRow = h('div.tr-flanks', { role: 'group', 'aria-label': T('tr.flanks'), 'data-testid': 'tr-flanks' });
    // V9 (ADDENDUM 29 §7): NO flank widget (buttons, menu, per-flank mics) — voice keeps the flank phrases through the top-bar mic
    c.appendChild(S.sumEl); c.appendChild(S.depBar); if (!S.v9) c.appendChild(S.flankRow); c.appendChild(S.row1); c.appendChild(S.wallet); c.appendChild(S.hintEl);
    if (!S.v9) buildFlanks(); else S.flB = null;
    S.tileWH = null; S.handWH = null;
  }
  var END_IC = '<svg class="tr-ic" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l7 7-7 7M12 5l7 7-7 7" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  /** the buy widgets' real pixel size (the tile svg is drawn at it, so the crop is exact for any aspect) */
  function measureTiles() {
    if (!S || !S.tileB) return false;
    var b = S.tileB[shopTypes()[0]]; if (!b || !b.getBoundingClientRect) return false;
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
    if (t === 'grenadier') return ART().figure({ type: 'foot', gren: true, side: side, army: army(side), vb: full ? '2 -4 60 64' : '6 -4 52 60', w: full ? 120 : 84, h: full ? 120 : 94 });   // owner V10: the code-drawn grenadier (mitre cap + lit grenade), not the samurai cutout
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
    var o = { type: t === 'gunner' ? 'foot' : t, side: ME, army: army(ME), name: T('tr.unit.' + t), label: T('tr.unit.' + t),
      art: undefined,   // owner V10: grenadier is a code-drawn figure in tilePicture — never remap it to foot + the samurai cutout
      gold: S && S.v9 ? '' : null,                                      // ADDENDUM 24: elixir only on the card (V9: the cost is an HTML chip)
      elixir: S && S.v9 ? null : row && row.priceElixir != null ? row.priceElixir : (PE[t] != null ? PE[t] : null),
      locked: false, n: row && row.n > 1 ? row.n : undefined,
      w: full ? 116 : ((S && S.tileWH) ? S.tileWH.w : 72), h: full ? 150 : ((S && S.tileWH) ? S.tileWH.h : 100) };
    if (t === 'cannon' && S) { var gA = ((K().ART || {})[culture(ME)] || {}).gunner; if (gA && gA[0]) o.art = 'assets/cut/' + gA[0] + '.webp'; }   // the field gunner's figure
    try { return ART().buyTile(o); } catch (e) { return ''; }
  }
  /** the troop-type filter's picture: the type's figure, full-bleed; «All» = a rider and a footman side by side */
  function typePic(t) {
    var cu = culture(ME), A8 = (K().ART || {})[cu] || {}, base = ART().getBase() + 'assets/cut/';
    if (t === 'all') return '<span class="tr-type-all"><img alt="" draggable="false" src="' + base + ((A8.foot || [])[0] || 'jp-ashigaru') + '.webp"><img alt="" draggable="false" src="' + base + ART().riderArt((A8.rider || [])[0] || 'jp-rider') + '.webp"></span>';
    return tilePic(t, ME);
  }
  function renderCmd() {
    if (!S) return;
    var rs = S.rs, plan = S.phase === 'live' && !rs.over, dep = S.phase === 'deploy';
    S.cmd.classList.toggle('deploy', dep);
    if (dep) {
      S.cmd.classList.remove('locked'); S.cmd.classList.remove('types-on');
      if (S.v9) {
        // owner feedback: no «В бой!» button in V9 — the battle starts on its own once every group is on the field
        if (S.endB.parentNode) S.endB.parentNode.removeChild(S.endB);
        S.handRow.classList.add('no-end');
        renderHand();
      } else {
        // ADDENDUM 18: the HAND instead of the shop (no buying while deploying); «В бой!» is the 5th widget
        if (S.endB.parentNode !== S.handRow) S.handRow.appendChild(S.endB);
        S.handRow.classList.remove('no-end');
        renderHand();
        // ADDENDUM 21: «В бой!» waits until every card of the hand is on the field (no auto start, no auto deploy)
        var waitAll = handLeft() > 0;
        S.endB.querySelector('.tr-end-l').textContent = T('tr.dep.go');
        S.endB.disabled = false; S.endB.classList.remove('foe'); S.endB.classList.add('go');
        S.endB.classList.toggle('wait', waitAll);
        S.endB.setAttribute('aria-disabled', String(waitAll));
        setText(S.endSub, waitAll ? T('tr.dep.needAll') : '');
        S.endB.title = waitAll ? T('tr.dep.needAll') : T('tr.dep.goTip');
      }
      S.hintEl.textContent = T(S.v9 ? 'tr.v9.dep.hint' : 'tr.dep.hint');
      renderSum(); renderTop(); renderFlanks();
      return;
    }
    // ADDENDUM 22: no «End turn» in battle; the elixir is the slim bar under the cards
    if (S.endB.parentNode) S.endB.parentNode.removeChild(S.endB);
    S.cmd.classList.toggle('locked', !plan);
    if (S.v9) {
      // V9: no manual drops — the cards show the cost, the progress to the next spawn and the on / paused state
      S.cmd.classList.remove('types-on');
      shopTypes().forEach(function (t) { var b = S.tileB[t]; if (b) b.disabled = !plan; });
      renderSpawn9(); renderRes9();
      S.hintEl.textContent = plan ? T('tr.v9.coach') : '';
      renderSum(); renderTop();
      return;
    }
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
    shopTypes().forEach(function (t) {
      var b = S.tileB[t]; if (!b) return;
      var r = rowFor[t];
      var x = b.querySelector('.tr-cost.elx'), pic = b.querySelector('.tr-tile-pic');
      if (r) {
        x.innerHTML = icon('elixir', 12) + '<b>' + r.priceElixir + '</b>';
        x.classList.toggle('no', !!r.whyElixir);
        b.classList.toggle('off', !r.pay);
        b.dataset.pay = r.pay || '';
        b.dataset.why = r.why || '';
        b.dataset.cost = String(r.priceElixir);
        b.setAttribute('aria-disabled', String(!plan || !r.pay || !!r.cap));
        b.classList.toggle('cap', !!r.cap);
        b.dataset.n = String(r.n || 1);
        b.title = T('tr.unit.' + t) + (r.n > 1 ? ' ×' + r.n + ' · ' + T('tr.squad', { n: r.n }) : '') + ' · ' + T('tr.info.' + t) +
          (r.cap ? ' · ' + T('tr.reject.' + r.cap) : r.pay ? '' : ' · ' + T('tr.reject.' + (r.why || 'elixir')));
      }
      b.disabled = !plan;
      b.classList.toggle('armed', S.buySel === t);
      // redraw the price-split tile with the live price / locked state / measured size (only when one of them changed)
      var tk = r ? String(r.priceElixir) + 'n' + (r.n || 1) : '-';
      tk += S.tileWH ? '@' + S.tileWH.w + 'x' + S.tileWH.h : '';
      if (pic && pic.dataset.k !== tk) { pic.dataset.k = tk; pic.innerHTML = buyTileHtml(t, r, false); }
    });
    renderElixir(); markTiles(); renderFlanks();
    S.hintEl.textContent = plan ? (S.buySel ? T('tr.coach.card') : S.sel.unit ? T('tr.coach.wing') : T('tr.coach.pick')) : '';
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
    if (!S || S.phase !== 'live') return;
    sound('tap');
    S.sel.unit = null; S.fireSel = null; S.aimL.innerHTML = '';
    S.sel.wing = S.sel.wing === w ? null : w;
    S.sel.type = 'all';
    if (S.sel.wing) coach('wing', 'tr.coach.wing', true);
    renderAll(); renderCmd();
  }
  function tapType(t) {
    if (!S || S.phase !== 'live') return;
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
    // owner, after Stage B: + the fort's wear (FORTS.wear) / cannon hp for its wear bar, and rubble once it is destroyed
    var isl = ds.islands.map(function (i) { return { id: i.id, x: i.x, y: i.y, r: i.r, gold: i.gold, max: i.id === 'big' ? (G.big || 12) : (G.small || 6), owner: i.owner,
      wear: i.wear || 0, wearMax: i.wearMax || 0, hp: i.hp, hpMax: i.hpMax, rubble: !!i.rubble }; });
    var key = JSON.stringify(isl) + cracked + S.sw;
    renderWins();
    renderStructs();
    if (S.v9) renderAreas9(force);
    if (!force && key === S.groundKey) return;
    // real time: a carrier loads gold every step — a change of the gold piles alone redraws the whole field at most every 1.5 s
    var skey = JSON.stringify(isl.map(function (i) { return [i.id, i.owner, i.x, i.y, i.wear, i.hp, i.rubble]; })) + cracked + S.sw, tg = clockNow();
    if (!force && skey === S.groundSKey && S.groundT && tg - S.groundT < 1500) return;
    S.groundKey = key; S.groundSKey = skey; S.groundT = tg;
    var inLayer = !!(ART().island && ART().bldFoot);
    S.ground.innerHTML = ART().field({ theme: S.theme || 'day', grid: !(S.rs && S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.deploy && S.rs.cfg.bal.deploy.noGrid), islands: inLayer ? [] : isl, camps: ds.structs ? false : { p1: { cracked: cracked }, p2: { cracked: cracked } } });
    if (inLayer) renderBlds(isl);
  }
  /* the castle and the forts stand IN the figures' layer, each at the depth of its foot line (ART().bldFoot): a figure whose feet
     are above that line (behind the building on screen) is drawn behind it, below it in front — the same rule the figures use
     among themselves (depthZ). Before, the buildings were part of the ground and every figure was drawn over them: a figure
     walking behind the castle looked as if it stood on it / in front of it. Each building box holds its window face (renderWins)
     and its capture ring (renderCaps), so neither is hidden by its own building. */
  function depthZ(feetPx) { return 10 + Math.round(feetPx / 3); }   // a 3 px depth step: a walking figure restacks a third as often
  function bldOf(id) { return S && S.blds ? S.blds[id] || null : null; }
  function renderBlds(isl) {
    var B = (S.blds = S.blds || {}), k = (S.s || 6) / 10, AXv = S.ax || 1, dusk = S.theme === 'dusk';
    isl.forEach(function (i) {
      var b = B[i.id];
      if (!b) {
        b = { el: h('div.tr-bld', { 'aria-hidden': 'true', 'data-island': i.id, 'data-testid': 'tr-bld-' + i.id }), svg: h('div.tr-bld-svg'), cap: h('div.tr-bld-cap') };
        b.el.appendChild(b.svg); b.el.appendChild(b.cap);
        B[i.id] = b;
      }
      if (b.el.parentNode !== S.tokL) S.tokL.insertBefore(b.el, S.tokL.firstChild);
      var key = JSON.stringify(i) + '|' + AXv + '|' + dusk;
      if (b.key !== key) {
        b.key = key;
        b.svg.innerHTML = '<svg class="tr8-svg tr8-field-svg' + (dusk ? ' tr8-dusk' : '') + '" width="100%" height="100%" viewBox="0 0 ' + (Math.round(600 * AXv * 10) / 10) +
          ' 1000" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + ART().island(i, { theme: S.theme }) + '</svg>';
      }
      var z = String(depthZ(ART().bldFoot(i) * k));
      if (b.el.style.zIndex !== z) b.el.style.zIndex = z;
    });
  }
  /* ---------------------------------------------------------------- ADDENDUM 27 STAGE B: the structures
     Each side's Ставка (back centre, palisade ring, the General stands in front of the tent) and its two cannon towers (back
     left / right) on their own layer over the ground and under the figures. Redrawn only when a structure's hp / state changes
     (or the stage resizes, or a hit flash starts / ends). The damage states, the HP bar while damaged and the rubble of a
     destroyed one come from ART().structs. */
  function structRows(ds) {
    var out = [];
    if (!ds || !ds.structs) return out;
    ['p1', 'p2'].forEach(function (sd) {
      var c = ds.structs[sd]; if (!c) return;
      // HQ FIX: shield = the Ставка while both of its towers stand (it takes no damage; a subtle dome over the palisade)
      var sh = !!(c.hq && !c.hq.down && c.L && c.R && !c.L.down && !c.R.down && TR().hqShielded && TR().hqShielded(ds, sd));
      [c.hq, c.L, c.R].forEach(function (x) { if (x) out.push({ id: x.id, kind: x.kind, side: x.side, x: x.x, y: x.y, hp: x.hp, hpMax: x.hpMax, down: !!x.down, shield: x.kind === 'hq' && sh }); });
    });
    return out;
  }
  /* merge pass: each structure stands IN the figures' layer (S.tokL) at the depth of its foot line (ART().structFoot), like the
     castle and the forts (renderBlds): a figure walking behind a tower or the Ставка is drawn behind it, in front of it over
     it. The Ставка is two parts — its back half (the shadow, back stakes, the tent, the flags) at the tent's base and the front
     half of its palisade at the ring's front — so the General (drawn with his feet between the two, hqGeneral) stands INSIDE
     the ring. Each part is one box with its own field-size svg, redrawn only when its structure's hp / state / flash changes. */
  function renderStructs(force) {
    if (!S || !S.tokL) return;
    var L = structRows(S.ds), fl = S.stFlash || {}, B = (S.sts = S.sts || {}), seen = {}, a = ART();
    var k = (S.s || 6) / 10, AXv = S.ax || 1, img = UIK().structImg || null, base = S.sw + '|' + AXv;
    var depth = !!a.structFoot, bare = !!(S.rs && S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.hqBare);   // V92: no Ставка building
    L.forEach(function (x) {
      var parts = depth && x.kind === 'hq' && !x.down && !bare ? ['back', 'front'] : ['all'];
      parts.forEach(function (pt) {
        var bid = x.id + '|' + pt, b = B[bid];
        seen[bid] = 1;
        if (!b) {
          b = B[bid] = { el: h('div.tr-st', { 'aria-hidden': 'true', 'data-struct': x.id, 'data-part': pt, 'data-testid': 'tr-st-' + x.id + (pt === 'front' ? ':front' : '') }) };
        }
        if (b.el.parentNode !== S.tokL) S.tokL.insertBefore(b.el, S.tokL.firstChild);
        var key = Math.round(x.hp) + (x.down ? 'd' : '') + (x.shield ? 's' : '') + (fl[x.id] ? 'f' : '') + '|' + base;
        if (force || b.key !== key) {
          b.key = key;
          try { b.el.innerHTML = a.structs([x], { flash: fl, img: img, part: pt === 'all' ? null : pt, army: { p1: army('p1'), p2: army('p2') }, bare: bare && x.kind === 'hq' }); } catch (e) { console.warn('treasure structs', e); }
        }
        var ft = depth ? a.structFoot(x) : null;
        var z = ft ? String(depthZ((pt === 'back' ? ft.back : ft.front) * k)) : '1';
        if (b.el.style.zIndex !== z) b.el.style.zIndex = z;
      });
    });
    Object.keys(B).forEach(function (bid) { if (!seen[bid]) { if (B[bid].el.parentNode) B[bid].el.parentNode.removeChild(B[bid].el); delete B[bid]; } });
  }
  /** the boxes (stage px, relative to the stage) of the standing structures' bodies: a speech bubble keeps clear of them */
  function structBoxes() {
    var out = []; if (!S || !S.sts || !S.stage) return out;
    var sr = S.stage.getBoundingClientRect();
    Object.keys(S.sts).forEach(function (bid) {
      if (!/\|(back|all)$/.test(bid)) return;
      var g = S.sts[bid].el.querySelector('.tr8-st-k'); if (!g || !g.getBoundingClientRect) return;
      var r = g.getBoundingClientRect(); if (!r || !r.width) return;
      out.push({ left: r.left - sr.left, top: r.top - sr.top, w: r.width, h: r.height, hq: /^hq:/.test(bid) });
    });
    return out;
  }
  /** a structure took a hit: a short flash (the class drops after ~0.3 s), a small «−N» over it, a dust puff */
  function structFlash(id, ms) {
    if (!S) return;
    var me = S; S.stFlash = S.stFlash || {}; S.stFlash[id] = 1; renderStructs();
    setTimeout(function () { if (S !== me || !S.stFlash) return; delete S.stFlash[id]; renderStructs(); }, ms || 320);
  }
  function structOfDs(id) {
    var ds = S && S.ds; if (!ds || !ds.structs) return null;
    var m = /^(hq|tower):(p[12])(?::([LR]))?$/.exec(String(id || '')); if (!m) return null;
    var c = ds.structs[m[2]]; return c ? (m[1] === 'hq' ? c.hq : c[m[3]]) : null;
  }
  function structSync(e) {
    var x = structOfDs(e.id); if (!x) return null;
    if (e.hp != null) x.hp = e.hp;
    if (e.t === 'towerDown' || e.t === 'hqDown') { x.hp = 0; x.down = true; }
    return x;
  }
  /** a tower's own cannon fired (towerFire { id, target, at, hit }): a ball from the tower's top to the target, an impact puff */
  function playTowerShot(e, tok) {
    var x = structOfDs(e.id); if (!x) return;
    var tu = TR().unit(S.ds, e.target), tp = e.at || (tu ? { x: tu.x, y: tu.y } : null); if (!tp) return;
    var a = ART(), top = muzzle9(a.towerGunAt, x) || { x: x.x, y: x.y + (x.side === 'p2' ? -1 : 1) * 40 }, from = px(top.x, top.y), to = px(tp.x, tp.y);
    sound(e.hit ? 'cannon' : 'cannonMiss');
    fxFrag(a.impact({ at: top, kind: 'smoke', scale: 0.6 }), 700);
    var ball = h('div.tr-ball.tr-ball-tw', { 'aria-hidden': 'true' });
    S.over.appendChild(ball);
    var ms = S.fast || instant() ? 60 : Math.round(520 * AM()), lift = Math.min(60, Math.abs(to.y - from.y) * 0.25 + 20);
    if (ball.animate && !reduced()) {
      ball.animate([{ transform: 'translate(' + from.x + 'px,' + from.y + 'px) scale(.8)' },
        { transform: 'translate(' + ((from.x + to.x) / 2) + 'px,' + ((from.y + to.y) / 2 - lift) + 'px) scale(1.2)', offset: 0.5 },
        { transform: 'translate(' + to.x + 'px,' + to.y + 'px) scale(.9)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
    }
    wait(ms).then(function () {
      if (ball.parentNode) ball.parentNode.removeChild(ball);
      if (!alive(tok)) return;
      var aim = { x: tp.x + (e.hit ? 0 : ((e.roll % 7) - 3) * 9), y: tp.y + (e.hit ? 0 : ((e.roll % 5) - 2) * 9) };
      fxFrag(a.impact({ at: aim, kind: e.hit ? 'hit' : 'miss', scale: 0.6 }), 700);
      var td = S.dom[e.target];
      if (e.hit && td && BC.anim) { try { BC.anim.hit(td.fig, { sq: td.size }); } catch (x2) { /* anim */ } }
    });
  }
  /** owner, after Stage B: a fort / the castle worn (or shot) to rubble — dust, a shake, the banner «Форт разрушен! +5» (the
      points go to the side that landed the last blow: ours / the enemy's) */
  function fortRazed(e) {
    var ds = S.ds, ri = TR().island(ds, e.island);
    if (ri) { ri.rubble = true; ri.bonus = 0; ri.capture = null; }
    if (S.capBy) delete S.capBy[e.island];
    renderGround(true); renderWins();
    if (ri) {
      var a = ART();
      fxFrag(a.impact({ at: { x: ri.x, y: ri.y + 10 }, kind: 'hit', scale: ri.id === 'big' ? 1.8 : 1.4 }), 1100);
      fxFrag(a.impact({ at: { x: ri.x - 18, y: ri.y }, kind: 'smoke', scale: 1.3 }), 1300);
      fxFrag(a.impact({ at: { x: ri.x + 18, y: ri.y + 6 }, kind: 'smoke', scale: 1.1 }), 1300);
    }
    try { BC.field.shake && BC.field.shake(4, 220); } catch (x) { /* field */ }
    sound('banner');
    var mine = e.side === ME, big = e.island === 'big', pts = e.pts | 0;
    // the full-size banner (the pill wrapped «+5» onto the sub line): «Форт разрушен! +5» (no break before the +5), under it who
    // scores «Очки — нам» / «Очки — врагу»
    banner(T(big ? 'tr.fort.razedBig' : 'tr.fort.razed') + (pts ? '\u00a0+' + pts : ''), mine ? 'win' : 'loss', 1700, pts ? T(mine ? 'tr.fort.razedOurs' : 'tr.fort.razedTheirs') : null);
    return wait(300);
  }
  /** HQ FIX: the first enemy at a shielded Ставка (hqShield { id, side }): a short caption over it — «Сначала снеси башню» over
      the enemy's, «Башни прикрывают Ставку» over ours — and a pulse of its shield dome */
  /** a caption pill over a structure (field engine coords x / y, toward the field by `off`), alive ms */
  function stCaption(x, text, cls, ms, tid) {
    var d = px(x.x, x.y + (x.side === 'p2' ? -1 : 1) * 70), w = h('div.tr-float.tr-shieldcap' + (cls ? '.' + cls : ''), { 'aria-hidden': 'true', 'data-testid': tid });
    w.appendChild(h('span', text));
    w.style.left = Math.round(clamp(d.x, 70, S.sw - 70)) + 'px'; w.style.top = Math.round(clamp(d.y, 40, S.sh - 20)) + 'px';
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, ms || 2600);
    return w;
  }
  function shieldCaption(e) {
    var x = structOfDs(e.id); if (!x || !S) return;
    stCaption(x, T(e.side === ME ? 'tr.st.shieldOurs' : 'tr.st.shield'), null, 2600, 'tr-shieldcap');
    var el = S.root && S.root.querySelector('[data-struct="' + e.id + '"] .tr8-hq-shield');
    if (el) { el.classList.remove('is-pulse'); void el.getBoundingClientRect(); el.classList.add('is-pulse'); }
    sound('tap');
  }
  /** HQ FIX: a side's first tower fell → its Ставка lost the cover (hqOpen): the dome drops and a small banner «Ставка открыта!»
      hangs over that Ставка (a pill, not a lane banner: the tower's own banner is already in the lane — a queue of banners
      would push the overtime one out) */
  function hqOpened(e) {
    var x = structOfDs(e.id); if (!x || !S) return;
    renderStructs(true);
    var mine = e.side === ME, w = stCaption(x, T('tr.st.hqOpen'), 'hqopen' + (mine ? '.ours' : ''), 3000, 'tr-hqopen');
    var sub = h('small', T(mine ? 'tr.st.hqOpenOurs' : 'tr.st.hqOpenTheirs')); w.appendChild(sub);
    // ADDENDUM 30 §3 (QA): when it is OUR Ставка that lost its cover, a louder moment — a red screen-edge flash and a toast
    // «Ставка под ударом!» — so losing the base never comes from nowhere (subtle, and reduced-motion safe)
    if (mine) { edgeFlash9('hq'); toast(T('tr.st.hqUnderAttack')); try { haptic(16); } catch (x2) { /* none */ } }
  }
  /** ADDENDUM 30 §3: a brief red glow at the screen edges — a danger pulse that does not block the field. CSS animates it for
      one pass and drops to a static fade under reduced motion. */
  function edgeFlash9(kind) {
    if (!S || !S.root) return;
    if (S.edge9 && S.edge9.parentNode) S.edge9.parentNode.removeChild(S.edge9);
    var w = S.edge9 = h('div.tr-edge9' + (kind ? '.' + kind : ''), { 'aria-hidden': 'true', 'data-testid': 'tr-edge9' });
    if (reduced()) w.classList.add('rm');
    S.root.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); if (S && S.edge9 === w) S.edge9 = null; }, reduced() ? 900 : 1400);
  }
  /** HQ FIX: the General strikes from his Ставка (generalStrike { side, target, at, hit }): a slash spark on the raider */
  function playGenStrike(e) {
    var tp = e.at || null, tu = TR().unit(S.ds, e.target); if (tu) tp = { x: tu.x, y: tu.y }; if (!tp) return;
    // V9 art: the Ставка's own cannon at the General puffs at its muzzle (BC.art8.hqGunAt)
    var hx = structOfDs('hq:' + e.side), mz = hx ? muzzle9(ART().hqGunAt, hx) : null;
    if (mz) fxFrag(ART().impact({ at: mz, kind: 'smoke', scale: 0.45 }), 600);
    fxFrag(ART().impact({ at: tp, kind: e.hit ? 'hit' : 'miss', scale: 0.5 }), 600);
    var td = S.dom[e.target];
    if (e.hit && td && BC.anim) { try { BC.anim.hit(td.fig, { sq: td.size }); } catch (x) { /* anim */ } }
    if (e.hit) sound('hit');
  }
  /** a structure destroyed: a big burst + dust, the field shakes, the banner (yours lost / the enemy's felled) */
  function structFell(e) {
    var x = structSync(e); renderStructs(true);
    if (x) {
      var a = ART();
      fxFrag(a.impact({ at: { x: x.x, y: x.y + 8 }, kind: 'hit', scale: 1.6 }), 1100);
      fxFrag(a.impact({ at: { x: x.x - 14, y: x.y - 4 }, kind: 'smoke', scale: 1.3 }), 1300);
      fxFrag(a.impact({ at: { x: x.x + 16, y: x.y + 2 }, kind: 'smoke', scale: 1.1 }), 1300);
    }
    try { BC.field.shake && BC.field.shake(e.side === ME ? 6 : 4, 260); } catch (x3) { /* field */ }
    sound('banner');
    var mine = e.side === ME, k = e.t === 'hqDown' ? (mine ? 'tr.st.hqLost' : 'tr.st.hqWon') : (mine ? 'tr.st.towerLost' : 'tr.st.towerWon');
    var sub = e.t === 'towerDown' && TR().towersFelled ? T('tr.st.count', { a: TR().towersFelled(S.rs, ME), b: TR().towersFelled(S.rs, FOE) }) : null;
    banner(T(k), mine ? 'loss' : 'win', 1600, sub);
  }
  /* ---------------------------------------------------------------- owner: the capturer's face in the castle / fort window
     A fort or the castle held by a side shows, in a small arched window framed in that side's colour, the FACE of whoever took
     it (cropped from that figure's own cutout; the army's General when no figure is known). It pops up from below the sill with
     a little bounce and glances left / right now and then; when the fort changes hands the old face ducks and the new one pops
     up. One element per fort, positioned by transform, animated by transform only (CSS; none with reduced motion). */
  function winFace(isl, own) {
    var cap = (S.capBy || {})[isl.id];
    if (cap && cap.side === own) return cap;
    return { side: own, key: 'gen', army: army(own), slot: 'K' };
  }
  /** the building's own window (ART().winGeom, field svg units) in stage px: field svg units × s / 10 (the field svg spans the
      stage uniformly: 600·ax × 1000 units on 60·sx × 100·s px) */
  function winBox(isl) {
    var g = ART().winGeom ? ART().winGeom(isl) : null, k = (S.s || 6) / 10;
    if (!g) { var c = px(isl.x, isl.y + 20); return { x: c.x - 8, y: c.y - 10, w: 16, h: 20 }; }
    return { x: g.x * k, y: g.y * k, w: g.w * k, h: g.h * k };
  }
  function renderWins() {
    if (!S || !S.winL || !S.ds) return;
    var W = (S.wins = S.wins || {}), veiled = S.phase === 'deploy';
    S.ds.islands.forEach(function (isl) {
      var own = !veiled && !isl.rubble && (isl.owner === 'p1' || isl.owner === 'p2') ? isl.owner : null;
      var big = isl.id === 'big' || isl.r >= 70, cur = W[isl.id], fc = own ? winFace(isl, own) : null;
      var key = own ? own + '|' + fc.key : '';
      if (cur && cur.key === key) { winHost(cur, isl); winPlace(cur, isl); return; }
      if (cur) { winDuck(cur); delete W[isl.id]; }
      if (!own) return;
      var bx = winBox(isl), sz = Math.max(8, Math.round(bx.w));
      var el = h('div.tr-win.' + own + (big ? '.big' : ''), { 'data-testid': 'tr-win-' + isl.id, 'data-side': own, 'data-key': fc.key });
      var face = h('div.tr-win-face');
      face.innerHTML = ART().peek({ type: fc.type, art: fc.art, army: fc.army, slot: fc.slot, side: own, size: Math.max(14, sz) });
      var m = /data-art="([^"]*)"/.exec(face.innerHTML); if (m) el.setAttribute('data-art', m[1]);
      el.appendChild(face);
      var rec = { el: el, key: key, sz: sz, big: big, side: own };
      winHost(rec, isl);
      W[isl.id] = rec;
      winPlace(rec, isl);
    });
  }
  /** the face lives in its building's box (same depth as the building), else in the window layer */
  function winHost(rec, isl) {
    var b = bldOf(isl.id), host = b ? b.el : S.winL;
    if (rec.el.parentNode !== host) { if (b) host.insertBefore(rec.el, b.cap); else host.appendChild(rec.el); }
  }
  function winPlace(rec, isl) {
    var b = winBox(isl), k = b.x.toFixed(1) + ',' + b.y.toFixed(1), z = b.w.toFixed(1) + 'x' + b.h.toFixed(1);
    if (rec.at !== k) { rec.at = k; rec.el.style.transform = 'translate(' + k.replace(',', 'px,') + 'px)'; }
    if (rec.wh !== z) { rec.wh = z; rec.el.style.width = b.w.toFixed(1) + 'px'; rec.el.style.height = b.h.toFixed(1) + 'px'; }
  }
  /** where the capture flag is planted: the roof top above the window (engine tenths), so nothing covers the face */
  function roofTop(isl) {
    var g = ART().winGeom ? ART().winGeom(isl) : null;
    if (!g) return { x: isl.x, y: isl.y + 60 };
    return { x: isl.x, y: Math.round(1000 - (g.y - g.h * (g.big ? 1.9 : 1.15))) };
  }
  function winDuck(rec) {
    var el = rec.el; el.classList.add('out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, reduced() || instant() ? 0 : 320);
  }
  /** every token on the field: units, the gate guards, the two Generals on their Camps, the dropped sacks */
  function entities() {
    var ds = S.ds, G = TR(), out = [], sel = S.sel, rs = S.rs, plan = S.phase === 'live' && !rs.over;
    var wingSet = null, aimC = S.aim ? S.aim.cid : null, grpSet = {}, boxSet = {};
    if (sel.wing && plan) { wingSet = {}; wingIds(rs, ME, sel.wing, sel.type, true).ids.forEach(function (id) { wingSet[id] = 1; }); }
    // ADDENDUM 21: the selected squad (box selection) and the live box under the finger
    if (plan && sel.ids) sel.ids.forEach(function (id) { grpSet[id] = 1; });
    if (plan && S.boxIds) S.boxIds.forEach(function (id) { boxSet[id] = 1; });
    // ADDENDUM 18: while deploying, a unit still in the hand is not on the field, and the enemy army stays under the veil
    var deploying = S.phase === 'deploy', veiled = deploying || !!S.veiled;
    var v9 = !!S.v9, fog = v9 && !deploying;
    ds.units.forEach(function (u) {
      if (u.placed === false || u.x == null) return;
      if (veiled && u.side !== ME) return;
      if (fog && u.side !== ME && !seen9(u)) return;                   // V9: an enemy hidden in a forest is not drawn at all
      var mine = u.side === ME, size = tokPx(u.type);
      var cann = u.type === 'cannon' ? u : (u.type === 'gunner' ? G.unit(ds, u.cannon) : null);
      var selNow = plan && mine && (sel.unit === u.id || (wingSet && wingSet[u.id]) || grpSet[u.id] || boxSet[u.id] || S.fireSel === u.id || (cann && (S.fireSel === cann.id || aimC === cann.id || sel.unit === cann.id || grpSet[cann.id])));
      var c = { size: size, sel: selNow, free: plan && mine && G.mobile(u) && !G.carrying(u) && !G.fresh(ds, u) && inContact(ds, u.id),
        fresh: G.fresh(ds, u), dim: !!(plan && mine && wingSet && !wingSet[u.id] && !(cann && wingSet[cann.id])),
        reload: u.type === 'cannon' && G.canFire(rs, u.id) === 'reload' && mine, angle: u.type === 'cannon' ? (S.aimAngle[u.id] || restAng(u)) : 0 };
      var e = { id: u.id, kind: 'unit', type: u.type, side: u.side, x: u.x, y: u.y, size: size, o: tokenOpts(u, c),
        state: u.type === 'cannon' ? G.cannonState(ds, u) : null, bought: (u.spawnRound | 0) > 0,
        // ADDENDUM 21: no per-turn budget — every figure is commandable each turn (no «spent» dimming). Shown instead: the
        // squad tag (engine u.group or the selected box squad), and the hold badge of a move order (u.order.hold turns left)
        grp: mine && u.type !== 'gunner' ? (u.group || (grpSet[u.id] ? 'sel' : null)) : null, gsel: !!(grpSet[u.id] || boxSet[u.id]),
        hold: mine && !deploying ? holdOf(G.unit(rs, u.id) || u) : null };
      if (v9) {
        // V9: the group General's star, the group outline, «under the canopy», the indefinite hold (a flag marks the point)
        var ru = G.unit(rs, u.id) || u;
        e.star = mine && u.type !== 'gunner' && starOf9(ru);
        e.g9 = mine && u.type !== 'gunner' && ru.group ? ru.group : null;
        e.gname = e.star || lblHolder9(ru) ? grpName9(ru) : null;   // owner V10 (set 5): the group's name, shown once over its General (owner: kept while any member lives)
        e.canopy = fog && !!forestAt(u.x, u.y);
        e.held = mine && held9(ru);
        e.grp = null; e.hold = null;
      }
      e.o.label = T('tr.unit.' + (u.type === 'gunner' ? 'gunner' : u.type));
      if (e.state === 'silenced') e.o.wrecked = true;                 // no gunners: the wreck look (a slumped barrel, a flat wheel)
      out.push(e);
    });
    // wrecked cannons stay on the field as scenery (no hit box, no card)
    (S.wrecks || []).forEach(function (w) {
      var sz = tokPx('wreck');
      out.push({ id: w.id, kind: 'wreck', type: 'cannon', side: w.side, x: w.x, y: w.y, size: sz, o: { type: 'cannon', side: w.side, army: army(w.side), gunner: false, wrecked: true, sunk: !!w.sunk, angle: w.angle || 0, size: sz } });
    });
    // owner V10: the weapon-remains of fallen warriors — render-only scenery (no hit box, no card, never blocks a march)
    (S.debris || []).forEach(function (w) {
      var sz = tokPx('debris');
      out.push({ id: w.id, kind: 'debris', type: 'debris', side: w.side, x: w.x, y: w.y, size: sz, o: { w: w.w, side: w.side, size: sz } });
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
    // a unit inside a fort is drawn at its yard / gate (never on the building), spread along the gate line. It eases into that
    // block as it walks from the rim to the yard (and out of it as it leaves), so crossing the rim is never a jump
    var inFort = {};
    out.forEach(function (e) {
      if (e.kind !== 'unit') return;
      var isl = G.islandAt(ds, e);
      if (!isl) return;
      var dy0 = dist(isl.yards[e.side] || isl, isl), span = Math.max(8, isl.r - dy0);
      e.fw = clamp((isl.r - dist(e, isl)) / span, 0, 1);
      e.ex = e.x; e.ey = e.y;
      var key = isl.id + ':' + e.side; (inFort[key] = inFort[key] || { isl: isl, list: [] }).list.push(e);
    });
    Object.keys(inFort).forEach(function (key) {
      var f = inFort[key], gt = f.isl.gates[f.list[0].side], n = f.list.length, dy = f.list[0].side === 'p1' ? -14 : 14;
      // the block's order: who came first (engine uid), so a figure walking in takes the next place and the others stay put
      var uidOf = function (e) { var u = G.unit(ds, e.id); return u && u.uid != null ? u.uid : 0; };
      f.list.sort(function (a, b) { return uidOf(a) - uidOf(b) || (a.id < b.id ? -1 : 1); });
      // r3: a small block at the gate (≤ 3 abreast, a second row toward the own side) instead of one long line that ran off the
      // mound onto the castle or off the field edge
      var exf = 10 / (S.sx || S.s), eyf = 10 / S.s, big = 0;
      f.list.forEach(function (e) { big = Math.max(big, e.size * (e.type === 'foot' ? 0.75 : 1)); });
      var cols = Math.min(n, 3), cwf = big * 0.8 * exf, rh = big * 0.5 * eyf;
      f.list.forEach(function (e, i) {
        var r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols), hw = e.size * 0.6 * exf;
        var bx = clamp(gt.x + (c - (inRow - 1) / 2 + (r % 2 ? 0.3 : 0)) * cwf, hw, 600 - hw);
        var by = gt.y + dy + (f.list[0].side === 'p1' ? -1 : 1) * r * rh;
        e.x = e.ex + (bx - e.ex) * e.fw; e.y = e.ey + (by - e.ey) * e.fw;
      });
    });
    Object.keys(inFort).forEach(function (key) { inFort[key].list.forEach(function (e) { e.inFort = inFort[key].isl.id; }); });
    ['p1', 'p2'].forEach(function (sd) {
      if (veiled && sd !== ME) return;
      var c = ds.camps[sd], sp = ART().campSpot ? ART().campSpot(sd) : c, sz = tokPx('general');
      if (deploying) sp = { x: c.x, y: c.y };                         // the deployment board: the General on his own cell
      var sortie = !deploying && !!c.out && !c.fallen;                 // V13 COMMANDER: the General rode out with his guard
      if (sortie) sp = { x: c.x, y: c.y };
      // merge pass: with a Ставка the General stands INSIDE its palisade ring — feet in front of the tent door, behind the front
      // stakes (ART().hqGeneral; applied after homeOut, which takes the formation's step from his campSpot line)
      var gl = !sortie && !deploying && ds.structs && ART().hqGeneral ? (1000 - ART().hqGeneral(sd) + 5 * sz / (S.s || 6)) - sp.y : 0;
      out.push({ id: sd + ':K', kind: 'general', type: 'general', side: sd, x: sp.x, y: sp.y, size: sz, fallen: !!c.fallen, lift: gl, out: sortie,
        o: { type: 'general', side: sd, army: S.rs.cfg.armies[sd], slot: 'K', size: sz, hp: c.hp, hpMax: (K().HP || {}).camp || 3, label: T('tr.camp'),
          guard: sortie ? (c.guard || 0) : 0, sel: sd === ME && !!S.selGen } });
    });
    if (deploying) {
      // the deployment board: every own figure stands exactly on its cell (no General-line step, no pile-up passes)
      out.forEach(function (e) { if (e.kind === 'unit') { e.home = true; e.dep = true; if (e.o) e.o.defend = false; } });
    } else {
      homeOut(out);
      crewOut(out);
      spreadOut(out);
      out.forEach(function (e) { if (e.kind === 'general' && e.lift) e.y += e.lift; });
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
      out.forEach(function (e) { if (e.kind === 'general' && e.side === sd && !e.out) g = e; });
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
    var D = DPu(), W = (K().FIELD || {}).w || 600, H = (K().FIELD || {}).h || 1000;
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
    freeSpots(mov.concat(fix.filter(function (f) { return f.kind === 'unit' && f.inFort && !(f.fw < 1) && f.type !== 'cannon' && f.type !== 'gunner'; })),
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
    // a figure never steps onto a fort's building; outside its own fort it keeps off the fort's ground as well. Only a spot it
    // MOVES TO pays this: a figure the engine walks past a fort (around it, along its rim) is not shoved off on screen — that
    // shove (to the cheapest of 40 ring spots, re-picked every frame) made figures near the castle jump about and swap sides
    isl = isl || [];
    function islandCost(e, x, y) {
      var c = 0;
      isl.forEach(function (I) {
        var d = Math.sqrt((x - I.x) * (x - I.x) + (y - I.y) * (y - I.y));
        if (d < I.r * 0.55) c += 1;
        else if (e.inFort === I.id) { if (d > I.r * 1.2) c += 0.6; }      // a fort's own men stay by its gate
        else if (d < I.r) c += 0.6;                                       // nobody else stands on a fort
      });
      return c;
    }
    // the same rule while fresh and after (no jump next turn); the order is the stable id order of mov
    mov.forEach(function (e) {
      var b0 = vbox(e, ex, ey), c0 = cover(e, b0) + (e.inFort || e.bought ? islandCost(e, e.x, e.y) : 0), lim = e.bought ? 0.15 : e.inFort ? 0.35 : 0.4;   // a bought figure: a free spot; others: true pile-ups only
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
  var PAUSE_IC = '<svg class="tr-ic" width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><rect x="1.4" y="1" width="2.6" height="8" rx="1" fill="currentColor"/><rect x="6" y="1" width="2.6" height="8" rx="1" fill="currentColor"/></svg>';
  var LANE_IC = '<svg class="tr-ic" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10.4V2.2M2.6 5.4L6 2l3.4 3.4" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  /** a squad's colour (engine 'g<n>' → a fixed palette; the UI box squad white) */
  var GRP_COL = ['#4FD1FF', '#FFB347', '#9BE15D', '#FF7AD9', '#B79CFF', '#FFE45C'];
  function grpColor(g) { var m = /(\d+)/.exec(String(g)); return g === 'sel' || !m ? '#FFFFFF' : GRP_COL[(+m[1] - 1 + GRP_COL.length * 8) % GRP_COL.length]; }
  /** the hold badge of a figure: the turns its move order still holds (u.order.hold), 0 = a plain standing move on an older
      engine (the pause icon alone), null = no badge */
  function holdOf(u) {
    var o = u && u.order; if (!o) return null;
    if (o.holdMs != null) { var sec = Math.ceil(o.holdMs / 1000); return sec > 0 ? sec : null; }   // ADDENDUM 22: seconds left
    if (o.hold != null) return o.hold > 0 ? o.hold : null;
    return o.kind === 'move' ? 0 : null;
  }
  function svgFor(e) {
    var a = ART();
    if (e.kind === 'gate') return a.guard(e.o);
    if (e.kind === 'debris') return a.debris ? a.debris(e.o) : '';
    if (e.kind === 'sack') return a.sack(e.o);
    // ADDENDUM 27 C: the head flag's cloth rides over the token as its own HTML box (it flutters on the compositor)
    if (a.tokenParts && (e.kind === 'unit' || e.kind === 'general')) { var tp = a.tokenParts(Object.assign({}, e.o, { flagLayer: true })); return tp.svg + tp.cloth; }
    return a.token(e.o);
  }
  /* ---------------------------------------------------------------- ADDENDUM 27 C: liveliness (facing, breath, HP bar, fight FX,
     comic bubbles) — the pure parts and the tiny FX live in js/ui-treasure-life.js (BC.trlife) */
  /** may this figure turn to face where it goes / whom it fights? (not a gun, its gunner beside it, a General, a guard, a sack) */
  function canFace(e) { return !!e && e.kind === 'unit' && e.type !== 'cannon' && e.type !== 'gunner'; }
  /** the HP bar fill of a drawn entity (0..1) or null (no bar): every unit and the General; a cannon and its gunner share one
      bar on the gun (one gunner expected: a dead gunner shows as the missing part) */
  function hpOf(e) {
    var L = LIFE(); if (!L || !e || !e.o) return null;
    if (e.kind === 'general') return e.fallen ? null : L.hpFrac(e.o.hp, e.o.hpMax);
    if (e.kind !== 'unit' || e.type === 'gunner') return null;
    if (e.type === 'cannon') {
      var gs = S.ds.units.filter(function (g) { return g.type === 'gunner' && g.cannon === e.id; }), list = [[e.o.hp, e.o.hpMax]], gm = hpMax('gunner');
      gs.forEach(function (g) { list.push([g.hp, gm]); });
      for (var i = gs.length; i < Math.max(1, (K().GUNNER || {}).per || 1); i++) list.push([0, gm]);
      return L.groupFrac(list);
    }
    return L.hpFrac(e.o.hp, e.o.hpMax);
  }
  function renderHp(d, e) {
    var f = hpOf(e);
    if (f == null) { if (d.hp) { if (d.hp.parentNode) d.hp.parentNode.removeChild(d.hp); d.hp = null; d.hpF = null; } return; }
    if (!d.hp) {
      d.hp = h('i.tr-hp', { 'data-testid': 'tr-hp-' + e.id, 'aria-hidden': 'true' });
      d.hpFill = h('i.tr-hp-f'); d.hpW = h('i.tr-hp-w');
      d.hp.appendChild(d.hpFill); d.hp.appendChild(d.hpW); d.el.appendChild(d.hp);
    }
    if (d.hpF === f) return;
    var drop = d.hpF != null && f < d.hpF;
    d.hpF = f;
    d.hpFill.style.transform = 'scaleX(' + f + ')';
    d.hp.classList.toggle('full', f >= 1);
    d.hp.dataset.f = String(f);
    if (drop && d.hpW.animate && !reduced() && !S.fast) { try { d.hpW.animate([{ opacity: 0 }, { opacity: 0.95, offset: 0.25 }, { opacity: 0 }], { duration: 280, easing: 'ease-out' }); } catch (x) { /* no WAAPI */ } }
  }
  /** turn figure d toward screen x for a while (a melee foe, a shot's target): forced through the hysteresis */
  function faceToward(d, x, ms) {
    if (!d || !canFace(d.e) || x == null) return;
    var dx = x - d.cx; if (Math.abs(dx) < 2) return;
    d.flock = { dir: dx < 0 ? -1 : 1, until: now() + (ms || ((LIFE() || {}).FACE || {}).lockMs || 1400) };
  }
  /** the unit vector pointing from figure `from` to figure d (a knock-back / a fall goes that way); a plain sideways fall without one */
  function awayFrom(d, from) {
    if (!d) return { x: 1, y: 0 };
    if (!from || from === d) return { x: d.flip ? 1 : -1, y: 0.2 };     // falls backwards, away from where it faces
    var x = d.cx - from.cx, y = d.cy - from.cy, l = Math.sqrt(x * x + y * y);
    return l > 0.5 ? { x: x / l, y: y / l } : { x: 1, y: 0 };
  }
  /** a fight's small FX: a dust puff at a charging rider's feet at once; at the contact (tImp ms) a small white star between the
      two fighters, nearer the defender. Skipped when fast / reduced. */
  function fightFx(e, dA, dD, tImp) {
    var L = LIFE(); if (!L || !S || !S.over || S.fast || reduced() || !dA) return;
    var tok = S.tok, uA = dA.e;
    if (uA && uA.type === 'horse') L.dust(S.over, dA.cx, dA.cy - dA.size * 0.06, dA.size * 0.9, dD ? (dD.cx > dA.cx ? 1 : -1) : 0);
    if (!dD) return;
    setTimeout(function () {
      if (!S || S.tok !== tok) return;
      var x = dA.cx + (dD.cx - dA.cx) * 0.62, y = dA.cy + (dD.cy - dA.cy) * 0.62 - Math.min(dA.size, dD.size) * 0.42;
      L.spark(S.over, x, y, clamp(Math.min(dA.size, dD.size) * 0.5, 12, 24));
    }, Math.max(0, tImp - 20));
  }
  /** one frame of facing for figure d at time t (no DOM read: the smoothed engine motion, or a fight / shot lock) */
  function faceFrame(d, t) {
    var L = LIFE(); if (!L || !d.fst || !canFace(d.e)) return;
    var lk = d.flock && d.flock.until > t ? d.flock : null;
    var dir = lk ? L.faceStep(d.fst, lk.dir, t, { force: true }) : L.faceStep(d.fst, L.moveWant(d.mvx || 0, d.mvy || 0), t);
    var fl = dir !== d.fbase;
    if (fl !== !!d.flip) { d.flip = fl; d.el.classList.toggle('flip', fl); }
  }
  function renderTokens() {
    if (!S) return;
    var list = entities(), seen = {};
    list.forEach(function (e) {
      seen[e.id] = 1;
      var d = S.dom[e.id];
      if (!d) {
        var art = h('div.tr-u-art');
        // ADDENDUM 27 C: fig (walk bob, lift, actions) › face (the facing flip) › bre (the idle breath) › art
        var bre = h('div.tr-u-bre', art), face = h('div.tr-u-face', bre);
        var fig = h('div.tr-u-fig', face);
        var el = h('div.tr-u', { 'data-id': e.id, 'data-kind': e.kind, 'data-type': e.type, 'data-side': e.side, 'data-testid': 'tr-u-' + e.id }, fig);
        d = { el: el, fig: fig, art: art, img: fig, key: '', id: e.id, cue: null, isNew: true };
        var LF = LIFE();
        if (LF) {
          var ph = LF.phase(e.id);
          el.style.setProperty('--bd', ph.bd + 'ms'); el.style.setProperty('--bdl', ph.bdl + 'ms');
          el.style.setProperty('--fd', ph.fd + 'ms'); el.style.setProperty('--fdl', ph.fdl + 'ms');
          d.fbase = e.side === 'p2' ? -1 : 1; d.fst = LF.faceInit(d.fbase); d.mvx = 0; d.mvy = 0;
        }
        S.dom[e.id] = d; S.tokL.appendChild(el);
      }
      var p = px(e.x, e.y);
      // ADDENDUM 27 C: the smoothed on-screen motion (each engine sync) that the facing reads
      if (d.tx != null && !d.isNew) { d.mvx = (d.mvx || 0) * 0.6 + (p.x - d.tx); d.mvy = (d.mvy || 0) * 0.6 + (p.y - d.ty); }
      // ADDENDUM 22: in the live battle a known figure glides to its new spot (glide(), every frame); a new one, the deployment
      // and the end screen snap
      var gl = S.raf && (S.phase === 'live' || S.phase === 'over') && d.cx != null && !d.isNew && !S.fast && d.size === e.size;
      d.tx = p.x; d.ty = p.y; d.e = e;
      if (d.size !== e.size) { d.size = e.size; d.el.style.width = e.size + 'px'; d.el.style.height = e.size + 'px'; }
      if (!gl) { d.cx = p.x; d.cy = p.y; placeTok(d); }
      d.el.dataset.side = e.side;
      d.el.dataset.type = e.type;
      var key = JSON.stringify(e.o);
      if (key !== d.key) { d.key = key; d.art.innerHTML = svgFor(e); }
      renderHp(d, e);                                                 // ADDENDUM 27 C: the always-on thin HP bar
      var hn = e.o && e.o.heroName;                                   // owner «герои — все»: the officer's name over his crown
      if (hn) { if (!d.nm) { d.nm = h('div.tr-u-nm'); d.el.appendChild(d.nm); } if (d.nm.textContent !== hn) d.nm.textContent = hn; }
      else if (d.nm) { d.nm.parentNode && d.nm.parentNode.removeChild(d.nm); d.nm = null; }
      d.el.classList.toggle('has-nm', !!hn);
      d.el.classList.toggle('mine', e.side === ME);
      d.el.classList.toggle('sel', !!(e.o && e.o.sel));
      // not in this wing's order: tinted (saturate + brightness) at full opacity — never ghosted
      d.el.classList.toggle('dim', !!(e.o && e.o.dim));
      d.el.classList.toggle('gsel', !!e.gsel);                        // ADDENDUM 21: a member of the selected squad
      if (S.v9) tok9(d, e);                                           // V9: star · group outline · canopy · held
      d.el.classList.toggle('fallen', !!e.fallen);                    // ADDENDUM 19: a fallen General stays, greyed, on his Camp
      d.el.classList.toggle('dep', !!e.dep);                          // ADDENDUM 18: a figure you may still move on the board
      d.el.classList.toggle('picked', !!(e.dep && S.dep && S.dep.pick === e.id));
      d.el.classList.toggle('lifted', !!(S.dep && S.dep.drag && S.dep.drag.id === e.id));
      // the small cues, minimal: an anchor when a cannon can no longer move, a cross when silenced, an hourglass on your
      // freshly bought figure (it acts next turn)
      var st = e.state || (e.o && e.o.fresh && e.side === ME && S.phase === 'live' ? 'fresh' : '');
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
      // ADDENDUM 21: the squad colour tag, the hold badge (a drawn pause + the turns left), the lane arrow while deploying
      var gk = e.grp || '';
      if ((d.el.dataset.grp || '') !== gk) {
        d.el.dataset.grp = gk;
        if (d.gtag && d.gtag.parentNode) d.gtag.parentNode.removeChild(d.gtag);
        d.gtag = null;
        if (gk) { d.gtag = h('i.tr-gtag', { 'data-testid': 'tr-gtag-' + e.id }); d.gtag.style.background = grpColor(gk); d.el.appendChild(d.gtag); }
      }
      var hk = e.hold == null ? '' : String(e.hold);
      if ((d.el.dataset.hold || '') !== hk) {
        d.el.dataset.hold = hk;
        if (d.hold && d.hold.parentNode) d.hold.parentNode.removeChild(d.hold);
        d.hold = null;
        if (hk) {
          d.hold = h('i.tr-hold', { 'data-testid': 'tr-hold-' + e.id, title: e.hold > 0 ? T('tr.cmd.holdLeft', { n: e.hold }) : T('tr.cmd.holdS') });
          d.hold.innerHTML = PAUSE_IC + (e.hold > 0 ? '<b>' + e.hold + '</b>' : '');
          d.el.appendChild(d.hold);
        }
      }
      // ADDENDUM 16/22: the reload ring on every cannon / archer (from u.firedT and the reload knob); yours shows a full green
      // ring when it is ready to aim. Updated only when its sixteenth changes (a CSS variable, no relayout)
      var rk = '';
      if (e.kind === 'unit' && (e.type === 'cannon' || e.type === 'archer') && S.phase !== 'deploy' && e.state !== 'silenced') {
        var wu = TR().unit(S.rs, e.id), fr = wu ? reloadFrac(wu) : 1;
        rk = fr >= 1 ? (e.side === ME ? 'ready' : '') : String(Math.floor(fr * 16) / 16);
      }
      if ((d.rlK || '') !== rk) {
        d.rlK = rk;
        if (!rk) { if (d.rl && d.rl.parentNode) d.rl.parentNode.removeChild(d.rl); d.rl = null; }
        else {
          if (!d.rl) { d.rl = h('i.tr-rl', { 'data-testid': 'tr-rl-' + e.id, 'aria-hidden': 'true' }); d.el.appendChild(d.rl); }
          d.rl.classList.toggle('ready', rk === 'ready');
          if (rk !== 'ready') d.rl.style.setProperty('--p', rk);
        }
      }
      // JUDGE §2.4: the «личный приказ» pip — your figure follows its own order (a drag), not its flank's command
      var ppOn = e.kind === 'unit' && e.side === ME && S.phase === 'live' && e.type !== 'gunner' && personalOrder(e.id);
      if (!!d.pp !== ppOn) {
        if (ppOn) { d.pp = h('i.tr-pp', { 'data-testid': 'tr-pp-' + e.id, title: T('tr.flank.personal') }); d.el.appendChild(d.pp); }
        else { if (d.pp && d.pp.parentNode) d.pp.parentNode.removeChild(d.pp); d.pp = null; }
      }
      var lane = e.dep && e.kind === 'unit' && e.type !== 'gunner' ? laneOf(e.x) : '';
      if ((d.el.dataset.lane || '') !== lane) {
        d.el.dataset.lane = lane;
        if (d.lane && d.lane.parentNode) d.lane.parentNode.removeChild(d.lane);
        d.lane = null;
        if (lane) { d.lane = h('i.tr-lane-ar.lane-' + lane, { 'data-testid': 'tr-lane-ar-' + e.id, title: T('tr.lane.' + lane) }); d.lane.innerHTML = LANE_IC; d.el.appendChild(d.lane); }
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
    if (S.v9 && S.act9Id && !S.dom[S.act9Id]) menuHide9();          // V9: the figure the list belonged to is gone
    S.V.state = shimState();
  }
  /** ADDENDUM 21: the standing orders, drawn quietly — a short dotted line from the figure toward its target / cell (never a
      long arrow across the field) and a ring at the target's feet or a soft square on the held cell; the enemy's last moves as
      faint ghosts; the live drag preview (the reach grid) on top */
  function renderPlan() {
    if (!S) return;
    var A8 = ART(), frags = [], rs = S.rs, G = TR();
    if (S.phase === 'live' && !rs.over) {
      var dragIds = S.ptr && S.ptr.drag ? S.ptr.drag.ids || [] : [], rings = {};
      rs.units.forEach(function (u) {
        if (u.side !== ME || !u.order || u.type === 'gunner' || dragIds.indexOf(u.id) >= 0) return;
        var d = S.dom[u.id]; if (!d) return;
        var o = u.order, from = vbS(d.cx, d.cy), quiet = S.sel.unit !== u.id && !(S.sel.ids && S.sel.ids.indexOf(u.id) >= 0);
        if (o.target) {
          var tid = dispId(o.target, ME), te = S.dom[tid] ? S.dom[tid].e : null, tp = null, fort = /^(gate|fort):/.test(o.target);
          if (fort) te = { kind: 'gate', island: o.target.split(':')[1], id: o.target };
          try { tp = G.targetPoint(rs, ME, o.target); } catch (e) { tp = null; }
          if (!tp && !te) return;
          var kind = fort ? 'fort' : 'attack';
          frags.push(dots(from, targetSpot(tp || { x: u.x, y: u.y }, te), 'tr-dot ' + (fort ? 'fort' : 'atk') + (quiet ? ' q' : ''), 120));
          if (!rings[o.target]) { rings[o.target] = 1; frags.push(targetRing(tp || { x: u.x, y: u.y }, te, kind + ' stand' + (quiet ? ' q' : ''))); }
        } else if (o.to) {
          var c = cellOf(o.to);
          frags.push(dots(from, vb(S.v9 ? o.to : c), 'tr-dot mine' + (quiet ? ' q' : ''), 120));
          if (!S.v9) frags.push(cellRect(c, 'tr-reach held' + (quiet ? ' q' : '')));   // V9: a flag marks the hold point instead
        } else if (o.kind === 'loop') {
          var isl = G.island(rs, o.island); if (isl) frags.push(dots(from, vb(isl.yards[ME]), 'tr-dot mine q', 120));
        }
      });
    }
    (S.ghosts || []).forEach(function (g) { frags.push(A8.path({ points: g.points, reach: 0, side: g.side, ghost: true })); });
    if (S.preview) frags = frags.concat(S.preview);
    S.planL.innerHTML = frags.length ? A8.overlay(frags) : '';
    if (S.v9) { renderFlags9(); renderWorks9(); }
  }

  /* ---------------------------------------------------------------- pointer input */
  function bindPointer() {
    var st = S.stage;
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', onCancel);
    st.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    S.box.addEventListener('pointerdown', function (e) { if (e.target === S.box || e.target === S.coach || e.target === S.banner) { if (S.phase !== 'live') skip(); } });
  }
  function local(e) { var r = S.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /** the figure's hit centre: a little above the unit point (the body, not the feet) */
  function hitC(d) { return { x: d.cx, y: d.cy - d.size * (d.e && d.e.kind === 'sack' ? 0 : 0.14) }; }
  function hitR(d) { return Math.max(UIK().hitPx / 2, d.size * 0.48); }
  /** the token under a stage point: {own: my unit} / {any: anything} / {target: an enemy unit, a gate facing me, the enemy Camp} */
  function hitAt(p, what) {
    var best = null, bd = Infinity, bR = 0, G = TR();
    Object.keys(S.dom).forEach(function (id) {
      var d = S.dom[id], e = d.e; if (!e || d.dying || e.kind === 'wreck' || e.kind === 'debris') return;
      var c = hitC(d), dd = dist(c, p);
      if (dd > hitR(d) || dd >= bd) return;
      bR = hitR(d);
      if (what === 'own' && !(e.kind === 'unit' && e.side === ME)) return;
      if (what === 'target') {
        if (e.kind === 'unit' && e.side === ME) return;
        if (e.kind === 'gate' && e.facing !== ME) return;
        if (e.kind === 'general' && e.side === ME) return;
        if (e.kind === 'sack') return;
      }
      bd = dd; best = e;
    });
    // V14 «показываю на башни — не выделяются»: the gunners / archers standing at a tower or the Ставка stole every tap on the
    // building. A tap on a tower's / Ставка's drawn body now targets the BUILDING unless it lands squarely on a figure (inner half)
    if (best && what === 'target' && bd > bR * 0.5) { var sb = structHit9(fromStage(p.x, p.y, S.s, S.sx)); if (sb) return sb; }
    if (!best && what === 'target') {                                 // an island itself (not mine) = its gate on my side
      var pt = fromStage(p.x, p.y, S.s, S.sx);
      // owner V12 «атака по башне / замку»: the enemy's standing cannon towers + Ставка are NOT in S.dom — make them tappable
      // attack targets directly (return even a shielded Ставка so attack9 can explain «снеси башню сначала»)
      var sbd = Infinity;
      structRows(S.ds).forEach(function (x) {
        if (x.side === ME || x.down) return;
        // owner V12 «не могу нажать на башню»: the tower / Ставка sprite is drawn stepped off its engine spot (art ST_STEP + ST_K
        // in art-treasure stAt()), so a tap on the VISIBLE body lands well off (x,y). Test the drawn body box, not the engine point.
        // Centres (field-Y) and extents are measured from the rendered sprite: p2 tower −37 / p1 tower +45, p2 Ставка −61 / p1 +7.
        var cy = x.kind === 'hq' ? (x.side === 'p2' ? x.y - 61 : x.y + 7) : (x.side === 'p2' ? x.y - 37 : x.y + 45);
        var hw = x.kind === 'hq' ? 82 : 46, hh = x.kind === 'hq' ? 40 : 66;
        if (Math.abs(pt.x - x.x) > hw || pt.y < cy - hh || pt.y > cy + hh) return;
        var dd = Math.abs(pt.y - cy) + Math.abs(pt.x - x.x);
        if (dd < sbd) { sbd = dd; best = { id: x.id, kind: 'struct', side: x.side }; }
      });
      var isl = !best && G.islandAt(S.rs, pt);
      if (isl && isl.owner !== ME) best = { id: 'gate:' + isl.id + ':' + ME, kind: 'gate', island: isl.id, side: 'npc', facing: ME };
      var cp = S.rs.camps[FOE];
      if (!best && dist(pt, cp) <= 80) best = { id: FOE + ':K', kind: 'general', side: FOE };
    }
    return best;
  }
  /** the enemy tower / Ставка whose drawn body holds field point pt (same boxes as hitAt's struct pass), or null */
  function structHit9(pt) {
    var best = null, sbd = Infinity;
    structRows(S.ds).forEach(function (x) {
      if (x.side === ME || x.down) return;
      var cy = x.kind === 'hq' ? (x.side === 'p2' ? x.y - 61 : x.y + 7) : (x.side === 'p2' ? x.y - 37 : x.y + 45);
      var hw = x.kind === 'hq' ? 82 : 46, hh = x.kind === 'hq' ? 40 : 66;
      if (Math.abs(pt.x - x.x) > hw || pt.y < cy - hh || pt.y > cy + hh) return;
      var dd = Math.abs(pt.y - cy) + Math.abs(pt.x - x.x);
      if (dd < sbd) { sbd = dd; best = { id: x.id, kind: 'struct', side: x.side }; }
    });
    return best;
  }
  /** V14: the targeted tower / Ставка lights up (its sprite parts glow red for a moment) */
  function structHint9(id) {
    if (typeof document === 'undefined' || !S.box) return;
    var els = S.box.querySelectorAll('[data-struct="' + id + '"]');
    Array.prototype.forEach.call(els, function (el) {
      el.classList.remove('tg9'); void el.offsetWidth; el.classList.add('tg9');
      setTimeout(function () { try { el.classList.remove('tg9'); } catch (e) { /* gone */ } }, 900);
    });
  }
  /** the engine target string of a hit entity */
  function targetOf(e) {
    if (!e) return null;
    if (e.kind === 'gate') return 'gate:' + e.island;
    if (e.kind === 'general') return 'camp:' + e.side;
    if (e.kind === 'struct') return e.id;                             // owner V12: a tower / Ставка attack target ('tower:p2:L' / 'hq:p2')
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
    // AI BATTLE: the field is fully interactive like BASH BATTLE — tap a unit to direct it, deploy from the tray; the lane rail /
    // STOP ride on top. Only swallow a field tap that lands on the rail or the open radial (those handle their own clicks).
    if (S.aib && e.target && ((S.aib.rail && S.aib.rail.contains(e.target)) || (S.aib.radial && !S.aib.radial.hidden && S.aib.radial.contains(e.target)) || (S.aib.tray && S.aib.tray.contains(e.target)))) return;
    // owner V11: a spell is armed → a tap on the field casts it at that point (the tray handles its own taps, guarded above)
    if (S.aib && S.aib.arm && S.phase === 'live' && !S.rs.over) {
      var sp = local(e), sfp = fromStage(sp.x, sp.y, S.s, S.sx);
      try { e.preventDefault(); } catch (x) { /* passive */ }
      aibSpellCast(sfp);
      return;
    }
    if (S.phase === 'deploy') { depDown(e); return; }
    if (S.phase === 'reveal') return;
    if (S.phase !== 'live') { skip(); return; }
    if (S.ptr) return;
    if (S.opill && e.target && S.opill.contains && S.opill.contains(e.target)) return;   // «Снять приказ» handles its own tap
    if (S.act9 && e.target && S.act9.contains && S.act9.contains(e.target)) return;      // V9: the action list handles its own tap
    var p = local(e), own = hitAt(p, 'own'), any = hitAt(p, 'any');
    quiet();
    S.ptr = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: now(), own: own, any: any, mode: 'down', holdT: 0 };
    try { S.stage.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ }
    // ADDENDUM 16: a LONG-PRESS on your cannon / archer = aim mode (the power meter); a quick drag = the command (below)
    var wid = weaponOf(own), why0 = wid ? TR().canFire(S.rs, wid) : 'unit';
    if (wid && (why0 == null || why0 === 'reload')) {
      var P = S.ptr;
      P.holdT = setTimeout(function () { if (S && S.ptr === P && P.mode === 'down') startAim(wid); }, UIK().aimHoldMs);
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
      // ADDENDUM 21: a drag from your figure commands it (or its squad); a drag from the ground draws the squad box
      if (Math.sqrt(dx * dx + dy * dy) > UIK().dragPx) { clearTimeout(P.holdT); if (P.own) beginDrag(); else beginBox(); }
    }
    if (P.mode === 'drag') updateDrag();
    else if (P.mode === 'box') updateBox();
  }
  function onUp(e) {
    if (!S || !S.ptr || e.pointerId !== S.ptr.id) return;
    var P = S.ptr; S.ptr = null;
    clearTimeout(P.holdT);
    try { S.stage.releasePointerCapture(e.pointerId); } catch (x) { /* fine */ }
    if (P.dep) { if (S.phase === 'deploy') depUp(P, e); return; }
    if (P.mode === 'aim') { endAim(P); return; }
    if (P.mode === 'drag') { endDrag(P); return; }
    if (P.mode === 'box') { endBox(P); return; }
    if (P.mode === 'down') tap(P);
  }
  function onCancel(e) {
    if (!S || !S.ptr || e.pointerId !== S.ptr.id) return;
    if (S.ptr.dep) { S.ptr = null; if (S.dep && S.dep.drag) depDragEnd(null, true); return; }
    clearTimeout(S.ptr.holdT); S.ptr = null; S.preview = null;
    if (S.boxEl && S.boxEl.parentNode) S.boxEl.parentNode.removeChild(S.boxEl); S.boxIds = null; S.boxKey = '';
    if (S.aim) cancelAim();
    S.aimL.innerHTML = ''; hidePlate(); renderTokens(); renderPlan();
  }
  function tap(P) {
    if (S.v9) { tap9(P); return; }                                     // V9: select / double-tap commands (ADDENDUM 29 §6)
    var any = P.any, t = now();
    if (S.buySel && S.phase === 'live') {
      // ADDENDUM 27 A1: a tap in your half lands on the nearest free cell of your rows (further up it disarms the card)
      var bp = fromStage(P.x, P.y, S.s, S.sx), bt = S.buySel, cell = (ENG.zoneCell(bp) || nearZone(bp)) ? ENG.dropCell(null, bp) : null, row = rowOf(bt), why = ENG.buyWhy(bt, row ? row.pay : null, cell);
      if (cell && !why) { buyAt(bt, cell); return; }
      S.buySel = null; markTiles(); renderZone(); renderCmd();
      if (cell) { sound('miss'); toast(T('tr.reject.' + why)); }
      return;
    }
    // double-tap on anything → its character card (never in V9: tap() hands V9 to tap9 above)
    if (S.lastTap && any && S.lastTap.id === any.id && t - S.lastTap.t <= UIK().dblMs && Math.abs(P.x - S.lastTap.x) <= 26 && Math.abs(P.y - S.lastTap.y) <= 26) {
      S.lastTap = null; hideOrderPill(); openCard(any); return;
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
    hideOrderPill();
    if (P.own) {
      var cid = cannonOf(P.own), id = cid || P.own.id, ids = groupIds(S.rs, id);
      sound('tap');
      S.sel.wing = null;
      if (ids.length > 1) {
        // a squad member: the whole squad is selected (drag any of them to command all)
        S.sel.ids = ids; S.sel.unit = null; S.fireSel = null; S.aimL.innerHTML = '';
      } else if (S.sel.unit === id) { S.sel.unit = null; S.sel.ids = null; S.fireSel = null; S.aimL.innerHTML = ''; }
      else {
        S.sel.unit = id; S.sel.ids = null; S.fireSel = null; S.aimL.innerHTML = '';
        if (cid) {
          var why = TR().canFire(S.rs, cid);
          if (why == null && TR().fireTargets(S.rs, cid).length) {
            S.fireSel = cid; coach('cannon', 'tr.coach.cannon', true);
            var u = TR().unit(S.rs, cid);
            S.aimL.innerHTML = ART().overlay([ART().rings({ at: { x: u.x, y: u.y }, side: ME })]);
          }
        }
      }
      // ADDENDUM 21: a figure (or a squad) under a standing order offers «Снять приказ»; an engine squad also «Распустить»
      var ordered = ids.filter(function (x) { var v = TR().unit(S.rs, x); return !!(v && v.order); });
      var u0 = TR().unit(S.rs, id), grp = ids.length > 1 && u0 && u0.group ? u0.group : null;
      renderAll(); renderCmd();
      if (ordered.length || grp) showOrderPill(id, ordered, grp);
      return;
    }
    if (!any || any.kind === 'sack') { if (S.sel.unit || S.fireSel || S.sel.ids) { S.sel.unit = null; S.sel.ids = null; S.fireSel = null; S.aimL.innerHTML = ''; renderAll(); renderCmd(); } }
  }

  /* ---------------------------------------------------------------- ADDENDUM 21: commands by finger
     Press and drag one of your figures (or any member of a squad: the whole squad goes, formation kept): the cells it reaches
     this turn light as a soft grid (TR.reach, or derived from walkPreview / MOVE on an older engine); what is under the finger
     says what a drop does — an enemy: «Атаковать» (an archer / a cannon: «Стрелять» in range, «Подойти и стрелять» beyond it),
     a fort or the castle: «Взять крепость», empty ground: the cell — move there and HOLD (a small pause badge counts the turns
     down from u.order.hold), back onto itself: cancel. Every order is a persistent engine order; idle figures march their lane. */
  var RANGED = { archer: 'ARCHER', cannon: 'CANNON' };
  function rangeOf(type) {
    var k = RANGED[type], r = k ? ((K()[k] || {}).range || 0) : 0;
    // owner COMMANDER: the shortened cannon reach (rs.cfg.bal.rangeMul) — the drop hints match the engine
    var rm = S && S.rs && S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.rangeMul;
    return rm && rm[type] ? Math.round(r * rm[type]) : r;
  }
  /** the cell centre (x = 50k, y = 25 + 50j) nearest an engine point */
  function cellOf(pt) { return { x: clamp(Math.round(pt.x / 50) * 50, 50, 550), y: clamp(Math.round((pt.y - 25) / 50) * 50 + 25, 25, 975) }; }
  /** the cells unit `id` reaches this turn: TR.reach when the engine has it, else every cell centre within its MOVE that
      walkPreview walks all the way to (forts it may not enter, enemies' ZOC stop it short) */
  function reachCells(rs, id) {
    var G = TR(), u = G.unit(rs, id); if (!u) return [];
    if (G.reach) { try { var r = G.reach(rs, id); if (r && typeof r.length === 'number') return r.map(function (c) { return { x: c.x, y: c.y }; }); } catch (e) { /* fall back */ } }
    var M = (K().MOVE || {})[u.type] || 0, out = [];
    if (!(M > 0)) return out;
    for (var x = 50; x <= 550; x += 50) {
      for (var y = 25; y <= 975; y += 50) {
        var c = { x: x, y: y };
        if (dist(u, c) > M + 1 || dist(u, c) < 20) continue;
        var wp = null; try { wp = G.walkPreview(rs, id, c, null); } catch (e) { wp = null; }
        if (wp && wp.to && dist(wp.to, c) <= 26) out.push(c);
      }
    }
    return out;
  }
  /** the ids that move with unit `id`: the selected squad when it holds it, else its engine squad (u.group), else itself */
  function groupIds(rs, id) {
    var G = TR(), u = G.unit(rs, id); if (!u) return [];
    var sel = S && S.sel && S.sel.ids;
    if (sel && sel.indexOf(id) >= 0) { var live = sel.filter(function (x) { return !!G.unit(rs, x); }); if (live.length) return live; }
    if (u.group) {
      var g = rs.units.filter(function (v) { return v.side === u.side && v.group === u.group && v.type !== 'gunner'; }).map(function (v) { return v.id; });
      if (g.length) return g;
    }
    return [id];
  }
  /** hoverOf(rs, leadId, tgtE, pt, reachSet) → what a drop at pt means for the dragged figure:
      {kind: 'attack' | 'shoot' | 'approach', target, at} on an enemy, {kind: 'fort', island, at} on a fort / the castle,
      {kind: 'move', cell, reach} on the ground (reach = the cell is reached this turn) */
  function hoverOf(rs, leadId, tgtE, pt, reachSet) {
    var G = TR(), u = G.unit(rs, leadId);
    if (u && tgtE) {
      if (tgtE.kind === 'gate') { var isl = G.island(rs, tgtE.island); return { kind: 'fort', island: tgtE.island, at: isl ? { x: isl.x, y: isl.y } : pt }; }
      var tg = targetOf(tgtE);
      if (tg) {
        var tp = null; try { tp = G.targetPoint(rs, u.side, tg); } catch (e) { tp = null; }
        if (!tp) { var tu = G.unit(rs, tg); tp = tu ? { x: tu.x, y: tu.y } : pt; }
        var R = rangeOf(u.type);
        if (R) return { kind: dist(u, tp) <= R ? 'shoot' : 'approach', target: tg, at: tp };
        return { kind: 'attack', target: tg, at: tp };
      }
    }
    var c = cellOf(pt);
    return { kind: 'move', cell: c, reach: !!(reachSet && reachSet[c.x + ',' + c.y]) };
  }
  /** dropInputs(rs, ids, leadId, hv) → the engine inputs a drop sends: one figure on an enemy = {kind:'attack'}, a squad = one
      {kind:'order', ids, target}; a fort = 'gate:<id>' (a cannon: 'fort:<id>'); the ground = {kind:'order', to} = move + hold,
      for a squad one order per member to its own cell (the formation kept around the dragged figure) */
  function dropInputs(rs, ids, leadId, hv) {
    var G = TR(); if (!hv || hv.kind === 'cancel') return [];
    ids = (ids || []).filter(function (id) { return !!G.unit(rs, id); });
    if (!ids.length) return [];
    if (hv.kind === 'move') {
      if (ids.length === 1) return [{ kind: 'order', ids: [ids[0]], to: { x: hv.cell.x, y: hv.cell.y } }];
      var L = G.unit(rs, leadId) || G.unit(rs, ids[0]), used = {}, out = [];
      ids.slice().sort(function (a, b) { return a === leadId ? -1 : b === leadId ? 1 : 0; }).forEach(function (id) {
        var u = G.unit(rs, id), c = cellOf({ x: hv.cell.x + (u.x - L.x), y: hv.cell.y + (u.y - L.y) });
        if (used[c.x + ',' + c.y]) {
          var alt = [[0, -50], [-50, 0], [50, 0], [0, 50], [-50, -50], [50, -50], [-50, 50], [50, 50]].map(function (d) { return cellOf({ x: c.x + d[0], y: c.y + d[1] }); })
            .filter(function (q) { return !used[q.x + ',' + q.y]; })[0];
          if (alt) c = alt;
        }
        used[c.x + ',' + c.y] = 1;
        out.push({ kind: 'order', ids: [id], to: c });
      });
      return out;
    }
    if (hv.kind === 'fort') {
      var by = {}, keys = [];
      ids.forEach(function (id) { var u = G.unit(rs, id), t = (u.type === 'cannon' ? 'fort:' : 'gate:') + hv.island; if (!by[t]) { by[t] = []; keys.push(t); } by[t].push(id); });
      return keys.map(function (t) { return by[t].length === 1 ? { kind: 'attack', id: by[t][0], target: t } : { kind: 'order', ids: by[t], target: t }; });
    }
    return ids.length === 1 ? [{ kind: 'attack', id: ids[0], target: hv.target }] : [{ kind: 'order', ids: ids.slice(), target: hv.target }];
  }
  /** how many turns a move order holds its spot (ADDENDUM 21: 4) */
  /** ADDENDUM 22: how long a figure sent onto the ground holds there (seconds; the engine's holdMs, ≈ 8 s) */
  function holdSec() { var G = TR(), o = K().ORDERS || K().HOLD || {}; return Math.round((G.HOLD_MS || o.holdMs || 8000) / 1000); }
  /** the label a hover shows above the target / the cell */
  function hoverLabel(hv, D) {
    if (!hv) return '';
    if (hv.kind === 'cancel') return T('tr.cmd.cancel');
    if (hv.kind === 'merge') return T('tr.v9.act.merge');
    if (hv.kind === 'fort') return T('tr.cmd.fort');
    if (hv.kind === 'shoot') return T('tr.cmd.shoot');
    if (hv.kind === 'approach') return T('tr.cmd.approach');
    if (hv.kind === 'attack') {
      var pc = '';
      try { var pv = TR().preview(S.rs, D.lead, hv.target); if (pv && !pv.walkIn) pc = ' · ' + Math.round(((pv.win || 0) + (pv.clash || 0) * 0.5) * 100) + '%'; } catch (e) { /* no odds */ }
      return T('tr.cmd.attack') + pc;
    }
    void D;
    return T('tr.cmd.hold', { n: holdSec() });
  }
  function beginDrag() {
    var P = S.ptr, rs = S.rs, G = TR();
    var cid = cannonOf(P.own), u = G.unit(rs, cid || P.own.id);
    if (!u) { P.mode = 'none'; return; }
    if (G.fresh(rs, u)) { P.mode = 'none'; sound('miss'); toast(T('tr.wait')); return; }
    if (cid && G.cannonState(rs, u) === 'silenced') { P.mode = 'none'; sound('miss'); toast(T('tr.reject.crew')); return; }
    var ids = groupIds(rs, u.id), reach = reachCells(rs, u.id), set = {};
    reach.forEach(function (c) { set[c.x + ',' + c.y] = 1; });
    P.drag = { ids: ids, lead: u.id, cannon: !!cid, reach: reach, reachSet: set };
    P.mode = 'drag';
    hideOrderPill();
    S.fireSel = null; S.aimL.innerHTML = '';
    if (ids.length === 1) { S.sel.unit = u.id; S.sel.ids = null; }
    haptic(6);
    renderTokens();
    updateDrag();
  }
  function leadOf(ids) {
    var G = TR(), us = ids.map(function (id) { return G.unit(S.rs, id); }).filter(function (u) { return u && G.mobile(u) && !G.carrying(u); });
    if (!us.length) return null;
    try { var l = G._.leadOf(us); return l ? l.id : us[0].id; } catch (e) { return us[0].id; }
  }
  /** a drop on an own cannon that misses a gunner by a foot unit next to it = re-crew it */
  function crewDrop(D, p) {
    if (D.cannon || D.ids.length !== 1) return null;
    var G = TR(), u = G.unit(S.rs, D.lead); if (!u || u.type !== 'foot') return null;
    var on = hitAt(p, 'own'), cid = cannonOf(on); if (!cid) return null;
    return G.crewable(S.rs, cid).indexOf(u.id) >= 0 ? cid : null;
  }
  /** V9: a drag dropped on another friendly squad merges the two (the native swipe-to-merge; no orders popup).
      Returns {e, ids} when the figure under the finger is a different, mergeable group, else null. */
  function mergeTarget9(D, p) {
    if (!S || !S.v9 || D.cannon) return null;
    var on = hitAt(p, 'own'); if (!on) return null;
    var G = TR(), oid = cannonOf(on) || on.id, ou = G.unit(S.rs, oid);
    if (!ou || ou.type === 'gunner' || ou.type === 'cannon' || ou.placed === false) return null;
    var ids = groupIds(S.rs, oid);
    if (!ids.length || ids.some(function (x) { return D.ids.indexOf(x) >= 0; })) return null;   // not itself / its own squad
    return { e: on, ids: ids };
  }
  /** engine point → the plan overlay's viewBox (600·ax × 1000) */
  function vb(p) { var AX = S.ax || 1; return { x: p.x * AX, y: 1000 - p.y }; }
  /** a stage px point (a figure's display spot) → the viewBox */
  function vbS(x, y) { return { x: x / (S.sw || 1) * 600 * (S.ax || 1), y: y / (S.sh || 1) * 1000 }; }
  /** a short dotted line a → b (viewBox), capped at `cap`: little round dots, never a long arrow across the field */
  function dots(a, b, cls, cap) {
    var dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy), out = '';
    if (L < 1) return '';
    var len = Math.min(L, cap || 170), n = Math.floor(len / 15);
    for (var i = 1; i <= n; i++) { var f = i * 15 / L; out += '<circle class="' + cls + '" cx="' + (a.x + dx * f).toFixed(1) + '" cy="' + (a.y + dy * f).toFixed(1) + '" r="' + (len < L ? Math.max(1.2, 2.8 - (i / n) * 1.6) : 2.8).toFixed(1) + '"/>'; }
    return out;
  }
  function cellRect(c, cls) {
    var AX = S.ax || 1, g = 3;
    return '<rect class="' + cls + '" x="' + ((c.x - 25) * AX + g).toFixed(1) + '" y="' + (1000 - c.y - 25 + g) + '" width="' + (50 * AX - 2 * g).toFixed(1) + '" height="' + (50 - 2 * g) + '" rx="8"/>';
  }
  /** the ring at a target's feet (an enemy figure: its display spot; a fort: around the mound) */
  function targetRing(at, e, cls) {
    var d = e && S.dom[e.main || e.id], c = null, rx = 22, ry = 9;
    if (e && e.kind === 'gate') { var isl = TR().island(S.rs, e.island); if (isl) { c = vb(isl); rx = isl.r * (S.ax || 1) + 8; ry = isl.r * 0.62 + 6; } }
    if (!c && d) { c = vbS(d.cx, d.cy); rx = d.size / (S.sw || 1) * 600 * (S.ax || 1) * 0.46; ry = rx * 0.42; }
    if (!c) c = vb(at);
    return '<ellipse class="tr-tring ' + (cls || '') + '" cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) + '" rx="' + rx.toFixed(1) + '" ry="' + ry.toFixed(1) + '"/>';
  }
  /** the display spot of a target entity in the viewBox (its figure when drawn, else the engine point) */
  function targetSpot(at, e) {
    var d = e && S.dom[e.main || e.id];
    if (e && e.kind === 'gate') { var isl = TR().island(S.rs, e.island); if (isl) return vb(isl); }
    return d ? vbS(d.cx, d.cy) : vb(at);
  }
  /** the drag preview: the reach grid, the hovered cell (+ the squad's cells), or the target ring */
  function dragFrags(D) {
    var fr = [], hv = D.hv, rs = S.rs, dl = S.dom[D.lead], from = dl ? vbS(dl.cx, dl.cy) : null;
    D.reach.forEach(function (c) { fr.push(cellRect(c, 'tr-reach')); });
    if (!hv || hv.kind === 'cancel') return fr;
    if (hv.kind === 'merge') {
      fr.push(targetRing(null, hv.e, 'merge'));
      if (from) { var td = S.dom[hv.e.main || hv.e.id]; if (td) fr.push(dots(from, vbS(td.cx, td.cy), 'tr-dot mine', 170)); }
      return fr;
    }
    if (hv.kind === 'move') {
      dropInputs(rs, D.ids, D.lead, hv).forEach(function (inp) { if (inp.ids[0] !== D.lead) fr.push(cellRect(inp.to, 'tr-reach mate')); });
      fr.push(cellRect(hv.cell, 'tr-reach hot' + (hv.reach ? '' : ' far')));
      if (from) fr.push(dots(from, vb(hv.cell), 'tr-dot mine', 170));
    } else {
      fr.push(targetRing(hv.at, hv.e, hv.kind));
      if (from) fr.push(dots(from, targetSpot(hv.at, hv.e), 'tr-dot ' + (hv.kind === 'fort' ? 'fort' : 'atk'), 170));
    }
    return fr;
  }
  function updateDrag() {
    var P = S.ptr, D = P.drag, rs = S.rs;
    var p = { x: P.x, y: P.y }, pt = fromStage(P.x, P.y, S.s, S.sx), dl = S.dom[D.lead], hv;
    D.crew = crewDrop(D, p);
    if (dl && dist(hitC(dl), p) <= hitR(dl) * 0.8) hv = { kind: 'cancel' };
    else {
      var mT = mergeTarget9(D, p);                                      // V9: a drop on another friendly squad = merge (no popup)
      if (mT) hv = { kind: 'merge', e: mT.e, mergeIds: mT.ids };
      else {
        var tgtE = hitAt(p, 'target');
        hv = hoverOf(rs, D.lead, tgtE, pt, D.reachSet);
        if (tgtE && hv.kind !== 'move') hv.e = tgtE;
      }
    }
    var k = hv.kind + ':' + (hv.target || hv.island || (hv.e && hv.e.id) || (hv.cell ? hv.cell.x + ',' + hv.cell.y : ''));
    if (k !== D.hk) { if (D.hk && hv.kind !== 'cancel' && hv.kind !== 'move') haptic(4); D.hk = k; }
    D.hv = hv;
    S.preview = dragFrags(D);
    renderPlan();
    if (D.crew) { showPlateText(P, T('tr.crewHint')); return; }
    showCmdPlate(P, hoverLabel(hv, D), hv.kind, hv.e || null);
  }
  /** the command label (a pill above the target / the cell, never under the finger) */
  function showCmdPlate(P, text, kind, tgtE) {
    var el = S.plate; el.innerHTML = '';
    el.appendChild(h('div.tr-plate-t', text));
    el.className = 'tr-plate on cmd ' + (kind || '');
    el.setAttribute('data-kind', kind || '');
    placePlate(P, tgtE);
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
    if (D.crew) { act({ kind: 'crew', cannon: D.crew, id: D.lead }); renderPlan(); return; }
    var hv = D.hv;
    if (!hv || hv.kind === 'cancel') { renderAll(); return; }
    if (hv.kind === 'merge') { merge9(D.ids.concat(hv.mergeIds || [])); renderPlan(); return; }   // V9: swipe one squad onto another = merge
    var inps = dropInputs(S.rs, D.ids, D.lead, hv), ok = 0;
    inps.forEach(function (inp) { if (act(inp)) ok++; });
    if (ok) { haptic(10); hintDone('wing'); }
    renderAll(); renderCmd();
  }
  /* ---------------------------------------------------------------- ADDENDUM 21: «Снять приказ» (a tap on an ordered figure) */
  function showOrderPill(id, ordered, grp) {
    var d = S.dom[id]; if (!d) return;
    hideOrderPill();
    var el = h('div.tr-opill', { 'data-testid': 'tr-opill' });
    if (ordered && ordered.length) {
      var b = h('button.tr-opill-b', { type: 'button', 'data-testid': 'tr-stop' }, T('tr.cmd.stop'));
      b.addEventListener('click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); stopOrders(ordered); });
      el.appendChild(b);
    }
    if (grp && orderOk({ kind: 'ungroup', group: grp })) {
      var g = h('button.tr-opill-b.alt', { type: 'button', 'data-testid': 'tr-ungroup' }, T('tr.cmd.ungroup'));
      g.addEventListener('click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); hideOrderPill(); if (act({ kind: 'ungroup', group: grp })) { S.sel.ids = null; renderAll(); renderCmd(); } });
      el.appendChild(g);
    }
    if (!el.firstChild) return;
    ['pointerdown', 'pointerup'].forEach(function (k) { el.addEventListener(k, function (e) { if (e && e.stopPropagation) e.stopPropagation(); }); });
    var top = d.cy - d.size * 0.98 - 34;
    if (top < 6) top = d.cy + d.size * 0.5;
    el.style.transform = 'translate(' + Math.round(clamp(d.cx, 70, (S.sw || 300) - 70)) + 'px,' + Math.round(top) + 'px) translateX(-50%)';
    S.opill = el; S.opillIds = ordered || []; S.stage.appendChild(el);
  }
  function hideOrderPill() { if (S && S.opill) { if (S.opill.parentNode) S.opill.parentNode.removeChild(S.opill); S.opill = null; S.opillIds = null; } }
  function stopOrders(ids) {
    hideOrderPill();
    if (!ids || !ids.length) return null;
    var r = act({ kind: 'stop', ids: ids.slice() });
    if (r) toast(T('tr.cmd.stopped'));
    return r;
  }
  /** does the engine know this input (and accept it now)? — the feature test for ADDENDUM 21 inputs on an older engine */
  function orderOk(inp) { try { return TR().check(S.rs, inp) == null; } catch (e) { return false; } }

  /* ---------------------------------------------------------------- ADDENDUM 21: squads (press on empty ground and drag) */
  function beginBox() {
    var P = S.ptr; P.mode = 'box';
    hideOrderPill();
    if (!S.boxEl) S.boxEl = h('div.tr-boxsel', { 'data-testid': 'tr-boxsel', 'aria-hidden': 'true' });
    if (!S.boxEl.parentNode) S.stage.appendChild(S.boxEl);
    updateBox();
  }
  function boxRect(P) { return { l: Math.min(P.x0, P.x), t: Math.min(P.y0, P.y), r: Math.max(P.x0, P.x), b: Math.max(P.y0, P.y) }; }
  /** your figures inside a stage rectangle (their body point): no gunners (they follow their gun), no fresh recruits */
  function boxPick(r) {
    var out = [], G = TR();
    Object.keys(S.dom).forEach(function (id) {
      var d = S.dom[id], e = d.e; if (!e || d.dying || e.kind !== 'unit' || e.side !== ME || e.type === 'gunner') return;
      var u = G.unit(S.rs, id); if (!u || G.fresh(S.rs, u)) return;
      var x = d.cx, y = d.cy - d.size * 0.3;
      if (x >= r.l && x <= r.r && y >= r.t && y <= r.b) out.push(id);
    });
    return out.sort();
  }
  function updateBox() {
    var P = S.ptr, r = boxRect(P), st = S.boxEl.style;
    st.transform = 'translate(' + Math.round(r.l) + 'px,' + Math.round(r.t) + 'px)';
    st.width = Math.round(r.r - r.l) + 'px'; st.height = Math.round(r.b - r.t) + 'px';
    S.boxEl.className = 'tr-boxsel on';
    var ids = boxPick(r), k = ids.join(',');
    if (k !== S.boxKey) { S.boxKey = k; S.boxIds = ids; renderTokens(); }
  }
  function endBox(P) {
    var ids = boxPick(boxRect(P));
    if (S.boxEl) { S.boxEl.className = 'tr-boxsel'; if (S.boxEl.parentNode) S.boxEl.parentNode.removeChild(S.boxEl); }
    S.boxIds = null; S.boxKey = '';
    if (S.v9) return box9(ids);                                        // V9: the lasso selects (or, while merging, merges)
    return makeGroup(ids);
  }
  /** a box selection becomes a squad: {kind:'group', ids} when the engine has squads (u.group = 'g<n>'), else a UI squad —
      either way S.sel.ids, and a drag on any member sends the order for all ids */
  function makeGroup(ids) {
    ids = (ids || []).slice();
    S.sel.wing = null; S.fireSel = null; S.aimL.innerHTML = '';
    if (!ids.length) { S.sel.ids = null; S.sel.unit = null; renderAll(); renderCmd(); return null; }
    if (ids.length === 1) { S.sel.unit = ids[0]; S.sel.ids = null; renderAll(); renderCmd(); return { ids: ids, group: null }; }
    var grp = null;
    if (orderOk({ kind: 'group', ids: ids })) {
      var r = act({ kind: 'group', ids: ids });
      ((r && r.events) || []).forEach(function (ev) { if (ev.t === 'group' && ev.group) grp = ev.group; });
    }
    S.sel.ids = ids; S.sel.unit = null; S.sel.group = grp;
    sound('tap'); haptic(10);
    coach('squad', 'tr.coach.squad');
    renderAll(); renderCmd();
    return { ids: ids, group: grp };
  }

  /* ---------------------------------------------------------------- ADDENDUM 16: the power meter (manual shots)
     LONG-PRESS your cannon (or its gunner) or an archer (aimHoldMs, longer than a drag start: a quick drag from the same
     figure is still the move / attack command) → AIM mode, the weapon's range rings show:
       1. drag the finger onto a target — the reticle sits aimLift px ABOVE the finger (the finger never hides it), the barrel
          turns to it, the target under it locks with its hit chance (TR.shotOdds at the middle release quality);
       2. PULL DOWN (chargePx straight down from where it locked) — the target stays locked and the meter beside the weapon starts
          to sweep yellow → green → red (meterMs, then again); the chance on the target follows the meter (shotOdds(…, q));
       3. LET GO: on green q ≈ 1, yellow / red less → {kind:'fire', cannon, target, q}. Back up = charge off (aim again);
          let go without a charge = nothing fires. Only a reloaded weapon fires (its reload ring fills from u.firedT and the
          reload knob); you may aim while it reloads and fire the moment it is ready. While you aim, its automatic fire is held
          (ENG.hold) when the engine offers that. */
  function weaponOf(e) {
    if (!e || e.kind !== 'unit' || e.side !== ME) return null;
    if (e.type === 'archer') return e.id;
    return cannonOf(e);
  }
  function reloadMsOf(u) { var R = u && (K()[u.type === 'archer' ? 'ARCHER' : 'CANNON'] || {}); return R && R.reloadMs > 0 ? R.reloadMs : 0; }
  /** 0..1 of the reload of weapon u (1 = ready), from u.firedT and the reload knob (battle time) */
  function reloadFrac(u) {
    var R = reloadMsOf(u), rs = S.rs;
    if (!u || !R || u.firedT == null || typeof rs.t !== 'number') return 1;
    return clamp((rs.t - u.firedT) / R, 0, 1);
  }
  /** the meter at sweep share v ∈ [0, 1): its zone and the release quality q */
  function meterAt(v) {
    var U = UIK(), g = U.meterGreen, Q = U.meterQ, mid = (g[0] + g[1]) / 2;
    if (v < g[0]) return { zone: 'y', q: Q[0] + (0.8 - Q[0]) * v / g[0] };
    if (v <= g[1]) return { zone: 'g', q: Q[1] - 0.12 * Math.abs(v - mid) / ((g[1] - g[0]) / 2) };
    return { zone: 'r', q: 0.6 + (Q[2] - 0.6) * (v - g[1]) / (1 - g[1]) };
  }
  function meterV(Ai, t) { var M = UIK().meterMs; return Ai.t0 ? (((t - Ai.t0) % M) + M) % M / M : 0; }
  function startAim(wid) {
    var P = S.ptr, u = TR().unit(S.rs, wid); if (!u || !P) return;
    P.mode = 'aim';
    haptic(14); sound('tap');
    hideOrderPill(); quiet();
    S.sel.unit = u.id; S.sel.wing = null; S.sel.ids = null; S.fireSel = null;
    S.aim = { cid: u.id, type: u.type, from: { x: u.x, y: u.y }, list: TR().fireTargets(S.rs, u.id), lock: null, phase: 'point', anchor: null, t0: 0, held: ENG.hold(u.id, true), pk: '' };
    coach('aim', 'tr.coach.aim');
    buildMeter();
    renderTokens(); renderCmd();
    updateAim();
  }
  /** the meter: a slim vertical bar beside the weapon (yellow / green / red bands, a needle moved by transform only) */
  function buildMeter() {
    var Ai = S.aim, d = S.dom[Ai.cid]; if (!d) return;
    var m = h('div.tr-meter', { 'data-testid': 'tr-meter', 'aria-hidden': 'true' }, [h('b.tr-meter-rl'), h('i.tr-meter-n')]);
    var g = UIK().meterGreen, H = 86;
    // the bar fills bottom → top with the sweep: yellow to g0, green to g1, red above
    m.style.setProperty('--g0', Math.round(g[0] * 100) + '%'); m.style.setProperty('--g1', Math.round(g[1] * 100) + '%');
    var side = d.cx > S.sw - 64 ? -1 : 1, x = d.cx + side * (d.size * 0.5 + 12), y = clamp(d.cy - d.size * 0.4 - H, 8, S.sh - H - 8);
    m.style.transform = 'translate(' + Math.round(clamp(x, 10, S.sw - 22) - 7) + 'px,' + Math.round(y) + 'px)';
    S.over.appendChild(m);
    Ai.meter = m; Ai.rlEl = m.firstChild; Ai.needle = m.lastChild; Ai.H = H; Ai.zone = '';
    meterFrame();
  }
  /** every frame while aiming: the needle (charge), the zone class, the reload state; the chance label when it changes */
  function meterFrame() {
    var Ai = S && S.aim; if (!Ai || !Ai.meter) return;
    var u = TR().unit(S.rs, Ai.cid);
    if (!u) { cancelAim(); return; }
    var fr = reloadFrac(u), ready = fr >= 1 && TR().canFire(S.rs, Ai.cid) == null;
    if (Ai.ready !== ready) { Ai.ready = ready; Ai.meter.classList.toggle('wait', !ready); if (ready && Ai.rp != null) haptic(8); }
    if (Ai.rlEl) { var rp = Math.round(fr * 20) / 20; if (Ai.rp !== rp) { Ai.rp = rp; Ai.rlEl.style.transform = 'scaleY(' + (1 - rp) + ')'; } }
    if (Ai.phase !== 'charge') { if (Ai.zone) { Ai.zone = ''; Ai.meter.dataset.zone = ''; Ai.needle.style.transform = 'translateY(0)'; } return; }
    var v = meterV(Ai, clockNow()), m = meterAt(v);
    Ai.v = v; Ai.q = m.q;
    Ai.needle.style.transform = 'translateY(' + (-v * Ai.H).toFixed(1) + 'px)';
    if (Ai.zone !== m.zone) { Ai.zone = m.zone; Ai.meter.dataset.zone = m.zone; if (m.zone === 'g') haptic(6); }
    drawAim();
  }
  function updateAim() {
    var P = S.ptr, Ai = S.aim, U = UIK(); if (!Ai || !P) return;
    var rx = P.x, ry = P.y - U.aimLift * Math.max(0.8, S.k || 1);
    if (Ai.phase === 'charge') {
      if (P.y - Ai.anchor.y < U.chargePx * 0.4) { Ai.phase = 'point'; Ai.t0 = 0; haptic(6); }       // back up: aim again
      else { drawAim(); return; }
    }
    // the downward channel under a lock: pulling straight down charges instead of re-aiming
    if (Ai.lock && Ai.anchor && P.y > Ai.anchor.y - 4 && Math.abs(P.x - Ai.anchor.x) < U.chargeDx) {
      if (P.y - Ai.anchor.y >= U.chargePx) { Ai.phase = 'charge'; Ai.t0 = clockNow(); haptic(12); sound('tap'); hintDone('aim'); }
      drawAim(); return;
    }
    var pt = fromStage(rx, ry, S.s, S.sx);
    Ai.list = TR().fireTargets(S.rs, Ai.cid);
    var lock = snapTarget(Ai.list, pt, U.snap);
    if (lock && (!Ai.lock || Ai.lock.target !== lock.target)) { haptic(8); sound('tap'); }
    Ai.anchor = lock ? { x: P.x, y: P.y } : null;
    Ai.lock = lock; Ai.pt = pt;
    drawAim();
  }
  /** the aim overlay: rings, the line, the reticle on the lock (or the free point) with the live chance — redrawn only when
      the target, the chance or the phase changes */
  function drawAim() {
    var Ai = S.aim; if (!Ai) return;
    var a = ART(), lock = Ai.lock, to = lock ? { x: lock.x, y: lock.y } : Ai.pt;
    if (!to) { if (Ai.pk !== 'none') { Ai.pk = 'none'; S.aimL.innerHTML = a.overlay([a.rings({ at: Ai.from, side: ME })]); } return; }
    var q = Ai.phase === 'charge' ? Ai.q : undefined, pp = 0;
    if (lock) { try { pp = TR().shotOdds(S.rs, Ai.cid, lock.target, q).p; } catch (e) { pp = lock.p; } }
    var key = (lock ? lock.target : Math.round(to.x / 10) + ',' + Math.round(to.y / 10)) + '|' + pp + '|' + Ai.phase;
    if (key === Ai.pk) return;
    Ai.pk = key;
    var frags = [a.rings({ at: Ai.from, side: ME, aim: to })];
    frags.push(a.aim({ from: Ai.from, to: to, p: lock ? pp : 20, locked: !!lock, label: lock ? pp + '%' : '' }));
    S.aimL.innerHTML = a.overlay(frags);
    S.aimL.setAttribute('data-p', String(pp)); S.aimL.setAttribute('data-locked', lock ? lock.target : '');
    S.aimL.setAttribute('data-phase', Ai.phase);
    if (Ai.type === 'cannon') {
      var ang = Math.round(aimAng({ x: Ai.from.x, y: Ai.from.y, side: ME }, to) / 3) * 3;
      if (S.aimAngle[Ai.cid] !== ang) { S.aimAngle[Ai.cid] = ang; renderTokens(); }
    }
  }
  function cancelAim() {
    var Ai = S.aim; S.aim = null; S.aimL.innerHTML = '';
    if (!Ai) return;
    if (Ai.meter && Ai.meter.parentNode) Ai.meter.parentNode.removeChild(Ai.meter);
    if (Ai.held) ENG.hold(Ai.cid, false);
    S.aimAngle[Ai.cid] = 0;
    renderTokens();
  }
  function endAim() {
    var Ai = S.aim; if (!Ai) return;
    if (Ai.phase === 'charge') meterFrame();                          // the needle where the finger left it
    var lock = Ai.lock, charged = Ai.phase === 'charge', q = Ai.q, zone = Ai.zone;
    if (!lock || !charged) { cancelAim(); toast(T(lock ? 'tr.aim.pull' : 'tr.reject.target')); return; }
    var why = TR().canFire(S.rs, Ai.cid);
    if (why) { cancelAim(); sound('miss'); toast(T(why === 'reload' ? 'tr.aim.reload' : 'tr.reject.' + why)); return; }
    var ang = S.aimAngle[Ai.cid];
    if (Ai.meter && Ai.meter.parentNode) Ai.meter.parentNode.removeChild(Ai.meter);
    S.aim = null; S.aimL.innerHTML = '';
    var res = act(ENG.fire(Ai.cid, lock.target, q));
    if (Ai.held) ENG.hold(Ai.cid, false);
    if (res && zone === 'g') { var d = S.dom[Ai.cid]; if (d) floatText(d.cx, d.cy - d.size * 0.95, T('tr.aim.perfect'), 'gold mini'); }
    if (!res) { S.aimAngle[Ai.cid] = 0; renderTokens(); }
    else if (ang != null) S.aimAngle[Ai.cid] = ang;
  }

  /* ---------------------------------------------------------------- the shop: tap a card (gold first), hold it / tap the pills
     for the buy sheet (both prices), or drag a card onto the base band */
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
      card.appendChild(h('span.tr-card-max', { 'aria-hidden': 'true' }, T('tr.max')));
      // ADDENDUM 24: one way to pay — elixir (gold is the treasure, never spent in battle)
      var be = h('button.tr-pay.elx', { type: 'button', 'data-testid': 'tr-pay-elixir-' + t });
      be.addEventListener('click', function () { if (buy(t, S && S.sel.wing, 'elixir')) sound('tap'); });
      card.appendChild(be);
      grid.appendChild(card);
      cards[t] = { card: card, be: be };
    });
    sh.refresh = function () {
      if (!S) return;
      var plan = S.phase === 'live' && !S.rs.over, cap = (K().ELIXIR || {}).cap || 10;
      head.innerHTML = '';
      head.appendChild(h('h2.sheet-title', T('tr.shop')));
      var wal = h('div.tr-buy-wallet');
      wal.innerHTML = '<span class="tr-pill gold treasure">' + icon('gold', 18) + '<small>' + T('tr.treasure') + '</small><b>' + S.ds.purse[ME] + '</b></span><span class="tr-pill elx">' + icon('elixir', 18) + '<b>' + Math.floor(S.ds.elixir[ME]) + '</b><small>/' + cap + '</small></span>';
      head.appendChild(wal);
      shopRows(S.rs, ME).forEach(function (r) {
        var c = cards[r.unit]; if (!c) return;
        c.be.disabled = !plan || !!r.whyElixir || !!r.cap;
        c.be.innerHTML = icon('elixir', 15) + '<b>' + r.priceElixir + '</b>';
        c.be.title = r.cap ? T('tr.reject.' + r.cap) : r.whyElixir ? T('tr.reject.' + r.whyElixir) : T('tr.buyElixir', { n: r.priceElixir });
        c.card.classList.toggle('off', !!r.whyElixir || !!r.cap);
        c.card.classList.toggle('cap', !!r.cap);
        var pic = c.card.querySelector('.tr-card-pic'); if (pic) pic.innerHTML = buyTileHtml(r.unit, r, true);
      });
    };
    sh.refresh();
    return sh;
  }

  /* ---------------------------------------------------------------- applying an input (real time: any moment) */
  var RT_QUIET = { turn: 1, acted: 1, moved: 1, budget: 1 };
  function act(inp) {
    if (!S || S.phase !== 'live' || S.rs.over) return null;
    var res = ENG.input(inp);
    if (!res.ok) {
      // ADDENDUM 22: a turn engine's turn / budget reasons mean nothing in real time (the fallback): refused quietly
      if (!RT_QUIET[res.why]) toast(T('tr.reject.' + (res.why || 'input')));
      sound('miss'); renderAll(); renderCmd(); return null;
    }
    S.lastInput = now();
    hintDone({ order: 'wing', attack: 'contact', fire: 'cannon', buy: 'shop', crew: 'cannon' }[inp.kind]);
    if (inp.kind === 'attack') hintDone('wing');
    if (inp.kind === 'flank') { S.ds = TR().clone(S.rs); sound('tap'); rtEvents(res.events || []); renderAll(); renderCmd(); return res; }
    // a drag (not the flank emulation) makes those figures' orders personal again
    if ((inp.kind === 'order' || inp.kind === 'attack' || inp.kind === 'stop') && !S.flSending && S.flEmu) {
      var oid = inp.ids || (inp.id != null ? [inp.id] : []);
      Object.keys(S.flEmu).forEach(function (w) { var em = S.flEmu[w]; if (em && em.ids) em.ids = em.ids.filter(function (id) { return oid.indexOf(id) < 0; }); });
    }
    if (inp.kind === 'order' || inp.kind === 'attack' || inp.kind === 'stop' || inp.kind === 'group' || inp.kind === 'ungroup' ||
        inp.kind === 'merge' || inp.kind === 'release' || inp.kind === 'auto') {
      sound('tap');
      S.ds = TR().clone(S.rs);
      if (inp.kind === 'attack' || inp.kind === 'order') S.sel.unit = null;
      if (S.v9 && res.events && res.events.length) rtEvents(res.events.filter(function (e) { return e && V9_EV[e.t]; }));
      renderAll(); renderCmd();
      return res;
    }
    if (inp.kind === 'crew') { S.ds = TR().clone(S.rs); sound('buy'); var cd = S.dom[inp.cannon]; if (cd) floatText(cd.cx, cd.cy - cd.size * 0.8, T('tr.crewDone'), 'gold'); renderAll(); renderCmd(); return res; }
    if (inp.kind === 'buy') { playBuy(res.events, ME); return res; }
    if (inp.kind === 'fire') { S.aimAngle[inp.cannon] = S.aimAngle[inp.cannon] || 0; rtEvents(res.events || []); return res; }
    return res;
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
    pulse(b.pay === 'elixir' ? S.elxN : S.goldEl);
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
    faceToward(S.dom[c.id], to.x);                                  // ADDENDUM 27 C: an archer turns to its target
    S.aimAngle[c.id] = aimAng(c, tp);
    renderTokens();
    // owner V10 set5: the archer flies an ARROW (flat, fast, pointing where it goes); the gun / arquebus a BULLET; everything else the ball.
    var shotKind = f.weapon === 'archer' ? 'arrow' : (c.type === 'grenadier' ? 'bullet' : 'ball');
    sound(shotKind === 'arrow' ? 'whoosh' : (f.hit ? 'cannon' : 'cannonMiss'));
    if (shotKind === 'ball' || shotKind === 'bullet') fxFrag(a.impact({ at: { x: c.x, y: c.y + (c.side === 'p2' ? -22 : 22) }, kind: 'smoke' }), 900);   // no muzzle smoke for a bowstring
    var cd = S.dom[c.id]; if (cd && BC.anim) { try { BC.anim.hit(cd.fig, { sq: cd.size, tone: 'soft' }); } catch (e) { /* anim */ } }
    var proj = h('div.tr-' + shotKind, { 'aria-hidden': 'true' });
    S.over.appendChild(proj);
    var ms, lift = Math.min(56, Math.abs(to.y - from.y) * 0.22 + 18);   // a short, low arc (the ball)
    if (shotKind === 'ball') {
      ms = S.fast || instant() ? 60 : Math.round(560 * AM());
      if (proj.animate && !reduced()) {
        proj.animate([{ transform: 'translate(' + from.x + 'px,' + from.y + 'px) scale(.8)' },
          { transform: 'translate(' + ((from.x + to.x) / 2) + 'px,' + ((from.y + to.y) / 2 - lift) + 'px) scale(1.25)', offset: 0.5 },
          { transform: 'translate(' + to.x + 'px,' + to.y + 'px) scale(.9)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
      }
    } else {
      // arrow / bullet: a straight, fast line, rotated to the flight angle; the bullet is the fastest
      var ang = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
      ms = S.fast || instant() ? 50 : Math.round((shotKind === 'bullet' ? 240 : 320) * AM());
      if (proj.animate && !reduced()) {
        proj.animate([{ transform: 'translate(' + from.x + 'px,' + from.y + 'px) rotate(' + ang + 'deg)' },
          { transform: 'translate(' + to.x + 'px,' + to.y + 'px) rotate(' + ang + 'deg)' }], { duration: ms, easing: shotKind === 'bullet' ? 'ease-out' : 'linear', fill: 'forwards' });
      } else { proj.style.transform = 'translate(' + to.x + 'px,' + to.y + 'px) rotate(' + ang + 'deg)'; }
    }
    return wait(ms).then(function () {
      if (!alive(tok)) return;
      if (proj.parentNode) proj.parentNode.removeChild(proj);
      var aim = { x: tp.x + (f.hit ? 0 : ((f.roll % 7) - 3) * 9), y: tp.y + (f.hit ? 0 : ((f.roll % 5) - 2) * 9) };
      fxFrag(a.impact({ at: aim, kind: f.hit ? 'hit' : 'miss', scale: !f.auto && c.side === ME ? 1 : 0.55 }), 700);
      // real time: shots land every second or two — an AI / automatic shot shows only the impact puff (no word: a busy field
      // stays readable); the HIT / MISS stamp with the chance and the roll is for YOUR manual shot (the power meter) only, and
      // the screen nudge only for your own manual hit
      var manual = !f.auto && c.side === ME;
      if (manual) stamp(to.x, to.y - (S.dom[shotTargetId(f.target, c.side)] ? S.dom[shotTargetId(f.target, c.side)].size * 0.55 : 18), f.hit, f.p, f.roll, true);
      if (manual && f.hit) { try { BC.field.shake && BC.field.shake(3, 140); } catch (e) { /* field */ } }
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
  /** the unit ids a canister splash hit, from any event shape the engine may use: { t: 'splash', ids | targets | units | hit
      | id } or a shot event with splash: [ids | {id}] → [ids] or null */
  function splashIds(e) {
    if (!e) return null;
    var L = e.t === 'splash' ? (e.ids || e.targets || e.units || e.hit || e.splash || (e.id != null ? [e.id] : e.target != null ? [e.target] : null)) : e.splash;
    if (!Array.isArray(L) || !L.length) return null;
    var out = L.map(function (x) { return x && typeof x === 'object' ? (x.id != null ? x.id : x.target) : x; }).filter(function (x) { return x != null; });
    return out.length ? out : null;
  }
  /** a short, small canister burst at each figure (a ring of grit + a flash, ~0.5 s, transform / opacity only) */
  function splashAt(ids) {
    if (!S || !S.over) return 0;
    var n = 0;
    ids.forEach(function (id) {
      var d = S.dom[id]; if (!d) return;
      var sz = Math.round(clamp(d.size * 0.62, 16, 34));
      var w = h('div.tr-splash', { 'aria-hidden': 'true', 'data-testid': 'tr-splash-' + id });
      w.style.width = sz + 'px'; w.style.height = sz + 'px';
      w.style.left = Math.round(d.cx - sz / 2) + 'px'; w.style.top = Math.round(d.cy - d.size * 0.32 - sz / 2) + 'px';
      S.over.appendChild(w); n++;
      setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 560);
    });
    return n;
  }
  function fxFrag(frag, ms) {
    var w = h('div.tr-fxsvg', { 'aria-hidden': 'true' });
    w.innerHTML = ART().overlay([frag]);
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, ms || 900);
    return w;
  }
  /** ADDENDUM 30 §2: the lobbed mortar shell — a dashed parabola from the barrel mouth to the landing point (BC.art8.mortarArc).
      Drawn even under reduced motion (the art CSS freezes the dots to a static arc). */
  function mortarArc9(e) {
    if (!S || !S.over || !e || !e.at) return;
    var G = TR(), c = e.cannon != null ? (G.unit(S.ds, e.cannon) || G.unit(S.rs, e.cannon)) : null, mu = null;
    if (c && c.x != null) { try { mu = ART().mortarMuzzle({ x: c.x, y: c.y, side: c.side }); } catch (x) { mu = { x: c.x, y: c.y }; } }
    if (!mu) return;
    try { fxFrag(ART().mortarArc({ from: mu, to: e.at, side: e.side || (c && c.side), attack: true }), reduced() ? 900 : 820); } catch (x) { /* art */ }
  }
  /** ADDENDUM 30 §1/§2: the AoE shock-ring at an impact point, sized to the blast radius r and coloured by its source
      (cannon / mortar / grenadier) — so the hit shows its reach and a blob learns it was punished (BC.art8.blastRing). The ring
      shows under reduced motion too (a static frame — the art CSS stops its animation); only the field shake is held back. */
  function blast9(e) {
    if (!S || !S.over || !e || !e.at) return;
    var at = e.at, src = e.src || 'cannon';
    if (!reduced() && src !== 'grenadier' && !(S.meta && S.meta.aib)) { try { if (BC.field && BC.field.shake) BC.field.shake(src === 'mortar' ? 3 : 2, 150); } catch (x) { /* field */ } }
    var rpx = Math.abs(px(at.x + (e.r || 60), at.y).x - px(at.x, at.y).x) || ((e.r || 60) * (S.s || 6) / 10);
    var size = clamp(Math.round(rpx * 2.4), 40, 220), p = px(at.x, at.y);
    var w = h('div.tr-blast9.src-' + src, { 'aria-hidden': 'true', 'data-testid': 'tr-blast9', 'data-src': src });
    w.style.left = Math.round(p.x - size / 2) + 'px'; w.style.top = Math.round(p.y - size / 2) + 'px';
    w.style.width = size + 'px'; w.style.height = size + 'px';
    try { w.innerHTML = String(ART().blastRing(size)).replace('tr8-blast"', 'tr8-blast is-run"'); } catch (x) { w.innerHTML = ''; }
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 760);
  }
  /** owner V10 set5: the arquebusier fires a BULLET as he engages — a short point-blank muzzle-flash + tracer from the grenadier
      to the burst point, right as the grenade blast lands. Cosmetic only (the engine still resolves it as a melee splash), so it
      costs no balance; it just makes the «аркебузир» read as a gunner, not a grenade-thrower. */
  function arqueBullet(e) {
    if (!S || !S.over || !e || !e.at || reduced()) return;
    var G = TR(), c = e.cannon != null ? (G.unit(S.ds, e.cannon) || G.unit(S.rs, e.cannon)) : null;
    if (!c || c.x == null) return;
    var from = px(c.x, c.y + (c.side === 'p2' ? -16 : 16)), to = px(e.at.x, e.at.y);
    var ang = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
    faceToward(S.dom[c.id], to.x);
    try { fxFrag(ART().impact({ at: { x: c.x, y: c.y + (c.side === 'p2' ? -14 : 14) }, kind: 'smoke' }), 700); } catch (x) { /* art */ }
    try { sound('cannon'); } catch (x) { /* audio */ }
    var proj = h('div.tr-bullet', { 'aria-hidden': 'true' });
    S.over.appendChild(proj);
    var ms = S.fast || instant() ? 50 : Math.round(220 * AM());
    if (proj.animate) {
      proj.animate([{ transform: 'translate(' + from.x + 'px,' + from.y + 'px) rotate(' + ang + 'deg)' },
        { transform: 'translate(' + to.x + 'px,' + to.y + 'px) rotate(' + ang + 'deg)' }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
    } else { proj.style.transform = 'translate(' + to.x + 'px,' + to.y + 'px) rotate(' + ang + 'deg)'; }
    setTimeout(function () { if (proj.parentNode) proj.parentNode.removeChild(proj); }, ms + 20);
  }
  /** the shot's word: a small HIT / MISS tag right over the target, gone in ~0.7 s; on your manual shot the chance and the roll
      under it (a hit = roll ≤ chance) and a little longer */
  function stamp(x, y, hit, p, roll, big) {
    var w = h('div.tr-stamp' + (hit ? '.hit' : '.miss') + (big ? '.mine' : ''), { 'data-testid': 'tr-stamp' });
    w.appendChild(h('b', T(hit ? 'tr.hit' : 'tr.miss')));
    if (p != null) w.appendChild(h('small', roll != null ? T('tr.shotRoll', { p: p, r: (roll | 0) + 1 }) : p + '%'));
    w.style.transform = 'translate(' + Math.round(clamp(x, 34, S.sw - 34)) + 'px,' + Math.round(clamp(y, 20, S.sh - 20)) + 'px)';
    S.over.appendChild(w);
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, big ? 1100 : 720);
  }
  /** the wallet strip pings at most every ~0.6 s (several bounties in a burst read as one) */
  function walletPing() {
    var t = clockNow();
    if (S.walletT && t - S.walletT < 600) return;
    S.walletT = t; pulse(S.goldEl);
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
    var r0 = S.stage.getBoundingClientRect(), tgt = S.v9 && S.res9 ? S.res9.gold.el : kind === 'elixir' ? S.elxEl : S.goldEl, r1 = tgt.getBoundingClientRect();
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
    var tq = clockNow(), sp0 = (S.spoke = S.spoke || {});
    if (sp0[sd] != null && tq - sp0[sd] < UIK().sayGapMs) return false;
    // ADDENDUM 27 C: a comic line (q.fun) waits its turn — one bubble every ~5 s on the whole field, the same moment not again
    // within ~15 s (BC.trlife.funGate); every bubble that shows (the rule quips too) counts for that gap
    var LF = LIFE(), fst = (S.funSt = S.funSt || { last: null, ev: {} });
    if (q.fun && LF && !LF.funGate(fst, tq, q.event)) return false;
    var mark = function () { S.spoke[sd] = tq; if (LF) LF.funMark(fst, tq, q.fun ? q.event : null); };
    // HUD r4: a General speaks from his HUD widget (face + bubble up top), not from the tiny figure on the Camp
    var gen = /^p[12]:K$/.test(String(q.id)) ? String(q.id).slice(0, 2) : null;
    if (gen) {
      var gt = BC.lines.trSay(q.event, S.rs.cfg.seed + ':' + S.rs.ply + ':' + q.event + ':' + q.id, lang());
      if (!gt || !(q.fun ? genSay(gen, gt, null, 1) : genSay(gen, gt))) return false;   // a comic line is chatter (pri 1)
      mark();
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
    // owner V10: a unit's line is spoken from the TOP too — the General's widget shows the speaking character's figure and the
    // bubble beside it, so NOTHING is drawn over the army on the field any more
    if (sd !== 'p1' && sd !== 'p2') return false;
    var ok = genSay(sd, text, 2600, q.fun ? 1 : 2, null, speakerFace(q.id));
    if (ok) mark();
    return ok;
  }
  /** owner V10: the small portrait of a speaking unit, for the General-widget swap (null → keep the General's own face) */
  function speakerFace(id) {
    try {
      if (/^p[12]:K$/.test(String(id))) return null;
      var us = S.rs.units, unit = null;
      for (var i = 0; i < us.length; i++) if (us[i].id === id) { unit = us[i]; break; }
      if (!unit) return null;
      var o = (typeof tokenOpts === 'function') ? tokenOpts(unit) : { type: unit.type, side: unit.side, army: army(unit.side) };
      return ART().figure({ type: o.type, gren: o.gren, crewman: o.crewman, side: o.side || unit.side, army: o.army || army(unit.side), slot: o.slot, art: o.art, size: 40, vb: '13 -3 38 38' });
    } catch (e) { return null; }
  }
  /** ADDENDUM 27 C: a battle event's comic line, if it earns one (BC.trlife.funFor; the bubble rate limit is in say()) */
  function funSay(e) {
    var L = LIFE(); if (!L || !S || S.phase !== 'live' || S.fast) return false;
    var q = L.funFor(e, { has: function (id) { return !!S.dom[id] && !S.dom[id].dying && !S.dom[id].gone; }, front: laneFront });
    return q ? say(q) : false;
  }
  /** a live event's liveliness: melee and hits reset the standoff clock; a charge horn, a lane wave and a retreat speak at once;
      a small fort's capture speaks once its banner has gone (a duel won speaks from playFight, a cannonball that hurt from one()) */
  function liveFun(e) {
    var Lv = S && S.live; if (!Lv) return;
    if (e.t === 'fight' || e.t === 'damage' || e.t === 'casualty') Lv.clash = Lv.ms;
    if (e.t === 'flankHorn' || e.t === 'wave' || e.t === 'retreat') funSay(e);
    else if (e.t === 'capture' && e.island !== 'big') { var tk = S.tok; setTimeout(function () { if (S && S.tok === tk) funSay(e); }, 1700); }
  }
  /** the front-most figure of `side` in lane L (the one nearest the enemy edge) — who shouts the charge */
  function laneFront(side, lane) {
    var best = null, bv = -1e9;
    S.ds.units.forEach(function (u) {
      if (u.side !== side || u.type === 'cannon' || u.type === 'gunner' || !S.dom[u.id] || (lane && lane !== 'all' && laneOf(u.x) !== lane)) return;
      var v = side === 'p1' ? u.y : -u.y; if (v > bv) { bv = v; best = u.id; }
    });
    return best;
  }
  /** once a second in the live battle: a long quiet (no melee, no hit) earns a standoff remark from a figure near the front; an
      enemy too close to a General makes him fret (his HUD widget speaks) */
  function funTick() {
    var L = LIFE(), Lv = S && S.live; if (!L || !Lv || S.rs.over) return;
    var B = L.BUBBLE;
    if (Lv.ms - (Lv.funChk || 0) < B.checkMs) return;
    Lv.funChk = Lv.ms;
    if (Lv.clash == null) Lv.clash = 0;
    if (Lv.ms >= B.firstMs && Lv.ms - Lv.clash >= B.standoffMs) {
      var best = null, bd = 1e9;
      S.ds.units.forEach(function (u) { if (u.type === 'cannon' || u.type === 'gunner' || !S.dom[u.id]) return; var dd = Math.abs(u.y - 500); if (dd < bd) { bd = dd; best = u.id; } });
      if (best && say({ event: 'standoff', id: best, pri: 2, fun: true })) Lv.clash = Lv.ms;
    }
    var GD = (Lv.genD = Lv.genD || {});
    ['p1', 'p2'].forEach(function (sd) {
      var c = S.rs.camps && S.rs.camps[sd]; if (!c || c.fallen || (GD[sd] != null && Lv.ms - GD[sd] < B.dangerGapMs)) return;
      var near = S.rs.units.some(function (u) { return u.side !== sd && (u.side === 'p1' || u.side === 'p2') && dist(u, c) <= B.dangerR; });
      if (near && say({ event: 'genDanger', id: sd + ':K', pri: 2, fun: true })) GD[sd] = Lv.ms;
    });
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
        if ((hs0.tr8deploy | 0) < 3) { hs0.tr8deploy = (hs0.tr8deploy | 0) + 1; saveP(); genSay(ME, T(S.v9 ? 'tr.v9.dep.hint' : 'tr.dep.hint'), 4200, 3, 'dephint'); }
        voice(ME, 'deploy', 3);
        return;
      }
      voice(ME, 'start', 3);                                            // yours answers in his own voice,
      battleCoach();
    }, 700);
  }
  /** the first matches: your General says how the real-time battle works (no per-turn budget any more) */
  function battleCoach() {
    if (!S || S.v9) return;                                            // V9: v9Coach says tap / double-tap instead of drag
    var hs = hints();
    if ((hs.tr8rt | 0) < 3) {
      hs.tr8rt = (hs.tr8rt | 0) + 1; saveP();
      genSay(ME, T('tr.coach.rt'), 3600, 2, 'rt');
    }
  }

  /** the deploy zone of this match (V90: COMMANDER IV draws a deeper, wider grid — TR.deployDims reads cfg.bal.deploy) */
  function DPu() { try { return TR().deployDims(S && S.rs) || K().DEPLOY; } catch (e) { return K().DEPLOY || { cell: 50, rows: 4 }; } }
  /* ---------------------------------------------------------------- the DEPLOYMENT (OWNER-FIX-2 ADDENDUM 18)
     The match opens on the deployment board: your three rows lit as cells (free / taken), the rest of the field dimmed, the
     enemy half under a veil while the AI deploys behind it. The bottom strip DEALS the starting troops: one widget per type
     (figure, «×N», «бесплатно»). Drag a widget onto a cell (the cell under the figure lights green, or red with the reason), or
     tap a widget and then a cell; a placed figure can be dragged to another cell or back onto the strip; tap a figure, then a
     cell, to move it. ADDENDUM 21: the zone shows the three LANES (left flank · centre · right flank) and every placed figure a
     small arrow up its lane — the flank it will march up on its own. No countdown, no auto deploy, no «Как обычно»: «В бой!»
     lights only when the whole hand is on the field; then beginBattle, the veil lifts and the enemy appears row by row; then
     the widgets are the paid shop again. */
  function handOf() { try { return TR().hand(S.rs, ME) || {}; } catch (e) { return {}; } }
  /** the hand's types in the shop's order (cannon, archer, horse, foot), any type the engine adds (grenadiers …) after them */
  function handTypes(hd) {
    hd = hd || handOf();
    var order = shopTypes();
    // owner feedback: the deploy roster carries ONLY the starting army group cards (figures you place now). The reinforcement-only
    // roles (mortar / skirmisher) are not shown here — they appear later, under the field, as live spawn cards. owner V10 set6: the
    // warrior monk is a shield that STARTS in the army, so a shield shows here only when one is actually in the hand (the monk), never
    // as a phantom reserve card (a phantom reserve card also leaks a spawn-ring animation — kept it out keeps the deploy tray clean).
    var list = Object.keys(hd).filter(function (t) { return !NEW9[t] || hd[t] > 0; });
    return list.sort(function (a, b) { var ia = order.indexOf(a), ib = order.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (a < b ? -1 : 1); });
  }
  function handLeft(hd) { hd = hd || handOf(); var n = 0; Object.keys(hd).forEach(function (t) { n += hd[t] | 0; }); return n; }
  // owner V12 «один ряд»: in COMMANDER's pre-battle deploy the hand is a SINGLE row — only the still-undeployed group
  // cards show, windowed to DECK_WIN; placing a group drops its card and slides the next queued type in, until all are placed.
  var DECK_WIN = 4;   // a four-card hand: four visible, the rest queued behind (handLeft shows how many remain)
  function aibDeploy() { return !!(S && S.meta && S.meta.aib && S.phase === 'deploy'); }
  function deckList9(hd) { hd = hd || handOf(); return handTypes(hd).filter(function (t) { return (hd[t] | 0) > 0; }); }   // only groups with figures still to place
  function deckWindow9(hd) { return deckList9(hd).slice(0, DECK_WIN); }
  /** the next own unit of this type still in the hand (a gunner is never dealt: it comes with its cannon) */
  function unitOfType(t) {
    var us = S.rs.units;
    for (var i = 0; i < us.length; i++) if (us[i].side === ME && us[i].placed === false && us[i].type === t) return us[i].id;
    return null;
  }
  function startDeploy() {
    S.phase = 'deploy'; S.veiled = true;
    S.dep = { sel: null, pick: null, drag: null, hover: null, press: null, allSaid: false };
    // the enemy deploys at once — hidden behind the veil until the battle starts
    try { var ai = AI(); if (ai && ai.deploy) ai.deploy(S.rs, FOE, { level: S.meta.opponent || 'veteran' }); } catch (e) { console.warn('treasure ai deploy', e); }
    S.ds = TR().clone(S.rs);
    if (S.meta && S.meta.aib && S.stage && S.box) layout();          // V14: re-fit for the deploy phase (no rail band, field on the cards)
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
    if (!on && S.phase === 'live') { renderZone(); return; }             // ADDENDUM 22: the battle's card zone
    if (!on) { if (S.depL.innerHTML) S.depL.innerHTML = ''; return; }
    // owner feedback (V9): the zone shows only while something is left to place (or a card / figure is being moved) — once
    // every group is down nothing lights under or around the placed troops
    if (S.v9 && !(S.dep && (S.dep.sel || S.dep.pick || S.dep.drag)) && !S.rs.units.some(function (u) { return u.side === ME && u.placed === false; })) {
      S.depL.classList.remove('armed');
      if (S.depL.innerHTML) S.depL.innerHTML = '';
      renderSpawnMarks9();
      return;
    }
    var D = DPu(), cs = D.cell, AX = S.ax || 1, W = 600 * AX, g = 3, frags = [];
    var cells = []; try { cells = TR().deployCells(S.rs, ME); } catch (e) { cells = []; }
    var zone = D.rows * cs, vy0 = ME === 'p2' ? zone : 1000 - zone;                       // the zone band in viewBox y
    frags.push('<path class="tr-dep-dim" d="M0 0H' + W + 'V1000H0Z M0 ' + vy0 + 'V' + (vy0 + zone) + 'H' + W + 'V' + vy0 + 'Z" fill-rule="evenodd"/>');
    frags.push('<rect class="tr-dep-zone" x="1" y="' + (vy0 + 1) + '" width="' + (W - 2) + '" height="' + (zone - 2) + '" rx="10"/>');
    var rect = function (c, cls) {
      return '<rect class="' + cls + '" x="' + ((c.x - cs / 2) * AX + g).toFixed(1) + '" y="' + (1000 - c.y - cs / 2 + g) + '" width="' + (cs * AX - 2 * g).toFixed(1) + '" height="' + (cs - 2 * g) + '" rx="7"/>';
    };
    // ADDENDUM 21: the three lanes on your rows — a faint tint per flank, a thin divider, and a few chevrons up the field
    // showing where a figure placed in that column marches on its own
    var LN = lanes(), xb = [0, LN.cut[0], LN.cut[1], 600];
    // V92 owner «сетку вообще не показывать — шашечки, клетки»: bal.deploy.noGrid keeps only the soft zone band (the cells
    // stay the engine's own snap points) — no lane bands / chevrons / cell squares
    var noGrid = !!(S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.deploy && S.rs.cfg.bal.deploy.noGrid);
    if (!noGrid) WINGS.forEach(function (w, i) {
      frags.push('<rect class="tr-lane-band lane-' + w + '" x="' + (xb[i] * AX + 2).toFixed(1) + '" y="' + (vy0 + 2) + '" width="' + ((xb[i + 1] - xb[i]) * AX - 4).toFixed(1) + '" height="' + (zone - 4) + '" rx="9"/>');
      var lx = LN.x[w] * AX, dir = ME === 'p2' ? 1 : -1;
      for (var k = 0; k < 4; k++) {
        var cy = vy0 + (ME === 'p2' ? zone : 0) + dir * (46 + k * 64), cw = 13 * AX;
        frags.push('<path class="tr-lane-chev lane-' + w + '" style="opacity:' + (0.62 - k * 0.14).toFixed(2) + '" d="M' + (lx - cw).toFixed(1) + ' ' + (cy - dir * 9) + 'L' + lx.toFixed(1) + ' ' + cy + 'L' + (lx + cw).toFixed(1) + ' ' + (cy - dir * 9) + '"/>');
      }
    });
    if (!noGrid) [LN.cut[0], LN.cut[1]].forEach(function (x) { frags.push('<path class="tr-lane-cut" d="M' + (x * AX).toFixed(1) + ' ' + (vy0 + 6) + 'V' + (vy0 + zone - 6) + '"/>'); });
    if (!noGrid) cells.forEach(function (c) { frags.push(rect(c, 'tr-cell ' + (c.free ? 'free' : 'taken'))); });
    var hv = S.dep && S.dep.hover;
    if (hv && hv.cell && !noGrid) frags.push(rect(hv.cell, 'tr-cell hover ' + (hv.why ? 'bad' : 'ok') + ' lane-' + laneOf(hv.cell.x)));
    var html = ART().overlay(frags);
    // the lane names just above your rows (HTML: crisp at any field stretch)
    var ly = px(0, ME === 'p2' ? 1000 - zone - cs : zone + cs).y;     // a cell above the rows: clear of the front figures' heads
    // (V9: no lane names on the deploy screen — the field has no flank widget any more; the faint lane lines stay)
    if (!S.v9) WINGS.forEach(function (w) {
      var hot = hv && hv.cell && !hv.why && laneOf(hv.cell.x) === w;
      html += '<div class="tr-lane-l lane-' + w + (hot ? ' hot' : '') + '" data-testid="tr-lane-' + w + '" style="left:' + Math.round(px(LN.x[w], 0).x) + 'px;top:' + Math.round(ly) + 'px">' + T('tr.lane.' + w) + '</div>';
    });
    // the snap preview: a faint copy of the dragged figure standing on its cell
    var dr = S.dep && S.dep.drag;
    if (hv && hv.cell && !hv.why && dr && dr.type) {
      var sz = tokPx(dr.type), p = px(hv.cell.x, hv.cell.y);
      html += '<div class="tr-dep-pre" style="width:' + sz + 'px;height:' + sz + 'px;transform:translate(' + Math.round(p.x - sz / 2) + 'px,' + Math.round(p.y - sz / 2) + 'px)">' + depFigure(dr.type, sz, hv.cell.x) + '</div>';
    }
    S.depL.innerHTML = html;
    if (S.v9) renderSpawnMarks9();
  }
  /** a figure of your army for the drag ghost / the snap preview (a cannon without its gunner, facing inward like on the field) */
  function depFigure(type, sz, x) {
    var o = { type: type === 'gunner' ? 'foot' : type, side: ME, army: army(ME), size: sz };
    if (type === 'gunner') o.crewman = true;
    if (type === 'cannon') { o.gunner = false; o.dir = (x != null ? x : 300) < 300 ? 1 : -1; }
    try { return ART().token(o); } catch (e) { return ''; }
  }
  /** the card ghost under the finger: one figure, or the squad card's n figures side by side (the engine places them) */
  function squadGhost(t, sz, n) {
    if (!(n > 1)) return depFigure(t, sz, 300);
    var out = '', step = Math.round(sz * 0.52);
    for (var i = 0; i < n; i++) {
      var dx = Math.round((i - (n - 1) / 2) * step);
      out += '<span class="tr-ghost-fig" style="position:absolute;left:0;top:0;width:' + sz + 'px;height:' + sz + 'px;transform:translateX(' + dx + 'px)">' + depFigure(t, sz, 300) + '</span>';
    }
    return out;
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
    var deck = aibDeploy();                                            // owner V12: COMMANDER deploy = one cycling row of undeployed group cards
    var hd = handOf(), types = deck ? deckWindow9(hd) : handTypes(hd), key = (deck ? 'd:' : '') + types.join(',');
    S.handRow.classList.toggle('aib-deck', deck);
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
        if (deck && (!S.deckPrev || S.deckPrev.indexOf(t) < 0)) b.classList.add('tr-deck-in');   // a type newly slid into the window
        S.handB[t] = b;
        S.handRow.insertBefore(b, S.endB && S.endB.parentNode === S.handRow ? S.endB : null);
      });
      S.handRow.style.setProperty('--n', String(types.length || 1));
      if (deck) {
        // a single row — never the two-row wrap; the «Осталось: N» bar shows how many figures are left to place
        S.handRow.classList.remove('many9');
        S.handRow.classList.toggle('has-more', deckList9(hd).length > DECK_WIN);
        S.handRow.style.setProperty('--cols', String(types.length || 1));
        S.deckPrev = types.slice();
      } else {
        var many = types.length > 5;
        S.handRow.classList.toggle('many9', many);                      // owner feedback: past 5 cards the tray wraps into two rows (no swipe)
        S.handRow.classList.remove('has-more');
        S.handRow.style.setProperty('--cols', String(many ? Math.ceil(types.length / 2) : (types.length || 1)));
      }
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
      if (S.v9 && NEW9[t] && groupCount9(t) === 0) {
        // ADDENDUM 30: a reinforcement-only RESERVE card — no units to place; a tap pre-sets its spawn switch (starts paused)
        var onR = autoOn9(t), cR = cost9(t);
        b.classList.toggle('rsv9', true); b.classList.toggle('grp9', false); b.classList.toggle('placed', false);
        b.classList.toggle('off', false);
        b.dataset.auto = onR ? 'on' : 'off';
        b.setAttribute('aria-pressed', String(onR));
        b.setAttribute('aria-label', T('tr.unit.' + t) + ' · ' + T('tr.v9.reserve') + ' · ' + T(onR ? 'tr.v9.card.on' : 'tr.v9.card.off'));
        b.title = T('tr.unit.' + t) + ' · ' + T('tr.v9.reserveTip');
        var nEl = b.querySelector('.tr-hand-n'); if (nEl) nEl.innerHTML = resIcon9(cR.res, 11) + (cR.n != null ? '<b>' + cR.n + '</b>' : '');
        setText(b.querySelector('.tr-hand-free'), T(onR ? 'tr.v9.on' : 'tr.v9.paused'));
      } else if (S.v9) {
        // V9: a GROUP card — the whole type (×N) drops at once; once on the field it can be dropped again (it moves the group)
        var tot = groupCount9(t), on9 = tot > 0 && !n;
        b.classList.toggle('off', !tot);
        b.classList.toggle('grp9', true); b.classList.toggle('rsv9', false);
        b.classList.toggle('placed', on9);
        b.dataset.n = String(tot);
        b.setAttribute('aria-pressed', String(!!(S.dep && S.dep.sel === t)));
        b.setAttribute('aria-label', T('tr.unit.' + t) + ' ×' + tot + ' · ' + T(on9 ? 'tr.v9.onField' : 'tr.v9.group'));
        b.title = T('tr.unit.' + t) + ' ×' + tot + ' · ' + T('tr.v9.dropTip');
        setText(b.querySelector('.tr-hand-n'), '×' + tot);
        setText(b.querySelector('.tr-hand-free'), on9 ? T('tr.v9.onField') : T('tr.v9.deploy'));   // owner V10 set5: the род-войск name is already the card label + ×N badge; the band shows the action «Развернуть», never «Отряд»
      } else {
      b.classList.toggle('off', !n);
      b.setAttribute('aria-pressed', String(!!(S.dep && S.dep.sel === t)));
      b.setAttribute('aria-label', T('tr.unit.' + t) + ' ×' + n + ' · ' + T('tr.dep.free'));
      b.title = T('tr.unit.' + t) + ' · ' + T('tr.info.' + t);
      setText(b.querySelector('.tr-hand-n'), '×' + n);
      }
      b.querySelector('.tr-hand-free').style.height = bandH + 'px';
      var tk = S.handWH ? S.handWH.w + 'x' + S.handWH.h : '-';
      if (pic && pic.dataset.k !== tk) { pic.dataset.k = tk; pic.innerHTML = handTileHtml(t); }
    });
    S.endB.classList.toggle('ready', !handLeft(hd));
  }
  /** the strip over the widgets while deploying: «Осталось: N» (or «Все на местах») and a short lane hint */
  function renderDepBar() {
    if (!S || !S.depBar) return;
    var n = handLeft();
    setText(S.depLeft, n ? T('tr.dep.left', { n: n }) : T('tr.dep.all'));
    S.depLeft.classList.toggle('done', !n);
    setText(S.depHint, n ? (typeCards4() ? '' : T('tr.dep.laneHint')) : T('tr.dep.allSet'));
  }
  function placedLock9(t) {   // V9: a group whose whole squad is already on the field — the card is locked (drag the squad on the field to move it)
    return S.v9 && !NEW9[t] && groupCount9(t) > 0 && !(handOf()[t] > 0);
  }
  function handTap(t) {
    if (!S || S.phase !== 'deploy') return;
    if (S.v9 && NEW9[t] && groupCount9(t) === 0) { reserveTap9(t); return; }   // ADDENDUM 30: a reserve card toggles its spawn switch
    if (placedLock9(t)) { sound('tap'); var lb = S.handB[t]; if (lb) pulse(lb); toast(T('tr.v9.placedMove')); return; }
    if (!(S.v9 ? groupCount9(t) > 0 : handOf()[t] > 0)) { depReject({ src: 'hand', type: t }, 'none'); return; }
    sound('tap');
    S.dep.pick = null;
    S.dep.sel = S.dep.sel === t ? null : t;
    if (S.dep.sel) coach('depcell', 'tr.dep.pickCell');
    renderTokens(); renderHand(); renderDeploy();
  }
  /** a press on a hand widget: a tap selects it (handTap), a drag carries one of its figures onto the board */
  /** ADDENDUM 30: a deploy RESERVE card (a reinforcement-only role with no starting units) — a tap pre-sets its spawn switch */
  function reserveTap9(t) {
    // the deployment is not 'live', so go straight to the engine (check() allows a spawn toggle in the deployment too)
    var on = !autoOn9(t), r = input9({ kind: 'auto', type: t, on: on }, true);
    if (!r.ok && !r.legacy) { sound('miss'); if (r.why) toast(T('tr.reject.' + r.why)); return; }
    S.auto9[t] = on;
    sound('tap'); haptic(8);
    var b = S.handB[t]; if (b) pulse(b);
    renderHand();
  }
  function handDown(e, t) {
    if (!S || S.phase !== 'deploy' || !S.dep) return;
    if (S.v9 && NEW9[t] && groupCount9(t) === 0) return;                 // ADDENDUM 30: a reserve card has no group to drag — the click toggles it
    if (placedLock9(t)) return;                                         // V9: a fully-placed group card is locked — move the squad on the field instead
    var D = { src: 'hand', type: t, id: null, x0: e.clientX, y0: e.clientY, pid: e.pointerId, moved: false, lift: e.pointerType === 'mouse' ? 18 : 44, group: !!S.v9 };
    S.dep.press = D;
    var mv = function (ev) {
      if (ev.pointerId !== D.pid || !S || !S.dep) return;
      var dx = ev.clientX - D.x0, dy = ev.clientY - D.y0;
      if (!D.moved && !D.dead && Math.sqrt(dx * dx + dy * dy) > UIK().dragPx * 1.2) {
        D.id = D.group ? null : unitOfType(t);
        if (D.group ? !(groupCount9(t) > 0) : !D.id) { D.dead = true; depReject(D, 'none'); return; }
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
      if (D.group) { var gn = Math.min(groupCount9(D.type), 5); D.ghost.classList.add('squad'); D.ghost.setAttribute('data-n', String(gn)); D.ghost.innerHTML = squadGhost(D.type, sz, gn); }
      else D.ghost.innerHTML = depFigure(D.type, sz, D.src === 'board' ? (TR().unit(S.rs, D.id) || {}).x : 300);
      document.body.appendChild(D.ghost);
    }
    haptic(8);
    renderTokens(); renderHand();
  }
  /* ADDENDUM 27 A1 — FORGIVING PLACEMENT (the deployment and the live cards): a figure lands where the finger lets go; a release
     outside your rows or on a taken cell goes to the nearest free cell along the drag (TR.nearestDrop: the ray from where the
     drag started through the release point, onto your rows). Only a drop over the cards / the command bar cancels. */
  /** stage px → engine tenths, NOT clamped onto the field (a release off the field still has a direction) */
  function fromStageRaw(sx, sy) { return { x: sx / (S.sx || S.s) * 10, y: 1000 - sy / S.s * 10 }; }
  /** a client point → engine tenths (unclamped) */
  function fieldAt(cx, cy) { var r = S.stage.getBoundingClientRect(); return fromStageRaw(cx - r.left, cy - r.top); }
  /** is a client point over the cards / the command bar (below the field)? A drop there cancels */
  function overBar(cx, cy) {
    if (!S.cmd || !S.stage) return false;
    var cr = S.cmd.getBoundingClientRect(), r = S.stage.getBoundingClientRect();
    return cx >= cr.left && cx <= cr.right && cy >= cr.top && cy <= cr.bottom && cy > r.bottom;
  }
  /** within two rows of your zone (a TAP there with an armed card / figure is forgiven onto your rows; further up it disarms —
      a drag release is always forgiven) */
  function nearZone(p) { var D = DPu(), z = D.rows * D.cell + 2 * D.cell; return ME === 'p2' ? p.y >= 1000 - z : p.y <= z; }
  /** where a drag would land: { strip } over the command bar, else the forgiving zone cell (TR.nearestDrop) and the engine's why
      (null = it goes there; 'taken' = your rows are full) */
  function depTarget(cx, cy, D) {
    // the lifted figure (not the finger under it) decides: your bottom row borders the command bar, the finger sits below it
    var fx = cx, fy = cy - (D.lift || 0);
    if (overBar(fx, fy)) return { strip: true };
    if (D.group) { var gc = dropPt9(depFrom(D), fieldAt(fx, fy), D.type); return gc ? { cell: gc, why: null } : { why: 'taken' }; }   // V9: the group's point
    return depDrop(depFrom(D), fieldAt(fx, fy), D.id);
  }
  /** where a deployment drag started, in engine tenths: the dragged figure's cell, else the widget under the finger */
  function depFrom(D) {
    if (D.src === 'board' && D.id) { var u = TR().unit(S.rs, D.id); if (u && u.x != null) return { x: u.x, y: u.y }; }
    return D.x0 != null ? fieldAt(D.x0, D.y0 - (D.lift || 0)) : null;
  }
  /** the forgiving cell for unit `id` released at `to` (dragged from `from`) and whether it may go there (TR.check) */
  function depDrop(from, to, id) {
    var c = null;
    try { c = TR().nearestDrop(S.rs, ME, from, to, id ? { id: id } : null); } catch (e) { c = TR().snapCell(ME, to.x, to.y, S.rs); }
    if (!c) return { why: 'taken', at: to };
    var why = id ? TR().check(S.rs, { kind: 'place', side: ME, id: id, x: c.x, y: c.y }) : 'unknown';
    return { cell: c, why: why || null };
  }
  /** the zone cell for a TAP at a stage point: your rows → that cell (a taken one → the nearest free); elsewhere in your half →
      the nearest free cell of your rows; further up → { why: 'zone' } (the tap disarms) */
  function depCellAt(sx, sy, id) {
    var p = fromStage(sx, sy, S.s, S.sx);
    if (!TR().snapCell(ME, p.x, p.y, S.rs) && !nearZone(p)) return { why: 'zone', at: p };
    return depDrop(null, p, id);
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
    if (t.strip) { if (D.src === 'board') depUnplace(D.id); return; }   // over the cards: back in the hand / cancelled
    if (t.why) { depReject(D, t.why); return; }
    if (D.group) {                                                    // V9: the whole group jumps in (board source = move the placed squad to the new flank)
      if (D.src === 'board') { S.rs.units.forEach(function (u) { if (u.side === ME && u.type === D.type && u.placed !== false) { try { TR().unplace(S.rs, ME, u.id); } catch (e) { /* unplace */ } } }); }
      dropGroup9(D.type, t.cell); return;
    }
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
  /** the standard formation (every figure back on its lineup cell) — no button any more (ADDENDUM 21); kept for the tests */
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
    if (!handLeft(hd) && !S.dep.allSaid) {
      S.dep.allSaid = true;
      genSay(ME, T('tr.dep.allSet'), 2600, 2, 'depall');
      if (S.v9) {   // owner feedback: no button — the battle begins on its own once the whole army is on the field
        var me = S;
        clearTimeout(S.dep.goT);
        S.dep.goT = setTimeout(function () { if (S === me && S.phase === 'deploy' && !handLeft()) finishDeploy(true); }, 700);
        if (S.dep.goT && S.dep.goT.unref) S.dep.goT.unref();
      } else pulse(S.endB);
    }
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
      P.drag = { src: 'board', id: u.id, type: u.type, lift: P.lift, group: !!(S.v9 && !NEW9[u.type] && u.type !== 'gunner') };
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
    // (V9: a double tap is a command only — the deployment has no command for it, so it never opens the character card)
    if (S.lastTap && any && S.lastTap.id === any.id && t - S.lastTap.t <= UIK().dblMs) { S.lastTap = null; if (!S.v9) { openCard(any); return; } }
    S.lastTap = { t: t, x: P.x, y: P.y, id: any ? any.id : null };
    if (P.own && P.own.kind === 'unit') {
      sound('tap');
      S.dep.sel = null;
      S.dep.pick = S.dep.pick === P.own.id ? null : P.own.id;
      if (S.dep.pick) coach('depcell', 'tr.dep.pickCell');
      renderTokens(); renderHand(); renderDeploy();
      return;
    }
    if (S.v9 && S.dep.sel && !S.dep.pick) {
      // V9: an armed group card, then a tap on the field — the group drops at the nearest point of your rows
      var gp = fromStage(P.x, P.y, S.s, S.sx);
      if (!TR().snapCell(ME, gp.x, gp.y, S.rs) && !nearZone(gp)) { depReject({ src: 'hand', type: S.dep.sel }, 'zone'); return; }
      var gsel = S.dep.sel, gc = dropPt9(null, gp, gsel);
      if (!gc) { depReject({ src: 'hand', type: gsel }, 'taken'); return; }
      S.dep.sel = null;
      dropGroup9(gsel, gc);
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
    if (c.cell && !hints().tr8deptap) { hints().tr8deptap = true; saveP(); showCoach(T(S.v9 ? 'tr.v9.dep.hint' : 'tr.dep.hint'), 'dephint'); }
  }
  /** «В бой!» (ADDENDUM 21: only once the whole hand is on the field — no countdown, no auto deploy): beginBattle, the veil
      lifts, the enemy appears row by row, your General reacts — then your first turn. → a promise (the tests wait for it) */
  function finishDeploy(auto) {
    if (!S || S.phase !== 'deploy') return Promise.resolve();
    if (handLeft() > 0) {
      // the engine refuses too (why 'hand'); say what is missing and shake the hand
      sound('miss'); haptic(20); toast(T('tr.dep.needAll'));
      Object.keys(S.handB || {}).forEach(function (t) { var b = S.handB[t]; if (b && !b.classList.contains('off')) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); } });
      return Promise.resolve();
    }
    dropGesture();
    genDrop(['dephint', 'depall']);                                   // the deployment hints stay in the deployment
    S.dep.sel = null; S.dep.pick = null;
    var evs = [];
    try { evs = TR().beginBattle(S.rs) || []; } catch (e) { console.warn('treasure beginBattle', e); }
    if (S.rs.phase === 'deploy') { toast(T('tr.dep.needAll')); return Promise.resolve(); }
    var tok = S.tok = {};
    S.phase = 'reveal';
    S.ds = TR().clone(S.rs);
    evs.forEach(function (ev) { if (ev.t === 'place' && ev.side === ME) S.popIds[ev.id] = 1; });
    if (S.root) S.root.classList.add('revealing');                    // the formation steps onto the General's line smoothly
    S.handRow.dataset.k = '';
    renderAll(true); renderCmd(); renderDeploy();
    sound('banner');
    banner(T('tr.dep.goB'), 'mine', 1200); void auto;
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
      startLive();
      voice(ME, 'reveal', 3);
      battleCoach();
    });
  }
  /** a figure of the revealed enemy army appears (fades in, drops onto its cell) */
  function revealPop(d, delay) {
    if (!d || !d.fig || S.fast || reduced()) return;
    try { d.fig.animate([{ opacity: 0, transform: 'translateY(-16px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: delay || 0, easing: 'cubic-bezier(.34,1.3,.64,1)', fill: 'backwards' }); } catch (e) { /* no WAAPI */ }
  }

  /* ---------------------------------------------------------------- ADDENDUM 22: the engine adapter (UI actions → engine inputs)
     BASH BATTLE runs in REAL TIME. Every call the screen makes into the engine for the live battle goes through ENG, so a
     different engine API is reconciled in this one place:
       ENG.rt()                 the engine runs in real time: TR.step(rs, ms), or apply accepts {kind:'tick', ms}
       ENG.tick(ms)             advance the deterministic battle by ms → its events
       ENG.input(inp)           apply one of YOUR inputs (side: p1) → {ok, why, events}
       ENG.buy(t, pay, cell)    a card dropped on a cell of your rows → {kind:'buy', unit, pay, x, y}
       ENG.buyWhy(t, pay, cell) null when that buy is allowed now, else the engine's why ('zone', 'taken', 'gold', 'elixir' …)
       ENG.cells()              the cells of your deploy zone, {x, y, free}
       ENG.ai()                 the enemy decides (AI.plan(rs, side, level); AI.think on an older brain) → its events
       ENG.thinkMs()            how often the enemy decides, in BATTLE time: AI.thinkMs(level) (TREASURE_V8.AI.think)
       ENG.fire(cid, tg, q)     a manual shot with the power-meter release quality q ∈ [0, 1] → {kind:'fire', cannon, target, q}
       ENG.hold(cid, on)        while you aim a weapon its automatic fire is held (when the engine offers it; see below)
     The old turn-engine "pulse" stand-in is gone: the engine is real time (TR.step / {kind:'tick'}). */
  var ENG = {
    rt: function () {
      var G = TR(); if (typeof G.step === 'function') return true;
      try { return G.check(S.rs, { kind: 'tick', ms: 0, side: ME }) == null; } catch (e) { return false; }
    },
    tick: function (ms) {
      var G = TR(), r = typeof G.step === 'function' ? G.step(S.rs, ms) : G.apply(S.rs, { kind: 'tick', ms: ms });
      return Array.isArray(r) ? r : ((r && r.events) || []);
    },
    input: function (inp) { return TR().apply(S.rs, Object.assign({ side: ME }, inp)); },
    buy: function (t, pay, cell) { return { kind: 'buy', unit: t, pay: 'elixir', x: cell.x, y: cell.y, wing: laneOf(cell.x) }; },   // ADDENDUM 24: elixir only
    buyWhy: function (t, pay, cell) {
      if (!cell) return 'zone';
      if (!pay) return 'elixir';
      try { return TR().check(S.rs, Object.assign({ side: ME }, ENG.buy(t, pay, cell))) || null; } catch (e) { return 'input'; }
    },
    zoneCell: function (pt) { try { return TR().snapCell(ME, pt.x, pt.y, S.rs); } catch (e) { return null; } },
    /** ADDENDUM 27 A1: the forgiving drop cell (TR.nearestDrop: from = where the drag started, to = the release; both engine
        tenths, unclamped) → a free cell of your rows, null when they are full; an engine without it: the snapped cell */
    dropCell: function (from, to) {
      var G = TR();
      try { if (typeof G.nearestDrop === 'function') return G.nearestDrop(S.rs, ME, from, to); } catch (e) { /* fall back */ }
      return ENG.zoneCell({ x: clamp(Math.round(to.x), 0, 600), y: clamp(Math.round(to.y), 0, 1000) });
    },
    cells: function () { try { return TR().deployCells(S.rs, ME) || []; } catch (e) { return []; } },
    level: function () { return (S && S.meta && S.meta.opponent) || 'veteran'; },
    thinkMs: function () {
      var A = AI(), lv = ENG.level(), v = null;
      try { v = A && typeof A.thinkMs === 'function' ? A.thinkMs(lv) : null; } catch (e) { v = null; }
      if (!(v > 0)) { var th = (K().AI || {}).think || {}; v = th[lv]; }
      return v > 0 ? v : RT0.aiMs;
    },
    ai: function () {
      var A = AI(), lv = ENG.level(), plan = [], evs = [];
      if (!A) return evs;
      var f = typeof A.plan === 'function' ? A.plan : A.think;
      try { plan = (f ? f.call(A, S.rs, FOE, lv) : []) || []; } catch (e) { console.warn('treasure ai', e); plan = []; }
      plan.forEach(function (inp) {
        if (!inp || inp.kind === 'endTurn' || inp.kind === 'surrender' || S.rs.over) return;
        var r = TR().apply(S.rs, Object.assign({ side: FOE }, inp));
        if (r && r.ok) evs = evs.concat(r.events || []);
      });
      return evs;
    },
    fire: function (cid, target, q) {
      var inp = { kind: 'fire', cannon: cid, target: target };
      if (q != null) inp.q = Math.round(clamp(q, 0, 1) * 100) / 100;
      return inp;
    },
    /** hold the automatic fire of weapon cid while you aim it. The engine fires an idle weapon the very step it reloads, so a
        manual power-meter shot needs the engine to wait: TR.holdFire(rs, id, on) or an {kind:'aim', cannon, on} input when the
        engine has one; without it this is a no-op (the weapon may fire on its own before you release). → true when held */
    hold: function (cid, on) {
      var G = TR(), rs = S && S.rs; if (!rs || !cid) return false;
      try {
        if (typeof G.holdFire === 'function') { G.holdFire(rs, cid, !!on); return true; }
        var inp = { kind: 'aim', side: ME, cannon: cid, on: !!on };
        if (G.check(rs, inp) == null) { G.apply(rs, inp); return true; }
      } catch (e) { /* no hold in this engine */ }
      return false;
    }
  };

  /* ---------------------------------------------------------------- JUDGE §2 «Фланги» (phase 1 UI): the flank strip
     A thin strip right above the fighter cards, three thirds = the three lanes (Левый / Центр / Правый, x 0–200 / 200–400 /
     400–600), each with its command icon and a power bar (own vs enemy strength in that lane). Gestures on a third:
       tap → a fan of the 5 commands opens upward over the field above that third (never over the cards) → tap one = done (2 taps);
       swipe up → Атаковать (Штурм when it already attacks); swipe down → Отступить; long press (400 ms) → the whole flank is
       selected as a squad for drag orders. The fan carries the «Все фланги» scope chip (the next command goes to all three) and
       the «Помощник» toggle. On the field: a small banner per lane with its command (only while it is not the default «Атаковать»
       or just changed), the enemy's three command marks on the top edge, a «личный приказ» pip on your units with a personal
       order, the storm horn ring, fort capture rings; «Двойной эликсир» (banner + the elixir bar turns gold, ×2).
     Engine contract (§2.2, read only): input { kind: 'flank', side, lane: 'L'|'C'|'R'|'all', cmd }, state rs.flank[side][lane]
     = { cmd, line, since, … }, helpers TR.FLANK_CMDS / TR.flankOf / TR.flankUnits / TR.flankPower, events flank / flankHorn /
     flankArrive / parting. Feature-detected: until the engine has it, a command is emulated through today's order / attack / stop
     inputs by the voice executor's flankPlan (js/voice.js — the same emulation the voice uses); without either the strip stays hidden. */
  /* ADDENDUM 27 A3: the flank buttons read «Левый фланг» / «Центр» / «Правый фланг»; a TAP opens a vertical menu attached
     above the button (never over the cards): Атаковать · Штурм · Захватить форт (the centre: замок) · Держать линию · Обстрел ·
     На помощь · Отступить, with the «Все фланги» and «Помощник» chips on top — it replaces the arc fan (S.fan, the tr-fan-*
     test ids and the swipes stay). A4: each button carries a small mic icon: a HOLD on the button scopes what you say to that
     flank (the voice controller's holdStart / holdEnd); on touch the first tap on the mic icon switches the voice on
     (pointerdown is not a user gesture there); where voice is unavailable the icons are dimmed with a «?» and explain
     themselves (the top-bar mic's sheet); a hold then selects the flank as before. */
  var FLANK_CMDS = ['hold', 'attack', 'storm', 'bombard', 'retreat', 'capture', 'help'];
  var MENU_CMDS = ['attack', 'storm', 'capture', 'hold', 'bombard', 'help', 'retreat'];
  var FL_W = { foot: 1, archer: 1.5, grenadier: 2, horse: 2, cannon: 3, gunner: 0.5 };
  var FL0 = { holdMs: 400, swipePx: 22, fanMs: 6000, hornMs: 3000, warnR: 0.5, warnMs: 5000, goR: 1.8, waverGapMs: 30000, chgMs: 2600 };
  function VC() { return BC.voice || null; }
  /** does the engine know the flank command? its helpers say so; else check() must answer something other than 'input'
      ('phase' / 'over' come before the kind is read, so they prove nothing) */
  function flankEngine(rs) {
    var G = TR(); if (!G || !rs) return false;
    if (typeof G.flankOf === 'function' || Array.isArray(G.FLANK_CMDS)) return true;
    try { var w = G.check(rs, { kind: 'flank', side: ME, lane: 'C', cmd: 'hold' }); return w !== 'input' && w !== 'phase' && w !== 'over'; } catch (e) { return false; }
  }
  /** 'engine' (the real flank input) · 'emu' (emulated through the voice executor's flankPlan) · null (no flank strip) */
  function flankMode(rs) { var V = VC(); return flankEngine(rs) ? 'engine' : (V && typeof V.flankPlan === 'function' ? 'emu' : null); }
  function flankUnitIds(rs, side, lane) {
    var G = TR();
    if (lane !== 'all' && G && typeof G.flankUnits === 'function') { try { var r = G.flankUnits(rs, side, lane); if (Array.isArray(r)) return r.slice(); } catch (e) { /* stub */ } }
    return rs.units.filter(function (u) { return u.side === side && u.hp > 0 && u.placed !== false && u.type !== 'general' && u.type !== 'gunner' && (lane === 'all' || laneOf(u.x) === lane); }).map(function (u) { return u.id; });
  }
  /** flankPower(rs, side, lane) → {own, foe, ratio}: TR.flankPower when the engine has it, else Σ type weight × hp share of the
      living figures standing in that lane (ratio 9 when the foe has none there, 1 when nobody is there) */
  function flankPower(rs, side, lane) {
    var G = TR();
    if (G && typeof G.flankPower === 'function') { try { var p = G.flankPower(rs, side, lane); if (p && isFinite(p.own) && isFinite(p.foe)) return { own: p.own, foe: p.foe, ratio: isFinite(p.ratio) ? p.ratio : (p.foe > 0 ? p.own / p.foe : (p.own > 0 ? 9 : 1)) }; } catch (e) { /* stub */ } }
    var own = 0, foe = 0;
    rs.units.forEach(function (u) {
      if (!(u.hp > 0) || u.placed === false || !FL_W[u.type] || laneOf(u.x) !== lane) return;
      var v = FL_W[u.type] * clamp(u.hp / hpMax(u.type), 0, 1);
      if (u.side === side) own += v; else if (u.side === other(side)) foe += v;
    });
    own = Math.round(own * 10) / 10; foe = Math.round(foe * 10) / 10;
    return { own: own, foe: foe, ratio: foe > 0 ? Math.round(own / foe * 100) / 100 : (own > 0 ? 9 : 1) };
  }
  /** a flank's current command: the engine's (TR.flankOf / rs.flank) or, emulated, the last one sent while its figures still
      carry the orders it gave (then they march again = «Атаковать», the default) */
  function flankStateOf(rs, side, lane, emu) {
    var G = TR(), st = null;
    try { if (G && typeof G.flankOf === 'function') st = G.flankOf(rs, side, lane); } catch (e) { st = null; }
    // rs.flank without the helpers counts only when the engine takes the flank input (an emulated strip keeps its own state)
    if (!st && !emuOnly(rs) && rs.flank && rs.flank[side] && rs.flank[side][lane]) st = rs.flank[side][lane];
    if (st && st.cmd) return { cmd: st.cmd === 'advance' ? 'attack' : st.cmd, line: st.line != null ? st.line : null, since: st.since || 0, engine: true };
    var e = emu && emu[lane];
    if (e && e.ids && e.ids.some(function (id) { var u = G.unit(rs, id); return u && u.hp > 0 && u.order; })) return { cmd: e.cmd, line: null, since: e.t || 0, engine: false };
    return { cmd: 'attack', line: null, since: 0, engine: false };
  }
  function emuOnly(rs) { return (S && S.rs === rs && S.flMode) ? S.flMode === 'emu' : !flankEngine(rs); }
  /** the 1-gesture shortcut of a vertical swipe dy (px, screen down +): up = attack (storm when already attacking), down = retreat */
  function swipeCmd(cur, dy, thr) {
    thr = thr || FL0.swipePx;
    if (dy <= -thr) return cur === 'attack' ? 'storm' : 'attack';
    if (dy >= thr) return 'retreat';
    return null;
  }
  /** ADDENDUM 27 A3: the menu's geometry above a flank button whose centre is cx and whose top edge is baseY (root px; W = root
      width, H0 = the room above the button): n items stacked upward + the chips row on top. → { left, width, bottom, top, itemH,
      cx }: the box stays above baseY (never over the cards) and inside the screen; the items shrink (down to 34 px) when the
      room is short */
  function menuGeom(cx, baseY, W, n, H0) {
    n = n || MENU_CMDS.length;
    var width = Math.min(214, Math.max(150, W - 16)), chipsH = 38, pad = 6;
    var room = (H0 != null ? H0 : baseY) - 10, itemH = clamp(Math.floor((room - chipsH - 2 * pad) / n), 34, W >= 700 ? 46 : 42);
    var left = clamp(Math.round(cx - width / 2), 8, Math.max(8, W - 8 - width));
    var hh = n * itemH + chipsH + 2 * pad, bottom = Math.round(baseY - 6);
    return { left: left, width: width, bottom: bottom, top: bottom - hh, itemH: itemH, chipsH: chipsH, cx: Math.round(cx) };
  }
  /** a fort's capture progress → {side, p ∈ [0, 1]} or null. Engine (FORTS.captureMs): isl.capture = {side, p} or {side, ms}
      (ms elapsed of FORTS.captureMs) or {side, since} (battle time it started) */
  function captureOf(rs, isl) {
    var c = isl && (isl.capture || isl.cap);
    if (!c || !(c.side === 'p1' || c.side === 'p2')) return null;
    var tot = (K().FORTS || {}).captureMs || c.total || 0, p = null;
    if (typeof c.p === 'number') p = c.p;
    else if (typeof c.ms === 'number' && tot > 0) p = c.ms / tot;
    else if (typeof c.since === 'number' && tot > 0 && typeof rs.t === 'number') p = (rs.t - c.since) / tot;
    return p == null ? null : { side: c.side, p: clamp(p, 0, 1) };
  }
  /** «Двойной эликсир»: the engine says so (rs.elixirMul > 1 / rs.x2 / rs.late) or ELIXIR.late {ms, mul > 1} and the clock is
      inside its last ms */
  function x2Of(rs, clockLeft) {
    if (!rs) return false;
    if (rs.x2 || rs.late === true || (typeof rs.elixirMul === 'number' && rs.elixirMul > 1)) return true;
    var L = (K().ELIXIR || {}).late;
    return !!(L && L.ms > 0 && (L.mul || 2) > 1 && typeof clockLeft === 'number' && clockLeft > 0 && clockLeft <= L.ms);
  }
  function flName(lane) { return T('tr.flank.name.' + lane); }
  /** a figure of yours on its OWN order (a drag) — not one the emulated flank command gave it */
  function personalOrder(id) {
    var u = null; try { u = TR().unit(S.rs, id); } catch (e) { u = null; }
    if (!u || !u.order) return false;
    for (var w in S.flEmu) { var em = S.flEmu[w]; if (em && em.ids && em.ids.indexOf(id) >= 0) return false; }
    return true;
  }
  function flIcon(cmd, sz) { try { return ART().flankIcon(cmd, sz) || ''; } catch (e) { return ''; } }

  /** the strip's DOM (built once per buildCmd into the reserved row) */
  var FL_MIC = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/>' +
    '<path d="M6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  function buildFlanks() {
    var row = S.flankRow; row.innerHTML = ''; S.flB = {};
    WINGS.forEach(function (w) {
      var ic = h('span.tr-fl-ic', { 'aria-hidden': 'true' }), nm = h('span.tr-fl-nm', T('tr.flank.' + w)), q = h('span.tr-fl-q', { 'aria-hidden': 'true' });
      var mic = h('span.tr-fl-mic', { 'data-testid': 'tr-fl-mic-' + w, 'data-state': 'off', 'aria-hidden': 'true', html: FL_MIC });
      var own = h('i.tr-fl-own'), bar = h('i.tr-fl-bar', { 'aria-hidden': 'true', 'data-testid': 'tr-fl-bar-' + w }, own);
      var b = h('button.tr-fl', { type: 'button', 'data-lane': w, 'data-testid': 'tr-fl-' + w, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, h('span.tr-fl-r1', ic, nm, mic), q, bar);
      b.addEventListener('pointerdown', function (e) { flDown(e, w); });
      b.addEventListener('click', function (e) { e.preventDefault(); if (e.detail === 0) toggleFan(w); });   // the keyboard
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      S.flB[w] = { el: b, ic: ic, nm: nm, q: q, own: own, bar: bar, mic: mic, cmd: '' };
      row.appendChild(b);
    });
  }
  /** the voice as the flank mics see it: 'na' (unavailable / blocked: dimmed, «?»), 'off' (available, not switched on), 'on'
      (switched on: a hold talks), 'talk' (this lane is held and listening) */
  function micState(lane) {
    var V = VC(), st = V && V.state ? V.state() : 'detached';
    if (!V || st === 'detached' || st === 'unsupported' || st === 'denied') return 'na';
    if (V.holding && V.holding() === lane) return 'talk';
    return V.enabled && V.enabled() ? 'on' : 'off';
  }
  /** the strip follows the flanks (the chrome cadence): icon, power bar, the newbie pulses; «Двойной эликсир» */
  function renderFlanks() {
    if (!S || !S.flB) return;
    var rs = S.rs, live = S.phase === 'live' && !rs.over && rs.phase !== 'deploy';
    if (live) S.flMode = flankMode(rs);
    var on = (S.phase === 'live' || S.phase === 'over') && rs.phase !== 'deploy' && !!S.flMode;
    S.flankRow.classList.toggle('on', on);
    S.flankRow.classList.toggle('coach', on && !!S.flCoach);
    S.cmd.classList.toggle('fl-on', on);
    if (!on) { if (S.fan) closeFan(); return; }
    var t = typeof rs.t === 'number' ? rs.t : 0;
    WINGS.forEach(function (w) {
      var B = S.flB[w], st = flankStateOf(rs, ME, w, S.flEmu), pw = flankPower(rs, ME, w);
      if (B.cmd !== st.cmd) { B.cmd = st.cmd; B.ic.innerHTML = flIcon(st.cmd, 18); B.el.dataset.cmd = st.cmd; }
      var share = pw.own + pw.foe > 0 ? pw.own / (pw.own + pw.foe) : 0.5, fw = String(Math.round(share * 100) / 100);
      if (B.bar.dataset.f !== fw) { B.bar.dataset.f = fw; B.own.style.transform = 'scaleX(' + fw + ')'; }
      // no contact (TR.flankPower counts only the foes within reach of our front: foe 0 at the start) → the full bar in a calm
      // neutral tone, not a green «ahead» nobody earned
      var tone = pw.own + pw.foe <= 0 ? 'none' : pw.foe <= 0 ? 'clear' : pw.ratio >= 1.25 ? 'ahead' : pw.ratio < 0.8 ? 'behind' : 'even';
      if (B.bar.dataset.tone !== tone) B.bar.dataset.tone = tone;
      // «Помощник» (§2.7 / §2.6 coach pulses): red «Назад?» when out-powered 2:1 for 5 s; gold «Штурм!» when the lane fort is
      // ours and the flank is ≥ 1.8 × the enemy there
      var warn = false, go = false;
      if (S.assist && live) {
        if (pw.foe > 0 && pw.ratio < FL0.warnR) { if (S.flW[w] == null) S.flW[w] = t; warn = t - S.flW[w] >= FL0.warnMs && st.cmd !== 'retreat'; }
        else delete S.flW[w];
        var isl = null; try { isl = TR().island(rs, (TR().LANE_FORT || { L: 'w', C: 'big', R: 'e' })[w]); } catch (e) { isl = null; }
        go = !warn && !!isl && isl.owner === ME && !isl.rubble && pw.ratio >= FL0.goR && st.cmd !== 'storm';
        if (warn && !B.warn) { var said = S.flSaid[w]; if (said == null || t - said >= FL0.waverGapMs) { S.flSaid[w] = t; genSay(ME, T('tr.flank.waver', { f: flName(w) }), 2400, 2, 'waver'); } }
      }
      B.warn = warn;
      B.el.classList.toggle('warn', warn); B.el.classList.toggle('go', go);
      setText(B.q, warn ? T('tr.flank.backQ') : go ? T('tr.flank.stormQ') : '');
      B.el.classList.toggle('all', !!(S.fan && S.fan.all));
      B.el.classList.toggle('open', !!(S.fan && (S.fan.all || S.fan.lane === w)));
      var ms = micState(w);
      if (B.mic && B.mic.dataset.state !== ms) { B.mic.dataset.state = ms; B.mic.title = ms === 'na' ? T('vc.unsup.title') : T('tr.flank.mic', { f: flName(w) }); }
      B.el.classList.toggle('talk', ms === 'talk');
      var tip = T(ms === 'na' ? 'tr.flank.tip' : 'tr.flank.tipV', { f: flName(w), c: T('tr.flank.cmd.' + st.cmd) });
      if (B.el.title !== tip) { B.el.title = tip; B.el.setAttribute('aria-label', tip); }
      B.el.disabled = !live;
    });
    var x2 = !!(S.x2Force || S.x2Ev || x2Of(rs, S.clk && S.clk.match));
    if (x2 !== !!S.x2) {
      S.x2 = x2; S.root.classList.toggle('x2', x2);
      if (x2 && live) { banner(T('tr.x2'), 'x2', 1800, T('tr.x2sub')); sound('banner'); }
    }
  }
  /** banners on the field, the enemy's command marks on the top edge, the storm horn rings, the fort capture rings */
  function renderFlankField() {
    if (!S || !S.flL) return;
    var rs = S.rs, on = (S.phase === 'live' || S.phase === 'over') && !!S.flMode && !S.v9, out = [], tn = clockNow();   // V9: no flank banners
    if (on) {
      var LX = lanes().x, my = function (y) { return ME === 'p1' ? y : 1000 - y; };
      WINGS.forEach(function (w) {
        var st = flankStateOf(rs, ME, w, S.flEmu), y = null;
        if (st.cmd === 'hold' && st.line != null) y = my(st.line);
        else {
          var f = null;
          rs.units.forEach(function (u) { if (u.side === ME && u.hp > 0 && u.placed !== false && FL_W[u.type] && u.type !== 'gunner' && laneOf(u.x) === w) { var v = my(u.y); if (f == null || v > f) f = v; } });
          if (f != null) y = my(Math.min(f + 55, 880));
        }
        var horn = S.flHorn[w], hornOn = horn && horn.until > tn;
        var fresh = S.flChg[w] != null && tn - S.flChg[w] < FL0.chgMs;
        if (y == null || (st.cmd === 'attack' && !fresh && !hornOn)) return;
        var p = px(LX[w], clamp(y, 90, 910));
        out.push('<div class="tr-flb mine' + (fresh ? ' fresh' : '') + '" data-lane="' + w + '" data-cmd="' + st.cmd + '" data-testid="tr-flb-' + w + '" style="left:' + p.x.toFixed(0) + 'px;top:' + p.y.toFixed(0) + 'px" title="' + flName(w) + ': ' + T('tr.flank.cmd.' + st.cmd) + '">' +
          '<i class="tr-flb-pole"></i><span class="tr-flb-flag">' + flIcon(st.cmd, 14) + '</span>' + (hornOn ? '<i class="tr-flb-horn" data-testid="tr-horn-' + w + '"></i>' : '') + '</div>');
      });
      // the enemy's three commands on the top edge (only the engine's flanks: the emulation has no enemy commands)
      if (flankEngine(rs) && (rs.flank && rs.flank[FOE] || typeof TR().flankOf === 'function')) {
        WINGS.forEach(function (w) {
          var es = null; try { es = TR().flankOf ? TR().flankOf(rs, FOE, w) : rs.flank[FOE][w]; } catch (e) { es = null; }
          if (!es || !es.cmd) return;
          var c = es.cmd === 'advance' ? 'attack' : es.cmd, p = px(LX[w], 1000), eh = S.flHorn['foe' + w];
          out.push('<div class="tr-fle" data-lane="' + w + '" data-cmd="' + c + '" data-testid="tr-fle-' + w + '" style="left:' + p.x.toFixed(0) + 'px" title="' + T('tr.flank.enemy', { f: flName(w), c: T('tr.flank.cmd.' + c) }) + '">' + flIcon(c, 12) +
            (eh && eh.until > tn ? '<i class="tr-flb-horn"></i>' : '') + '</div>');
        });
      }
    }
    // the fort capture rings (FORTS.captureMs): an arc that fills in the captor's colour — in the building's own box when the
    // building stands in the figures' layer (so the building never hides its ring)
    (rs.islands || []).forEach(function (isl) {
      var c = captureOf(rs, isl), b = bldOf(isl.id), one = '';
      if (c && c.p > 0 && c.p < 1) {
        var rt = roofTop(isl), p = px(rt.x, rt.y);                   // the flag is planted on the roof, above the window / face
        one = '<div class="tr-capflag ' + (c.side === ME ? 'mine' : 'foe') + '" data-testid="tr-cap-' + isl.id + '" style="left:' + p.x.toFixed(0) + 'px;top:' + p.y.toFixed(0) + 'px;--p:' + c.p.toFixed(2) + '" title="' + T('tr.capture') + '"><i></i><b></b></div>';
      }
      if (!b) { if (one) out.push(one); return; }
      if (b.cap.dataset.k !== one) { b.cap.dataset.k = one; b.cap.innerHTML = one; }
    });
    var html = out.join('');
    if (S.flL.dataset.k !== html) { S.flL.dataset.k = html; S.flL.innerHTML = html; }
  }

  /* the gestures on a third */
  function flDown(e, lane) {
    if (!S || S.phase !== 'live' || S.rs.over || !S.flMode) return;
    if (e.button != null && e.button > 0) return;
    var tg = e.target, onMic = !!(tg && tg.closest && tg.closest('.tr-fl-mic'));
    var P = { lane: lane, x0: e.clientX, y0: e.clientY, id: e.pointerId, moved: false, long: false, mic: onMic, mouse: e.pointerType === 'mouse' };
    S.flPtr = P;
    P.holdT = setTimeout(function () { if (S && S.flPtr === P && !P.moved) { P.long = true; haptic(12); P.talk = flHold(lane, P.mouse); } }, FL0.holdMs);
    var mv = function (ev) {
      if (ev.pointerId !== P.id) return;
      var dx = ev.clientX - P.x0, dy = ev.clientY - P.y0;
      if (!P.moved && Math.sqrt(dx * dx + dy * dy) > 10) { P.moved = true; clearTimeout(P.holdT); }
    };
    var up = function (ev) {
      if (ev.pointerId !== P.id) return;
      clearTimeout(P.holdT);
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      if (!S || S.flPtr !== P) return;
      S.flPtr = null;
      // A4: release ends listening — the last phrase runs, scoped to this flank (a cancelled pointer drops it)
      if (P.talk) { flTalkEnd(lane, ev.type === 'pointercancel'); return; }
      if (P.long || ev.type === 'pointercancel') return;
      // the mic icon: pointerup is a user gesture on touch too — the dictation may start right here
      if (P.mic && !P.moved) { micTap(lane); return; }
      flGesture(lane, ev.clientY - P.y0, P.moved);
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  /** a finished gesture on a third: a vertical swipe = its shortcut command, a tap = the fan (toggles) */
  function flGesture(lane, dy, moved) {
    var c = swipeCmd(flankStateOf(S.rs, ME, lane, S.flEmu).cmd, dy);
    if (c) { closeFan(); return flankCmd(lane, c, 'swipe'); }
    if (!moved) toggleFan(lane);
    return null;
  }
  /** A4: a long press on a flank button. Voice switched on → hold-to-talk for that flank (true). Available but off: with a mouse
      the press itself is a user gesture, so the voice switches on and talks; on touch the mic icon has to be tapped first (a
      hint, the icon pulses). No voice here → the old long press (the flank becomes the selected squad). */
  function flHold(lane, mouse) {
    var V = VC(), ms = micState(lane);
    if (ms === 'na' || !V || !V.holdStart) { flankSelect(lane); return false; }
    if (ms === 'off') {
      if (!mouse) {
        toast(T('tr.flank.micFirst'));
        var mk = S.flB[lane] && S.flB[lane].mic; if (mk) { mk.classList.remove('nudge'); void mk.offsetWidth; mk.classList.add('nudge'); }
        return false;
      }
      try { V.enable(); } catch (e) { /* voice */ }
      if (!(V.enabled && V.enabled())) { flankSelect(lane); return false; }
    }
    closeFan();
    var ok = false; try { ok = !!V.holdStart(lane); } catch (e) { ok = false; }
    renderFlanks();
    return ok;
  }
  function flTalkEnd(lane, cancel) {
    var V = VC();
    try { if (V && V.holdEnd) V.holdEnd(lane, !!cancel); } catch (e) { /* voice */ }
    renderFlanks();
  }
  /** A4: a tap on a flank's mic icon: no voice here → the explanation sheet (as the top-bar mic); off → switch it on now (inside
      the tap: the platform dictation needs a user gesture) and keep it running; on → how to talk to a flank */
  function micTap(lane) {
    var V = VC(), ms = micState(lane);
    if (!V) return null;
    if (ms === 'na') { try { if (V.explain) V.explain(); else V.tap(); } catch (e) { /* voice */ } return 'explain'; }
    if (ms === 'off') { try { V.enable(); } catch (e) { /* voice */ } renderFlanks(); toast(T(V.enabled && V.enabled() ? 'tr.flank.micOn' : 'tr.flank.micHint')); return 'on'; }
    toast(T('tr.flank.micHint'));
    return 'hint';
  }
  /** long press: the whole flank becomes the selected squad (drag any of its figures to order all of them) */
  function flankSelect(lane) {
    if (!S || S.phase !== 'live') return null;
    closeFan();
    var ids = flankUnitIds(S.rs, ME, lane).filter(function (id) { var u = TR().unit(S.rs, id); return u && TR().mobile(u); });
    if (!ids.length) { sound('miss'); toast(T('vc.none')); return null; }
    var r = makeGroup(ids);
    toast(T('tr.flank.sel', { f: flName(lane) }));
    return r;
  }
  function toggleFan(lane) { if (S && S.fan && S.fan.lane === lane && !S.fan.all) { closeFan(); return null; } return openFan(lane); }
  function openFan(lane) {
    closeFan();
    if (!S || S.phase !== 'live' || S.rs.over || !S.flMode || !S.flB || !S.flB[lane]) return null;
    sound('tap');
    var b = S.flB[lane].el, r0 = S.root.getBoundingClientRect(), rb = b.getBoundingClientRect();
    var W = r0.width || (typeof window !== 'undefined' ? window.innerWidth : 390) || 390;
    var g = menuGeom(rb.left + rb.width / 2 - r0.left, rb.top - r0.top, W, MENU_CMDS.length);
    var F = { lane: lane, all: false, btn: {}, sp: g };
    F.el = h('div.tr-fan.tr-flm', { role: 'menu', 'data-testid': 'tr-fan', 'data-lane': lane, 'aria-label': flName(lane) });
    F.el.style.left = g.left + 'px'; F.el.style.width = g.width + 'px'; F.el.style.top = g.top + 'px'; F.el.style.height = (g.bottom - g.top) + 'px';
    F.el.style.setProperty('--ih', g.itemH + 'px');
    // the little pointer that ties the menu to its button
    var tip = h('i.tr-flm-tip', { 'aria-hidden': 'true' }); tip.style.left = clamp(g.cx - g.left, 18, g.width - 18) + 'px';
    F.allB = h('button.tr-fan-chip.all', { type: 'button', 'data-testid': 'tr-fan-all', 'aria-pressed': 'false' }, T('tr.flank.all'));
    F.allB.addEventListener('click', function (e) { e.preventDefault(); fanAll(); });
    // «Помощник» (the owner's chip text; on / off is the pressed state + its title — «Помощник: вкл.» did not fit the chip)
    F.asB = h('button.tr-fan-chip.assist', { type: 'button', 'data-testid': 'tr-fan-assist', 'aria-pressed': String(!!S.assist), title: T(S.assist ? 'tr.assist.on' : 'tr.assist.off') }, T('tr.assist'));
    F.asB.addEventListener('click', function (e) { e.preventDefault(); toggleAssist(); });
    F.el.appendChild(h('div.tr-fan-chips', F.allB, F.asB));
    var list = h('div.tr-flm-list');
    MENU_CMDS.forEach(function (c) {
      var lab = menuLabel(c, lane);
      var bt = h('button.tr-fan-b', { type: 'button', role: 'menuitemradio', 'data-cmd': c, 'data-testid': 'tr-fan-' + c, 'aria-label': lab, title: lab },
        h('span.tr-fan-ic', { 'aria-hidden': 'true', html: flIcon(c, 22) }), h('span.tr-fan-l', lab));
      bt.addEventListener('click', function (e) { e.preventDefault(); pickFan(c); });
      F.btn[c] = bt; list.appendChild(bt);
    });
    F.el.appendChild(list); F.el.appendChild(tip);
    ['pointerdown', 'touchstart', 'mousedown'].forEach(function (t) { F.el.addEventListener(t, function (e) { if (e && e.stopPropagation) e.stopPropagation(); armFan(); }); });
    S.root.appendChild(F.el);
    S.fan = F;
    F.outside = function (ev) { if (!S || S.fan !== F) return; var tg = ev && ev.target; if (tg && (F.el.contains(tg) || (S.flankRow && S.flankRow.contains(tg)))) return; closeFan(); };
    document.addEventListener('pointerdown', F.outside, true);
    b.setAttribute('aria-expanded', 'true');
    markFan(); armFan(); renderFlanks();
    return F;
  }
  /** a menu item's text: «Штурм» (the short form), «Захватить форт» — the centre's lane fort is the castle: «Захватить замок» */
  function menuLabel(c, lane) {
    if (c === 'capture') return T(lane === 'C' ? 'tr.flank.menu.captureC' : 'tr.flank.menu.capture');
    if (c === 'storm') return T('tr.flank.menu.storm');
    return T('tr.flank.cmd.' + c);
  }
  function armFan() { if (!S || !S.fan) return; var F = S.fan; clearTimeout(F.t); F.t = setTimeout(function () { if (S && S.fan === F) closeFan(); }, FL0.fanMs); if (F.t && F.t.unref) F.t.unref(); }
  function markFan() {
    var F = S && S.fan; if (!F) return;
    var cur = F.all ? null : flankStateOf(S.rs, ME, F.lane, S.flEmu).cmd;
    MENU_CMDS.forEach(function (c) { F.btn[c].classList.toggle('cur', c === cur); F.btn[c].setAttribute('aria-checked', String(c === cur)); });
    F.allB.setAttribute('aria-pressed', String(F.all)); F.allB.classList.toggle('on', F.all);
    F.el.classList.toggle('all', F.all);
  }
  function closeFan() {
    if (!S || !S.fan) return;
    var F = S.fan; S.fan = null;
    clearTimeout(F.t);
    try { document.removeEventListener('pointerdown', F.outside, true); } catch (e) { /* gone */ }
    if (F.el && F.el.parentNode) F.el.parentNode.removeChild(F.el);
    if (S.flB && S.flB[F.lane]) S.flB[F.lane].el.setAttribute('aria-expanded', 'false');
    renderFlanks();
  }
  function fanAll() { if (!S || !S.fan) return; S.fan.all = !S.fan.all; sound('tap'); markFan(); armFan(); renderFlanks(); }
  function pickFan(cmd) { if (!S || !S.fan) return null; var lane = S.fan.all ? 'all' : S.fan.lane; closeFan(); return flankCmd(lane, cmd, 'fan'); }
  /** «Помощник» (§2.7): on for the first 3 battles, then the player's choice; handed to the engine as cfg.assist[side] */
  function applyAssist() {
    if (!S || !S.rs || !S.rs.cfg) return;
    var on = !!S.assist, cur = S.rs.cfg.assist || {};
    if (!!cur[ME] === on) return;
    // the engine's logged input { kind: 'assist', side, on } (a replay stays exact; never mutate rs.cfg behind its back) when it
    // knows it; an older engine without it reads cfg.assist directly
    var G = TR(), inp = { kind: 'assist', side: ME, on: on }, why = 'input';
    try { why = G.check(S.rs, inp); } catch (e) { why = 'input'; }
    if (why == null) { try { var r = ENG.input(inp); if (r && r.ok) return; } catch (e) { /* fall back */ } }
    if (why === 'input') { var a = Object.assign({}, cur); a[ME] = on; S.rs.cfg.assist = a; }
  }
  function toggleAssist() {
    if (!S) return;
    S.assist = !S.assist; hints().flankAssist = S.assist; saveP(); applyAssist(); sound('tap');
    if (S.fan) { S.fan.asB.setAttribute('title', T(S.assist ? 'tr.assist.on' : 'tr.assist.off')); S.fan.asB.setAttribute('aria-pressed', String(S.assist)); armFan(); }
    renderFlanks();
  }
  /** send one flank command (lane L / C / R / 'all'): the engine's flank input, or its emulation (the voice executor's flankPlan) */
  function flankCmd(lane, cmd, how) {
    if (!S || S.phase !== 'live' || S.rs.over) return null;
    var mode = flankMode(S.rs); S.flMode = mode;
    if (!mode || FLANK_CMDS.indexOf(cmd) < 0) return null;
    var p, ok = false;
    if (mode === 'engine') {
      var r = act({ kind: 'flank', lane: lane, cmd: cmd });
      ok = !!r; p = { inputs: [{ kind: 'flank', lane: lane, cmd: cmd }], ids: flankUnitIds(S.rs, ME, lane), flank: { lane: lane, cmd: cmd, engine: true } };
    } else {
      p = BC.voice.flankPlan(S.rs, ME, lane, cmd, TR());
      S.flSending = true;
      try { (p.inputs || []).forEach(function (inp) { if (act(inp)) ok = true; }); } finally { S.flSending = false; }
    }
    if (!ok) { if (mode !== 'engine') { sound('miss'); toast(T('vc.none')); } return null; }
    p.how = how || 'tap';
    onFlank(lane, cmd, p);
    return p;
  }
  /** a flank command went out (a tap, a swipe, the voice): the strip, the banner, the figures' flash, the General's shout */
  function onFlank(lane, cmd, p) {
    if (!S) return;
    var ls = lane === 'all' ? WINGS : [lane], tn = clockNow(), G = TR(), eng = !!(p && p.flank && p.flank.engine);
    cmd = cmd === 'advance' ? 'attack' : cmd;
    ls.forEach(function (w) {
      S.flChg[w] = tn;
      if (!eng) S.flEmu[w] = { cmd: cmd, t: typeof S.rs.t === 'number' ? S.rs.t : 0,
        ids: ((p && p.ids) || []).filter(function (id) { var u = G.unit(S.rs, id); return u && laneOf(u.x) === w; }) };
      if (cmd === 'storm' && !eng) S.flHorn[w] = { until: tn + (((K().FLANK || {}).storm || {}).hornMs || FL0.hornMs), side: ME };
      delete S.flW[w];
    });
    if (S.flCoach) { S.flCoach = false; hints().tr8flank = true; saveP(); hintDone('flank'); }
    ((p && p.ids) || []).forEach(function (id) {
      var d = S.dom[id]; if (!d) return;
      d.el.classList.add('fl-hit');
      setTimeout(function () { try { d.el.classList.remove('fl-hit'); } catch (e) { /* gone */ } }, 1000);
    });
    genSay(ME, T('tr.flank.say.' + (cmd === 'capture' && lane === 'C' ? 'captureC' : cmd), { f: flName(lane) }), 1800, 3, 'flankSay');
    haptic(10);
    S.ds = TR().clone(S.rs);
    renderFlanks(); renderFlankField(); renderTokens();
  }
  /** the engine's flank events (§2.2) and the late-game ones; true = handled here */
  var FL_EV = { flank: 1, flankHorn: 1, flankArrive: 1, parting: 1, x2: 1, doubleElixir: 1, elixirLate: 1, rally: 1, moraleEnd: 1, help: 1, shift: 1 };
  function flankEvent(e) {
    if (!e || !FL_EV[e.t]) return false;
    var tn = clockNow(), ls = e.lane === 'all' ? WINGS : [e.lane];
    if (e.t === 'flank') { if (e.side === ME && e.by === 'auto') ls.forEach(function (w) { S.flChg[w] = tn; }); }
    else if (e.t === 'help') { if (e.side === ME && e.to) { S.flChg[e.to] = tn; toast(T('tr.flank.helpTo', { f: flName(e.lane), t: flName(e.to) })); } }
    else if (e.t === 'shift') { if (e.side === ME && e.to) { S.flChg[e.to] = tn; S.flChg[e.lane] = tn; toast(T('tr.flank.shiftTo', { f: flName(e.lane), t: flName(e.to) })); } }   // voice «левый фланг, на правый»
    else if (e.t === 'flankHorn') {
      var ms = ((K().FLANK || {}).storm || {}).hornMs || FL0.hornMs;
      ls.forEach(function (w) { S.flHorn[e.side === ME ? w : 'foe' + w] = { until: tn + ms, side: e.side }; });
      sound('banner');
    } else if (e.t === 'parting') {
      var d = S.dom[e.id];
      if (d && e.dmg) floatText(d.cx, d.cy - d.size * 0.8, '−' + e.dmg, 'dmg');   // the parting strike's loss, on the field
    } else if (e.t === 'rally' || e.t === 'moraleEnd') banner(T('tr.rally'), 'rally', 1600);
    else if (e.t === 'x2' || e.t === 'doubleElixir' || e.t === 'elixirLate') S.x2Ev = true;
    renderFlankField();
    return true;
  }

  /* ---------------------------------------------------------------- ADDENDUM 22: the live battle
     One requestAnimationFrame loop: tick() measures the real dt (the clocks' own time source, paused while the app is hidden or
     the menu / how-to is open) → advance(dt): the 5:00 clock, the engine tick (every tickMs, big gaps clamped), the enemy's
     decisions (every aiMs), the events played as they arrive (dice, shots, kills, gold: never blocking), and the view synced
     from the engine state every syncMs. Between syncs the figures glide toward their engine spots (transform only, no relayout)
     and bob while they walk. */
  var RT0 = { tickMs: 33, maxTickMs: 250, syncMs: 100, aiMs: 1000, chromeMs: 250, glideMs: 110 };
  function startLive() {
    if (!S) return;
    S.tok = {}; S.phase = 'live'; S.fast = false; if (S.root) S.root.classList.add('live'); S.spoke = {}; S.gSpoke = {};
    S.rt = ENG.rt();
    S.live = { acc: 0, sync: 0, ai: 0, aiT: null, aiN: 0, chrome: 0, ticks: 0, ms: 0 };
    S.ds = TR().clone(S.rs);
    S.tickLast = clockNow();
    if (S.meta && S.meta.aib) layout();                               // V14: the battle starts — the field makes room for the lane rail
    // JUDGE §2.7 «Помощник»: on for the first 3 battles, then whatever the player chose (the fan's chip); the first battle also
    // pulses the flank strip once and your General says how it works
    var hs = hints();
    if (!S.flCounted) { S.flCounted = true; hs.flankBattles = (hs.flankBattles | 0) + 1; saveP(); }
    S.assist = hs.flankAssist != null ? !!hs.flankAssist : (hs.flankBattles | 0) <= 3;
    applyAssist();
    S.flMode = flankMode(S.rs);
    if (!hs.tr8flank && S.flMode && !S.v9) {
      S.flCoach = true;
      var me0 = S; setTimeout(function () { if (S === me0 && S.flCoach) genSay(ME, T('tr.flank.coach'), 4200, 2, 'flank'); }, 2600);
    }
    renderAll(); renderCmd(); renderFlankField();
    if (S.v9) { renderSpawnMarks9(); v9Coach(); }
    if (S.aib && S.aib.pendingBegin) aibBegin();                      // owner deploy phase: «В бой!» → the COMMANDER clash now begins
    loopStart();
    idleArm();
  }
  function loopStart() {
    if (!S || S.raf || typeof requestAnimationFrame === 'undefined') return;
    var me = S;
    // a frame handle that is a timer (a test shim, a headless host) must not keep the process alive
    var next = function (f) { var r = requestAnimationFrame(f); if (r && typeof r.unref === 'function') r.unref(); return r; };
    var frame = function (ts) {
      if (S !== me) return;
      S.raf = next(frame);
      tick();
      glide(ts);
      if (S && S.aim) meterFrame();
    };
    S.raf = next(frame);
  }
  /** one slice of the live battle (called from advance with the real dt) */
  function liveStep(dt) {
    var L = S.live; if (!L || S.rs.over) return;
    var evs = [];
    L.ms += dt;
    // the engine ticks with the real dt (tiny slices accumulate, big gaps are clamped)
    L.acc += dt;
    if (L.acc >= RT0.tickMs) {
      var ms = Math.min(L.acc, RT0.maxTickMs); L.acc = 0; L.ticks++;
      try { evs = evs.concat(ENG.tick(ms)); } catch (e) { console.warn('treasure tick', e); }
    }
    // the enemy decides every AI.thinkMs(level) of BATTLE time (rs.t; the real dt only on an engine without a clock)
    if (!S.rs.over) {
      var every = ENG.thinkMs(), bt = typeof S.rs.t === 'number' ? S.rs.t : null;
      if (bt != null) {
        if (L.aiT == null) L.aiT = bt;
        if (bt - L.aiT >= every) { L.aiT = bt - L.aiT >= 2 * every ? bt : L.aiT + every; L.aiN++; evs = evs.concat(ENG.ai()); }
      } else {
        L.ai += dt;
        if (L.ai >= every) { L.ai = 0; L.aiN++; evs = evs.concat(ENG.ai()); }
      }
    }
    // AI BATTLE: the player drives — deploy from the tray, tap a unit to direct it, give lane doctrines on the rail. The engine's
    // own micro fights both armies (so the dice roll on contact like always); here we only regen the Commands purse in battle time.
    if (S.aib && !S.rs.over) aibRegen(dt);
    if (evs.length) rtEvents(evs);
    try { funTick(); } catch (x) { /* liveliness */ }               // ADDENDUM 27 C: the standoff / General-in-danger remarks
    try { clumpWatch9(); } catch (x) { /* clump */ }                // ADDENDUM 30 §1: warn when our own figures blob under a gun / mortar
    L.sync += dt; L.chrome += dt;
    if (evs.length || L.sync >= RT0.syncMs) { L.sync = 0; syncView(L.chrome >= RT0.chromeMs || evs.length > 0); if (L.chrome >= RT0.chromeMs) L.chrome = 0; }
    if (S.rs.over && S.phase === 'live') endMatch();
  }
  /** the view follows the engine: a fresh display copy, the figures' new spots (they glide there), the orders; the HUD and the
      cards (affordability) a little less often */
  function syncView(chrome) {
    if (!S) return;
    S.ds = TR().clone(S.rs);
    renderTokens();
    renderStructs();
    if (S.rs.units.some(function (u) { return u.side === ME && u.order; }) || S.preview || S.planL.innerHTML) renderPlan();
    if (chrome) { renderTop(); renderCmd(); renderWins(); renderFlankField(); if (S.v9) { renderAreas9(); renderSpawnMarks9(); } }
    else renderElixir();
    if (S.aib && S.aib.render) try { S.aib.render(); } catch (e) { /* aib overlay */ }   // AI BATTLE: the lane rail, odds, HP bars, token dots
  }
  /** the events of a tick, played as they arrive. A shot's or a fight's losses wait for the ball to land / the dice to settle (the
      figure stays on the field until then), so a K.O. never comes before its cause. */
  var RT_SKIP = { move: 1, zoc: 1, order: 1, retreat: 1, enter: 1, turnStart: 1, reject: 1, tick: 1, hold: 1, group: 1, ungroup: 1, over: 1, buy: 1, spell: 1, spy: 1, knock: 1,
    generalOrder: 1, generalHome: 1, guardHit: 1 };                  // V13 COMMANDER sortie: drawn from the state (the guard count)
  function rtEvents(evs) {
    var tok = S.tok, delay = 0, killer = null;
    evs.forEach(function (e, i) {
      if (e) { try { liveFun(e); } catch (x) { /* liveliness */ } }  // ADDENDUM 27 C: comic moments, the standoff clock
      if (e && S.aib && (e.t === 'areaCapture' || e.t === 'capture')) { try { aibCaptureFx(e); } catch (x) { /* aib capture fx */ } }   // AI BATTLE «ачивки»: reward + toast on a player capture
      if (e && S.aib && (e.t === 'spell' || e.t === 'spy')) { try { aibSpellFx(e); } catch (x) { /* cast fx */ } }   // owner V11: the spell / special-force cast burst
      if (e && e.t === 'generalFall' && S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.general) {   // V13: the General's fall costs points + morale
        try { toast(T('tr.gen.lost', { n: S.rs.cfg.bal.general.fallPts || 17 })); } catch (x) { /* toast */ }
      }
      if (e && S.v9 && V9_EV[e.t]) { try { event9(e); } catch (x) { console.warn('treasure v9 event', x); } return; }
      if (!e || RT_SKIP[e.t]) return;
      if (FL_EV[e.t]) { try { flankEvent(e); } catch (x) { console.warn('treasure flank event', x); } return; }
      // design21 V2 canister: a splash (its own event, or a shot carrying splash: [ids]) → a small burst at each one hit, when the
      // ball lands (after the shot's flight)
      var spl = splashIds(e);
      if (spl || (e.t === 'splash' && e.at)) {
        var sd = e.t === 'splash' ? delay : (S.fast || instant() ? 0 : Math.round(560 * AM()));
        // ADDENDUM 30: a mortar shell arcs in now; the AoE ring + the per-figure grit land with the ball (after its flight)
        if (e.t === 'splash' && e.src === 'mortar') mortarArc9(e);
        if (e.t === 'splash' && e.src === 'grenadier') { try { arqueBullet(e); } catch (x) { /* fx */ } }   // owner V10 set5: arquebusier fires a bullet as he engages
        var blastE = e.t === 'splash' ? e : null;
        if (sd) setTimeout(function () { if (S && S.tok === tok) { if (spl) splashAt(spl); if (blastE) blast9(blastE); } }, sd);
        else { if (spl) splashAt(spl); if (blastE) blast9(blastE); }
        if (e.t === 'splash') return;
      }
      if (e.t === 'fire') { killer = e.cannon; try { playShot([e], tok); } catch (x) { /* fx */ } delay = Math.max(delay, S.fast || instant() ? 0 : Math.round(560 * AM())); return; }
      // ADDENDUM 27 B: a tower's own cannon — the ball flies first, its target's loss lands with it
      if (e.t === 'towerFire') { killer = null; try { playTowerShot(e, tok); } catch (x) { /* fx */ } delay = Math.max(delay, S.fast || instant() ? 0 : Math.round(520 * AM())); return; }
      if (e.t === 'fight') {
        killer = (e.result || e.winner) === 'def' ? e.def : e.att;
        delay = Math.max(delay, S.fast || instant() || reduced() ? 0 : Math.round(820 * AM()));
      }
      if (delay && (e.t === 'casualty' || e.t === 'damage' || e.t === 'routed' || e.t === 'bounty' || e.t === 'towerHit' || e.t === 'towerDown' || e.t === 'hqDown')) {
        var kid = e.t === 'damage' ? e.target : e.id, kd = e.killed && S.dom[kid], who = killer;
        if (kd) kd.dying = true;                                      // keep the figure until its K.O. plays
        setTimeout(function () { if (!S || S.tok !== tok) return; if (kd) kd.dying = false; S.killer = who; try { one(e, evs, i + 1, tok, { rt: true }); } catch (x) { console.warn('treasure event', x); } S.killer = null; syncView(false); }, delay);
        return;
      }
      S.killer = killer;
      try { var r = one(e, evs, i + 1, tok, { rt: true }); if (r && r.then) r.then(null, function () {}); } catch (x) { console.warn('treasure event', e.t, x); }
      S.killer = null;
    });
  }
  /** the figures glide toward their engine spots (exponential ease, transform only) and bob while they walk */
  function glide(ts) {
    if (!S || (S.phase !== 'live' && S.phase !== 'over')) { S && (S.lastFrame = 0); return; }
    var t = ts || now(), dt = S.lastFrame ? clamp(t - S.lastFrame, 0, 100) : 16; S.lastFrame = t;
    var k = 1 - Math.exp(-dt / RT0.glideMs);
    Object.keys(S.dom).forEach(function (id) {
      var d = S.dom[id]; if (d.tx == null || d.dying) return;
      faceFrame(d, t);                                                // ADDENDUM 27 C: face where it goes / whom it fights
      var dx = d.tx - d.cx, dy = d.ty - d.cy, far = Math.abs(dx) + Math.abs(dy);
      if (far < 0.35) {
        if (far > 0) { d.cx = d.tx; d.cy = d.ty; placeTok(d); }
        if (d.walking) { d.walking = false; d.el.classList.remove('walk'); }
        return;
      }
      // never faster than a brisk run of its own kind: a display target that moves a lot at once (a squad fanning out, a figure
      // joining a fort's gate block) is walked to, not jumped to
      var sx = dx * k, sy = dy * k, sl = Math.sqrt(sx * sx + sy * sy), cap = glideCap(d) * dt / 1000;
      if (sl > cap) { sx *= cap / sl; sy *= cap / sl; }
      d.cx += sx; d.cy += sy; placeTok(d);
      var mv = far > 1.5;
      if (mv !== !!d.walking) { d.walking = mv; d.el.classList.toggle('walk', mv); }
    });
  }
  /** the most a token glides per second (stage px): 2.5 × its kind's engine SPEED, at least 60 field units / s */
  function glideCap(d) {
    var B = S.rs && S.rs.cfg && S.rs.cfg.bal, t = d.e && d.e.type;
    var v = B && B.speed && B.speed[t] != null ? B.speed[t] : (K().SPEED || {})[t] || 0;
    // V89 COMMANDER IV (bal.glideK): an instant engine jump (rout, recoil) glides at ≤ glideK × the PACED walk, not 2.5× unpaced
    if (B && B.glideK) return Math.max(B.glideK * v, 40) * (B.paceMul > 0 && B.paceMul < 1 ? B.paceMul : 1) * (S.s || 6) / 10;
    return Math.max(2.5 * v, 60) * (S.s || 6) / 10;
  }
  /** a token at its display spot (transform only; the depth order follows the foot line) */
  function placeTok(d) {
    d.el.style.transform = 'translate(' + (d.cx - d.size / 2).toFixed(1) + 'px,' + (d.cy - d.size / 2).toFixed(1) + 'px)';
    var z = d.e && d.e.kind === 'sack' ? 1 : depthZ(d.cy + d.size / 2);   // by its feet (the token box's bottom), like the buildings
    if (d.z !== z) { d.z = z; d.el.style.zIndex = String(z); }
  }

  /* ---------------------------------------------------------------- ADDENDUM 22: the cards — drag one onto your rows (or tap it,
     then tap a cell): while it is held your deploy zone lights (green = it goes there, red = not there / not affordable) */
  function rowOf(t) { return shopRows(S.rs, ME).filter(function (x) { return x.unit === t; })[0] || null; }
  /** the zone overlay while a card is armed or dragged */
  function renderZone() {
    if (!S || !S.depL || S.phase === 'deploy') return;
    var t = S.buySel || (S.tileDrag && S.tileDrag.moved ? S.tileDrag.t : null);
    S.depL.classList.toggle('on', !!t);
    S.depL.classList.toggle('zone', !!t);
    S.depL.classList.toggle('armed', !!(t && S.buySel));
    if (!t) { if (S.depL.innerHTML) S.depL.innerHTML = ''; return; }
    var D = DPu(), cs = D.cell, AX = S.ax || 1, W = 600 * AX, g = 3, frags = [];
    var zone = D.rows * cs, vy0 = ME === 'p2' ? zone : 1000 - zone, r = rowOf(t), pay = r ? r.pay : null;
    frags.push('<rect class="tr-dep-zone" x="1" y="' + (vy0 + 1) + '" width="' + (W - 2) + '" height="' + (zone - 2) + '" rx="10"/>');
    var rect = function (c, cls) { return '<rect class="' + cls + '" x="' + ((c.x - cs / 2) * AX + g).toFixed(1) + '" y="' + (1000 - c.y - cs / 2 + g) + '" width="' + (cs * AX - 2 * g).toFixed(1) + '" height="' + (cs - 2 * g) + '" rx="7"/>'; };
    ENG.cells().forEach(function (c) { frags.push(rect(c, 'tr-cell ' + (c.free && pay ? 'free' : 'taken'))); });
    var hv = S.zoneHover;
    if (hv && hv.cell) frags.push(rect(hv.cell, 'tr-cell hover ' + (hv.why ? 'bad' : 'ok')));
    S.depL.innerHTML = ART().overlay(frags);
  }
  function markTiles() { shopTypes().forEach(function (t) { var b = S.tileB[t]; if (b) b.setAttribute('aria-pressed', String(S.buySel === t)); }); }
  function tapTile(t) {
    if (!S || S.phase !== 'live' || S.rs.over) return;
    var r = rowOf(t);
    if (!r) return;
    if (!r.pay || r.cap) {
      sound('miss');
      var why = r.cap || (r.why === 'gold' && r.whyElixir === 'elixir' ? 'gold' : r.why);
      toast(T('tr.reject.' + why) + (why === 'gold' ? ' · ' + T('tr.need', { g: r.price, e: r.priceElixir }) : ''));
      var b = S.tileB[t]; if (b) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); }
      return;
    }
    sound('tap');
    S.buySel = S.buySel === t ? null : t;
    S.zoneHover = null;
    markTiles(); renderZone();
    if (S.buySel) coach('card', 'tr.coach.card');
  }
  /** where card t dropped at a client point lands (the card ghost floats above the finger: its feet decide) → {cell, why}, or
      null over the cards / the command bar (cancel). ADDENDUM 27 A1: never refused for a missed cell — off your rows or on a
      taken cell it goes to the nearest free cell along the drag (D = the drag: x0 / y0 / lift, where it started) */
  function zoneAt(t, cx, cy, D) {
    if (overBar(cx, cy)) return null;
    var from = D && D.x0 != null ? fieldAt(D.x0, D.y0 - (D.lift || 0)) : null, cell = ENG.dropCell(from, fieldAt(cx, cy)), row = rowOf(t);
    if (!cell) return { cell: null, why: 'taken' };
    return { cell: cell, why: ENG.buyWhy(t, row ? row.pay : null, cell) };
  }
  function tileDown(e, t) {
    if (!S || S.phase !== 'live') return;
    var b = S.tileB[t]; if (!b) return;
    var D = { t: t, x0: e.clientX, y0: e.clientY, moved: false, held: false, ghost: null, id: e.pointerId, holdT: 0, lift: e.pointerType === 'mouse' ? 14 : 40 };
    S.tileDrag = D;
    D.holdT = setTimeout(function () { if (S && S.tileDrag === D && !D.moved) { D.held = true; haptic(10); buySheet(t); } }, UIK().buyHoldMs);
    var mv = function (ev) {
      if (ev.pointerId !== D.id || !S) return;
      var dx = ev.clientX - D.x0, dy = ev.clientY - D.y0;
      if (!D.moved && !D.held && Math.sqrt(dx * dx + dy * dy) > UIK().dragPx * 1.5) {
        D.moved = true; clearTimeout(D.holdT); S.buySel = null; markTiles();
        var sz = tokPx(t), r0 = rowOf(t), nG = r0 && r0.n > 1 ? Math.min(r0.n, 4) : 1;
        D.ghost = h('div.tr-dep-ghost' + (nG > 1 ? '.squad' : ''), { 'aria-hidden': 'true', 'data-n': String(nG) }); D.ghost.style.width = sz + 'px'; D.ghost.style.height = sz + 'px';
        D.ghost.innerHTML = squadGhost(t, sz, nG); D.size = sz;
        document.body.appendChild(D.ghost);
      }
      if (!D.moved) return;
      if (D.ghost) D.ghost.style.transform = 'translate(' + Math.round(ev.clientX - D.size / 2) + 'px,' + Math.round(ev.clientY - D.lift - D.size / 2) + 'px)';
      var z = zoneAt(t, ev.clientX, ev.clientY - D.lift, D), k = z && z.cell ? z.cell.x + ',' + z.cell.y + ',' + z.why : '';
      if (k !== D.hk) { D.hk = k; S.zoneHover = z && z.cell ? z : null; renderZone(); }
    };
    var up = function (ev) {
      if (ev.pointerId !== D.id) return;
      clearTimeout(D.holdT);
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      if (D.ghost && D.ghost.parentNode) D.ghost.parentNode.removeChild(D.ghost);
      setTimeout(function () { if (S && S.tileDrag === D) S.tileDrag = null; }, 0);
      if (!D.moved || !S) return;
      var z = ev.type === 'pointercancel' ? null : zoneAt(t, ev.clientX, ev.clientY - D.lift, D);
      S.zoneHover = null; S.tileDrag = null; renderZone();
      if (!z) return;
      if (z.cell && !z.why) buyAt(t, z.cell);
      else { sound('miss'); toast(T('tr.reject.' + (z.why || 'zone'))); }
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  /** buy card t onto cell (your rows) with whatever pays for it (gold first, elixir when gold is short) */
  function buyAt(t, cell, pay) {
    if (!S || S.phase !== 'live') return null;
    var r = rowOf(t); pay = pay || (r && r.pay);
    if (!pay) { sound('miss'); toast(T('tr.reject.elixir')); return null; }
    S.buySel = null; S.zoneHover = null; markTiles(); renderZone();
    return act(ENG.buy(t, pay, cell));
  }
  /** a buy from the buy sheet (no cell chosen): the free cell of your rows nearest the middle of the selected squad's lane */
  function buy(t, wing, pay) {
    if (!S || S.phase !== 'live') return null;
    var lx = lanes().x[wing || 'C'], free = ENG.cells().filter(function (c) { return c.free; });
    free.sort(function (a, b) { return Math.abs(a.x - lx) - Math.abs(b.x - lx) || (ME === 'p1' ? b.y - a.y : a.y - b.y); });
    var c = free[0] || ENG.zoneCell({ x: lx, y: ME === 'p1' ? 125 : 875 });
    if (!c) return null;
    return buyAt(t, c, pay);
  }
  /** the slim elixir bar under the cards (owner): the number and a thin fill that grows continuously, one segment per elixir */
  function renderElixir() {
    if (S && S.v9 && (S.phase === 'live' || S.phase === 'over')) { renderRes9(); renderSpawn9(); }
    if (!S || !S.elxW) return;
    var cap = (K().ELIXIR || {}).cap || 10, v = +((S.rs.elixir || {})[ME]) || 0, n = Math.floor(v + 1e-6);
    setText(S.elxN, String(n));
    if (S.elxW.dataset.cap !== String(cap)) { S.elxW.dataset.cap = String(cap); S.elxW.style.setProperty('--cap', String(cap)); S.elxW.setAttribute('aria-valuemax', String(cap)); setText(S.elxCap, '/' + cap); }
    var f = clamp(v / cap, 0, 1).toFixed(3);
    if (S.elxW.dataset.f !== f) { S.elxW.dataset.f = f; S.elxFill.style.transform = 'scaleX(' + f + ')'; S.elxW.setAttribute('aria-valuenow', String(n)); }
    S.elxW.classList.toggle('full', v >= cap);
    if (S.elxEl) S.elxEl.classList.toggle('x2', !!S.x2);   // «Двойной эликсир»: the bar turns gold, a ×2 tag
    // ADDENDUM 24: each card fills up as the elixir comes in (a veil that shrinks from the top) and lights at its price
    if (S.tileB && S.phase === 'live' && !S.v9) SHOP.forEach(function (t) {
      var b = S.tileB[t], c = b ? +b.dataset.cost : 0; if (!b || !(c > 0)) return;
      var fr = Math.floor(clamp(v / c, 0, 1) * 20) / 20, k = String(fr);
      if (b.dataset.fill === k) return;
      b.dataset.fill = k;
      var fe = b.querySelector('.tr-tile-fill'); if (fe) fe.style.transform = 'scaleY(' + (1 - fr) + ')';
      b.classList.toggle('ready', fr >= 1);
    });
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
        d.el.style.zIndex = String(depthZ(r.bottom - sr.top));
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
        var u = G.unit(ds, e.id);
        if (!u) { if (e.killed && S.dom[e.id]) { removeUnit(e.id, true); voiceKill(e.id); } return null; }   // live: already gone from the engine copy
        u.hp = e.hp;
        if (e.killed) { removeUnit(e.id, true); voiceKill(e.id); }
        return null;
      }
      case 'damage': {
        var tg = e.target;
        if (/^gate:/.test(tg)) { var is2 = G.island(ds, tg.slice(5)); if (is2 && is2.owner === 'npc' && S.shotSide) is2.guards[S.shotSide] = e.hp; return null; }
        if (/^camp:/.test(tg)) { var cs = tg.slice(5); if (ds.camps[cs]) ds.camps[cs].hp = e.hp; return null; }
        var tu = G.unit(ds, tg);
        if (!tu) { if (e.killed && S.dom[tg]) { removeUnit(tg, true); voiceKill(tg); } return null; }
        tu.hp = e.hp;
        if (!e.killed) funSay(e);                                     // ADDENDUM 27 C: a cannonball that hurt (BC.trlife.funFor)
        if (e.killed) { removeUnit(tg, true); voiceKill(tg); }
        return null;
      }
      case 'bounty': {
        // real time: kills come every few seconds — no coin flyer; YOUR bounty is one small «+N» near the killer (or where the
        // foe fell) and the wallet pings; the enemy's purse just updates
        ds.purse[e.side] = e.purse;
        if (e.side === ME) {
          var kd0 = S.killer && S.dom[S.killer], bp = kd0 ? { x: kd0.cx, y: kd0.cy - kd0.size * 0.9 } : bountyAt(e.from);
          if (bp) floatText(bp.x, bp.y - (kd0 ? 0 : 30 * S.k), '+' + e.gold, 'gold mini');
          walletPing();
          sound('gold');
        }
        renderTop();
        return null;
      }
      case 'elixir': {
        ds.elixir[e.side] = e.elixir;
        if (S.gen) { renderTop(); pulse(S.gen[e.side].drops); if (e.side === ME) pulse(S.elxN); }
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
        // the face in the window: the capturing figure's own cutout (the General's when no figure is named)
        var cb = e.by ? (G.unit(S.rs, e.by) || G.unit(ds, e.by)) : null, CB = (S.capBy = S.capBy || {});
        CB[e.island] = cb ? { side: e.side, key: cb.id, type: cb.type === 'gunner' ? 'foot' : cb.type, art: cb.art ? 'assets/cut/' + cb.art + '.webp' : null, army: army(e.side), slot: cb.slot }
          : { side: e.side, key: 'gen', army: army(e.side), slot: 'K' };
        renderGround();
        fxFrag(ART().flag({ at: roofTop(ci), side: e.side }), 1600);
        sound('banner');
        var nm = T('tr.island.' + e.island);
        banner(T(e.side === ME ? 'tr.taken' : 'tr.lost', { island: nm }), (e.side === ME ? 'mine' : 'foe') + ' pill', 1500);   // V2 polish: a compact pill
        var q = quipFor(e); if (q) say(q, e.side);
        return wait(650);
      }
      case 'fortWear': {
        // owner, after Stage B (FORTS.wear): one more battle at the fort — its wear bar loses a bit
        var wi = G.island(ds, e.island); if (wi) { wi.wear = e.wear; renderGround(); }
        return null;
      }
      case 'fortHit': { var hi2 = G.island(ds, e.island); if (hi2 && e.hp != null) { hi2.hp = e.hp; renderGround(); } return null; }
      case 'fortDestroyed': return fortRazed(e);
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
        // real time: a carrier loads a little every step — YOUR carrier shows one small «+N» per ~1.5 s (the sum), the enemy's
        // load shows on its figure only (the gold badge)
        if (lu && lu.side === ME) {
          var LA = (S.loadAcc = S.loadAcc || {}), la = LA[e.id] || (LA[e.id] = { n: 0, t: -1e9 }), tl = clockNow();
          la.n += e.gold;
          if (tl - la.t >= 1500) { if (d) floatText(d.cx, d.cy - d.size * 0.8, '+' + la.n, 'gold mini'); la.n = 0; la.t = tl; sound('gold'); }
          coach('gold', 'tr.coach.gold');
        }
        return null;
      }
      case 'unload': {
        var uu = G.unit(ds, e.id), sd0 = uu ? uu.side : String(e.id).slice(0, 2), first = (S.banked0[sd0] || 0) === 0 && (ds.banked[sd0] || 0) === 0;
        if (uu) uu.gold = 0;
        ds.purse[sd0] = e.purse; ds.banked[sd0] = (ds.banked[sd0] || 0) + e.gold;
        d = S.dom[e.id];
        // real time: your banked gold = a small «+N» and the wallet ping (no coin flyer); the enemy's banking is not floated
        if (sd0 === ME) { if (d) floatText(d.cx, d.cy - d.size * 0.8, '+' + e.gold, 'gold mini'); walletPing(); sound('gold'); }
        renderTop();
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
        // owner V10: the gun leaves only its barrel / carriage, sunk a little into the grass; keep few on the field so a long battle
        // does not carpet it with wrecks
        if (cat && cw) { S.wrecks.push({ id: 'wreck:' + e.cannon, x: cat.x, y: cat.y, side: cw.side, angle: S.aimAngle[e.cannon] || restAng(cw), sunk: true }); if (S.wrecks.length > 8) S.wrecks.shift(); }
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
        if (d) { floatText(d.cx, d.cy - d.size, '−1', 'dmg mini'); if (BC.anim) { try { BC.anim.hit(d.fig, { sq: d.size }); } catch (x) { /* anim */ } } }
        if (e.side === ME) { try { BC.field.shake && BC.field.shake(3, 140); } catch (x) { /* field */ } }   // only your own General's hits shake
        sound('hit');
        if (e.hp <= 0) voiceGenFell(e.side);                           // the Camp broken = the General struck down (ADDENDUM 19)
        else { var hq = quipFor(e); if (hq) say(hq, e.side); }
        renderTop(); if (S.gen && S.gen[e.side]) pulse(S.gen[e.side].hp);
        return wait(380);
      }
      case 'walls': renderGround(true); banner(T('tr.walls'), 'warn', 1400); sound('banner'); var wq2 = quipFor(e); if (wq2) say(wq2, ME); return wait(560);
      case 'drums': banner(T('tr.drums'), 'warn', 1400); sound('banner'); voiceClock(); return wait(560);
      case 'overtime': {
        // ADDENDUM 27 B: the real-time overtime { n, mul, endT } — «Овертайм: эликсир ×2» (then ×3); the clock shows its minute
        if (e.mul) {
          if (S.rs.ot) S.clk.match = Math.max(0, S.rs.ot.endT - S.rs.t);
          banner(T('tr.ot.b', { m: e.mul }), 'warn', 1800, T('tr.ot.s'));
          if (S.root) { S.root.classList.add('tr-ot'); S.root.dataset.ot = String(e.n || 1); }
          renderChip(); sound('banner'); return null;
        }
        banner(T('tr.overtime'), 'warn', 1400); sound('banner'); return wait(560);
      }
      case 'overtimeEnd': return null;
      case 'towerHit': {
        var sx = structSync(e); if (!sx) return null;
        structFlash(e.id);
        d = px(sx.x, sx.y + (sx.side === 'p2' ? -1 : 1) * 20);
        if (e.dmg) floatText(d.x, d.y - 18, '−' + e.dmg, 'dmg mini');
        if (e.weapon !== 'cannon') fxFrag(ART().impact({ at: { x: sx.x + ((e.hp | 0) % 5 - 2) * 6, y: sx.y }, kind: 'smoke', scale: 0.5 }), 600);
        if (e.side === ME && e.weapon === 'cannon') { try { BC.field.shake && BC.field.shake(2, 120); } catch (x) { /* field */ } }
        sound('hit');
        return null;
      }
      case 'towerDown': case 'hqDown': structFell(e); return null;
      case 'hqShield': shieldCaption(e); return null;
      case 'hqOpen': hqOpened(e); return null;
      // V89 COMMANDER IV: the armoured Ставка lost a tower's cover; a held fort pays its holder (+1 / +2 a tick)
      case 'hqArmor': renderStructs(true); toast(T(e.side === ME ? 'aib.hqArmorOwn' : 'aib.hqArmor')); return null;
      case 'fortTick': { var fq = px(e.x, e.y); floatText(fq.x, fq.y - 26, '+' + e.n, (e.side === ME ? 'gold' : 'foe') + ' mini'); return null; }
      case 'generalStrike': playGenStrike(e); return null;
      case 'generalFall': return playGeneralFall(e, tok);
      case 'routed': {
        // ADDENDUM 19: the routed third of a fallen General's army (ids[]) runs off the field; a single routed id is a unit the
        // casualty already took off
        if (e.ids && e.ids.length) e.ids.forEach(function (id, k) { runOff(id, k); });
        else if (e.id && G.unit(ds, e.id) && !G.unit(S.rs, e.id)) removeUnit(e.id, true);
        return null;
      }
      case 'timeUp': return null;
      // НАТИСК: the climax and the morale beats
      case 'finale': banner(T('tr.finale'), 'x2', 2000, T('tr.finaleSub')); sound('banner'); return null;
      // COMMANDER IV: the heroes
      case 'heroCast': if (heroMulti()) { if (e.side === ME) sound('dust'); return null; }
        if (e.side !== ME) { banner(T('tr.heroFoe'), 'warn', 1400, heroName(e.side)); sound('dust'); } renderHero(); return null;
      case 'heroFall': if (heroMulti()) { var hn9 = e.named ? rosterName(e.army, e.named) : ''; toast(hn9 ? T(e.side === ME ? 'tr.heroFallN' : 'tr.heroFoeFallN', { n: hn9 }) : T('tr.heroFoeFall')); return null; }
        toast(T(e.side === ME ? 'tr.heroFall' : 'tr.heroFoeFall')); renderHero(); return null;
      case 'heroBack': if (e.side === ME) toast(T('tr.heroBack')); renderHero(); return null;
      case 'x2': if (e.final) { banner(T('tr.x3'), 'x2', 1600, T('tr.x3sub')); sound('banner'); } return null;
      case 'breakthrough':
        if (!S.brkT || (S.rs.t || 0) - S.brkT > 8000) { S.brkT = S.rs.t || 0; banner(T(e.side === ME ? 'tr.brkUs' : 'tr.brkThem'), e.side === ME ? 'x2' : 'warn', 1300); }
        return null;
      case 'chargeImpact': if (e.won) sound('dust'); return null;
      case 'rout': case 'cascade': return null;
      case 'turnStart': if (e.gold != null) ds.purse[e.side] = e.gold; if (e.elixir != null) ds.elixir[e.side] = e.elixir; return null;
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
  // owner V10: the weapon a fallen warrior drops, by type (artillery / carts / the General / gate guards leave nothing here)
  // owner V10: EVERY fighter leaves a weapon in the grass, by category — archers a bow, spearmen/garrison a spear, a grenadier a
  // spent grenade, the rest a sword; only non-fighters (the gun carriage leaves a wreck, carts, gates, sacks) drop nothing
  var DEBRIS_W = { archer: 'bow', skirmisher: 'bow', shield: 'shield', mortar: 'gun', foot: 'spear', guard: 'spear', grenadier: 'grenade', horse: 'sword', gunner: 'sword', general: 'sword' };
  var NO_DEBRIS = { cannon: 1, cart: 1, gate: 1, wreck: 1, debris: 1, sack: 1, chest: 1 };
  function dropDebris(id, d) {
    var e = d && d.e; if (!e || e.x == null) return;                   // the last rendered spot carries the field coords
    var t = e.type || (e.o && e.o.type); if (!t || NO_DEBRIS[t]) return;
    var arr = S.debris = S.debris || [];
    arr.push({ id: 'debris:' + id + ':' + (S.debN = (S.debN || 0) + 1), x: e.x, y: e.y, side: e.side, w: DEBRIS_W[t] || 'sword' });
    var B9 = S.rs && S.rs.cfg && S.rs.cfg.bal;
    if (arr.length > (B9 && B9.ver === 4 ? 8 : 28)) arr.shift();         // a long battle never carpets the field (V89 IV: 8 — fewer small things than figures)
  }
  function removeUnit(id, anim) {
    var ds = S.ds, d = S.dom[id];
    ds.units = ds.units.filter(function (u) { return u.id !== id; });
    if (!d || d.gone) return;
    d.gone = true;                                                    // ADDENDUM 22: a K.O. plays once (a hit and its casualty can both report it)
    S.lastDead = S.lastDead || {}; S.lastDead[id] = { x: d.cx, y: d.cy };
    dropDebris(id, d);                                                // owner V10: leave the warrior's weapon on the spot where he fell
    d.el.classList.add('ko');                                  // ADDENDUM 27 C: the HP bar goes with the fall
    if (anim && !d.ko && BC.anim && !S.fast) {
      d.dying = true;
      try { BC.anim.ko(d.fig, { sq: d.size, away: awayFrom(d, S.killer ? S.dom[S.killer] : null) }); } catch (e) { /* anim */ }
      setTimeout(function () { if (d.el.parentNode) d.el.parentNode.removeChild(d.el); if (S && S.dom[id] === d) delete S.dom[id]; }, 520);
    } else if (d.ko && !S.fast) {
      d.dying = true;
      setTimeout(function () { if (d.el.parentNode) d.el.parentNode.removeChild(d.el); if (S && S.dom[id] === d) delete S.dom[id]; }, 420);
    } else {
      if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
      delete S.dom[id];
    }
  }
  /** the rolling die's flicker face 0..19 at time t (ms). Date.now() / 53 is past 2^31, so `| 0` wrapped it negative and the
      die flashed «-3»; Math.floor and a positive modulo keep it 0..19 */
  function flickFace(t, j, face) { return (((Math.floor(t / 53) % 997) * (7 + j * 6) + (face | 0)) % 20 + 20) % 20; }
  /** the ids the player is handling right now: the unit under the finger (a drag / an aim), the selected unit or squad */
  function focusIds() {
    var o = {};
    if (!S) return o;
    if (S.sel && S.sel.unit) o[S.sel.unit] = 1;
    if (S.sel && S.sel.ids) S.sel.ids.forEach(function (id) { o[id] = 1; });
    if (S.ptr && S.ptr.own && S.ptr.own.id != null) o[S.ptr.own.id] = 1;
    if (S.aim && S.aim.cid != null) o[S.aim.cid] = 1;
    return o;
  }
  /** the side colours of the fight dice: you blue, the enemy red, the island guards a neutral stone */
  var DUEL_COL = { me: '#3D7BF0', foe: '#E5483A', npc: '#8A8072' };
  function duelCol(side) { return side === 'npc' ? DUEL_COL.npc : side === ME ? DUEL_COL.me : DUEL_COL.foe; }
  /** the short name of a fighter (the dice's accessible label) */
  function duelName(id, side) {
    id = String(id || ''); void side;
    if (/^gate:/.test(id)) return T('tr.unit.guard');
    if (/^camp:|:K$/.test(id)) return T('tr.camp');
    var u = TR().unit(S.ds, id) || TR().unit(S.rs, id);
    return u ? T('tr.unit.' + u.type) : '';
  }
  /** a small flat d20 (the icosahedron seen face-on: a hexagon with its facets), side-coloured; the number sits on the front face */
  function dieSvg(col) {
    return '<svg class="tr-fdie-d" viewBox="0 0 28 28" aria-hidden="true"><path d="M14 1.4L25.2 7.7V20.3L14 26.6L2.8 20.3V7.7Z" fill="' + col + '" stroke="#fff" stroke-opacity=".9" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<path d="M14 6.6L21.6 19.6H6.4Z" fill="#fff" fill-opacity=".16" stroke="#fff" stroke-opacity=".55" stroke-width=".9" stroke-linejoin="round"/>' +
      '<path d="M14 6.6V1.4M14 6.6L2.8 7.7M14 6.6L25.2 7.7M21.6 19.6L25.2 7.7M21.6 19.6L25.2 20.3M21.6 19.6L14 26.6M6.4 19.6L2.8 20.3M6.4 19.6L2.8 7.7M6.4 19.6L14 26.6" stroke="#fff" stroke-opacity=".38" stroke-width=".8"/></svg>';
  }
  /** ADDENDUM 21: a fight shows ON THE FIELD — a small d20 beside each fighter with the rolled number and the total next to it;
      the winner's number glows, the loser's dims; ≈ 1.2 s (at animMul), never a blocking panel, several fights can show at once.
      → {els, done (resolves when the result is shown), resultMs} */
  function fieldDice(e, fv) {
    var dA = S.dom[e.att], dD = S.dom[dispId(e.def, e.attSide)] || S.dom[e.def];
    var res = e.result || e.winner || 'clash', win = res === 'att' ? 0 : res === 'def' ? 1 : -1;
    var faces = e.faces || [0, 0], tots = e.totals || {};
    var cs = [{ d: dA, side: e.attSide, id: e.att, face: faces[0], tot: tots.att != null ? tots.att : faces[0], b: fv ? fv.mods.att : 0 },
              { d: dD, side: e.defSide || other(e.attSide), id: e.def, face: faces[1], tot: tots.def != null ? tots.def : faces[1], b: fv ? fv.mods.def : 0 }];
    // cleanup: small dice (20–24 px); the «=total» pill only for a fight of the unit you hold / have selected — the other
    // fights on a busy field show the bare die (the winner still glows, the loser dims)
    var fo = focusIds(), focus = !!(fo[e.att] || fo[e.def]);
    var horiz = !!(dA && dD && Math.abs(dA.cx - dD.cx) > (dA.size + dD.size) * 0.3), W = S.sw || 360, sz = Math.round(clamp(22 * (S.k || 1), 20, 24));
    var spots = [], tw = focus ? 24 : 0;
    cs.forEach(function (c, i) {
      var d = c.d; if (!d) { spots.push(null); return; }
      var o = cs[1 - i].d, dir = horiz ? (o && d.cx < o.cx ? -1 : 1) : 1, gap = d.size * 0.34 + 2, wd = sz + tw;
      if (!horiz && o && dir > 0 && d.cx + gap + wd > W - 4) dir = -1;
      if (dir > 0 && d.cx + gap + wd > W - 2) dir = -1; else if (dir < 0 && d.cx - gap - wd < 2) dir = 1;
      spots.push({ x: d.cx + dir * gap, y: d.cy - d.size * 0.42, dir: dir });
    });
    // two dice one above the other on the same side never overlap
    if (spots[0] && spots[1] && spots[0].dir === spots[1].dir && Math.abs(spots[0].x - spots[1].x) < sz + tw && Math.abs(spots[0].y - spots[1].y) < sz + 4) {
      var up = spots[0].y <= spots[1].y ? 0 : 1, push = (sz + 4 - Math.abs(spots[0].y - spots[1].y)) / 2;
      spots[up].y -= push; spots[1 - up].y += push;
    }
    var rm = reduced() || instant(), els = [];
    cs.forEach(function (c, i) {
      var sp = spots[i]; if (!sp) return;
      var tone = c.side === 'npc' ? 'npc' : c.side === ME ? 'me' : 'foe';
      var el = h('div.tr-fdie.' + tone + (sp.dir < 0 ? '.l' : '') + (focus ? '.focus' : '.quiet'), { 'data-testid': 'tr-fdie-' + (i ? 'def' : 'att'), role: 'img',
        'aria-label': duelName(c.id, c.side) + ' ' + c.face + (c.b ? (c.b > 0 ? ' +' : ' −') + Math.abs(c.b) : '') + ' = ' + c.tot });
      el.style.setProperty('--dz', sz + 'px');
      el.innerHTML = '<span class="tr-fdie-w">' + dieSvg(duelCol(c.side)) + '<b class="tr-fdie-n">' + (rm ? c.face : 1 + ((c.face + 7) % 20)) + '</b></span>' + (focus ? '<i class="tr-fdie-t">=' + c.tot + '</i>' : '');
      el.style.transform = 'translate(' + Math.round(sp.x) + 'px,' + Math.round(sp.y - sz / 2) + 'px)' + (sp.dir < 0 ? ' translateX(-100%)' : '');
      S.stage.appendChild(el);
      els.push({ el: el, c: c, i: i });
    });
    (S.fdice = S.fdice || []).push.apply(S.fdice, els.map(function (x) { return x.el; }));
    var rollMs = rm ? 0 : Math.round(820 * AM()), lifeMs = Math.round(2400 * AM()), tok = S.tok;
    var flick = rm ? 0 : setInterval(function () { els.forEach(function (x, j) { var n = x.el.querySelector('.tr-fdie-n'); if (n) n.textContent = String(1 + flickFace(Date.now(), j, x.c.face)); }); }, 55);
    var shown = false;
    function result() {
      if (shown) return; shown = true;
      clearInterval(flick);
      els.forEach(function (x) {
        var n = x.el.querySelector('.tr-fdie-n'); if (n) n.textContent = String(x.c.face);
        x.el.classList.add('res');
        if (win >= 0) x.el.classList.add(x.i === win ? 'win' : 'lose');
      });
    }
    function gone() { result(); els.forEach(function (x) { x.el.classList.add('out'); setTimeout(function () { if (x.el.parentNode) x.el.parentNode.removeChild(x.el); }, 160); if (S && S.fdice) S.fdice = S.fdice.filter(function (q) { return q !== x.el; }); }); }
    if (!rm) sound('dieThrow');
    var done = new Promise(function (resolve) {
      setTimeout(function () { if (S && S.tok === tok) { result(); sound('dieSettle'); } resolve(); }, rollMs);
    });
    setTimeout(gone, Math.max(lifeMs, rollMs + 300));
    return { els: els, done: done, resultMs: rollMs, result: result, gone: gone };
  }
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
  /** one fight: the dice on the field beside both fighters (ADDENDUM 21), the lunge, then at the result the hit / K.O. and the
      HP bars on both fighters; the playback goes on as soon as the result shows (the dice linger a moment on their own) */
  function playFight(e, evs, idx, tok) {
    S.fought = true;
    var q = quipFor(e);
    var defId = dispId(e.def, e.attSide);
    if (S.fast || instant() || typeof document === 'undefined') { bumpKills(e); if (q) say(q); else funSay(e); voiceFight(e); return null; }
    var fv = fightView(e), dl = null;
    var dA = S.dom[e.att], dD = S.dom[defId];
    var joins = (e.joinA || []).concat(e.joinD || []);
    joins.forEach(function (id) { var dj = S.dom[id]; if (dj) dj.el.classList.add('tr-join'); });
    if (dA) dA.el.classList.add('tr-fighting'); if (dD) dD.el.classList.add('tr-fighting');
    // owner «кубиков слишком много»: in COMMANDER a die shows only for a fight the player is watching (his selected / held
    // figures), a hero's fight or one that kills — the ordinary shoving on a busy field rolls silently
    var fo9 = focusIds(), hu = function (id) { var u = TR().unit(S.rs, id); return !!(u && u.hero); };
    var dieOn = !(S.meta && S.meta.aib) || fo9[e.att] || fo9[e.def] || hu(e.att) || hu(e.def) || (e.killedDef && e.killedDef.length) || (e.killedAtt && e.killedAtt.length);
    try { dl = dieOn ? fieldDice(e, fv) : null; } catch (x) { console.warn('treasure dice', x); dl = null; }
    var tImp = dl ? dl.resultMs : 300;
    // ADDENDUM 27 C: the two fighters turn to face each other; a rider's charge kicks up a low dust puff; at the contact a small
    // white impact star between them (no numbers)
    if (dA && dD) { faceToward(dA, dD.cx, tImp + 900); faceToward(dD, dA.cx, tImp + 900); }
    fightFx(e, dA, dD, tImp);
    if (BC.anim && dA) {
      var vx = dD ? dD.cx - dA.cx : 0, vy = dD ? dD.cy - dA.cy : -1, L = Math.sqrt(vx * vx + vy * vy) || 1;
      try { BC.anim.attack(dA.fig, dD ? dD.fig : null, 'melee', { contactAt: tImp, vec: { x: vx / L, y: vy / L }, sq: dA.size }); } catch (x) { /* anim */ }
    }
    return skippable(dl ? dl.done : wait(500)).then(function () {
      if (dl) dl.result();
      joins.forEach(function (id) { var dj = S && S.dom[id]; if (dj) dj.el.classList.remove('tr-join'); });
      if (dA) dA.el.classList.remove('tr-fighting'); if (dD) dD.el.classList.remove('tr-fighting');
      if (!alive(tok)) return;
      var A2 = BC.anim;
      if (A2 && !S.fast) {
        (e.killedDef || []).concat(e.killedAtt || []).forEach(function (id) {
          var dk = S.dom[dispId(id, e.attSide)] || S.dom[id]; if (!dk) return;
          dk.ko = true; dk.el.classList.add('ko');
          try { A2.ko(dk.fig, { sq: dk.size, away: awayFrom(dk, dk === dA ? dD : dA) }); } catch (x) { /* anim */ }
        });
        var hurt = (e.result || e.winner) === 'att' ? dD : (e.result || e.winner) === 'def' ? dA : null;
        // the loser is knocked back a little away from the winner, with the brief white flash (BC.anim.hit)
        if (hurt && !hurt.ko) { try { A2.hit(hurt.fig, { sq: hurt.size, from: awayFrom(hurt, hurt === dA ? dD : dA) }); } catch (x) { /* anim */ } }
      }
      bumpKills(e);
      if (q) say(q); else funSay(e);                                // ADDENDUM 27 C: no rule quip → maybe «Следующий!»
      voiceFight(e);
      return wait(260);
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
    if (rec.kind === 'hint' && S.phase !== 'live') return laneNext();
    S.laneNow = rec;
    // HUD r4: the lane now floats over the field — one text layer: live speech bubbles on the field step aside while it shows
    try { if (BC.field && BC.field.hush) BC.field.hush(); } catch (e) { /* field */ }
    var el = rec.kind === 'banner' ? S.banner : S.coach;
    if (rec.kind === 'banner') {
      if (rec.sub) { el.innerHTML = ''; el.appendChild(h('b', rec.text)); el.appendChild(h('small', rec.sub)); }   // a two-line banner
      else el.textContent = rec.text;
      el.className = 'tr-banner on ' + (rec.cls || '') + (rec.sub ? ' two' : '');
      if (S.root) S.root.classList.toggle('lane-pill', / ?pill\b/.test(rec.cls || ''));   // the Generals' bubbles step aside
    }
    else { el.textContent = rec.text; el.className = 'tr-coach on' + (rec.kind === 'toast' ? ' toast' : '') + (rec.cls && rec.cls !== 'toast' ? ' ' + rec.cls : ''); }
    clearTimeout(S.laneT);
    S.laneT = setTimeout(laneEnd, S.fast ? 300 : rec.ms);
  }
  function laneEnd() {
    if (!S || !S.laneNow) return;
    var rec = S.laneNow; S.laneNow = null;
    if (rec.kind === 'banner') { S.banner.className = 'tr-banner'; if (S.root) S.root.classList.remove('lane-pill'); } else S.coach.classList.remove('on');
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
  /** a short notice (a rejected move, a carrier's load) in the same lane, queued behind what is showing (~1.2 s) */
  function toast(t) {
    if (!S || !S.coach) { try { A().toast(t); } catch (e) { /* none */ } return; }
    showCoach(t, null, 'toast', 1200);
  }
  function idleArm() {
    if (!S) return;
    clearTimeout(S.idleT);
    if (S.phase !== 'live') return;
    var U = UIK();
    function fire() {
      if (!S || S.phase !== 'live') return;
      // real time: the battle plays itself between your touches — the idle nudge at most twice a match
      if ((S.idleN | 0) < 2 && now() - S.lastInput >= U.idleHintMs - 50 && !S.ptr && !document.querySelector('.layer:not(.out)')) { S.idleN = (S.idleN | 0) + 1; showCoach(T('tr.idle')); }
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
    var rk = o.reason === 'wipe' && o.winner && !won ? 'wipeLost' : o.reason === 'hq' && o.winner && !won ? 'hqLost' : (o.reason || 'surrender');
    // ADDENDUM 27 B: a structure's fall ended it — show the rubble now (its own event's FX may still be queued) and burst it
    if (rs.structs) {
      S.ds = TR().clone(rs); renderStructs(true);
      if (o.reason === 'hq' || o.reason === 'otTower') {
        var fell = structRows(S.ds).filter(function (x) { return x.down; }).sort(function (a, b) { return (rs.structs[b.side][b.kind === 'hq' ? 'hq' : b.id.slice(-1)].downT || 0) - (rs.structs[a.side][a.kind === 'hq' ? 'hq' : a.id.slice(-1)].downT || 0); })[0];
        if (fell) { fxFrag(ART().impact({ at: { x: fell.x, y: fell.y + 8 }, kind: 'hit' }), 1100); fxFrag(ART().impact({ at: { x: fell.x - 12, y: fell.y }, kind: 'smoke' }), 1300); }
        try { BC.field.shake && BC.field.shake(6, 300); } catch (x) { /* field */ }
      }
    }
    if (rk === 'points' && rs.cfg && rs.cfg.bal && rs.cfg.bal.hardStop) rk = 'pointsCmd';   // COMMANDER: no overtime ran
    var txt = T('tr.reason.' + rk), sc = o.score || {};
    // ADDENDUM 19: a match decided by points says the score under the reason
    var sub = (o.reason === 'time' || o.reason === 'limit' || o.reason === 'draw' || o.reason === 'points' || o.reason === 'structHp') && sc.p1 && sc.p2 ? T('tr.ptsVs', { a: sc[ME].total, b: sc[FOE].total }) : null;
    if (o.towers && (o.reason === 'towers' || o.reason === 'otTower')) sub = T('tr.st.count', { a: o.towers[ME] || 0, b: o.towers[FOE] || 0 });
    // JUDGE §3 SCORE.fort: the forts held at the whistle score — shown with the result when the variant counts them
    // ADDENDUM 30 §5 (QA): «Форты к гонгу» only reads right when the gong actually sounded (the 5:00 ran out / points / a draw);
    // an HQ or wipe sudden-death ending happens before any gong, so it is hidden there.
    var gong = o.reason === 'time' || o.reason === 'points' || o.reason === 'limit' || o.reason === 'draw';
    var fp = function (sd) { var x = sc[sd] || {}; return +((x.points || {}).fort || 0) || 0; };
    if (gong && (K().SCORE || {}).fort && sc.p1 && sc.p2 && (fp(ME) || fp(FOE))) sub = (sub ? sub + ' · ' : '') + T('tr.fortPts', { a: fp(ME), b: fp(FOE) });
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
    // owner V10: frame each figure to its own body (crop the empty lower box, add headroom) so it sits centred in the tile and
    // the head / horse / gun no longer clip at the edges
    if (kind === 'deploy') return a.figure({ type: 'foot', side: side, army: ar, size: 44, vb: '6 -4 52 56' });
    if (kind === 'wing') return a.figure({ type: 'horse', side: side, army: ar, size: 44, vb: '0 -18 64 70' });
    if (kind === 'gold') return icon('gold', 30);
    if (kind === 'shop') return icon('elixir', 30);
    if (kind === 'cannon') return a.figure({ type: 'cannon', side: side, army: ar, size: 44, vb: '-4 -8 72 62' });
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
    var sh = ui().sheet({ cls: 'rt-sheet.tr-sheet.tr-howto-sheet', testid: 'tr-howto-sheet', onClose: function () { if (first && S) { firstWords(); setTimeout(function () { if (S && S.phase === 'live') coach('wing', 'tr.coach.wing'); }, 400); } } });
    sh.body.appendChild(h('h2.sheet-title', T('tr.howto.title')));
    sh.body.appendChild(howtoNode());
    sh.body.appendChild(h('div.rt-sheet-row', ui().btn('orange', T(first ? 'tr.howto.ok' : 'btn.resume'), function () { sh.close(); }, { 'data-testid': 'tr-howto-ok' })));
    return sh;
  }

  /* ================================================================== V9 «Экономика и командование» (OWNER-FIX-2 ADDENDUM 29 §4–7)
     Behind TREASURE_V8.V9.on (S.v9, fixed at mount; V9.on = false keeps every older path above). The screen of the redesign:
       §7 no flank widget — the field grows into its row; faint lane lines split the field into thirds; the HUD shows the
          elixir bar (as before V9) and gold with its income rate (a subtle bump on each income tick) — the hybrid economy;
       §4 the deployment hand is GROUP cards (type ×N): drag one onto the field → {kind:'dropGroup', side, type, x, y} at the
          nearest point of your rows (forgiving: the drag ray onto the zone) — the whole group jumps in with a «whoosh» (figures
          drop from above, a dust ring, staggered ~40 ms); that point becomes the type's spawn marker;
       §5 live cards never drop: each shows its resource cost, a ring to its next spawn (TR.nextSpawn) and on / paused; a tap
          toggles {kind:'auto', side, type, on}; a spawn pops at its marker;
       §6 TAP an own figure / group → selected at once (lift + light pool, group outline), a quip, a compact action list
          (В атаку / Держать здесь / Объединить / Отпустить / Отмена; ≥ 44 px items). DOUBLE-TAP (≤ 300 ms; the second tap
          upgrades the first, nothing waits) an enemy → attack; the ground → move there and hold (a flag marks the point);
          a held figure → {kind:'release'}. «Объединить» → tap others (or a lasso) → {kind:'merge', ids}: the group General's
          star badge, his cool line, the group outline;
       §2 the areas: forest / village / rice field (BC.art8 builders when present), capture rings and owner tint; enemies a
          forest hides from you (TR.visible) are not drawn; own figures in a forest wear a translucent «under canopy» look and
          the forest shows how many of yours are inside.
     Engine contract (another agent builds it): every V9 input is checked first — an engine that answers 'input' / 'unknown'
     (or 'phase' for dropGroup while deploying) does not know it yet and the screen falls back (dropGroup → one place per
     figure, auto → the card's own memory, merge → {kind:'group'} + a local star, release → {kind:'stop'}). State read with
     care: rs.res, rs.areas, rs.spawn, rs.auto, u.star, u.group; helpers TR.visible / TR.forestOf / TR.nextSpawn when present. */
  var V9U = { dblMs: 300, dblPx: 46, quipGapMs: 2400, mergeMs: 7000, whooshMs: 440, staggerMs: 40, rateMs: 6000, tickGapMs: 450, menuW: 156, itemH: 44, menuIdleMs: 5000 };
  var AUTO_DEPLOY_MS = 1500;                                       // owner V10 set5 «более частый деплой»: a ready wave untapped this long drops itself at the remembered spawn (3000 → 1500 for a snappier reinforcement cadence)
  var V9_RES = ['gold'];                                               // the HUD chips (the elixir has its bar)
  var V9_ACTS = ['attack', 'hold', 'merge', 'release', 'cancel'];
  var V9_EV = { dropGroup: 1, spawn: 1, merge: 1, general: 1, income: 1 };
  var V9_COST_RES = { foot: 'elixir', archer: 'elixir', horse: 'elixir', grenadier: 'gold', cannon: 'gold', shield: 'elixir', skirmisher: 'elixir', mortar: 'gold' };
  var V9_AREA_RES = { village: 'gold', rice: 'gold' };
  var V9_RANK = { cannon: 5, horse: 4, archer: 3, grenadier: 2, foot: 1, gunner: 0 };
  var V9_TINT = { p1: '#3D7BF0', p2: '#E5483A' };
  /** is V9 on for this match? (the knob, real time, and no per-match opt-out) */
  function v9On(rs) {
    var V = K().V9;
    if (!V || !V.on || !rs) return false;
    var c = rs.cfg || {};
    return c.rt !== false && c.v9 !== false && rs.v9 !== false;
  }
  /** send a V9 input → {ok, res} | {ok:false, why} | {ok:false, legacy:true} (the engine does not know this kind yet) */
  function input9(inp, direct) {
    var G = TR(), full = Object.assign({ side: ME }, inp), why;
    try { why = G.check(S.rs, full); } catch (e) { why = 'input'; }
    if (why === 'input' || why === 'unknown' || (why === 'phase' && inp.kind === 'dropGroup' && S.rs.phase === 'deploy')) return { ok: false, legacy: true, why: why };
    if (why != null) return { ok: false, why: why };
    var res = direct ? G.apply(S.rs, full) : act(full);
    return res && res.ok ? { ok: true, res: res } : { ok: false, why: (res && res.why) || 'input' };
  }
  function uniq(a) { var o = {}, out = []; (a || []).forEach(function (x) { if (x != null && !o[x]) { o[x] = 1; out.push(x); } }); return out; }
  function resOf9(side) { var r = S && S.rs && S.rs.res; return r && r[side] ? r[side] : null; }
  /** a type's reinforcements on? rs.spawnAuto[side][type] or rs.auto[side][type] when rs.auto is an object (it is the engine's
      boolean auto-march flag today), else the card's own memory */
  function autoOn9(t) {
    var R = S.rs, a = (R.spawnAuto && R.spawnAuto[ME]) || (R.auto && typeof R.auto === 'object' ? R.auto[ME] : null);
    if (a && a[t] != null) return !!a[t];
    return S.auto9[t] !== false;
  }
  function spawnOf9(side, t) { var sp = S.rs.spawn && S.rs.spawn[side]; return (sp && sp[t] && sp[t].x != null ? sp[t] : null) || (side === ME ? S.spawn9[t] || null : null); }
  function nextSpawn9() { var G = TR(); try { return typeof G.nextSpawn === 'function' ? G.nextSpawn(S.rs, ME) || {} : {}; } catch (e) { return {}; } }
  /** a type's spawn cost {res, n}: TR.nextSpawn's cost, else the COST knob ({res: n} or a plain number on the type's resource) */
  function cost9(t, ns) {
    var it = ns && ns[t], c = it && it.cost, C = (K().V9 && K().V9.COST) || K().COST || {}, src = c != null ? c : C[t];
    // nextSpawn gives a numeric cost with res alongside; the COST knob is {res, n}; some stand-ins give {elixir|gold: n}
    if (it && it.res != null && typeof c === 'number') return { res: it.res, n: c };
    if (src && typeof src === 'object') {
      if (src.res != null && src.n != null) return { res: src.res, n: src.n };   // ADDENDUM 30: the {res, n} COST shape
      var k = ['elixir', 'gold'].filter(function (x) { return src[x] > 0; })[0] || Object.keys(src).filter(function (x) { return src[x] > 0; })[0]; if (k) return { res: k, n: src[k] };
    }
    if (typeof src === 'number') return { res: (it && it.res) || V9_COST_RES[t] || 'gold', n: src };
    return { res: (it && it.res) || V9_COST_RES[t] || 'gold', n: null };
  }
  /** may you see this unit? (TR.visible: a forest hides it unless one of yours is inside the same forest) */
  function seen9(u) {
    var G = TR(); if (!u || u.side === ME || typeof G.visible !== 'function') return true;
    try { return G.visible(S.ds, ME, u) !== false; } catch (e) { return true; }
  }
  function areas9() { return (S && S.ds && S.ds.areas) || (S && S.rs && S.rs.areas) || []; }
  function inArea9(a, x, y) {
    if (a.r != null) { var dx = x - a.x, dy = y - a.y; return dx * dx + dy * dy <= a.r * a.r; }
    return Math.abs(x - a.x) <= (a.w || 0) / 2 && Math.abs(y - a.y) <= (a.h || 0) / 2;
  }
  /** the id of the forest at an engine point (TR.forestOf when the engine has it, else the areas' geometry) or null */
  function forestAt(x, y) {
    var G = TR(), f = null;
    if (typeof G.forestOf === 'function') {
      try { f = G.forestOf(S.ds, x, y); } catch (e) { f = null; }
      return f == null || f === false ? null : typeof f === 'object' ? (f.id != null ? f.id : 'forest') : String(f);
    }
    areas9().forEach(function (a) { if (f == null && a.kind === 'forest' && inArea9(a, x, y)) f = a.id; });
    return f;
  }
  /** an indefinite hold (V9: an order with stay) */
  function held9(u) {
    var o = u && u.order; if (!o) return false;
    return !!(o.stay || o.kind === 'hold' || o.hold === Infinity || o.holdMs === Infinity);
  }
  /** the group General: u.star from the engine, else the screen's own pick for an engine group (an older engine) */
  function starOf9(u) { return !!(u && (u.star || (u.group && S.star9[u.group] === u.id))); }
  // owner V10 (set 5): the localized name of a unit's merge group («Запад» …), or null
  /** a group with no living General still shows its name — on its first living member (uid order) */
  function lblHolder9(u) {
    if (!u || !u.group || u.side !== ME) return false;
    var mem = S.rs.units.filter(function (o) { return o.side === ME && o.group === u.group && o.hp > 0 && o.type !== 'gunner'; });
    if (mem.some(starOf9)) return false;
    mem.sort(function (a, b) { return a.uid - b.uid; });
    return mem[0] === u;
  }
  function grpName9(u) {
    if (!u || !u.group || !S.rs.groups) return null;
    var G = (S.rs.groups[u.side] || {})[u.group];
    return G && G.nameKey ? T('tr.grp.' + G.nameKey) : null;
  }
  function groupCount9(t) { var n = 0; (S.rs.units || []).forEach(function (u) { if (u.side === ME && u.type === t) n++; }); return n; }
  function centroid9(ids) {
    var G = TR(), x = 0, y = 0, n = 0;
    ids.forEach(function (id) { var u = G.unit(S.rs, id); if (u && u.x != null) { x += u.x; y += u.y; n++; } });
    return n ? { x: Math.round(x / n), y: Math.round(y / n) } : null;
  }

  /* ---------------------------------------------------------------- §7 + §2: the ground — lane lines, the three areas */
  function laneLines9() {
    var a = ART(), AXv = S.ax || 1;
    if (typeof a.laneLines === 'function') { try { var s = a.laneLines({ ax: AXv }); if (s) return /^\s*<svg/.test(s) ? s : a.overlay([s]); } catch (e) { /* fallback */ } }
    return a.overlay(lanes().cut.map(function (x) {
      return '<path class="tr-lane9" d="M' + (x * AXv).toFixed(1) + ' 10V990" stroke="#FFFFFF" stroke-opacity=".26" stroke-width="2.6" stroke-linecap="round" fill="none"/>';
    }));
  }
  /** an art muzzle point (FIELD svg units, BC.art8.towerGunAt / hqGunAt) → engine coords; null without the builder */
  function muzzle9(fn, x) {
    if (typeof fn !== 'function' || !x) return null;
    try { var m = fn(x.side, x.x, x.y); if (!m || !isFinite(m.x)) return null; return { x: m.x / (S.ax || 1), y: 1000 - m.y }; } catch (e) { return null; }
  }
  /** the art builders' options for an area: its geometry, the holder, the capture ring (0..1 in the captor's colour), the army */
  function areaOpts9(a) {
    var c = a.kind === 'forest' ? null : captureOf(S.rs, a), o = { id: a.id, x: a.x, y: a.y, owner: a.owner || null, theme: S.theme };
    if (a.r != null) o.r = a.r; if (a.w != null) o.w = a.w; if (a.h != null) o.h = a.h;
    if (c && c.p > 0 && c.p < 1) { o.capture = Math.round(c.p * 20) / 20; o.capSide = c.side; }
    if (a.kind === 'village') o.army = army(a.owner === 'p1' || a.owner === 'p2' ? a.owner : ME);
    return o;
  }
  function areaDims(a) { return { rx: a.r != null ? a.r : (a.w || 120) / 2, ry: a.r != null ? a.r : (a.h || 120) / 2 }; }
  /** one area's art in field viewBox units: BC.art8.forest / village / rice when present, else a simple fallback */
  function areaFrag9(a) {
    var A8 = ART(), fn = A8 && A8[a.kind];
    if (typeof fn === 'function') { try { var s = fn.call(A8, areaOpts9(a)); if (s) return '<g class="tr-area9-art" data-area="' + a.id + '">' + s + '</g>'; } catch (e) { /* fallback */ } }
    var AXv = S.ax || 1, cx = a.x * AXv, cy = 1000 - a.y, d = areaDims(a), rx = d.rx * AXv, ry = d.ry, own = V9_TINT[a.owner] || null, g = '';
    var r1 = function (v) { return (Math.round(v * 10) / 10).toFixed(1); };
    if (a.kind === 'forest') {
      g += '<ellipse cx="' + r1(cx) + '" cy="' + r1(cy + ry * 0.12) + '" rx="' + r1(rx) + '" ry="' + r1(ry * 0.92) + '" fill="#2E5E22" opacity=".42"/>';
      [[-0.5, -0.35], [0.05, -0.55], [0.55, -0.3], [-0.65, 0.12], [-0.12, -0.05], [0.42, 0.15], [-0.35, 0.5], [0.2, 0.55], [0.7, 0.55]].forEach(function (p, i) {
        var x = cx + p[0] * rx * 0.82, y = cy + p[1] * ry * 0.8, cr = Math.min(rx, ry) * (0.3 + (i % 3) * 0.04);
        g += '<ellipse cx="' + r1(x) + '" cy="' + r1(y + cr * 0.55) + '" rx="' + r1(cr * 0.9) + '" ry="' + r1(cr * 0.32) + '" fill="#1B3A12" opacity=".35"/>' +
          '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r1(cr) + '" fill="' + (i % 2 ? '#2F7A2B' : '#3A8C33') + '"/>' +
          '<circle cx="' + r1(x - cr * 0.28) + '" cy="' + r1(y - cr * 0.3) + '" r="' + r1(cr * 0.45) + '" fill="#5DB04C" opacity=".55"/>';
      });
    } else if (a.kind === 'village') {
      g += '<ellipse cx="' + r1(cx) + '" cy="' + r1(cy) + '" rx="' + r1(rx) + '" ry="' + r1(ry * 0.85) + '" fill="#C9AE72" opacity=".5"/>';
      if (own) g += '<ellipse cx="' + r1(cx) + '" cy="' + r1(cy) + '" rx="' + r1(rx) + '" ry="' + r1(ry * 0.85) + '" fill="none" stroke="' + own + '" stroke-opacity=".75" stroke-width="3"/>';
      [[-0.45, -0.2], [0.35, -0.3], [-0.05, 0.3]].forEach(function (p) {
        var x = cx + p[0] * rx, y = cy + p[1] * ry, w = Math.min(rx, ry) * 0.5, hh = w * 0.62;
        g += '<ellipse cx="' + r1(x) + '" cy="' + r1(y + hh * 0.55) + '" rx="' + r1(w * 0.62) + '" ry="' + r1(hh * 0.22) + '" fill="#2A1C0E" opacity=".25"/>' +
          '<rect x="' + r1(x - w / 2) + '" y="' + r1(y - hh * 0.4) + '" width="' + r1(w) + '" height="' + r1(hh * 0.9) + '" rx="2" fill="#EAD7AA"/>' +
          '<path d="M' + r1(x - w * 0.62) + ' ' + r1(y - hh * 0.36) + 'L' + r1(x) + ' ' + r1(y - hh * 1.05) + 'L' + r1(x + w * 0.62) + ' ' + r1(y - hh * 0.36) + 'Z" fill="' + (own || '#9C6B3E') + '"/>' +
          '<rect x="' + r1(x - w * 0.1) + '" y="' + r1(y + hh * 0.05) + '" width="' + r1(w * 0.2) + '" height="' + r1(hh * 0.45) + '" fill="#6B4A2A"/>';
      });
    } else {
      var w2 = rx, h2 = ry * 0.85, rr = r1(Math.min(w2, h2) * 0.3);
      g += '<rect x="' + r1(cx - w2) + '" y="' + r1(cy - h2) + '" width="' + r1(w2 * 2) + '" height="' + r1(h2 * 2) + '" rx="' + rr + '" fill="#79B85A" opacity=".85"/>';
      for (var k = 1; k < 6; k++) { var yy = cy - h2 + k * h2 * 2 / 6; g += '<path d="M' + r1(cx - w2 * 0.86) + ' ' + r1(yy) + 'H' + r1(cx + w2 * 0.86) + '" stroke="#A9DB7C" stroke-width="3" stroke-linecap="round" opacity=".85"/>'; }
      g += '<rect x="' + r1(cx - w2) + '" y="' + r1(cy - h2) + '" width="' + r1(w2 * 2) + '" height="' + r1(h2 * 2) + '" rx="' + rr + '" fill="none" stroke="' + (own || '#5E8F44') + '" stroke-opacity="' + (own ? '.8' : '.5') + '" stroke-width="' + (own ? 3 : 2) + '"/>';
    }
    return '<g class="tr-area9-art tr-area9-' + a.kind + '" data-area="' + a.id + '">' + g + '</g>';
  }
  /** the lane lines, the areas (redrawn when an owner changes), their capture rings, owner tint and the forest count badges */
  function renderAreas9(force) {
    if (!S || !S.areaL) return;
    var list = areas9(), lk = (S.ax || 1) + '|' + S.sw;
    if (force || S.laneK !== lk) { S.laneK = lk; S.laneEl.innerHTML = laneLines9(); }
    var artCap = typeof ART().village === 'function';               // BC.art8 draws the capture ring itself
    var key = lk + '|' + list.map(function (a) { var o = artCap ? areaOpts9(a) : {}; return a.id + ':' + a.kind + ':' + (a.owner || '') + ':' + a.x + ',' + a.y + ':' + (o.capture || '') + (o.capSide || ''); }).join(',');
    if (force || S.areaKey !== key) { S.areaKey = key; S.areaSvg.innerHTML = list.length ? ART().overlay(list.map(areaFrag9)) : ''; }
    // own figures per forest (no gunners: they belong to their gun)
    var cnt = {};
    if (S.phase !== 'deploy') (S.ds.units || []).forEach(function (u) {
      if (u.side !== ME || u.placed === false || u.x == null || u.type === 'gunner' || !(u.hp == null || u.hp > 0)) return;
      var f = forestAt(u.x, u.y); if (f != null) cnt[f] = (cnt[f] || 0) + 1;
    });
    var seenA = {};
    list.forEach(function (a) {
      seenA[a.id] = 1;
      var B = S.areaB[a.id];
      if (!B) {
        B = S.areaB[a.id] = { el: h('div.tr-area9', { 'data-area': a.id, 'data-kind': a.kind, 'data-testid': 'tr-area-' + a.id }), cap: h('div.tr-acap9', { 'data-testid': 'tr-acap-' + a.id }), n: h('i.tr-fcount', { 'data-testid': 'tr-fcount-' + a.id }) };
        B.el.appendChild(B.cap); if (a.kind === 'forest') B.el.appendChild(B.n);
        S.areaL.appendChild(B.el);
      }
      var p = px(a.x, a.y), d = areaDims(a), w = Math.round(d.rx * 2 / 10 * (S.sx || S.s)), hh = Math.round(d.ry * 2 / 10 * S.s), l = Math.round(p.x - w / 2), tp = Math.round(p.y - hh / 2);
      var st = l + ',' + tp + ',' + w + ',' + hh;
      if (B.st !== st) { B.st = st; B.el.style.left = l + 'px'; B.el.style.top = tp + 'px'; B.el.style.width = w + 'px'; B.el.style.height = hh + 'px'; }
      var own = a.owner === ME ? 'mine' : a.owner === FOE ? 'foe' : '';
      if ((B.el.dataset.own || '') !== own || !B.el.title) { B.el.dataset.own = own; B.el.title = T('tr.v9.area.' + a.kind) + (own === 'mine' ? ' · ' + T('tr.v9.ours') : own === 'foe' ? ' · ' + T('tr.v9.theirs') : ''); }
      var c = a.kind === 'forest' || artCap ? null : captureOf(S.rs, a), ck = c && c.p > 0 && c.p < 1 ? (c.side === ME ? 'mine' : 'foe') + ':' + c.p.toFixed(2) : '';
      if (B.ck !== ck) {
        B.ck = ck; B.cap.className = 'tr-acap9' + (ck ? ' on ' + ck.split(':')[0] : '');
        if (ck) B.cap.style.setProperty('--p', ck.split(':')[1]);
      }
      if (a.kind === 'forest') {
        var n = cnt[a.id] || 0;
        if (B.nv !== n) { B.nv = n; setText(B.n, n ? String(n) : ''); B.n.classList.toggle('on', n > 0); B.n.title = n ? T('tr.v9.forest', { n: n }) : ''; }
      }
    });
    renderCanopy9(list, cnt);
    Object.keys(S.areaB).forEach(function (id) { if (!seenA[id]) { var B = S.areaB[id]; if (B.el.parentNode) B.el.parentNode.removeChild(B.el); delete S.areaB[id]; } });
  }
  /** the translucent forest tops (BC.art8.forest with o.canopy) laid over the figures — only forests with own figures inside */
  function renderCanopy9(list, cnt) {
    if (!S.canL) return;
    var A8 = ART(), fs = list.filter(function (a) { return a.kind === 'forest' && cnt[a.id] > 0; });
    var key = (S.ax || 1) + '|' + S.sw + '|' + fs.map(function (a) { return a.id; }).join(',');
    if (S.canK === key) return;
    S.canK = key;
    if (!fs.length || typeof A8.forest !== 'function') { S.canL.innerHTML = ''; return; }
    try { S.canL.innerHTML = A8.overlay(fs.map(function (a) { return A8.forest(Object.assign(areaOpts9(a), { canopy: 0.42 })); })); } catch (e) { S.canL.innerHTML = ''; }
  }
  function v9Layout() { if (!S || !S.v9) return; S.laneK = ''; S.areaKey = ''; S.canK = ''; renderAreas9(true); renderSpawnMarks9(true); renderFlags9(true); renderWorks9(true); if (S.act9Id) menuPlace9(); }

  /* ---------------------------------------------------------------- §7: the resource HUD (the elixir bar · gold) */
  function resIcon9(k, sz) {
    var a = ART(), s = sz || 16;
    if (k !== 'elixir' && typeof a.resIcon === 'function') { try { var r = a.resIcon(k, s); if (r) return r; } catch (e) { /* fallback */ } }
    if (k === 'gold') return icon('gold', s);
    if (k === 'elixir') return icon('elixir', s);
    if (k === 'bread') return '<svg class="tr-ic tr-ic-bread" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M2.6 12.4Q2 6.4 10 5.6Q18 6.4 17.4 12.4Q17 15 10 15Q3 15 2.6 12.4Z" fill="#B8742A"/><path d="M3.4 11.4Q3.4 7 10 6.6Q16.6 7 16.6 11.4Q15.6 13.6 10 13.6Q4.4 13.6 3.4 11.4Z" fill="#E7A24E"/>' +
      '<path d="M6.6 8.4l1.6 2.4M9.6 7.8l1.6 2.6M12.6 8.2l1.4 2.4" stroke="#FFE2A8" stroke-width="1.5" stroke-linecap="round"/></svg>';
    if (k === 'rice') return '<svg class="tr-ic tr-ic-rice" width="' + s + '" height="' + s + '" viewBox="0 0 20 20" aria-hidden="true"><path d="M2.4 10.4H17.6Q17 16.4 10 16.6Q3 16.4 2.4 10.4Z" fill="#3D7BF0"/><path d="M3.4 10.6Q4 7 7 7.4Q8.4 4.8 10.6 5.6Q13 4.6 14 7.2Q16.6 7 16.6 10.6Z" fill="#FFFFFF"/>' +
      '<circle cx="7.4" cy="8.8" r=".8" fill="#E5E1D2"/><circle cx="11" cy="7.6" r=".8" fill="#E5E1D2"/><circle cx="13.6" cy="9.2" r=".8" fill="#E5E1D2"/><path d="M4.6 12.4H15.4" stroke="#9FC2FF" stroke-width="1.2" stroke-linecap="round"/></svg>';
    return '';
  }
  function buildRes9() {
    S.res9 = {};
    var wrap = h('div.tr-wallet.tr-res9', { 'data-testid': 'tr-res', role: 'group', 'aria-label': T('tr.v9.res') });
    V9_RES.forEach(function (k) {
      var n = h('b.tr-res-n', { 'data-testid': 'tr-res-n-' + k }), r = h('small.tr-res-r', { 'data-testid': 'tr-res-r-' + k });
      var src = h('i.tr-res-src', { 'data-testid': 'tr-res-src-' + k, 'aria-hidden': 'true' });
      var el = h('span.tr-res', { 'data-res': k, 'data-testid': 'tr-res-' + k }, h('span.tr-res-ic', { 'aria-hidden': 'true', html: resIcon9(k, 17) }), n, r, src);
      S.res9[k] = { el: el, n: n, r: r, src: src, v: null, tk: -1e9 };
      wrap.appendChild(el);
    });
    return wrap;
  }
  /** income per second for each resource: the engine's own (TR.income) when it has one, else the positive changes of rs.res
      over the last few seconds of battle time (spending never shows as a negative rate) */
  function rates9(r, t) {
    var G = TR(), out = { gold: 0 };
    if (typeof G.income === 'function') { try { var ir = G.income(S.rs, ME); if (ir) { V9_RES.forEach(function (k) { out[k] = +ir[k] || 0; }); return out; } } catch (e) { /* measure */ } }
    var R = S.rate9 || (S.rate9 = { last: null, hist: [] });
    if (R.last && t > R.lastT) {
      var d = {}; V9_RES.forEach(function (k) { d[k] = Math.max(0, (+r[k] || 0) - (+R.last[k] || 0)); });
      R.hist.push({ t: t, d: d });
    }
    if (!R.last || t !== R.lastT) { R.last = { gold: +r.gold || 0 }; R.lastT = t; if (R.t0 == null) R.t0 = t; }
    while (R.hist.length && R.hist[0].t < t - V9U.rateMs) R.hist.shift();
    var span = Math.min(V9U.rateMs, t - R.t0) / 1000;
    if (span >= 1) R.hist.forEach(function (x) { V9_RES.forEach(function (k) { out[k] += x.d[k] / span; }); });
    return out;
  }
  function fmtRate9(v) { var s = v >= 10 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1); return lang() === 'ru' ? s.replace('.', ',') : s; }
  /** which resources a held area feeds you now (the village / rice field → gold; the village's glyph when both are held) */
  function heldRes9() { var o = {}; areas9().forEach(function (a) { if (a.owner === ME && V9_AREA_RES[a.kind] && !o[V9_AREA_RES[a.kind]]) o[V9_AREA_RES[a.kind]] = a.kind; }); return o; }
  function renderRes9() {
    if (!S || !S.res9) return;
    var r = resOf9(ME) || {}, t = typeof S.rs.t === 'number' ? S.rs.t : (S.live ? S.live.ms : 0), rt = rates9(r, t), hd = heldRes9(), tn = clockNow();
    V9_RES.forEach(function (k) {
      var R = S.res9[k], v = Math.max(0, Math.floor((+r[k] || 0) + 1e-6));
      if (R.v !== v) {
        var up = R.v != null && v > R.v; R.v = v; setText(R.n, String(v));
        // a subtle bump on an income tick (at most every tickGapMs; CSS drops it under reduced motion)
        if (up && tn - R.tk >= V9U.tickGapMs) { R.tk = tn; R.el.classList.remove('tick'); void R.el.offsetWidth; R.el.classList.add('tick'); }
      }
      setText(R.r, rt[k] >= 0.05 ? '+' + fmtRate9(rt[k]) : '');
      var hk = hd[k] || '';
      if ((R.el.dataset.held || '') !== hk) { R.el.dataset.held = hk; R.el.classList.toggle('held', !!hk); R.src.innerHTML = hk ? areaGlyph9(hk) : ''; }
      var tip = T('tr.v9.res.' + k) + ': ' + v + (rt[k] >= 0.05 ? ' · ' + T('tr.v9.rate', { r: fmtRate9(rt[k]) }) : '') + (hk ? ' · ' + T('tr.v9.held.' + hk) : '');
      if (R.el.title !== tip) { R.el.title = tip; R.el.setAttribute('aria-label', tip); }
    });
  }
  function areaGlyph9(kind) {
    if (kind === 'village') return '<svg class="tr-ic" width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.6 6L6 2l4.4 4V10.6H1.6Z" fill="currentColor"/><rect x="5" y="7.4" width="2" height="3.2" fill="#140A33" opacity=".5"/></svg>';
    return '<svg class="tr-ic" width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 11V3.4M6 5.4Q3.4 4.6 3 2.4M6 7.2Q8.6 6.4 9 4.2M6 9Q3.6 8.4 3.2 6.4" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>';
  }

  /* ---------------------------------------------------------------- §5: the live cards (no manual drops) */
  function buildSpawnCard(tile, t) {
    var ring = h('span.tr-sp-ring', { 'data-testid': 'tr-sp-ring-' + t, 'aria-hidden': 'true' }, h('i.tr-sp-ring-i'));
    var cost = h('span.tr-sp-cost', { 'data-testid': 'tr-sp-cost-' + t });
    var off = h('span.tr-sp-off', { 'data-testid': 'tr-sp-off-' + t, 'aria-hidden': 'true' }, h('span.tr-sp-off-ic', { html: PAUSE_IC }), h('span.tr-sp-off-l', T('tr.v9.paused')));
    var cap = h('span.tr-sp-cap', { 'data-testid': 'tr-sp-cap-' + t, 'aria-hidden': 'true' });   // owner V10 set5: род-войск caption («готовка» while charging, the category name when ready)
    var num = h('span.tr-sp-num', { 'data-testid': 'tr-sp-num-' + t, 'aria-hidden': 'true' });    // owner V10 set5: ×N wave size in the top corner
    var have = h('span.tr-sp-have', { 'data-testid': 'tr-sp-have-' + t, 'aria-hidden': 'true' });   // V92: how many of this type stand on the field
    tile.appendChild(ring); tile.appendChild(cost); tile.appendChild(off); tile.appendChild(cap); tile.appendChild(num); tile.appendChild(have);
    tile.classList.add('sp9');
    (S.sp9 = S.sp9 || {})[t] = { ring: ring, cost: cost, off: off, cap: cap, num: num, have: have, k: '', p: '', cp: '', cn: '', hv: null };
  }
  function renderSpawn9() {
    if (!S || !S.sp9) return;
    var ns = nextSpawn9(), hd = !!(S.rs.cfg && S.rs.cfg.handDeploy);
    shopTypes().forEach(function (t) {
      var b = S.tileB[t], P = S.sp9[t]; if (!b || !P) return;
      var on = autoOn9(t), c = cost9(t, ns), it = ns[t] || {}, pct = +it.pct || 0;
      if (pct > 1.0001) pct /= 100;
      pct = clamp(pct, 0, 1);
      var ck = c.res + ':' + (c.n == null ? '' : c.n);
      if (P.k !== ck) { P.k = ck; P.cost.dataset.res = c.res; P.cost.innerHTML = resIcon9(c.res, 13) + (c.n != null ? '<b>' + c.n + '</b>' : ''); }
      var pk = String(Math.round(pct * 40) / 40);
      if (P.p !== pk) { P.p = pk; P.ring.style.setProperty('--p', pk); P.ring.dataset.p = pk; }
      P.ring.classList.toggle('full', pct >= 1);
      var eta = it.eta != null && isFinite(it.eta) ? Math.max(0, Math.ceil(it.eta > 200 ? it.eta / 1000 : it.eta)) : null;
      if (hd) {
        // owner V10 set5 «ручной деплой»: the troop picture stays visible while elixir charges (a «готовка» caption shows);
        // when full the card lights GREEN and pulses, shows the род-войск name close-up, and a ×N badge. A TAP drops the wave at
        // the type's remembered spawn; a DRAG of the card onto the field drops it at a new point. If the player never taps, the
        // wave AUTO-DEPLOYS at the remembered spawn after a grace window (managing the battle already eats attention).
        var ready = pct >= 0.999;
        b.classList.toggle('ready9', ready);
        if (b.dataset.res !== c.res) b.dataset.res = c.res;
        if (typeCards4()) {
          var tid4 = typeIds4(t), hv4 = tid4.length, hs = hv4 ? String(hv4) : '', cs4 = selIds9();
          if (P.have && P.hv !== hs) { P.hv = hs; P.have.textContent = hs; P.have.style.display = hs ? '' : 'none'; }
          b.classList.toggle('tsel4', S.selType4 === t && hv4 > 0 && cs4.length === hv4 && tid4.every(function (id) { return cs4.indexOf(id) >= 0; }));
          b.classList.toggle('none4', !hv4 && !ready);
        }
        b.classList.remove('paused', 'armed9');
        b.dataset.auto = ready ? 'ready' : 'fill';
        b.setAttribute('aria-pressed', 'false');
        // the card's bottom label already names the род войск; the top ribbon signals the STATE («готовка» → «готово»)
        var capTxt = ready ? T('tr.v9.readyShort') : T('tr.v9.prepping');
        if (P.cap && P.cp !== capTxt) { P.cp = capTxt; P.cap.textContent = capTxt; }
        var wn = waveN9(t), nTxt = wn > 1 ? '×' + wn : '';
        if (P.num && P.cn !== nTxt) { P.cn = nTxt; P.num.textContent = nTxt; P.num.style.display = nTxt ? '' : 'none'; }
        S.readyAt9 = S.readyAt9 || {};
        var mt = (S.rs && S.rs.t) || 0;                                 // the match clock (ms) — deterministic, advances with play
        if (ready && typeCards4()) {
          S.readyAt9[t] = 0;                                            // V92 owner «тапаешь на мигающий — вызываешь подкрепление»: no auto drop
        } else if (ready) {
          // НАТИСК «конница не набирается»: the elixir cards auto-drop in the bal.autoOrder ROTATION (the next card waits until
          // affordable — the bar saves up for a horse wave instead of spilling into foot); gold cards drop whenever ready
          var nxA = autoNext9(), mayAuto = !nxA || c.res !== 'elixir' || t === nxA;
          if (!S.readyAt9[t]) S.readyAt9[t] = mt || 1;
          else if (mayAuto && mt - S.readyAt9[t] >= AUTO_DEPLOY_MS) { S.readyAt9[t] = 0; if (deployWave9(t, null, true) && nxA === t) S.autoIx = (S.autoIx || 0) + 1; }
        } else S.readyAt9[t] = 0;
        var tipH = T('tr.unit.' + t) + (wn > 1 ? ' ×' + wn : '') + ' · ' + (ready ? T('tr.v9.ready') : (T('tr.v9.preppingFull') + (eta != null ? ' · ' + T('tr.v9.eta', { s: eta }) : '')));
        if (b.title !== tipH) { b.title = tipH; b.setAttribute('aria-label', tipH); }
        return;
      }
      b.classList.toggle('paused', !on);
      b.dataset.auto = on ? 'on' : 'off';
      b.setAttribute('aria-pressed', String(on));
      var tip = T('tr.unit.' + t) + ' · ' + T('tr.v9.res.' + c.res) + (c.n != null ? ' ' + c.n : '') + (on && eta != null ? ' · ' + T('tr.v9.eta', { s: eta }) : '') + ' · ' + T(on ? 'tr.v9.card.on' : 'tr.v9.card.off');
      if (b.title !== tip) { b.title = tip; b.setAttribute('aria-label', tip); }
    });
  }
  /** a tap on a live card: pause / resume that type's reinforcements — or, in «ручной деплой», deploy a ready wave */
  function cardTap9(t) {
    if (!S || S.phase !== 'live' || S.rs.over) return null;
    if (S.liveDrag9 && S.liveDrag9.moved) return null;                  // a drag just placed the wave — the trailing click is swallowed
    if (S.rs.cfg && S.rs.cfg.handDeploy) return deployWave9(t, null);   // owner V10 set5: a tap DEPLOYS a wave at the remembered spawn (no auto-spawn)
    var on = !autoOn9(t), r = input9({ kind: 'auto', type: t, on: on });
    if (!r.ok && !r.legacy) { sound('miss'); if (r.why) toast(T('tr.reject.' + r.why)); return null; }
    S.auto9[t] = on;                                                   // the card's own memory (an older engine keeps nothing)
    if (r.legacy) sound('tap');
    haptic(8);
    var b = S.tileB[t]; if (b) pulse(b);
    renderSpawn9();
    return { type: t, on: on, legacy: !!r.legacy };
  }
  /** V92: your living figures of type `t` on the field (never the General's retinue, never a gun crew) */
  function typeIds4(t) {
    var G = TR(); if (!S || !S.rs) return [];
    return S.rs.units.filter(function (u) { return u.side === ME && u.type === t && !u.escort && u.placed !== false && G.onField(u) && !(u.hp != null && u.hp <= 0); })
      .map(function (u) { return u.id; });
  }
  /** V92: select every figure of type `t` (a second tap on the same card clears it) */
  function typeSel4(t, keep) {
    var ids = typeIds4(t);
    if (!ids.length) { if (!keep) { sound('miss'); haptic(4); } return null; }
    var cur = selIds9();
    if (!keep && S.selType4 === t && cur.length === ids.length && ids.every(function (id) { return cur.indexOf(id) >= 0; })) { S.selType4 = null; deselect9(); return null; }
    S.selType4 = t; S.lastSel9 = ids.slice();
    S.sel.wing = null; S.fireSel = null; S.merge9 = null; if (S.aimL) S.aimL.innerHTML = '';
    if (ids.length > 1) { S.sel.ids = ids; S.sel.unit = null; } else { S.sel.unit = ids[0]; S.sel.ids = null; }
    S.sel.group = null;
    if (!keep) { sound('tap'); haptic(6); }
    renderAll(); renderCmd(); renderSpawn9();
    return ids;
  }
  /** V92: a tap on a type card — a ready (blinking) card calls its wave AND selects the type; any other card only selects */
  function cardTap4(t) {
    if (!S || S.phase !== 'live' || S.rs.over) return null;
    var b = S.tileB[t], ready = !!(b && b.classList.contains('ready9')), r = null;
    if (ready) r = deployWave9(t, null);
    var ids = typeSel4(t, !!r);
    return { type: t, deployed: !!r, ids: ids };
  }
  /** how many figures one reinforcement wave of type `t` brings (the ×N badge): the squad size in real-time, else one */
  function waveN9(t) { return (S && S.rs && S.rs.rt && TR().waveN) ? TR().waveN(S.rs, ME, t) : 1; }
  /** owner V10 set5 «ручной деплой»: deploy ONE ready wave of type `t`. With no point it drops at that type's REMEMBERED spawn
   *  (the last place that род-войск landed — a plain tap, or the auto-deploy when the player never taps). With a field point it
   *  relocates the lane AND drops there (a drag of the card onto the field). The engine clamps the point onto the player's own
   *  back rows, so the drop chooses the flank. `auto` = this is the forget-to-tap fallback (no haptic/toast nag). */
  /** НАТИСК: the next elixir card of the bal.autoOrder rotation that can land (in the tray, not capped); null without a rotation */
  function autoNext9() {
    var AO = S && S.rs && S.rs.cfg && S.rs.cfg.bal && S.rs.cfg.bal.autoOrder, cw = TR()._ && TR()._.capWhy;
    if (!AO || !AO.length) return null;
    var tray = shopTypes();
    for (var k = 0; k < AO.length; k++) {
      var t = AO[((S.autoIx || 0) + k) % AO.length];
      if (tray.indexOf(t) < 0 || (cw && cw(S.rs, ME, t))) continue;
      if (k) S.autoIx = (S.autoIx || 0) + k;
      return t;
    }
    return null;
  }
  function deployWave9(t, p, auto) {
    if (!S || S.phase !== 'live' || S.rs.over) return null;
    var inp = { kind: 'reinforce', type: t };
    if (p) { inp.x = p.x; inp.y = p.y; }
    var r = input9(inp);
    if (!r.ok) {
      if (!auto) { sound('miss'); haptic(5); if (r.why) toast(T('tr.reject.' + r.why)); var nb = S.tileB[t]; if (nb) { nb.classList.remove('nope'); void nb.offsetWidth; nb.classList.add('nope'); } }
      return null;
    }
    if (S.readyAt9) S.readyAt9[t] = 0;
    sound('dust'); if (!auto) haptic(14);
    var b = S.tileB[t]; if (b) pulse(b);
    renderSpawn9(); renderSpawnMarks9();
    return { type: t, deployed: true, at: p || 'remembered', auto: !!auto };
  }
  /** owner V10 set5: a drag of a READY live card onto the field relocates that type's spawn and drops the wave there. A plain
   *  tap (no move past the threshold) falls through to the click → deployWave9(t, null) at the remembered spawn. */
  function liveDown9(e, t) {
    if (!S || S.phase !== 'live' || S.rs.over || !(S.rs.cfg && S.rs.cfg.handDeploy)) return;
    var D = { t: t, x0: e.clientX, y0: e.clientY, pid: e.pointerId, moved: false, lift: e.pointerType === 'mouse' ? 18 : 44 };
    S.liveDrag9 = D;
    var mv = function (ev) {
      if (ev.pointerId !== D.pid || !S || S.liveDrag9 !== D) return;
      var dx = ev.clientX - D.x0, dy = ev.clientY - D.y0;
      if (!D.moved && Math.sqrt(dx * dx + dy * dy) > UIK().dragPx * 1.2) {
        if (TR().check(S.rs, { kind: 'reinforce', side: ME, type: t })) { D.dead = true; return; }   // not ready / capped: let the tap report why
        D.moved = true; liveGhost9(D);
      }
      if (D.moved && D.ghost) { D.ghost.style.transform = 'translate(' + (ev.clientX - D.size / 2) + 'px,' + (ev.clientY - D.lift - D.size / 2) + 'px)'; }
    };
    var up = function (ev) {
      if (ev.pointerId !== D.pid) return;
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      if (D.ghost && D.ghost.parentNode) D.ghost.parentNode.removeChild(D.ghost);
      if (D.moved && ev.type !== 'pointercancel') { var pt = fieldAt(ev.clientX, ev.clientY - D.lift); deployWave9(t, { x: Math.round(pt.x), y: Math.round(pt.y) }); }
      setTimeout(function () { if (S && S.liveDrag9 === D) S.liveDrag9 = null; }, 0);
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  function liveGhost9(D) {
    var sz = tokPx(D.t); D.size = sz;
    if (typeof document === 'undefined' || !document.body) return;
    D.ghost = h('div.tr-dep-ghost', { 'aria-hidden': 'true' });
    D.ghost.style.width = sz + 'px'; D.ghost.style.height = sz + 'px';
    D.ghost.innerHTML = depFigure(D.t, sz, 300);
    document.body.appendChild(D.ghost);
    haptic(8);
  }

  /* ---------------------------------------------------------------- §4 + §5: spawn markers, the whoosh, the spawn pop */
  /** ADDENDUM 30 §3: a type can have up to V9.lanesMax spawn lanes — rs.spawn[side][type].lanes [[x,y]…]; a UI-only drop keeps
      one. lanesOf9(t) → the lane points (the primary {x,y} as a single lane when the engine keeps no list). */
  function lanesOf9(t) {
    var sp = spawnOf9(ME, t); if (!sp) return [];
    if (Array.isArray(sp.lanes) && sp.lanes.length) return sp.lanes.map(function (l) { return { x: l[0], y: l[1] }; });
    return [{ x: sp.x, y: sp.y }];
  }
  function renderSpawnMarks9(force) {
    if (!S || !S.spawnL) return;
    var M = (S.spM9 = S.spM9 || {}), seen = {};
    shopTypes().forEach(function (t) {
      var lanes = lanesOf9(t);
      lanes.forEach(function (sp, i) {
        var key = t + '#' + i, first = i === 0; seen[key] = 1;
        var m = M[key];
        if (!m) {
          m = M[key] = { el: h('div.tr-spm' + (first ? '' : '.lane'), { 'data-type': t, 'data-lane': String(i), 'data-testid': 'tr-spm-' + t + (first ? '' : '-' + i), title: T('tr.unit.' + t) + ' · ' + T('tr.v9.spawn') }), k: '' };
          m.el.innerHTML = '<i class="tr-spm-dot"></i>';   // owner V10 set5: drop the semi-transparent soldier figures on the field — keep only a faint landing dot
          S.spawnL.appendChild(m.el);
        }
        var p = px(sp.x, sp.y), k = Math.round(p.x) + ',' + Math.round(p.y);
        if (force || m.k !== k) { m.k = k; m.el.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px)'; }
      });
    });
    Object.keys(M).forEach(function (key) { if (!seen[key]) { if (M[key].el.parentNode) M[key].el.parentNode.removeChild(M[key].el); delete M[key]; } });
  }
  function spawnPic9(t) {
    // ADDENDUM 30: the new roles are code-drawn SVG (no webp cut) — the shop icon; the classic types keep their cut figure
    if (NEW9[t]) { try { return ART().shopIcon(t, { size: 22, army: army(ME), side: ME }); } catch (e) { /* fall through */ } }
    var A8 = (K().ART || {})[culture(ME)] || {}, fA = ART().footArt || function (n) { return n; }, rA = ART().riderArt || function (n) { return n; }, base = ART().getBase() + 'assets/cut/';
    var name = t === 'horse' ? rA((A8.rider || [])[0] || 'jp-rider') : t === 'archer' ? fA((A8.archer || [])[0] || 'jp-archer') : t === 'grenadier' ? fA((A8.grenadier || A8.foot || [])[0] || 'jp-dark-samurai') :
      t === 'cannon' ? fA((A8.gunner || [])[0] || 'jp-ashigaru') : fA((A8.foot || [])[0] || 'jp-ashigaru');
    return '<img alt="" draggable="false" src="' + base + name + '.webp">';
  }
  /** the group drops in: each figure falls from above with a dust ring, staggered (nearest the point first) */
  function whoosh9(ids, at) {
    var G = TR();
    ids = ids.filter(function (id) { var u = G.unit(S.rs, id); return !!(u && u.x != null); });
    ids.sort(function (a, b) { return dist(G.unit(S.rs, a), at) - dist(G.unit(S.rs, b), at) || (a < b ? -1 : 1); });
    var quiet = S.fast || reduced(), me = S;
    ids.forEach(function (id, i) {
      var delay = i * V9U.staggerMs, d = S.dom[id];
      S.whoosh9Log.push({ id: id, delay: delay });
      if (!d || !d.fig || quiet) return;
      try {
        d.fig.animate([{ transform: 'translateY(-' + Math.round(d.size * 2.2) + 'px) scale(.82)', opacity: 0 }, { transform: 'translateY(0) scale(1.06,.9)', opacity: 1, offset: 0.72 },
          { transform: 'translateY(-3px) scale(.98,1.03)', offset: 0.86 }, { transform: 'none', opacity: 1 }], { duration: V9U.whooshMs, delay: delay, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'backwards' });
      } catch (e) { /* no WAAPI */ }
      setTimeout(function () {
        if (S !== me || !S.over || !S.dom[id]) return;
        var dd = S.dom[id], A8 = ART(), art = typeof A8.whoosh === 'function', sz = Math.round(dd.size * (art ? 1.5 : 1.25)), ring = h('i.tr-dust9' + (art ? '.art' : ''), { 'aria-hidden': 'true' });
        if (art) {
          // BC.art8.whoosh: a 64-px box whose ground point is (32, 40) — set on the figure's feet; css .tr8-whoosh.is-run animates it
          try { ring.innerHTML = String(A8.whoosh(sz)).replace('tr8-whoosh"', 'tr8-whoosh is-run"'); } catch (x) { /* art */ }
          ring.style.left = Math.round(dd.cx - sz / 2) + 'px'; ring.style.top = Math.round(dd.cy + dd.size * 0.42 - sz * 40 / 64) + 'px'; ring.style.width = sz + 'px'; ring.style.height = sz + 'px';
        } else { ring.style.left = Math.round(dd.cx - sz / 2) + 'px'; ring.style.top = Math.round(dd.cy + dd.size * 0.38 - sz * 0.2) + 'px'; ring.style.width = sz + 'px'; ring.style.height = Math.round(sz * 0.4) + 'px'; }
        S.over.appendChild(ring);
        setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 620);
      }, delay + Math.round(V9U.whooshMs * 0.7));
    });
    if (ids.length && !quiet) sound('dust');
    return ids.length;
  }
  /** a spawn: a small pop at the type's spawn marker (the figure itself pops in on its own) */
  // owner V10 (set 5): a dedicated reinforcement-arrival banner that slides from the player's General widget (top), separate
  // from the quip bubble so it never loses the queue; throttled per type so a wave does not spam it.
  function reinfSay9(type) {
    if (!S || !S.gen || !S.gen[ME] || !S.gen[ME].el) return;
    S.spSay9 = S.spSay9 || {};
    var nowT = clockNow(), lastT = S.spSay9[type] || 0;
    if (nowT - lastT <= 6000) return;
    S.spSay9[type] = nowT;
    var host = S.gen[ME].el;
    if (!S.reinfEl) { S.reinfEl = h('i.tr-reinf9', { 'aria-hidden': 'true' }); host.appendChild(S.reinfEl); }
    var fig = ''; try { fig = ART().figure({ type: type, side: ME, army: army(ME), size: 26, vb: '15 -1 34 34' }); } catch (x) { fig = ''; }
    S.reinfEl.textContent = '';
    var ic = h('span.tr-reinf9-ic', { 'aria-hidden': 'true' }); ic.innerHTML = fig; S.reinfEl.appendChild(ic);
    S.reinfEl.appendChild(h('span.tr-reinf9-t', T('tr.rt.incoming', { name: T('tr.unit.' + type) })));
    S.reinfEl.classList.remove('on'); void S.reinfEl.offsetWidth; S.reinfEl.classList.add('on');
    clearTimeout(S.reinfT);
    S.reinfT = setTimeout(function () { if (S && S.reinfEl) S.reinfEl.classList.remove('on'); }, S.fast ? 900 : 1900);
    if (S.reinfT && S.reinfT.unref) S.reinfT.unref();
  }
  function spawnPop9(e) {
    // owner V10 (set 5): minimalist reinforcement arrival — a banner slides from the General at the top, throttled per type
    if (e.type && e.type !== 'gunner' && S.phase === 'live') reinfSay9(e.type);
    var sp = e.x != null ? { x: e.x, y: e.y } : spawnOf9(e.side, e.type); if (!sp || !S.over) return;
    S.spPop9++;
    var m = S.spM9 && S.spM9[e.type]; if (m && m.el) pulse(m.el);
    if (S.fast || reduced()) return;
    var p = px(sp.x, sp.y), ring = h('i.tr-sppop9', { 'aria-hidden': 'true' });
    ring.style.left = Math.round(p.x) + 'px'; ring.style.top = Math.round(p.y) + 'px';
    S.over.appendChild(ring);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 650);
  }

  /* ---------------------------------------------------------------- §4: dropping a group in the deployment */
  /** the forgiving point of your rows for a group of type t released at `to` (dragged from `from`): the drag ray onto the zone
      (TR.nearestDrop, the group's own cells counting as free), else `to` clamped into your rows */
  function dropPt9(from, to, t) {
    var G = TR(), ign = (S.rs.units || []).filter(function (u) { return u.side === ME && (u.type === t || (t === 'cannon' && u.type === 'gunner')); }).map(function (u) { return u.id; }), c = null;
    try { if (typeof G.nearestDrop === 'function') c = G.nearestDrop(S.rs, ME, from, to, { ignore: ign }); } catch (e) { c = null; }
    if (!c && to && isFinite(to.x) && isFinite(to.y)) {
      var D = DPu(), z = D.rows * D.cell, half = D.cell / 2;
      var y = ME === 'p2' ? clamp(to.y, 1000 - z + half, 1000 - half) : clamp(to.y, half, z - half);
      try { c = G.snapCell(ME, clamp(to.x, half, 600 - half), y); } catch (e) { c = null; }
    }
    return c ? { x: c.x, y: c.y } : null;
  }
  /** the engine has no dropGroup yet: one place per figure, nearest the point first (the group's cells freed first) */
  function dropLegacy9(t, c) {
    var G = TR(), ids = S.rs.units.filter(function (u) { return u.side === ME && u.type === t; }).map(function (u) { return u.id; }), out = [], n = 0;
    ids.forEach(function (id) { var u = G.unit(S.rs, id); if (u && u.placed !== false) { var r = G.unplace(S.rs, ME, id); if (r && r.events) out = out.concat(r.events); } });
    ids.forEach(function (id) {
      var cc = null;
      try { cc = G.nearestDrop(S.rs, ME, null, c, { id: id }); } catch (e) { cc = null; }
      cc = cc || c;
      var r = G.place(S.rs, ME, id, cc.x, cc.y);
      if (r && r.ok) { n++; out = out.concat(r.events || []); }
    });
    return n ? out : null;
  }
  function dropGroup9(t, c) {
    if (!S || S.phase !== 'deploy' || !c) return null;
    var r = input9({ kind: 'dropGroup', type: t, x: c.x, y: c.y }, true), evs;
    if (r.legacy) { evs = dropLegacy9(t, c); if (!evs) { depReject({ src: 'hand', type: t }, 'taken'); return null; } }
    else if (!r.ok) { depReject({ src: 'hand', type: t }, r.why); return null; }
    else evs = r.res.events || [];
    S.spawn9[t] = { x: c.x, y: c.y };
    var ids = [];
    evs.forEach(function (e) { if (e && e.t === 'dropGroup' && e.ids) ids = ids.concat(e.ids); });
    if (!ids.length) ids = S.rs.units.filter(function (u) { return u.side === ME && (u.type === t || (t === 'cannon' && u.type === 'gunner')) && u.placed !== false; }).map(function (u) { return u.id; });
    ids = uniq(ids);
    haptic(12);
    S.dep.pick = null;
    if (aibDeploy() && !((handOf()[t] | 0) > 0)) { var lb = S.handB[t]; if (lb) lb.classList.add('leaving'); }   // its card flies out as the next slides in
    depChanged();
    whoosh9(ids, c);
    renderSpawnMarks9();
    return { ids: ids, at: c, legacy: !!r.legacy };
  }

  /* ---------------------------------------------------------------- §6: control — select, the action list, double-taps */
  var ACT9_IC = {
    attack: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 3l9 9M17 3l-9 9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M10 13l-3 3M10 13l3 3M4.6 14.6l1.8 1.8M15.4 14.6l-1.8 1.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    hold: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 18.2V2.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M6 3h9.4l-2.4 3.4 2.4 3.4H6z" fill="currentColor"/></svg>',
    merge: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 2.2l1.9 3.9 4.3.6-3.1 3 .7 4.3L10 12l-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="currentColor"/><circle cx="4" cy="16.6" r="1.8" fill="currentColor"/><circle cx="10" cy="17.4" r="1.8" fill="currentColor"/><circle cx="16" cy="16.6" r="1.8" fill="currentColor"/></svg>',
    release: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 17V4M5 8.6L10 3.6l5 5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cancel: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
  };
  /** the selection's own living figures (a squad, or one figure) */
  function selIds9() {
    var G = TR(), ids = S.sel.ids && S.sel.ids.length ? S.sel.ids : S.sel.unit ? [S.sel.unit] : [];
    return ids.filter(function (id) { var u = G.unit(S.rs, id); return u && u.side === ME && u.placed !== false && !(u.hp != null && u.hp <= 0); });
  }
  /** the last selection's own living figures (a double tap on an enemy with nothing selected sends them) */
  function lastSel9() {
    var G = TR();
    return (S.lastSel9 || []).filter(function (id) { var u = G.unit(S.rs, id); return u && u.side === ME && u.placed !== false && !(u.hp != null && u.hp <= 0); });
  }
  function select9(own, quiet) {
    var cid = cannonOf(own), id = cid || own.id, ids = groupIds(S.rs, id);
    S.lastSel9 = ids.slice();
    S.sel.wing = null; S.fireSel = null; S.aimL.innerHTML = '';
    if (ids.length > 1) { S.sel.ids = ids; S.sel.unit = null; } else { S.sel.unit = id; S.sel.ids = null; }
    sound('tap'); haptic(6);
    renderAll(); renderCmd();
    if (!quiet) quip9(id, 'cmdSelect');                                // V9: a tap only selects — no orders popup (tap/swipe commands)
    return ids;
  }
  function selectOne9(own) {
    var id = cannonOf(own) || own.id;
    S.lastSel9 = [id]; S.sel.wing = null; S.fireSel = null; S.sel.unit = id; S.sel.ids = null;
    sound('tap'); haptic(6); toast(T('tr.sel.one'));
    renderAll(); renderCmd();
    return [id];
  }
  function deselect9() {
    if (!S) return;
    clearTimeout(S.tap9T); S.tap9T = 0;
    S.sel.unit = null; S.sel.ids = null; S.sel.group = null; S.fireSel = null; S.merge9 = null;
    if (S.aimL) S.aimL.innerHTML = '';
    menuHide9(); mergeHint9(false);
    renderAll(); renderCmd();
  }
  function menu9(id) {
    menuHide9();
    var d = S.dom[id]; if (!d) return null;
    var el = h('div.tr-act9', { role: 'menu', 'data-testid': 'tr-act9', 'aria-label': T('tr.v9.orders') });
    var heldNow = selIds9().some(function (x) { return held9(TR().unit(S.rs, x)); });
    V9_ACTS.forEach(function (k) {
      var b = h('button.tr-act9-b.a-' + k, { type: 'button', role: 'menuitem', 'data-act': k, 'data-testid': 'tr-act-' + k },
        h('span.tr-act9-ic', { 'aria-hidden': 'true', html: ACT9_IC[k] }), h('span.tr-act9-l', T('tr.v9.act.' + k)));
      if (k === 'release' && heldNow) b.classList.add('hot');
      b.addEventListener('click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); do9(k); });
      el.appendChild(b);
    });
    ['pointerdown', 'pointerup', 'pointermove'].forEach(function (k) { el.addEventListener(k, function (e) { if (e && e.stopPropagation) e.stopPropagation(); }); });
    S.stage.appendChild(el); S.act9 = el; S.act9Id = id;
    menuPlace9();
    // the list folds away on its own after a few idle seconds (the figure stays selected), so it never sits over the fight
    var arm = function () { clearTimeout(S.act9T); S.act9T = setTimeout(function () { if (S && S.act9 === el) menuHide9(); }, V9U.menuIdleMs); };
    el.addEventListener('pointerdown', arm); arm();
    return el;
  }
  /** beside the figure (right of it, or left when the right edge is near), vertically centred on it, inside the stage */
  function menuPlace9() {
    var el = S.act9, d = S.dom[S.act9Id]; if (!el || !d) return;
    var W = V9U.menuW, H = V9_ACTS.length * (V9U.itemH + 2) + 10, sw = S.sw || 360, sh = S.sh || 600;
    var x = d.cx + d.size * 0.42 + 8;
    if (x + W > sw - 4) x = d.cx - d.size * 0.42 - 8 - W;
    x = clamp(x, 4, Math.max(4, sw - W - 4));
    var y = clamp(d.cy - d.size * 0.35, 4, Math.max(4, sh - H - 4));   // from the figure's chest down: its head and line stay clear
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; el.style.width = W + 'px';
    S.act9Box = { l: x, t: y, r: x + W, b: y + H, x: x, y: y, w: W, h: H, left: x, top: y, right: x + W, bottom: y + H, width: W, height: H };
  }
  function menuHide9() { if (S) { clearTimeout(S.act9T); S.act9T = 0; } if (S && S.act9) { if (S.act9.parentNode) S.act9.parentNode.removeChild(S.act9); S.act9 = null; } if (S) { S.act9Id = null; S.act9Box = null; } }
  function do9(k) {
    if (!S || S.phase !== 'live' || S.rs.over) return null;
    var ids = selIds9();
    if (k === 'cancel' || !ids.length) { sound('tap'); deselect9(); return { kind: 'cancel' }; }
    if (k === 'attack') return attack9(ids, null);
    if (k === 'hold') { var c = centroid9(ids); return c ? hold9(ids, c) : null; }
    if (k === 'release') return release9(ids);
    if (k === 'merge') { if (ids.length >= 2) return merge9(ids); mergeMode9(ids); return { kind: 'mergeMode', ids: ids }; }
    return null;
  }
  /** attack: the given target, else the nearest enemy you can see; nobody in sight → off to auto (they advance anyway) */
  function attack9(ids, target) {
    var G = TR(), lead = ids[0];
    if (!target) {
      var c = centroid9(ids), best = null, bd = Infinity;
      if (c) S.ds.units.forEach(function (u) {
        if (u.side === ME || (u.side !== 'p1' && u.side !== 'p2') || u.placed === false || !S.dom[u.id] || S.dom[u.id].dying) return;
        var dd = dist(u, c); if (dd < bd) { bd = dd; best = u.id; }
      });
      target = best;
    }
    if (!target) return release9(ids);
    // owner V12: a tap on the enemy Ставка while its towers still stand — tell the player to snap a tower first (the troops still march up)
    if (/^(hq|tower):/.test(String(target))) structHint9(String(target));
    if (String(target).indexOf('hq:') === 0) { var hs = false; try { hs = TR().hqShielded && TR().hqShielded(S.ds, FOE); } catch (e) { hs = false; } if (hs) toast(T('tr.reject.shield')); }
    var td = S.dom[dispId(target, ME)], tgE = td ? td.e : null;
    var hv = tgE && tgE.kind === 'gate' ? { kind: 'fort', island: tgE.island } : { kind: 'attack', target: target };
    var inps = dropInputs(S.rs, ids, lead, hv), ok = 0;
    inps.forEach(function (inp) { if (act(inp)) ok++; });
    // owner V10 set5 «все идут в бой»: any selected MOBILE figure the engine would not give the attack to (hidden in a forest, out
    // of reach, carrying nothing to do here) still ADVANCES to the target's spot, so the whole squad goes — never a half-charge
    var tp = null; try { tp = G.targetPoint(S.rs, ME, target); } catch (e) { tp = null; }
    if (!tp) { var tu = G.unit(S.rs, target); if (tu) tp = { x: tu.x, y: tu.y }; }
    if (tp) {
      var lag = ids.filter(function (id) { var u = G.unit(S.rs, id); return u && u.side === ME && G.mobile(u) && !G.carrying(u) && !(u.order && u.order.kind === 'attack'); });
      if (lag.length && act({ kind: 'order', ids: lag, to: { x: Math.round(tp.x), y: Math.round(tp.y) }, one: true })) ok++;
    }
    if (!ok) return null;
    quip9(lead, 'cmdAttack', true);
    haptic(10);
    deselect9();
    return { kind: 'attack', ids: ids, target: target, inputs: inps };
  }
  /** is the tapped figure already part of the current selection? */
  function isSel9(own) {
    if (!own) return false;
    var id = cannonOf(own) || own.id, sel = selIds9();
    return sel.indexOf(id) >= 0;
  }
  /** owner V10 set5 «в бой по тапу»: send these figures into battle — charge the nearest enemy they can see (they then fight
   *  whoever stands next to them). With no visible enemy, advance into the enemy half to go find the fight. */
  function battle9(ids) {
    ids = (ids || []).filter(function (id) { var u = TR().unit(S.rs, id); return u && u.side === ME && u.placed !== false && !(u.hp != null && u.hp <= 0); });
    if (!ids.length) return null;
    var c = centroid9(ids), best = null, bd = Infinity;
    if (c) S.ds.units.forEach(function (u) {
      if (u.side === ME || (u.side !== 'p1' && u.side !== 'p2') || u.placed === false || !S.dom[u.id] || S.dom[u.id].dying) return;
      var dd = dist(u, c); if (dd < bd) { bd = dd; best = u.id; }
    });
    if (best) return attack9(ids, best);
    // nobody in sight: march forward into the enemy half (p1 advances up the board, p2 down)
    if (!c) return null;
    var fwd = { x: c.x, y: ME === 'p1' ? Math.min(980, c.y + 320) : Math.max(20, c.y - 320) };
    return hold9(ids, fwd);
  }
  /** move there and HOLD until released (V9: order stay = an indefinite hold); a flag marks the point */
  function hold9(ids, at) {
    var to = { x: clamp(Math.round(at.x), 20, 580), y: clamp(Math.round(at.y), 20, 980) };
    var inp = { kind: 'order', ids: ids.slice(), to: to, stay: true };
    if (ids.length === 1 && S.rs.cfg.bal) inp.one = true;            // V14: one picked figure leaves its group for this order
    var r = act(inp);
    if (!r) return null;
    quip9(ids[0], 'cmdHold', true);
    haptic(10);
    deselect9();
    renderPlan();
    return { kind: 'hold', ids: ids, to: to };
  }
  function release9(ids) {
    var r = input9({ kind: 'release', ids: ids.slice() }), legacy = false;
    if (r.legacy) {
      legacy = true;
      var ord = ids.filter(function (id) { var u = TR().unit(S.rs, id); return !!(u && u.order); });
      if (ord.length && !act({ kind: 'stop', ids: ord })) return null;
    } else if (!r.ok) { sound('miss'); if (r.why) toast(T('tr.reject.' + r.why)); return null; }
    quip9(ids[0], 'cmdRelease', true);
    toast(T('tr.v9.released'));
    deselect9();
    renderPlan();
    return { kind: 'release', ids: ids, legacy: legacy };
  }
  function mergeMode9(ids) {
    S.merge9 = { ids: ids.slice(), t: clockNow() };
    menuHide9();
    mergeHint9(true);
    clearTimeout(S.merge9T);
    var me = S; S.merge9T = setTimeout(function () { if (S === me && S.merge9) { S.merge9 = null; mergeHint9(false); renderTokens(); } }, V9U.mergeMs);
    if (S.merge9T && S.merge9T.unref) S.merge9T.unref();
    renderAll();
  }
  function mergeHint9(on) {
    if (!S) return;
    if (!on) { if (S.mh9 && S.mh9.parentNode) S.mh9.parentNode.removeChild(S.mh9); S.mh9 = null; return; }
    if (!S.mh9) {
      S.mh9 = h('div.tr-mh9', { 'data-testid': 'tr-merge-hint', role: 'status' }, h('span.tr-mh9-ic', { 'aria-hidden': 'true', html: ACT9_IC.merge }), h('span.tr-mh9-t', T('tr.v9.mergeHint')));
      var done = h('button.tr-mh9-b', { type: 'button', 'data-testid': 'tr-merge-done' }, T('tr.v9.done'));
      done.addEventListener('click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); deselect9(); });
      ['pointerdown', 'pointerup'].forEach(function (k) { S.mh9.addEventListener(k, function (e) { if (e && e.stopPropagation) e.stopPropagation(); }); });
      S.mh9.appendChild(done);
    }
    if (S.mh9.parentNode !== S.stage) S.stage.appendChild(S.mh9);
  }
  /** the most expensive member leads (the screen's pick for an engine without u.star): cannon › horse › archer › grenadier › foot */
  function pickGeneral9(ids) {
    var G = TR(), best = null, bv = -1;
    ids.slice().sort().forEach(function (id) { var u = G.unit(S.rs, id); if (!u) return; var c = cost9(u.type, null), v = (V9_RANK[u.type] || 0) * 100 + (c.n || 0); if (v > bv) { bv = v; best = id; } });
    return best;
  }
  function merge9(ids) {
    var G = TR();
    ids = uniq(ids).filter(function (id) { var u = G.unit(S.rs, id); return u && u.side === ME && u.type !== 'gunner' && u.placed !== false; });
    if (ids.length < 2) { sound('miss'); toast(T('tr.v9.mergeMore')); return null; }
    var r = input9({ kind: 'merge', ids: ids }), grp = null, legacy = false, gen = null;
    if (r.legacy) {
      legacy = true;
      var g = act({ kind: 'group', ids: ids });
      if (!g) return null;
      (g.events || []).forEach(function (ev) { if (ev.t === 'group' && ev.group) grp = ev.group; });
      if (grp) { gen = pickGeneral9(ids); S.star9[grp] = gen; }
    } else if (!r.ok) { sound('miss'); if (r.why) toast(T('tr.reject.' + r.why)); return null; }
    else (r.res.events || []).forEach(function (ev) { if ((ev.t === 'merge' || ev.t === 'group') && ev.group) grp = ev.group; if (ev.t === 'general' && ev.id) gen = ev.id; if (ev.t === 'merge' && ev.general) gen = ev.general; });
    if (!gen) ids.forEach(function (id) { var u = G.unit(S.rs, id); if (u && u.star) gen = id; });
    if (!grp) { var u0 = G.unit(S.rs, ids[0]); grp = (u0 && u0.group) || null; }
    S.ds = G.clone(S.rs);
    S.sel.ids = ids; S.sel.unit = null; S.sel.group = grp;
    if (S.merge9) S.merge9.ids = ids.slice();
    renderAll(); renderCmd();
    if (gen) generalSay9(gen);
    haptic(14);
    return { kind: 'merge', ids: ids, group: grp, general: gen, legacy: legacy };
  }
  function generalSay9(id) {
    if (!id || S.genSaid9[id]) return;
    S.genSaid9[id] = 1;
    quip9(id, 'cmdGeneral', true);
    var d = S.dom[id]; if (d && d.star9) pulse(d.star9);
  }
  /** the lasso (a drag on the ground): while merging it merges; otherwise it selects those figures (the list opens) */
  function box9(ids) {
    ids = (ids || []).slice();
    if (S.merge9) return ids.length ? merge9(S.merge9.ids.concat(ids)) : null;
    if (!ids.length) { deselect9(); return null; }
    if (ids.length === 1) { var d = S.dom[ids[0]]; if (d) select9(d.e); return { ids: ids, group: null }; }
    // owner V10 set6 «группы чаще при мультивыделении»: a box / lasso over two or more figures FORMS them into a named group
    // (Центр / Восток / Запад), not just an ad-hoc selection — a multi-select is a cohesive force under a General.
    var m = merge9(ids);
    if (m) return m;
    // merge not possible (too few own figures left): fall back to a plain multi-select
    S.sel.ids = ids; S.sel.unit = null; S.fireSel = null; S.lastSel9 = ids.slice();
    sound('tap'); haptic(10);
    renderAll(); renderCmd();
    quip9(ids[0], 'cmdSelect');
    return { ids: ids, group: null };
  }
  /** one tap (V9, no orders popup): a tap on your figure selects it; with a squad selected, a tap on the ground sends it there
      (move + hold), a tap on an enemy attacks. Merging is the swipe of one squad onto another. A double tap on a held figure
      releases it. «tap where they go, or whom to hit». */
  function tap9(P) {
    var t = clockNow(), p = { x: P.x, y: P.y }, L = S.tap9, own = P.own, any = P.any;
    var dbl = !!(L && t - L.t <= V9U.dblMs && Math.abs(p.x - L.x) <= V9U.dblPx && Math.abs(p.y - L.y) <= V9U.dblPx);
    clearTimeout(S.tap9T); S.tap9T = 0;
    if (dbl) { S.tap9 = null; double9(P); return; }
    S.tap9 = { t: t, x: p.x, y: p.y, id: any ? any.id : null };
    if (S.palArm) { palPlace9(p); return; }                          // V14 COMMANDER: the armed «Частокол» goes where you tap
    if (gen9(p, own, any)) return;                                    // V13 COMMANDER: the General rides out with his guard
    if (own) {
      if (S.merge9) { var ids = groupIds(S.rs, cannonOf(own) || own.id); merge9(S.merge9.ids.concat(ids)); return; }   // legacy merge mode: it joins
      // V14 COMMANDER «проще выделять одного бойца из группировки»: a tap on a figure of the selected GROUP picks just that figure;
      // a tap on the lone selected figure sends it «в бой»
      if (isSel9(own) && S.rs.cfg.bal && selIds9().length > 1) { selectOne9(own); return; }
      if (isSel9(own)) { battle9(selIds9()); return; }                // owner V10 set5: tap an already-selected figure again → «в бой» (charge the nearest enemy)
      select9(own);                                                   // the first tap selects
      return;
    }
    var sel = selIds9();
    if (!sel.length) { ripple9(p); return; }
    // the ground or an enemy with a squad selected: the command is issued on this tap (and the selection clears)
    var tgt = hitAt(p, 'target');
    if (tgt) { attack9(sel, targetOf(tgt)); return; }
    hold9(sel, fromStage(p.x, p.y, S.s, S.sx));
  }
  /** V13 COMMANDER «генерал окружён гвардией, его можно бросать в бой»: a tap on your own General selects him; the next tap
      sends him (with his guard) to that point, or home when it lands on your Ставка / on him again. Returns true when used. */
  function gen9(p, own, any) {
    var B = S.rs.cfg && S.rs.cfg.bal, cp = S.rs.camps && S.rs.camps[ME];
    if (own && own.kind !== 'unit') { any = any || own; own = null; }   // the debug tapUnit hands the General in as «own»
    if (!B || !B.general || !cp || cp.fallen) { S.selGen = false; return false; }
    if (S.selGen) {
      S.selGen = false;
      if (own) { renderAll(); return false; }                         // a tap on a figure: the General's pick is dropped, the figure is picked
      var q = fromStage(p.x, p.y, S.s, S.sx), hq = S.rs.structs && S.rs.structs[ME] ? S.rs.structs[ME].hq : null;
      var home = (any && any.kind === 'general' && any.side === ME) || (hq && dist(q, hq) <= 90);
      if (home && !cp.out) { renderAll(); return true; }
      if (act(home ? { kind: 'general', home: true } : { kind: 'general', to: { x: Math.round(q.x), y: Math.round(q.y) } })) {
        toast(T(home ? 'tr.gen.home' : 'tr.gen.out')); sound('tap'); haptic(8);
      }
      renderAll(); renderCmd();
      return true;
    }
    if (!own && any && any.kind === 'general' && any.side === ME) {
      deselect9(); S.selGen = true; sound('tap'); haptic(6);
      toast(T('tr.gen.sel')); renderAll();
      return true;
    }
    return false;
  }
  /** owner V10 set6 «дабл-тэп по юниту — выбрать весь фланг»: a double-tap on your figure selects its WHOLE flank (lane L / C / R)
      and forms it into a named group (Центр / Восток / Запад). A lone figure in its lane just selects it. */
  function flankPick9(own) {
    var G = TR(), lane = wingOf(own);
    var ids = flankUnitIds(S.rs, ME, lane).filter(function (id) { var u = G.unit(S.rs, id); return u && u.type !== 'gunner' && !u.escort && u.placed !== false && G.mobile(u) && !(u.hp != null && u.hp <= 0); });
    if (ids.length < 2) { select9(own); return { ids: [own.id], group: null, lane: lane }; }
    toast(T('tr.v9.flankSel'));
    var m = merge9(ids);
    return m || box9(ids);
  }
  function double9(P) {
    var p = { x: P.x, y: P.y }, ids = selIds9(), G = TR(), own = P.own || hitAt(p, 'own');
    if (own) {
      var grp = groupIds(S.rs, cannonOf(own) || own.id);
      if (grp.some(function (x) { return held9(G.unit(S.rs, x)); })) return release9(grp);   // a held figure / group → released
      return flankPick9(own);                                          // owner V10 set6: a double-tap on your figure selects its WHOLE flank (lane) as a named group
    }
    var tgt = hitAt(p, 'target');
    if (tgt && ids.length) return attack9(ids, targetOf(tgt));
    // owner feedback: a double tap is a command only, never the character card — with nothing selected an enemy is attacked by
    // the last selection when it still stands, else nothing happens
    if (tgt) { var last = lastSel9(); return last.length ? attack9(last, targetOf(tgt)) : null; }
    if (ids.length) return hold9(ids, fromStage(p.x, p.y, S.s, S.sx));
    return null;
  }
  function targetHint9(tgt) {
    var d = S.dom[tgt.id]; if (!d) return;
    d.el.classList.add('tg9');
    setTimeout(function () { try { d.el.classList.remove('tg9'); } catch (e) { /* gone */ } }, 420);
  }
  function ripple9(p) {
    if (!S.over || S.fast || reduced()) return;
    var r = h('i.tr-rip9', { 'aria-hidden': 'true' }); r.style.left = Math.round(p.x) + 'px'; r.style.top = Math.round(p.y) + 'px';
    S.over.appendChild(r); setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 420);
  }
  /** a figure's V9 marks: the General's star, the group outline (its colour), «under the canopy», held, merging */
  function tok9(d, e) {
    var on = !!e.star;
    if (!!d.star9 !== on) {
      if (on) {
        var a = ART(), sz = Math.round(clamp(e.size * 0.42, 15, 24)), html = '';
        if (typeof a.starBadge === 'function') { try { html = a.starBadge(sz) || ''; } catch (x) { html = ''; } }
        d.star9 = h('i.tr-star9', { 'data-testid': 'tr-star-' + e.id, title: T('tr.v9.star'), html: html || icon('star', sz) });
        d.el.appendChild(d.star9);
      } else { if (d.star9.parentNode) d.star9.parentNode.removeChild(d.star9); d.star9 = null; }
    }
    var g = e.g9 || '';
    if ((d.el.dataset.g9 || '') !== g) { d.el.dataset.g9 = g; d.el.classList.toggle('g9', !!g); if (g) d.el.style.setProperty('--gc', grpColor(g)); }
    // owner V10 (set 5): the glowing name label over the group's General
    var gn = e.gname || '';
    if ((d.el.dataset.gname || '') !== gn) {
      d.el.dataset.gname = gn;
      if (gn) {
        if (!d.gLabel) { d.gLabel = h('i.tr-grp9-label', { 'aria-hidden': 'true' }); d.el.appendChild(d.gLabel); }
        d.gLabel.textContent = '';
        d.gLabel.appendChild(h('b.tr-grp9-pre', {}, T('tr.grp.label')));
        d.gLabel.appendChild(h('b.tr-grp9-nm', {}, gn));
        if (g) d.gLabel.style.setProperty('--gc', grpColor(g));
      } else if (d.gLabel) { if (d.gLabel.parentNode) d.gLabel.parentNode.removeChild(d.gLabel); d.gLabel = null; }
    }
    d.el.classList.toggle('canopy', !!e.canopy);
    d.el.classList.toggle('held9', !!e.held);
    d.el.classList.toggle('merge9', !!(S.merge9 && e.side === ME && S.merge9.ids.indexOf(e.id) >= 0));
  }
  /** the hold flags: one per point your held figures stand for */
  function renderFlags9(force) {
    if (!S || !S.flagL) return;
    var pts = [], seenK = {};
    if (S.phase === 'live' || S.phase === 'over') S.rs.units.forEach(function (u) {
      if (u.side !== ME || u.type === 'gunner' || !held9(u)) return;
      var at = u.order.to || { x: u.x, y: u.y };
      // owner V12 «флаги постоянно торчат — должны исчезать»: a flag marks where troops are HEADING. Once they have reached the
      // point (a held order keeps u.order forever, so the flag used to stay all match), drop it so the field is not cluttered.
      if (dist(u, at) <= 30) return;
      var k = Math.round(at.x / 30) + ',' + Math.round(at.y / 30);
      if (seenK[k]) return; seenK[k] = 1; pts.push(at);
    });
    var key = pts.map(function (q) { var p = px(q.x, q.y); return Math.round(p.x) + ',' + Math.round(p.y); }).join('|');
    if (!force && S.flagK === key) return;
    S.flagK = key;
    S.flagL.innerHTML = '';
    pts.forEach(function (q, i) {
      var p = px(q.x, q.y), f = h('div.tr-flag9', { 'data-testid': 'tr-flag9', 'data-i': String(i), title: T('tr.v9.flag') });
      f.innerHTML = '<svg viewBox="0 0 24 32" width="30" height="40" aria-hidden="true"><ellipse cx="6" cy="30" rx="5" ry="1.6" fill="#000" opacity=".25"/><path d="M6 30V3" stroke="#3A2A18" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path class="tr-flag9-c" d="M7 3.4h13l-3.4 4.6L20 12.6H7z" fill="' + V9_TINT[ME] + '"/><path d="M7 3.4h13l-1.4 1.9H7z" fill="#FFFFFF" opacity=".28"/></svg>';
      f.style.transform = 'translate(' + Math.round(p.x - 8) + 'px,' + Math.round(p.y - 40) + 'px)';
      S.flagL.appendChild(f);
    });
  }
  /** V14 COMMANDER «частокол»: the dug-in stake fences (rs.works) drawn on the ground, a row of sharpened stakes across the
      fence's width, tinted by its side */
  function renderWorks9(force) {
    if (!S || !S.workL) return;
    var W = (S.rs && S.rs.works) || [];
    var key = W.map(function (w) { var p = px(w.x, w.y); return w.id + '@' + Math.round(p.x) + ',' + Math.round(p.y); }).join('|');
    if (!force && S.workK === key) return;
    S.workK = key; S.workL.innerHTML = '';
    W.forEach(function (w) {
      var a = px(w.x - w.w / 2, w.y), b = px(w.x + w.w / 2, w.y), len = Math.max(30, Math.abs(b.x - a.x)), n = Math.max(6, Math.round(len / 9));
      var stakes = '', tint = V9_TINT[w.side] || '#888';
      for (var i = 0; i < n; i++) {
        var x = 4 + i * (len - 8) / (n - 1), hgt = 15 + (i % 2) * 3;
        stakes += '<path d="M' + (x - 2.6).toFixed(1) + ' 26V' + (26 - hgt + 4) + 'L' + x.toFixed(1) + ' ' + (26 - hgt) + 'L' + (x + 2.6).toFixed(1) + ' ' + (26 - hgt + 4) + 'V26z" fill="#9A6B3C" stroke="#4A2F17" stroke-width="1"/>';
      }
      var el = h('div.tr-work9', { 'data-testid': 'tr-work9', 'data-side': w.side });
      el.innerHTML = '<svg viewBox="0 0 ' + Math.round(len) + ' 32" width="' + Math.round(len) + '" height="32" aria-hidden="true">' +
        '<ellipse cx="' + (len / 2).toFixed(1) + '" cy="27" rx="' + (len / 2).toFixed(1) + '" ry="3.4" fill="#000" opacity=".22"/>' +
        '<path d="M2 21H' + (len - 2).toFixed(1) + '" stroke="#5A3A1C" stroke-width="3" stroke-linecap="round"/>' + stakes +
        '<path d="M2 15H' + (len - 2).toFixed(1) + '" stroke="' + tint + '" stroke-width="2" stroke-linecap="round" opacity=".85"/></svg>';
      el.style.transform = 'translate(' + Math.round(Math.min(a.x, b.x)) + 'px,' + Math.round(a.y - 26) + 'px)';
      S.workL.appendChild(el);
    });
  }
  function palPlace9(p) {
    S.palArm = false; S.root.classList.remove('aib-pal-arm');
    var q = fromStage(p.x, p.y, S.s, S.sx);
    var r = act({ kind: 'palisade', x: Math.round(q.x), y: Math.round(q.y) });
    if (r) { toast(T('aib.pal.done')); sound('dust'); haptic(12); renderWorks9(true); renderElixir(); }
    aibRender();
  }
  /** V14 COMMANDER «на Стоп — строй или частокол»: the formation buttons re-form the selected figures where they stand */
  function aibForm(shape) {
    var ids = selIds9();
    if (!ids.length) { toast(T('aib.form.pick')); sound('miss'); return false; }
    var c = centroid9(ids); if (!c) return false;
    var r = act({ kind: 'order', ids: ids.slice(), to: { x: clamp(c.x, 30, 570), y: clamp(c.y, 20, 980) }, stay: true, shape: shape });
    if (!r) return false;
    toast(T('aib.form.' + shape)); sound('dust'); haptic(10);
    deselect9(); renderPlan();
    return true;
  }
  function aibPalArm() {
    var B = S.rs.cfg.bal && S.rs.cfg.bal.palisade; if (!B) return;
    if ((S.rs.elixir[ME] || 0) < (B.cost || 3)) { toast(T('tr.reject.elixir')); sound('miss'); return; }
    S.palArm = !S.palArm; S.root.classList.toggle('aib-pal-arm', S.palArm);
    if (S.palArm) toast(T('aib.pal.arm', { n: B.cost || 3 }));
    aibRender();
  }
  /** a quick line from the selected figure (rate-limited; a command reply or a new General speaks anyway) */
  function quip9(id, ev, force) {
    if (!S || id == null || !BC.lines || !BC.lines.trSay) return null;
    var t = clockNow(), Q = S.q9 || (S.q9 = { t: -1e9, n: 0 });
    if (!force && t - Q.t < V9U.quipGapMs) return null;
    Q.n++;
    // ADDENDUM 30: the new roles have their own voice — pass the figure's type so trSay picks its set (else the shared lines)
    var qu = TR().unit(S.rs, id), qty = qu && qu.type;
    var text = BC.lines.trSay(ev, S.rs.cfg.seed + ':' + ev + ':' + Q.n + ':' + id, lang(), qty);
    if (!text) return null;
    Q.t = t;
    // owner V10: the command quip speaks from the TOP (General widget + the speaking unit's face), never over the field figure
    var shown = genSay(ME, text, ev === 'cmdGeneral' ? 2600 : 1800, ev === 'cmdGeneral' ? 3 : 2, null, speakerFace(id));
    S.lastQuip9 = { id: id, ev: ev, text: text, shown: shown };
    return text;
  }
  /** ADDENDUM 30 §1: the engine sets rs.clump[side] when ≥ CLUMP.n of that side's own figures bunch under an enemy gun / mortar
      (an AoE deathtrap). We read our own flag and show a brief «Скучились!» warning — on the rising edge, then at most every
      6 s while it persists — so the player learns not to blob. Reduced-motion safe (a toast, no field motion). */
  function clumpWatch9() {
    if (!S || !S.v9) return;
    var on = !!(S.rs.clump && S.rs.clump[ME]), W = S.clumpW9 || (S.clumpW9 = { t: -1e9, on: false });
    if (!on) { W.on = false; return; }
    var t = clockNow();
    if (W.on && t - W.t < 6000) return;
    W.on = true; W.t = t;
    toast(T('tr.v9.clump'));
    try { haptic(10); sound('miss'); } catch (e) { /* none */ }
  }
  /** the V9 engine events: a group dropped, a spawn, a merge, a new General (income: the HUD reads rs.res) */
  function event9(e) {
    if (e.t === 'spawn') { if (e.side === ME) { if (e.id) S.popIds[e.id] = 1; spawnPop9(e); } return; }
    if (e.t === 'general') { if (e.side === ME && e.id) generalSay9(e.id); return; }
    if (e.t === 'merge') { if (e.side === ME && e.general) generalSay9(e.general); return; }
    if (e.t === 'dropGroup' && e.side === ME && S.phase === 'deploy' && e.ids && e.x != null) whoosh9(e.ids, { x: e.x, y: e.y });
  }
  function v9Coach() {
    var hs = hints();
    if ((hs.tr9ctl | 0) >= 3) return;
    hs.tr9ctl = (hs.tr9ctl | 0) + 1; saveP();
    var me = S; setTimeout(function () { if (S === me && S.phase === 'live') genSay(ME, T('tr.v9.coach'), 4200, 2, 'v9'); }, 1800);
  }

  /** tests: drag your figure `id` onto a target figure (to = its id) or an engine point (to = {x, y}) through the real drag
      code; → {hv, reach, label} of the drop (null when the drag did not start) */
  function testDrag(id, to, y) {
    var d = S && S.dom[id]; if (!d || S.phase !== 'live') return null;
    var c = hitC(d), p;
    if (typeof to === 'string') { var td = S.dom[to]; if (!td) return null; p = hitC(td); }
    else p = typeof to === 'object' ? px(to.x, to.y) : px(to, y);
    S.ptr = { id: 1, x0: c.x, y0: c.y, x: p.x, y: p.y, t0: now(), own: d.e, any: d.e, mode: 'down', holdT: 0 };
    beginDrag();
    var P = S.ptr; S.ptr = null;
    if (!P || P.mode !== 'drag') return null;
    var out = { hv: P.drag.hv, reach: P.drag.reach, label: S.plate.textContent, ids: P.drag.ids.slice() };
    endDrag(P);
    return out;
  }
  /** tests: a box drawn on the ground from engine point (x0, y0) to (x1, y1) → makeGroup's {ids, group} */
  function testBox(x0, y0, x1, y1) {
    if (!S || S.phase !== 'live') return null;
    var a = px(x0, y0), b = px(x1, y1);
    S.ptr = { id: 1, x0: a.x, y0: a.y, x: b.x, y: b.y, t0: now(), own: null, any: null, mode: 'down', holdT: 0 };
    beginBox();
    var P = S.ptr; S.ptr = null;
    return endBox(P);
  }

  /* ================================================================ AI BATTLE (the command-freeze mode)
     A thin surface on top of this very screen, all behind S.aib. You never move a figure: both armies auto-fight (the engine
     micro + aibThinkMe for your side), you own three lane doctrines and a scarce purse of Commands, and you tap STOP to FREEZE
     time (advance() returns while S.aib.frozen), read the odds, and give an order. State: S.aib = { frozen, tokens, tokF (regen
     accumulator, battle ms), think (ME-think accumulator, battle ms), lane (the open radial's lane) }. */
  var AIB_VERBS = ['attack', 'hold', 'retreat']; // owner: just THREE player orders — Атака / Окопаться (dig in HERE) / Отступление (storm + bombard stay engine-only, for the foe brain)
  function aibVerbLabel(v) { return T('aib.verb.' + v); }
  function aibLaneLabel(l) { return T('aib.lane.' + l); }
  function aibMount() {
    var A = AIBX(); if (!A || !S) return;
    S.aib = { frozen: false, tokens: A.tokenStart(), tokF: 0, think: 0, lane: null, freezeAt: 0, cmd: { L: null, C: null, R: null } };
    S.clk.match = AIBD().clockMs || 180000;                          // the 3:00 duel clock (counted only once the clash begins)
    document.documentElement.classList.add('aib-on'); S.root.classList.add('aib'); S.root.classList.toggle('cmd4', !!(S.rs.cfg.bal && S.rs.cfg.bal.ver === 4));
    S.root.classList.toggle('tc4', typeCards4());                     // V92: type cards instead of the lane rail
    aibBuild();
    S.aib.render = aibRender;
    // owner «я расставляю войско до боя»: during the manual deploy phase the lane rail / STOP / radial are inert (hidden by the
    // aib-deploy class) and the opening lane orders + castle-toughen + the duel clock all wait for «В бой!» (aibBegin, from startLive)
    if (S.phase === 'deploy') {
      S.aib.pendingBegin = true;
      S.root.classList.add('aib-deploy');
      aibRender(); renderChip();
      try { showCoach(T(typeCards4() ? 'aib.deployTc4' : 'aib.deploy'), 'aib', '', 5600); } catch (e) { /* coach */ }
    } else {
      aibBegin();
    }
  }
  /** owner deploy phase: the clash actually begins — the opening lane doctrines land, the castles toughen, the clock starts, and
   *  the command rail / STOP wake up. Called from aibMount for a no-deploy match, else from startLive once «В бой!» is pressed. */
  function aibBegin() {
    var A = AIBX(); if (!A || !S || !S.aib) return;
    S.aib.pendingBegin = false;
    if (S.root) S.root.classList.remove('aib-deploy');
    S.clk.match = AIBD().clockMs || 180000;
    A.openingFlanks(S.rs).forEach(function (f) { if (!TR().check(S.rs, f)) { TR().apply(S.rs, f); S.aib.cmd[f.lane] = f.cmd; } });
    try { if (A.toughen) A.toughen(S.rs, (S.rs.cfg.bal && S.rs.cfg.bal.toughen) || AIBD().toughen); } catch (e) { /* castles keep base HP */ }
    aibRender(); renderChip();
    try { showCoach(T(typeCards4() ? 'aib.coachTc4' : S.rs.cfg.bal && S.rs.cfg.bal.command ? 'aib.coachCmd' : 'aib.coach'), 'aib', '', 6500); } catch (e) { /* coach */ }
  }
  function aibBuild() {
    // the frozen veil over the field (the odds live on the lane buttons, which bloom while frozen); sits inside the field so it
    // never touches the original top chrome (the two generals / scores / clock) nor the deploy tray below
    S.aib.frost = h('div.aib-frost', { 'data-testid': 'aib-frost' }, h('div.aib-frost-tag.stroke', T('aib.frozen')));
    S.box.appendChild(S.aib.frost);
    // the flank highlight band: a soft vertical strip over the tapped lane's third of the field (minimalist; the figures on that
    // flank also light up — see aibLaneTap). Hidden until a lane is tapped.
    S.aib.band = h('div.aib-band', { 'aria-hidden': 'true', hidden: true });
    S.box.appendChild(S.aib.band);
    // the command rail along the bottom edge of the field: THREE equal lane buttons, each the width of its flank (L / C / R).
    S.aib.laneB = {};
    var laneBtn = function (l) {
      var win = h('i.aib-lane-win'), od = h('b.aib-lane-od', h('i')), doc = h('span.aib-lane-doc');
      var b = h('button.aib-lane', { type: 'button', 'data-lane': l, 'data-testid': 'aib-lane-' + l,
        onClick: function () { aibLaneTap(l); } }, h('span.aib-lane-top', h('span.aib-lane-nm', aibLaneLabel(l)), doc),
        h('span.aib-lane-wrap', h('span.aib-lane-cap', T('aib.edge')), win), od);   // owner: label what the % means — your «перевес» (power share) on that lane
      S.aib.laneB[l] = { el: b, win: win, od: od, doc: doc };
      return b;
    };
    S.aib.rail = h('div.aib-rail', { 'data-testid': 'aib-rail' }, laneBtn('L'), laneBtn('C'), laneBtn('R'));
    S.box.appendChild(S.aib.rail);
    // the STOP / resume button: a small round control at the FAR BOTTOM-RIGHT (~half a deploy-card), floating just above the rail
    S.aib.toks = h('div.aib-toks', { 'data-testid': 'aib-toks' });
    S.aib.stop = h('button.aib-stop', { type: 'button', 'data-testid': 'aib-stop', onClick: function () { aibFreeze(!S.aib.frozen); } }, h('b.aib-stop-l'));
    S.box.appendChild(S.aib.toks); S.box.appendChild(S.aib.stop);
    // V14 COMMANDER: while «Стоп» holds the battle, a strip offers the formations for the selected figures and the palisade
    if (S.rs.cfg.bal && S.rs.cfg.bal.formation) {
      S.aib.fmenu = h('div.aib-fmenu', { 'data-testid': 'aib-fmenu' });
      [['line', 'aib.form.b.line'], ['square', 'aib.form.b.square'], ['wedge', 'aib.form.b.wedge']].forEach(function (f) {
        S.aib.fmenu.appendChild(h('button.aib-fm.aib-fm-' + f[0], { type: 'button', 'data-testid': 'aib-form-' + f[0], onClick: function () { aibForm(f[0]); } }, h('i.aib-fm-ic', { html: formIcon9(f[0]) }), h('span', T(f[1]))));
      });
      if (S.rs.cfg.bal.palisade) S.aib.fmenu.appendChild(h('button.aib-fm.aib-fm-pal', { type: 'button', 'data-testid': 'aib-form-pal', onClick: function () { aibPalArm(); } }, h('i.aib-fm-ic', { html: formIcon9('pal') }), h('span', T('aib.form.b.pal'))));
      S.box.appendChild(S.aib.fmenu);
    }
    // the verb radial (hidden; blooms compactly above the tapped lane button — JS sets its left; never spans the board)
    S.aib.radial = h('div.aib-radial', { 'data-testid': 'aib-radial', hidden: true });
    // V89 judge: in command mode the rail also carries «Штурм» (towers and the Ставка) — open once the lane fort is taken
    (S.rs.cfg.bal && S.rs.cfg.bal.command ? ['attack', 'storm', 'hold', 'retreat'] : AIB_VERBS).forEach(function (v) {
      S.aib.radial.appendChild(h('button.aib-rv', { type: 'button', 'data-verb': v, 'data-testid': 'aib-rv-' + v,
        onClick: function () { aibVerb(S.aib.lane, v); } }, h('span.aib-rv-l', aibVerbLabel(v)), h('i.aib-rv-c', aibCostTxt(v))));
    });
    S.box.appendChild(S.aib.radial);
    aibSpellBuild();
  }
  /* ---- COMMANDER spell tray (owner V11): the bottom widgets are spells + special forces, not a «who is deployed» list.
     Each card arms on tap, then a tap on the field casts it at that point through the engine ({kind:'spell',side,id,x,y}).
     Cost + a cooldown sweep ride on the card; the engine gates elixir / cooldown / bounds and replays deterministically. */
  function aibSpellList() { try { return (BC.data.TREASURE_V8 || {}).SPELLS || []; } catch (e) { return []; } }
  function aibSpellDef(id) { var L = aibSpellList(); for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }
  function aibSpellBuild() {
    if (!S || !S.aib || !(S.rs.cfg && S.rs.cfg.spells) || !aibSpellList().length) return;   // owner V12: spells removed from COMMANDER — the tray never builds (cfg.spells is false); aibSpellRender/Cast short-circuit on no S.aib.spB
    S.aib.spB = {};
    var row = h('div.aib-tray', { 'data-testid': 'aib-tray' });
    aibSpellList().forEach(function (sp) {
      var ic = h('i.aib-sp-ic', { 'aria-hidden': 'true' });
      try { ic.innerHTML = ART().spellIcon(sp.id, 30); } catch (e) { ic.textContent = ''; }
      var cd = h('i.aib-sp-cd', { 'aria-hidden': 'true' });
      var b = h('button.aib-sp', { type: 'button', 'data-spell': sp.id, 'data-testid': 'aib-sp-' + sp.id, 'aria-pressed': 'false',
        'aria-label': T('spell.' + sp.id) },
        cd, h('span.aib-sp-pic', ic), h('b.aib-sp-c', String(sp.cost)), h('span.aib-sp-n', T('spell.' + sp.id)));
      b.addEventListener('click', function (e) { e.preventDefault(); aibSpellTap(sp.id); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      S.aib.spB[sp.id] = { el: b, cd: cd };
      row.appendChild(b);
    });
    S.aib.tray = row;
    S.box.appendChild(row);
  }
  /** a tap on a spell card: arm it (a second tap disarms) once it is castable; a field tap then casts it */
  function aibSpellTap(id) {
    if (!S || !S.aib || S.rs.over || S.phase !== 'live') return;
    var d = aibSpellDef(id); if (!d) return;
    if ((S.rs.elixir[ME] || 0) < d.cost - 1e-9) { toast(T('aib.spell.noElix')); sound('miss'); haptic(5); aibSpellPulse(id); return; }
    if ((S.rs.spellCd[ME] && S.rs.spellCd[ME][id] || 0) > S.rs.t + 1e-9) { toast(T('aib.spell.cd')); sound('miss'); haptic(5); aibSpellPulse(id); return; }
    if (S.aib.arm === id) { aibSpellDisarm(); return; }
    S.aib.arm = id;
    if (S.aib.spB) Object.keys(S.aib.spB).forEach(function (k) { S.aib.spB[k].el.classList.toggle('aib-arm', k === id); S.aib.spB[k].el.setAttribute('aria-pressed', String(k === id)); });
    if (S.root) S.root.classList.add('aib-aiming');
    sound('tap'); haptic(6);
    try { showCoach(T('aib.spell.aim', { s: T('spell.' + id) }), 'aib', '', 2400); } catch (e) { /* coach */ }
  }
  function aibSpellPulse(id) { var b = S.aib.spB && S.aib.spB[id]; if (b && b.el) pulse(b.el); }
  function aibSpellDisarm() {
    if (!S || !S.aib) return;
    S.aib.arm = null;
    if (S.aib.spB) Object.keys(S.aib.spB).forEach(function (k) { S.aib.spB[k].el.classList.remove('aib-arm'); S.aib.spB[k].el.setAttribute('aria-pressed', 'false'); });
    if (S.root) S.root.classList.remove('aib-aiming');
  }
  /** cast the armed spell at a field point {x,y} (engine coords) — the engine validates + applies, we play its events */
  function aibSpellCast(fp) {
    if (!S || !S.aib || !S.aib.arm || S.rs.over) return false;
    var id = S.aib.arm, inp = { kind: 'spell', side: ME, id: id, x: fp.x, y: fp.y };
    var why = TR().check(S.rs, inp);
    if (why) { toast(T('aib.spell.' + (why === 'elixir' ? 'noElix' : why === 'cooldown' ? 'cd' : 'no'))); sound('miss'); haptic(5); aibSpellDisarm(); return false; }
    var r = TR().apply(S.rs, inp);
    aibSpellDisarm();
    sound('dust'); haptic(12);
    S.ds = TR().clone(S.rs);
    try { if (r && r.events) rtEvents(r.events); } catch (e) { /* fx */ }
    aibSpellRender();
    return true;
  }
  /** the cast FX: a tinted ring at the point for an AoE, a strike flash for a single target, a soft sweep for a reveal */
  function aibSpellFx(e) {
    if (!S || !S.over || !e || !e.at) return;
    var p = px(e.at.x, e.at.y), rF = e.r || 60;
    var rpx = Math.abs(px(e.at.x + rF, e.at.y).x - p.x) || (rF * (S.s || 6) / 10);
    var size = clamp(Math.round(rpx * 2), 36, 240);
    if (e.t === 'spy') size = clamp(size, 40, 120);
    var w = h('div.aib-cast.sp-' + (e.id || (e.t === 'spy' ? 'spy' : 'x')) + (e.single ? '.one' : '') + (e.t === 'spy' ? '.reveal' : ''), { 'aria-hidden': 'true', 'data-testid': 'aib-cast' });
    w.style.left = Math.round(p.x - size / 2) + 'px'; w.style.top = Math.round(p.y - size / 2) + 'px';
    w.style.width = size + 'px'; w.style.height = size + 'px';
    try { w.innerHTML = String(ART().blastRing(size)).replace('tr8-blast"', 'tr8-blast is-run"'); } catch (x) { w.innerHTML = ''; }
    S.over.appendChild(w);
    if (!reduced()) { try { if (BC.field && BC.field.shake && e.t !== 'spy') BC.field.shake(e.struct ? 3 : 2, 150); } catch (x) { /* field */ } }
    setTimeout(function () { if (w.parentNode) w.parentNode.removeChild(w); }, 820);
  }
  /** per-frame: each card shows ready / too-dear / on-cooldown, with a sweep over the remaining cooldown */
  function aibSpellRender() {
    if (!S || !S.aib || !S.aib.spB) return;
    var el = S.rs.elixir[ME] || 0, t = S.rs.t, cds = (S.rs.spellCd && S.rs.spellCd[ME]) || {};
    aibSpellList().forEach(function (sp) {
      var b = S.aib.spB[sp.id]; if (!b) return;
      var left = (cds[sp.id] || 0) - t, cooling = left > 1e-9;
      var frac = cooling ? clamp(left / (sp.cdMs || 1), 0, 1) : 0;
      var poor = el < sp.cost - 1e-9;
      b.el.classList.toggle('aib-cool', cooling);
      b.el.classList.toggle('aib-poor', !cooling && poor);
      b.el.classList.toggle('aib-ready', !cooling && !poor);
      b.cd.style.height = Math.round(frac * 100) + '%';
    });
  }
  /** light up (or clear) the figures standing on a flank — a minimalist ring under each; lane null clears all */
  function aibLightFlank(lane) {
    if (!S || !S.aib) return;
    var lit = S.aib.lit || (S.aib.lit = {});
    Object.keys(lit).forEach(function (id) { var d = S.dom[id]; if (d && d.el) d.el.classList.remove('aib-flanklit'); });
    S.aib.lit = {};
    if (!lane) return;
    try {
      AIBX(); flankUnitIds(S.rs, ME, lane).forEach(function (id) { var d = S.dom[id]; if (d && d.el) { d.el.classList.add('aib-flanklit'); S.aib.lit[id] = 1; } });
    } catch (e) { /* highlight best-effort */ }
  }
  function aibCostTxt(v) { var c = AIBX().costOf(v); return c > 0 ? String(c) : T('aib.free'); }
  function aibLaneTap(l) {
    if (!S || !S.aib || S.rs.over) return;
    if (S.aib.lane === l && !S.aib.radial.hidden) { aibCloseRadial(); return; }
    S.aib.lane = l;
    S.aib.radial.hidden = false;
    S.aib.rail.classList.add('aib-open');
    Object.keys(S.aib.laneB).forEach(function (k) { S.aib.laneB[k].el.classList.toggle('aib-sel', k === l); });
    S.aib.radial.setAttribute('data-lane', l);
    try {
      var bb = S.aib.laneB[l].el.getBoundingClientRect(), xb = S.box.getBoundingClientRect(), bw = xb.width || 1;
      // the flank band spans the tapped lane button's width, up the field above the rail — a soft minimalist strip
      S.aib.band.hidden = false;
      S.aib.band.style.left = Math.round(bb.left - xb.left) + 'px';
      S.aib.band.style.width = Math.round(bb.width) + 'px';
      // anchor the radial over the tapped lane (centre on its x, clamped inside the field) so it never spans the board
      var half = ((S.aib.radial.offsetWidth || bw * 0.8) / 2) + 6, cx = (bb.left + bb.width / 2) - xb.left;
      S.aib.radial.style.left = Math.max(half, Math.min(bw - half, cx)) + 'px';
    } catch (e) { S.aib.radial.style.left = '50%'; }
    aibLightFlank(l);                                                 // light up the figures standing on that flank
    aibStormMark(l);
    sound('tap'); haptic(6);
  }
  function aibCloseRadial() {
    if (!S || !S.aib) return;
    S.aib.radial.hidden = true; S.aib.lane = null; S.aib.rail.classList.remove('aib-open');
    if (S.aib.band) S.aib.band.hidden = true;
    Object.keys(S.aib.laneB).forEach(function (k) { S.aib.laneB[k].el.classList.remove('aib-sel'); });
    aibLightFlank(null);
  }
  function aibVerb(l, v) {
    // V89 judge «Штурм на рельсе» (command mode): the storm order is open once the lane's fort is ours or razed
    if (l && v === 'storm' && !aibStormOk(l)) { toast(T('aib.stormNeedFort')); sound('miss'); haptic(5); return; }
    if (l) aibCommand(l, v); aibCloseRadial();
  }
  /** command mode: the lane's own fort (L → w, C → the castle, R → e) is ours or rubble — «Штурм» may go on to the towers */
  function aibStormOk(l) {
    var id = { L: 'w', C: 'big', R: 'e' }[l], isl = S && S.rs && (S.rs.islands || []).filter(function (i) { return i.id === id; })[0];
    return !isl || isl.rubble || isl.owner === ME;
  }
  /** grey out «Штурм» on the open radial while the lane's fort is not ours */
  function aibStormMark(l) {
    var b = S && S.aib && S.aib.radial && S.aib.radial.querySelector('[data-verb="storm"]');
    if (b) b.classList.toggle('aib-rv-off', !!l && !aibStormOk(l));
  }
  /** issue a lane order: spend its Commands (if any), apply the flank input */
  function aibCommand(l, verb) {
    if (!S || !S.aib || S.rs.over) return false;
    var cost = AIBX().costOf(verb);
    if (cost > S.aib.tokens) { toast(T('aib.noCmd')); sound('miss'); haptic(5); return false; }
    var inp = { kind: 'flank', side: ME, lane: l, cmd: verb };
    // owner «Окопаться»: HOLD digs in at the flank's CURRENT front (not the mid-field default line) so the order is unmistakable —
    // the figures stop where they stand and form up, instead of marching to y360. The engine clamps the line to its holdable band.
    if (verb === 'hold') { try { var fp = TR().flankPower(S.rs, ME, l); if (fp && isFinite(fp.front)) inp.line = fp.front; } catch (e) { /* default line */ } }
    if (TR().check(S.rs, inp)) { sound('miss'); haptic(5); return false; }   // the engine refused
    TR().apply(S.rs, inp);
    S.aib.tokens -= cost; S.aib.cmd[l] = verb;
    sound('dust'); haptic(10);
    // owner: NO purple popup — the player's General voices the order from his own bubble (only generals speak)
    try { genSay(ME, T('aib.lane.' + l) + ' — ' + aibVerbLabel(verb), 1700, 2); } catch (e) { /* say */ }
    S.ds = TR().clone(S.rs); renderPlan(); renderFlankField(); aibRender();
    return true;
  }
  /** the little drawings on the formation buttons (24 × 24): dots in a line / a square / a wedge, stakes for the palisade */
  function formIcon9(k) {
    var d = function (x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="2.4" fill="currentColor"/>'; }, s = '';
    if (k === 'line') [4, 9, 14, 19].forEach(function (x) { s += d(x + 0.5, 12); });
    else if (k === 'square') [[5, 5], [12, 5], [19, 5], [5, 12], [19, 12], [5, 19], [12, 19], [19, 19]].forEach(function (q) { s += d(q[0], q[1]); });
    else if (k === 'wedge') [[12, 5], [8, 11], [16, 11], [4, 17], [12, 17], [20, 17]].forEach(function (q) { s += d(q[0], q[1]); });
    else s = '<path d="M3 20h18" stroke="currentColor" stroke-width="2"/>' + [5, 9.5, 14, 18.5].map(function (x) { return '<path d="M' + (x - 1.6) + ' 20V9l1.6-4 1.6 4v11z" fill="currentColor"/>'; }).join('');
    return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' + s + '</svg>';
  }
  function aibFreeze(on) {
    if (!S || !S.aib || S.rs.over) return;
    on = !!on;
    if (on === S.aib.frozen) return;
    S.aib.frozen = on;
    S.root.classList.toggle('aib-frozen', on);
    if (on) { S.aib.freezeAt = now(); sound('banner'); haptic(14);
      var hold = (AIBD().freeze || {}).maxHoldMs || 9000;
      // owner «пауза сохраняется, пока я сам её не сниму»: command mode holds the freeze until the player lifts it
      if (!(S.rs.cfg.bal && S.rs.cfg.bal.command)) S.aib.freezeT = setTimeout(function () { if (S && S.aib && S.aib.frozen) aibFreeze(false); }, hold);
    } else { if (S.aib.freezeT) clearTimeout(S.aib.freezeT); S.aib.freezeT = 0; S.tickLast = clockNow(); sound('tap'); haptic(8); }
    aibRender();
  }
  /** the player's army thinks (buys / aim, never flanks) on the engine's think cadence, in battle time; returns its events */
  function aibThinkMe(dt) {
    var A = AIBX(); if (!A || !S.live) return [];
    var L = S.live, every = ENG.thinkMs(), out = [];
    S.aib.think += dt;
    if (S.aib.think >= every) {
      S.aib.think = 0;
      A.planMe(S.rs).forEach(function (inp) { var x = Object.assign({ side: ME }, inp); if (x.kind !== 'fire' && !TR().check(S.rs, x)) { try { out = out.concat(TR().apply(S.rs, x) || []); } catch (e) { /* skip */ } } });
    }
    return out;
  }
  /** the Commands purse refills over battle time, faster while you trail in base-HP (the comeback band) */
  function aibRegen(dt) {
    var A = AIBX(); if (!S.aib || S.aib.tokens >= A.tokenCap()) { if (S.aib) S.aib.tokF = 0; return; }
    S.aib.tokF += dt;
    var need = A.regenMs(S.rs);
    if (S.aib.tokF >= need) { S.aib.tokF -= need; S.aib.tokens = Math.min(A.tokenCap(), S.aib.tokens + 1); if (S.aib.render) aibRender(); }
  }
  function aibOdds(l) {
    var fp = flankPower(S.rs, ME, l), own = fp.own || 0, foe = fp.foe || 0, tot = own + foe;
    return tot > 0 ? own / tot : (own > 0 ? 1 : 0.5);
  }
  /** AI BATTLE «глубина захвата»: a one-off resource bonus the taker gets when it captures a village / rice field / fort / castle */
  function aibReward(res, n) {
    if (!S || !S.rs || !(n > 0)) return;
    var K8 = (BC.data && BC.data.TREASURE_V8) || {};
    if (res === 'elixir') { var ec = (K8.ELIXIR || {}).cap || 10; S.rs.elixir[ME] = Math.min(ec, (S.rs.elixir[ME] || 0) + n); }
    else if (S.rs.res && S.rs.res[ME]) { var gc = ((K8.V9 || {}).res || {}).cap || 40; S.rs.res[ME][res] = Math.min(gc, (S.rs.res[ME][res] || 0) + n); }
  }
  /** on a PLAYER capture (village / rice / fort / castle), drop the bonus + a minimalist achievement toast — the «ачивки» depth */
  function aibCaptureFx(e) {
    if (!S || !S.aib || !e || e.side !== ME) return;
    var key = e.t === 'areaCapture' ? e.kind : (e.t === 'capture' ? (e.island === 'big' ? 'castle' : 'fort') : null);
    if (key !== 'village' && key !== 'rice' && key !== 'fort' && key !== 'castle') return;
    var rw = (AIBD().reward || {})[key] || { res: 'gold', n: 0 };
    if (rw.n > 0) aibReward(rw.res, rw.n);
    try { genSay(ME, T('aib.cap.' + key) + (rw.n > 0 ? ' +' + rw.n + ' ' + T('aib.res.' + rw.res) : ''), 2200, 3); } catch (x) { /* say */ }
    sound('banner'); haptic(12);
    try { if (S.v9) { renderRes9(); renderElixir(); } aibRender(); } catch (x) { /* refresh */ }
  }
  function aibRender() {
    if (!S || !S.aib) return;
    var A = AIBX();
    // the lane buttons: current doctrine + live win%
    ['L', 'C', 'R'].forEach(function (l) {
      var B = S.aib.laneB[l]; if (!B) return;
      var od = aibOdds(l), pct = Math.round(Math.max(5, Math.min(95, od * 100)));
      B.win.textContent = pct + '%'; B.win.classList.toggle('aib-win-up', od >= 0.5); B.win.classList.toggle('aib-win-dn', od < 0.5);
      if (B.od.firstChild) B.od.firstChild.style.width = pct + '%';
      B.doc.textContent = S.aib.cmd[l] ? aibVerbLabel(S.aib.cmd[l]) : '';
      B.el.setAttribute('data-doc', S.aib.cmd[l] || '');
    });
    // the Commands dots
    var cap = A.tokenCap(); if (S.aib.toks.children.length !== cap) { S.aib.toks.innerHTML = ''; for (var i = 0; i < cap; i++) S.aib.toks.appendChild(h('i.aib-tok')); }
    for (var j = 0; j < cap; j++) S.aib.toks.children[j].classList.toggle('aib-on', j < S.aib.tokens);
    S.aib.stop.classList.toggle('aib-frz', S.aib.frozen);
    if (S.aib.fmenu) { S.aib.fmenu.classList.toggle('aib-on', !!S.aib.frozen || !!S.palArm); var pb = S.aib.fmenu.querySelector('.aib-fm-pal'); if (pb) pb.classList.toggle('aib-arm', !!S.palArm); }
    var sl = S.aib.stop.querySelector('.aib-stop-l'); if (sl) sl.textContent = T(S.aib.frozen ? 'aib.resume' : 'aib.freeze');
    S.root.classList.toggle('aib-behind', A.behind(S.rs));
    aibSpellRender();
  }

  return { treasureui: { screen: screen, howto: howto, buySheet: function (t) { return buySheet(t); }, aib: {
    mount: function () { return aibMount(); }, freeze: function (on) { return aibFreeze(on); }, command: function (l, v) { return aibCommand(l, v); },
    laneTap: function (l) { return aibLaneTap(l); }, verb: function (l, v) { return aibVerb(l, v); }, odds: function (l) { return S ? aibOdds(l) : null; },
    think: function (dt) { return aibThinkMe(dt); }, regen: function (dt) { return aibRegen(dt); }, state: function () { return S ? S.aib : null; }, render: function () { return aibRender(); },
    spellTap: function (id) { return aibSpellTap(id); }, spellCastAt: function (x, y) { return aibSpellCast({ x: x, y: y }); }, spellDisarm: function () { return aibSpellDisarm(); }, spells: function () { return aibSpellList(); } },
    _: { fit: fit, toStage: toStage, fromStage: fromStage, aimMap: aimMap,
    snapTarget: snapTarget, homeOut: homeOut, freeSpots: freeSpots, vbox: vbox, HOME: HOME, scales: scales, liveP: liveP, nearestWing: nearestWing, wingIds: wingIds, typeCounts: typeCounts, inContact: inContact, tokenOpts: tokenOpts, hpMax: hpMax,
    fightView: fightView, quipFor: quipFor, shopRows: shopRows, resultState: resultState, densify: densify, clsOfSlot: clsOfSlot, slotType: slotType, dispId: dispId, icon: icon,
    TYPES: TYPES, SHOP: SHOP, SHOP9: SHOP9, shopTypes: shopTypes, lanesOf9: lanesOf9, WINGS: WINGS, UIK: UIK, dropsSvg: dropsSvg,
    // ADDENDUM 21: lanes, commands, squads, the on-field dice
    laneOf: laneOf, lanes: lanes, wingOf: wingOf, cellOf: cellOf, reachCells: function (rs, id) { return reachCells(rs, id); }, hoverOf: function (rs, lead, e, pt, set) { return hoverOf(rs, lead, e, pt, set); },
    dropInputs: function (rs, ids, lead, hv) { return dropInputs(rs, ids, lead, hv); }, holdOf: holdOf, grpColor: grpColor, dice: function (e) { return S ? fieldDice(e, fightView(e)) : null; }, flickFace: flickFace,
    drag: function (id, x, y) { return testDrag(id, x, y); }, box: function (x0, y0, x1, y1) { return testBox(x0, y0, x1, y1); }, tapUnit: function (id) { var d = S && S.dom[id]; if (d) tap({ x: d.cx, y: d.cy, own: d.e, any: d.e }); },
    tapGround: function (x, y) { if (!S) return; var p = px(x, y); tap({ x: p.x, y: p.y, own: null, any: null }); }, stopOrders: function (ids) { return stopOrders(ids); }, howtoNode: howtoNode, HOWTO: HOWTO,
    // ADDENDUM 22: the live battle — the engine adapter, the cards
    px: function (x, y) { return px(x, y); }, ENG: ENG, RT0: RT0, tapTile: function (t) { tapTile(t); }, buyAt: function (t, x, y) { return S ? buyAt(t, ENG.zoneCell({ x: x, y: y })) : null; },
    glide: function (ts) { glide(ts); }, glideCap: function (d) { return glideCap(d); },
    S: function () { return S; }, renderAll: function (f) { if (S) { renderAll(f); renderCmd(); } }, act: function (inp) { return act(inp); }, skip: function () { skip(); },
    openCard: function (id) { var d = S && S.dom[id]; return d ? openCard(d.e) : null; },
    // ADDENDUM 18 / 19: the deployment handlers, the clocks, the points
    fmtClock: fmtClock, onCell: onCell, handTypes: handTypes,
    setClock: function (fn) { clockFn = typeof fn === 'function' ? fn : null; }, tick: function () { tick(); }, advance: function (ms) { advance(ms); },
    paused: function () { return paused(); }, ptsOf: function (sd) { return S ? ptsOf(sd) : null; },
    hand: function () { return S ? handOf() : null; }, handTap: function (t) { handTap(t); }, cellTap: function (x, y) { if (!S) return; var p = px(x, y); depTap({ x: p.x, y: p.y, own: null, any: null }); },
    unitTap: function (id) { var d = S && S.dom[id]; if (d) depTap({ x: d.cx, y: d.cy, own: d.e, any: d.e }); },
    place: function (id, x, y) { return S ? depPlaceAt(id, TR().snapCell(ME, x, y, S.rs)) : null; }, unplace: function (id) { return depUnplace(id); },
    auto: function () { depAuto(); }, go: function () { return finishDeploy(false); }, clockOut: function () { clockOut(); },
    play: function (evs) { if (!S) return Promise.resolve(); var tok = S.tok = {}; return playEvents(evs, tok, {}); },
    // ADDENDUM 16: the power meter; pointer events at stage px (the real handlers); real-time clutter
    meterAt: meterAt, reloadFrac: function (id) { return S ? reloadFrac(TR().unit(S.rs, id)) : null; }, rtEvents: function (evs) { if (S) rtEvents(evs); },
    say: function (q, sd) { return say(q, sd); }, genSay: function (sd, t, ms, pri, key) { return genSay(sd, t, ms, pri, key); },
    // JUDGE §2.6 «Фланги»: the pure helpers and the strip's handlers (the real gesture code)
    FLANK_CMDS: FLANK_CMDS, FL0: FL0, flankEngine: flankEngine, flankMode: flankMode, flankPower: flankPower, flankStateOf: flankStateOf, swipeCmd: swipeCmd,
    menuGeom: menuGeom, MENU_CMDS: MENU_CMDS, menuLabel: menuLabel, micState: micState, captureOf: captureOf, x2Of: x2Of, flankUnitIds: flankUnitIds,
    // design21 V2 «Пика и картечь»: the squad card, per-type caps, the canister splash
    capWhy: capWhy, splashIds: splashIds, splashAt: function (ids) { return splashAt(ids); }, squadGhost: function (t, sz, n) { return squadGhost(t, sz, n); },
    // V9 «Экономика и командование» (ADDENDUM 29): the real handlers at engine points
    v9: {
      on: function () { return !!(S && S.v9); }, V9U: V9U, cost: cost9, held: held9, seen: function (u) { return S ? seen9(u) : true; }, forestAt: function (x, y) { return S ? forestAt(x, y) : null; },
      tap: function (x, y) { if (!S) return; var p = px(x, y), own = hitAt(p, 'own'), any = hitAt(p, 'any'); tap({ x: p.x, y: p.y, own: own, any: any || own }); },
      tapUnit: function (id) { var d = S && S.dom[id]; if (d) tap({ x: d.cx, y: d.cy, own: d.e.side === ME ? d.e : null, any: d.e }); },
      dblUnit: function (id) { var d = S && S.dom[id]; if (!d) return; var P = { x: d.cx, y: d.cy, own: d.e.side === ME ? d.e : null, any: d.e }; tap(P); tap(P); },
      dbl: function (x, y) { if (!S) return; var p = px(x, y), own = hitAt(p, 'own'), any = hitAt(p, 'any'), P = { x: p.x, y: p.y, own: own, any: any || own }; tap(P); tap(P); },
      menu: function () { return S ? S.act9 : null; }, do: function (k) { return do9(k); }, cardTap: function (t) { return cardTap9(t); },
      deployWave: function (t, x, y) { return S ? deployWave9(t, x == null ? null : { x: x, y: y }) : null; }, waveN: function (t) { return waveN9(t); },   // owner V10 set5 test hooks
      dropGroup: function (t, x, y) { return S ? dropGroup9(t, dropPt9(null, { x: x, y: y }, t)) : null; }, dropPt: function (t, x, y) { return S ? dropPt9(null, { x: x, y: y }, t) : null; },
      merge: function (ids) { return merge9(ids); }, select: function (id) { var d = S && S.dom[id]; return d ? select9(d.e) : null; }, deselect: function () { deselect9(); },
      render: function () { if (!S) return; renderAreas9(true); renderElixir(); renderRes9(); renderSpawn9(); renderSpawnMarks9(true); renderFlags9(true); },
      events: function (evs) { if (S) rtEvents(evs); }, quip: function () { return S ? S.lastQuip9 : null; }, whoosh: function () { return S ? S.whoosh9Log.slice() : []; },
      clump: function () { return clumpWatch9(); }, blast: function (e) { return blast9(e); }, lanes: function (t) { return lanesOf9(t); }   // ADDENDUM 30: test hooks
    },
    flank: {
      tap: function (lane) { return S ? toggleFan(lane) : null; }, swipe: function (lane, dy) { return S ? flGesture(lane, dy, true) : null; },
      long: function (lane) { return S ? flankSelect(lane) : null; }, pick: function (cmd) { return pickFan(cmd); }, all: function () { fanAll(); },
      hold: function (lane, mouse) { return S ? flHold(lane, mouse !== false) : null; }, release: function (lane, cancel) { flTalkEnd(lane, cancel); },
      mic: function (lane) { return S ? micTap(lane) : null; },
      assist: function () { toggleAssist(); }, close: function () { closeFan(); }, fan: function () { return S ? S.fan : null; },
      cmd: function (lane, cmd) { return flankCmd(lane, cmd, 'test'); }, state: function (lane) { return S ? flankStateOf(S.rs, ME, lane, S.flEmu) : null; },
      render: function () { if (S) { renderFlanks(); renderFlankField(); } }, x2: function (on) { if (S) { S.x2Force = !!on; renderFlanks(); renderElixir(); } },
      events: function (evs) { if (S) rtEvents(evs); }
    },
    ptr: (function () {
      function ev(x, y) { var r = S.stage.getBoundingClientRect(); return { pointerId: 1, clientX: r.left + x, clientY: r.top + y, target: S.stage, preventDefault: function () {} }; }
      return { down: function (x, y) { onDown(ev(x, y)); }, move: function (x, y) { onMove(ev(x, y)); }, up: function (x, y) { onUp(ev(x, y)); } };
    })() } } };
});
