/* art-treasure.js — V8 «Сокровища» / Treasure art (BC.art8): original inline SVG, no raster except the hero portraits.
 *
 * Minimal top-down look: soft grass covering the vertical field, faint (optional) grid, tinted base bands, three islands on
 * land (a raised plateau inside a thin moat, two bridges = the gates), the big castle, two small forts, gold piles and chests,
 * the two Camps (small castles), carts with draught animals per culture (Japan ox-cart · China bull wagon · India elephant
 * with a howdah), cannons, horse silhouettes, round hero tokens cut from assets/cut art and tinted per side, NPC guard
 * chips, selection / «free» rings, path arrows, the cannon aim arrow + range rings + reticle, hit / miss / splash, flags.
 *
 * Two coordinate spaces:
 *   FIELD  — builders that take engine coordinates (integer tenths, x ∈ [0, 600], y ∈ [0, 1000], y = 0 is p1's back edge at
 *            the BOTTOM of the screen). They return a '<g>' fragment drawn in an SVG whose viewBox is "0 0 600 1000"
 *            (y is flipped inside: svgY = 1000 − y). field() and overlay() return the whole '<svg>'.
 *            The screen maps the viewBox uniformly (s = min(W/60, H/100)), so preserveAspectRatio="xMidYMid meet" is right.
 *   PIXEL  — tokens, chips, badges, cursors, flyers: standalone '<svg width=size height=size>' strings for DOM elements
 *            positioned by transform (the UI agent's job). Their art never depends on the field scale.
 *
 * Colours: every team / terrain colour is written twice — a fallback presentation attribute (works with no CSS) plus a class
 * that css/treasure-art.css can retheme (.tr8-dusk / [data-theme="dark"] / .tr8-theme-auto + prefers-color-scheme).
 * Cheap on phones: flat fills + a few linear/radial gradients, no SVG filters, no blur; animations only on transform/opacity
 * (CSS classes, all stopped under prefers-reduced-motion).
 *
 * Pure string builders: loads in Node (tests) — no DOM touched unless BC.art8.el() is called in a browser.
 * Module order: any; BC.roster (js/data-roster.js) is read lazily, only when artFor() is called.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.BC = root.BC || {}; root.BC.art8 = api.art8; }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var XMLNS = 'xmlns="http://www.w3.org/2000/svg"';
  var FW = 600, FH = 1000, BAND = 160;
  var INK = '#1D2A17';
  var PAL = {
    p1: { c: '#3A7BEA', hi: '#A9CBFF', lo: '#1D4A9E' },
    p2: { c: '#E0473F', hi: '#FFB0A6', lo: '#9E221C' },
    npc: { c: '#EDE3C8', hi: '#FFFBEF', lo: '#9C8F6E' }
  };
  var GOLD = { c: '#FFC93C', hi: '#FFE9A3', lo: '#B7791F', ink: '#6B4300' };
  var STONE = { c: '#E6DECD', hi: '#FBF7EE', lo: '#B4A88F', dk: '#8A7D63' };
  var WOOD = { c: '#A9713F', hi: '#D29A62', lo: '#6E4520' };
  var ROOF = { jp: '#2E2A33', cn: '#A3362B', in: '#C98A2E' };
  var ACC = { good: '#2FBF6A', mid: '#F2B52B', bad: '#E8513D' };
  /* default token size (px) per type — matches TREASURE_V8.UI.tokenPx in the contract */
  var SIZE = { foot: 44, horse: 52, cart: 52, cannon: 40, guard: 36, general: 56, camp: 64, gate: 36 };
  /* the standard islands (contract §2.1) — used when field() is called without o.islands */
  var ISLANDS = [
    { id: 'big', x: 300, y: 500, r: 80, gold: 14, max: 14, owner: 'npc' },
    { id: 'w', x: 90, y: 500, r: 55, gold: 8, max: 8, owner: 'npc' },
    { id: 'e', x: 510, y: 500, r: 55, gold: 8, max: 8, owner: 'npc' }
  ];
  /* hero art: [imgW, imgH, head centre x fraction, head centre y fraction, head height fraction]. Measured from
     assets/cut (alpha top band centroid) and hand-tuned in tools/art8-preview.html. Unknown art → DEF_CROP. */
  var DEF_CROP = [300, 370, 0.48, 0.19, 0.40];
  var CROP = {
    'china-bishop': [383, 384, 0.50, 0.17, 0.36], 'china-king': [354, 384, 0.49, 0.19, 0.40], 'china-knight': [276, 384, 0.55, 0.16, 0.34],
    'china-pawn': [191, 384, 0.52, 0.18, 0.34], 'china-queen': [314, 384, 0.47, 0.19, 0.40], 'china-rook': [297, 384, 0.47, 0.19, 0.40],
    'in-archer': [292, 368, 0.45, 0.19, 0.40], 'in-bhairav': [325, 329, 0.46, 0.21, 0.42], 'in-brute': [325, 329, 0.46, 0.21, 0.42],
    'in-elephant-rider': [330, 363, 0.50, 0.15, 0.30], 'in-elephant': [261, 358, 0.52, 0.12, 0.26], 'in-king': [307, 367, 0.50, 0.19, 0.40],
    'in-mace-warrior': [313, 368, 0.56, 0.19, 0.40], 'in-queen': [179, 364, 0.56, 0.17, 0.34], 'in-spear-maiden': [276, 370, 0.53, 0.18, 0.38],
    'in-warrior': [300, 345, 0.51, 0.19, 0.42], 'jp-archer': [303, 358, 0.45, 0.19, 0.40], 'jp-ashigaru': [336, 348, 0.43, 0.30, 0.40],
    'jp-cavalry-shingen': [303, 368, 0.48, 0.15, 0.32], 'jp-dark-samurai': [317, 345, 0.45, 0.20, 0.42], 'jp-fortress-general': [301, 366, 0.46, 0.20, 0.40],
    'jp-ieyasu-alt': [288, 365, 0.47, 0.19, 0.40], 'jp-kabuto-warlord': [280, 370, 0.49, 0.19, 0.40], 'jp-king': [271, 363, 0.46, 0.19, 0.40],
    'jp-musashi-hideyoshi': [334, 347, 0.44, 0.21, 0.42], 'jp-queen': [340, 320, 0.40, 0.22, 0.42], 'jp-rider': [245, 329, 0.46, 0.14, 0.28],
    'jp-ronin-kenshin': [276, 335, 0.42, 0.20, 0.42], 'jp-shogun-ieyasu': [280, 370, 0.49, 0.19, 0.40], 'jp-young-samurai': [351, 370, 0.45, 0.19, 0.40],
    'npc-monk': [233, 384, 0.47, 0.18, 0.36], 'npc-robber': [231, 384, 0.46, 0.18, 0.36], 'npc-speller': [208, 384, 0.54, 0.18, 0.36],
    'npc-thief': [266, 384, 0.56, 0.18, 0.36], 'npc-thug': [322, 384, 0.52, 0.19, 0.38]
  };
  var CULTURE = { tokugawa: 'jp', maurya: 'in', china: 'cn' };
  var FALLBACK_ART = { jp: 'assets/cut/jp-ashigaru.webp', in: 'assets/cut/in-warrior.webp', cn: 'assets/cut/china-pawn.webp' };
  var NPC_SKIN = { big: 'npc-thug', w: 'npc-robber', e: 'npc-monk' };

  var base = '';               // asset URL prefix (the preview page lives in tools/ → setBase('../'))
  var seq = 0;
  function uid(p) { seq = (seq + 1) % 2147483647; return 'tr8' + p + seq.toString(36); }
  function f(v) { return String(Math.round(v * 10) / 10); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function Y(y) { return FH - y; }
  function sideOf(s) { return s === 'p2' ? 'p2' : s === 'npc' ? 'npc' : 'p1'; }
  function pal(s) { return PAL[sideOf(s)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function accColor(p) { return p >= 70 ? ACC.good : p >= 50 ? ACC.mid : ACC.bad; }
  function accKey(p) { return p >= 70 ? 'good' : p >= 50 ? 'mid' : 'bad'; }
  function cultureOf(army) { return CULTURE[army] || (army === 'jp' || army === 'cn' || army === 'in' ? army : 'jp'); }
  function svg(w, h, vb, cls, inner, extra) {
    return '<svg ' + XMLNS + ' class="' + cls + '" width="' + f(w) + '" height="' + f(h) + '" viewBox="' + vb + '"' + (extra || '') + '>' + inner + '</svg>';
  }

  /* ------------------------------------------------------------------ hero art */
  function artFor(army, slot) {
    var R = root && root.BC && root.BC.roster;
    if (!R && typeof require === 'function') { try { R = require('./data-roster.js').roster; } catch (e) { R = null; } }
    var c = R && R.cardForKey ? R.cardForKey(army + '.' + slot) : null;
    return c && c.art ? c.art : FALLBACK_ART[cultureOf(army)];
  }
  function artName(src) { var m = /([\w-]+)\.(webp|png|jpg)$/.exec(String(src || '')); return m ? m[1] : ''; }
  function artSrc(o) {
    if (o.art) return /^(https?:|data:|\/)/.test(o.art) ? o.art : base + o.art;
    if (o.skin) return base + 'assets/cut/' + o.skin + '.webp';
    if (o.army && o.slot) return base + artFor(o.army, o.slot);
    return base + FALLBACK_ART[cultureOf(o.army)];
  }
  /* a circular portrait: the hero's head + shoulders filling a circle of radius r at (cx, cy) */
  function portrait(src, cx, cy, r, mirror) {
    var c = CROP[artName(src)] || DEF_CROP, id = uid('c');
    var H = 1.32 * r / c[4], W = H * c[0] / c[1];
    var x = cx - c[2] * W, y = cy - 0.08 * r - c[3] * H;
    var t = mirror ? ' transform="translate(' + f(2 * cx) + ' 0) scale(-1 1)"' : '';
    return '<clipPath id="' + id + '"><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '"/></clipPath>' +
      '<g clip-path="url(#' + id + ')"><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" fill="#F3EEDF" class="tr8-pbg"/>' +
      '<image href="' + esc(src) + '" x="' + f(x) + '" y="' + f(y) + '" width="' + f(W) + '" height="' + f(H) + '" preserveAspectRatio="none"' + t + '/></g>';
  }

  /* ------------------------------------------------------------------ FIELD: terrain */
  /** field(o) → '<svg viewBox="0 0 600 1000">' — the whole static ground: grass, mowing stripes, faint grid, base bands,
   *  vignette, the islands and the Camps. o = { theme: 'day'|'dusk', grid: bool (4 %), islands: [island…] (default the
   *  three of the contract), camps: { p1: {hp, cracked}, p2: {…} } | false, width, height (px; default 100 %) } */
  function field(o) {
    o = o || {};
    var g = uid('g'), tuft = uid('t'), vig = uid('v'), bandA = uid('b'), bandB = uid('b');
    var defs = '<defs>' +
      '<linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#94C972" class="tr8-g0"/><stop offset=".5" stop-color="#A3D27C" class="tr8-g1"/><stop offset="1" stop-color="#94C972" class="tr8-g0"/></linearGradient>' +
      '<pattern id="' + tuft + '" width="60" height="60" patternUnits="userSpaceOnUse">' +
        '<path d="M8 14 l2 -6 l2 6 M37 41 l2 -6 l2 6 M48 9 l1.5 -5 l1.5 5 M19 50 l1.5 -5 l1.5 5 M28 24 l1 -4 l1 4" fill="none" stroke="#5F9645" stroke-width="1.6" stroke-linecap="round" class="tr8-tuft"/>' +
        '<circle cx="52" cy="33" r="1.6" fill="#F7F1C8" opacity=".55"/><circle cx="12" cy="36" r="1.3" fill="#FFFFFF" opacity=".4"/></pattern>' +
      '<radialGradient id="' + vig + '" cx=".5" cy=".5" r=".75"><stop offset=".62" stop-color="#14240E" stop-opacity="0"/><stop offset="1" stop-color="#14240E" stop-opacity=".30" class="tr8-vig"/></radialGradient>' +
      '<linearGradient id="' + bandA + '" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="' + PAL.p1.c + '" stop-opacity=".16" class="tr8-band-p1"/><stop offset="1" stop-color="' + PAL.p1.c + '" stop-opacity=".05" class="tr8-band-p1"/></linearGradient>' +
      '<linearGradient id="' + bandB + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PAL.p2.c + '" stop-opacity=".16" class="tr8-band-p2"/><stop offset="1" stop-color="' + PAL.p2.c + '" stop-opacity=".05" class="tr8-band-p2"/></linearGradient>' +
      '</defs>';
    var s = defs + '<rect width="600" height="1000" fill="url(#' + g + ')" class="tr8-grass"/>';
    // mowing stripes: 10 soft horizontal bands — the "barely there" tiles
    for (var i = 0; i < 10; i += 2) s += '<rect y="' + (i * 100) + '" width="600" height="100" fill="#FFFFFF" opacity=".045" class="tr8-stripe"/>';
    s += '<rect width="600" height="1000" fill="url(#' + tuft + ')" opacity=".55" class="tr8-tufts"/>';
    if (o.grid) {
      var gp = '';
      for (var gx = 100; gx < FW; gx += 100) gp += 'M' + gx + ' 0V1000';
      for (var gy = 100; gy < FH; gy += 100) gp += 'M0 ' + gy + 'H600';
      s += '<path d="' + gp + '" stroke="#FFFFFF" stroke-opacity=".10" stroke-width="1.5" fill="none" class="tr8-grid"/>';
    }
    // base bands (unload zones): p1 bottom (y ≤ 160), p2 top; dashed edge = "drop gold past this line"
    s += '<rect x="0" y="' + Y(BAND) + '" width="600" height="' + BAND + '" fill="url(#' + bandA + ')"/>' +
      '<rect x="0" y="0" width="600" height="' + BAND + '" fill="url(#' + bandB + ')"/>' +
      '<path d="M0 ' + Y(BAND) + 'H600" stroke="' + PAL.p1.c + '" stroke-opacity=".45" stroke-width="2" stroke-dasharray="10 9" class="tr8-band-edge tr8-p1s"/>' +
      '<path d="M0 ' + BAND + 'H600" stroke="' + PAL.p2.c + '" stroke-opacity=".45" stroke-width="2" stroke-dasharray="10 9" class="tr8-band-edge tr8-p2s"/>';
    // a few decorative bushes / rocks far from play spots (fixed, so the field is identical every match)
    s += bush(30, 300, 1) + bush(572, 700, 1.1) + bush(24, 720, 0.8) + bush(578, 290, 0.9) + rock(200, 330) + rock(400, 670) + rock(240, 760, 0.8) + rock(360, 240, 0.8);
    var isl = o.islands || ISLANDS;
    for (var k = 0; k < isl.length; k++) s += island(isl[k], { theme: o.theme });
    if (o.camps !== false) {
      var cp = o.camps || {};
      s += camp('p1', cp.p1 || {}) + camp('p2', cp.p2 || {});
    }
    s += '<rect width="600" height="1000" fill="url(#' + vig + ')" pointer-events="none"/>';
    var w = o.width != null ? o.width : '100%', h = o.height != null ? o.height : '100%';
    return '<svg ' + XMLNS + ' class="tr8-svg tr8-field-svg' + (o.theme === 'dusk' ? ' tr8-dusk' : '') + '" width="' + w + '" height="' + h +
      '" viewBox="0 0 600 1000" preserveAspectRatio="xMidYMid meet" role="img" aria-hidden="true">' + s + '</svg>';
  }
  function bush(x, y, k) {
    k = k || 1; var cy = Y(y);
    return '<g class="tr8-deco" transform="translate(' + f(x) + ' ' + f(cy) + ') scale(' + k + ')">' +
      '<ellipse cx="2" cy="7" rx="17" ry="6" fill="#14240E" opacity=".16"/>' +
      '<circle cx="-7" cy="0" r="9" fill="#6FA650" class="tr8-bush"/><circle cx="6" cy="-3" r="11" fill="#7BB45A" class="tr8-bush2"/><circle cx="1" cy="4" r="8" fill="#6FA650" class="tr8-bush"/>' +
      '<circle cx="3" cy="-7" r="4" fill="#FFFFFF" opacity=".18"/></g>';
  }
  function rock(x, y, k) {
    k = k || 1;
    return '<g class="tr8-deco" transform="translate(' + f(x) + ' ' + f(Y(y)) + ') scale(' + k + ')">' +
      '<ellipse cx="1" cy="4" rx="9" ry="3.5" fill="#14240E" opacity=".15"/>' +
      '<path d="M-7 3 Q-8 -3 -2 -5 Q5 -7 7 -1 Q8 3 4 4 Z" fill="#C9C3B4" class="tr8-rock"/><path d="M-4 -3 Q0 -6 4 -3" stroke="#FFFFFF" stroke-opacity=".5" stroke-width="1.4" fill="none"/></g>';
  }

  /** goldPile(cx, cy, level, k) — FIELD-px fragment centred on svg point (cx, cy): level 0 empty yard, 1 coin heap,
   *  2 chest + coins, 3 two chests + a big heap. k = scale. */
  function goldPile(cx, cy, level, k) {
    k = k || 1;
    var s = '<g class="tr8-gold tr8-gold-' + level + '" transform="translate(' + f(cx) + ' ' + f(cy) + ') scale(' + k + ')">';
    if (level <= 0) {
      s += '<ellipse cx="0" cy="2" rx="13" ry="5" fill="#7A5A2E" opacity=".22"/><circle cx="-5" cy="1" r="2" fill="' + GOLD.lo + '" opacity=".7"/><circle cx="5" cy="3" r="1.6" fill="' + GOLD.lo + '" opacity=".6"/>';
      return s + '</g>';
    }
    s += '<ellipse cx="0" cy="6" rx="' + (level === 3 ? 24 : level === 2 ? 18 : 12) + '" ry="5" fill="#3A2A10" opacity=".22"/>';
    if (level >= 3) s += chestShape(-11, -2, 0.75, true) + chestShape(11, -2, 0.75, false);
    else if (level === 2) s += chestShape(-5, -3, 0.85, true);
    s += coinHeap(level === 1 ? 0 : level === 2 ? 9 : 0, level === 3 ? 6 : 2, level === 3 ? 1.1 : 0.9);
    return s + '</g>';
  }
  function coinHeap(x, y, k) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + k + ')">' +
      '<path d="M-10 3 Q0 -9 10 3 Z" fill="' + GOLD.c + '" stroke="' + GOLD.ink + '" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<circle cx="-3" cy="-2" r="1.6" fill="' + GOLD.hi + '"/><circle cx="3" cy="0" r="1.3" fill="' + GOLD.hi + '"/>' +
      '<ellipse cx="9" cy="3" rx="3.2" ry="1.8" fill="' + GOLD.c + '" stroke="' + GOLD.ink + '" stroke-width="1"/></g>';
  }
  function chestShape(x, y, k, open) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + k + ')">' +
      '<rect x="-11" y="-4" width="22" height="13" rx="2" fill="' + WOOD.c + '" stroke="' + WOOD.lo + '" stroke-width="1.6"/>' +
      (open ? '<path d="M-11 -4 Q0 -11 11 -4 Z" fill="' + GOLD.c + '" stroke="' + GOLD.ink + '" stroke-width="1.2"/><circle cx="-3" cy="-6" r="1.5" fill="' + GOLD.hi + '"/><circle cx="4" cy="-6.5" r="1.3" fill="' + GOLD.hi + '"/>'
        : '<path d="M-11 -4 Q0 -10 11 -4" fill="' + WOOD.hi + '" stroke="' + WOOD.lo + '" stroke-width="1.6"/>') +
      '<rect x="-11" y="0" width="22" height="2.4" fill="' + GOLD.lo + '"/><rect x="-2" y="-1" width="4" height="5" rx="1" fill="' + GOLD.c + '" stroke="' + GOLD.ink + '" stroke-width=".8"/></g>';
  }
  function goldLevel(gold, max) { if (!(gold > 0)) return 0; var q = gold / (max || gold); return q > 2 / 3 ? 3 : q > 1 / 3 ? 2 : 1; }

  /** island(isl, o) → FIELD '<g>' : plateau, moat, two bridges (south = p1 gate, north = p2 gate), castle or fort, gold
   *  piles by gold left, owner flag. isl = { id: 'big'|'w'|'e', x, y, r, gold, max, owner: 'npc'|'p1'|'p2' } */
  function island(isl, o) {
    o = o || {};
    var cx = isl.x, cy = Y(isl.y), r = isl.r, big = isl.id === 'big' || r >= 70, own = isl.owner || 'npc';
    var lvl = goldLevel(isl.gold, isl.max || (big ? 14 : 8));
    var s = '<g class="tr8-island tr8-island-' + esc(isl.id || (big ? 'big' : 'small')) + ' tr8-own-' + sideOf(own) + '" data-island="' + esc(isl.id || '') + '">';
    s += '<ellipse cx="' + f(cx + 4) + '" cy="' + f(cy + 9) + '" rx="' + f(r + 16) + '" ry="' + f(r + 12) + '" fill="#14240E" opacity=".14"/>';
    // moat: water ring + bank
    s += '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r + 13) + '" fill="#D9C99A" class="tr8-bank"/>' +
      '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r + 9) + '" fill="#69BFE3" class="tr8-water"/>' +
      '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r + 6.5) + '" fill="none" stroke="#FFFFFF" stroke-opacity=".45" stroke-width="1.4" stroke-dasharray="6 10" class="tr8-ripple"/>';
    // plateau
    s += '<circle cx="' + f(cx) + '" cy="' + f(cy + 3) + '" r="' + f(r) + '" fill="#7F9A55" class="tr8-cliff"/>' +
      '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" fill="#B5D488" class="tr8-plateau"/>' +
      '<path d="M' + f(cx - r * 0.86) + ' ' + f(cy - r * 0.42) + ' A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(cx + r * 0.42) + ' ' + f(cy - r * 0.9) + '" stroke="#FFFFFF" stroke-opacity=".38" stroke-width="3" fill="none" stroke-linecap="round"/>';
    // bridges (gates): south = toward p1 (screen bottom), north = toward p2
    s += bridge(cx, cy + r - 4, big ? 26 : 21, 24, 'p1') + bridge(cx, cy - r - 20, big ? 26 : 21, 24, 'p2');
    if (big) s += castle(cx, cy, own, lvl);
    else s += fort(cx, cy, r, own, lvl);
    return s + '</g>';
  }
  function bridge(cx, top, w, h, face) {
    var s = '<g class="tr8-bridge tr8-gate-' + face + '"><rect x="' + f(cx - w / 2) + '" y="' + f(top) + '" width="' + f(w) + '" height="' + f(h) + '" rx="2" fill="' + WOOD.c + '" stroke="' + WOOD.lo + '" stroke-width="1.6" class="tr8-wood"/>';
    for (var i = 1; i < 5; i++) s += '<path d="M' + f(cx - w / 2) + ' ' + f(top + i * h / 5) + 'h' + f(w) + '" stroke="' + WOOD.lo + '" stroke-opacity=".55" stroke-width="1"/>';
    s += '<path d="M' + f(cx - w / 2 - 1.5) + ' ' + f(top) + 'v' + f(h) + 'M' + f(cx + w / 2 + 1.5) + ' ' + f(top) + 'v' + f(h) + '" stroke="' + WOOD.lo + '" stroke-width="2.4"/>';
    return s + '</g>';
  }
  function flagShape(x, y, side, k, cls) {
    var p = pal(side);
    return '<g class="tr8-flag ' + (cls || '') + ' tr8-' + sideOf(side) + '" transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + (k || 1) + ')">' +
      '<path d="M0 0 V-30" stroke="#4A3A28" stroke-width="2.2" stroke-linecap="round"/>' +
      '<g class="tr8-flag-cloth"><path d="M1 -30 Q9 -33 17 -29 Q24 -26 30 -29 L30 -16 Q24 -13 17 -16 Q9 -20 1 -17 Z" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1.2" class="tr8-team-fill"/>' +
      '<path d="M4 -27 Q10 -29 15 -26" stroke="' + p.hi + '" stroke-width="1.6" fill="none" opacity=".8"/></g>' +
      '<circle cx="0" cy="-31" r="2.2" fill="' + GOLD.c + '"/></g>';
  }
  function tower(x, y, rr, roof) {
    return '<g class="tr8-tower"><circle cx="' + f(x + 1.5) + '" cy="' + f(y + 3) + '" r="' + f(rr) + '" fill="#14240E" opacity=".18"/>' +
      '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(rr) + '" fill="' + STONE.c + '" stroke="' + STONE.dk + '" stroke-width="1.6" class="tr8-stone"/>' +
      '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(rr * 0.62) + '" fill="' + (roof || ROOF.cn) + '" class="tr8-roof"/>' +
      '<circle cx="' + f(x - rr * 0.22) + '" cy="' + f(y - rr * 0.22) + '" r="' + f(rr * 0.22) + '" fill="#FFFFFF" opacity=".35"/></g>';
  }
  /* the big castle: square curtain wall with gate gaps N/S, 4 corner towers, the keep, gold in the courtyard, a flag */
  function castle(cx, cy, own, lvl) {
    var h = 44, t = 9, s = '<g class="tr8-castle">';
    s += '<rect x="' + f(cx - h + 3) + '" y="' + f(cy - h + 5) + '" width="' + (2 * h) + '" height="' + (2 * h) + '" rx="4" fill="#14240E" opacity=".16"/>';
    s += '<rect x="' + f(cx - h + t) + '" y="' + f(cy - h + t) + '" width="' + (2 * h - 2 * t) + '" height="' + (2 * h - 2 * t) + '" fill="#D8CDAE" class="tr8-yard"/>';
    // walls as 4 bars with gaps at the gates
    var wall = function (x, y, w, hh) { return '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(hh) + '" fill="' + STONE.c + '" stroke="' + STONE.dk + '" stroke-width="1.4" class="tr8-stone"/>'; };
    s += wall(cx - h, cy - h, 2 * h, t) + wall(cx - h, cy + h - t, 2 * h, t) + wall(cx - h, cy - h, t, 2 * h) + wall(cx + h - t, cy - h, t, 2 * h);
    // crenels
    var cr = '';
    for (var i = -3; i <= 3; i++) { if (i === 0) continue; cr += 'M' + f(cx + i * 11 - 2) + ' ' + f(cy - h + 2) + 'h4M' + f(cx + i * 11 - 2) + ' ' + f(cy + h - 2) + 'h4'; }
    s += '<path d="' + cr + '" stroke="' + STONE.dk + '" stroke-width="2"/>';
    // gatehouses N and S (dark openings)
    s += '<rect x="' + f(cx - 9) + '" y="' + f(cy + h - t - 1) + '" width="18" height="' + (t + 2) + '" rx="2" fill="#4A3A28"/>' +
      '<rect x="' + f(cx - 9) + '" y="' + f(cy - h - 1) + '" width="18" height="' + (t + 2) + '" rx="2" fill="#4A3A28"/>';
    // gold in the courtyard, west and east of the keep
    var L = lvl;
    s += goldPile(cx - 19, cy + 22, L >= 1 ? Math.min(L, 2) : 0, 1) + goldPile(cx + 19, cy + 22, L >= 2 ? L - 1 : 0, 1);
    // the keep
    s += '<rect x="' + f(cx - 15) + '" y="' + f(cy - 22) + '" width="30" height="30" rx="2" fill="#14240E" opacity=".18" transform="translate(2 3)"/>' +
      '<rect x="' + f(cx - 15) + '" y="' + f(cy - 22) + '" width="30" height="30" rx="2" fill="' + STONE.hi + '" stroke="' + STONE.dk + '" stroke-width="1.6" class="tr8-stone"/>' +
      '<path d="M' + f(cx - 11) + ' ' + f(cy - 18) + 'h22v22h-22z" fill="' + ROOF.cn + '" class="tr8-roof"/>' +
      '<path d="M' + f(cx - 11) + ' ' + f(cy - 18) + 'L' + f(cx + 11) + ' ' + f(cy + 4) + 'M' + f(cx + 11) + ' ' + f(cy - 18) + 'L' + f(cx - 11) + ' ' + f(cy + 4) + '" stroke="#FFFFFF" stroke-opacity=".28" stroke-width="1.4"/>';
    s += tower(cx - h + 4, cy - h + 4, 11) + tower(cx + h - 4, cy - h + 4, 11) + tower(cx - h + 4, cy + h - 4, 11) + tower(cx + h - 4, cy + h - 4, 11);
    s += flagShape(cx + 1, cy - 7, own, 0.9, 'tr8-castle-flag');
    return s + '</g>';
  }
  /* small fort: palisade ring with gate gaps, a watchtower, gold, a pennant */
  function fort(cx, cy, r, own, lvl) {
    var pr = r * 0.66, s = '<g class="tr8-fort">';
    s += '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(pr - 3) + '" fill="#D8CDAE" opacity=".75" class="tr8-yard"/>';
    // stakes around the ring, skipping the N and S gate gaps
    var st = '';
    for (var a = 0; a < 28; a++) {
      var ang = a / 28 * Math.PI * 2, sx = Math.sin(ang), sy = -Math.cos(ang);
      if (Math.abs(sx) < 0.26) continue;
      st += '<circle cx="' + f(cx + sx * pr) + '" cy="' + f(cy + sy * pr) + '" r="3.1"/>';
    }
    s += '<g fill="' + WOOD.c + '" stroke="' + WOOD.lo + '" stroke-width="1.1" class="tr8-wood">' + st + '</g>';
    s += goldPile(cx - 12, cy + 10, lvl >= 1 ? Math.min(lvl, 2) : 0, 0.95) + (lvl >= 3 ? goldPile(cx + 12, cy + 14, 1, 0.8) : '');
    // watchtower
    s += '<rect x="' + f(cx + 2) + '" y="' + f(cy - 15) + '" width="17" height="17" fill="#14240E" opacity=".18" transform="translate(2 3)"/>' +
      '<rect x="' + f(cx + 2) + '" y="' + f(cy - 15) + '" width="17" height="17" rx="1.5" fill="' + WOOD.hi + '" stroke="' + WOOD.lo + '" stroke-width="1.5" class="tr8-wood"/>' +
      '<path d="M' + f(cx + 2) + ' ' + f(cy - 15) + 'l8.5 8.5l8.5 -8.5M' + f(cx + 2) + ' ' + f(cy + 2) + 'l8.5 -8.5l8.5 8.5" stroke="' + WOOD.lo + '" stroke-width="1.2" fill="none"/>';
    s += flagShape(cx + 10.5, cy - 7, own, 0.62, 'tr8-fort-flag');
    return s + '</g>';
  }

  /** camp(side, o) → FIELD '<g>' : the side's Camp — a small castle behind the back line, a team banner, optional cracks
   *  (sudden death) and HP is NOT drawn here (HUD). o = { cracked: bool, hp } */
  function camp(side, o) {
    o = o || {};
    var sd = sideOf(side), p = pal(sd), cx = 300, cy = sd === 'p2' ? Y(975) + 2 : Y(25) - 2, w = 116, h = 50;
    var front = sd === 'p2' ? 1 : -1;  // the side facing the field
    var s = '<g class="tr8-camp tr8-' + sd + (o.cracked ? ' is-cracked' : '') + '">';
    s += '<rect x="' + f(cx - w / 2 + 3) + '" y="' + f(cy - h / 2 + 4) + '" width="' + w + '" height="' + h + '" rx="5" fill="#14240E" opacity=".18"/>' +
      '<rect x="' + f(cx - w / 2) + '" y="' + f(cy - h / 2) + '" width="' + w + '" height="' + h + '" rx="5" fill="' + STONE.c + '" stroke="' + STONE.dk + '" stroke-width="2" class="tr8-stone"/>' +
      '<rect x="' + f(cx - w / 2 + 9) + '" y="' + f(cy - h / 2 + 9) + '" width="' + (w - 18) + '" height="' + (h - 18) + '" rx="3" fill="' + p.c + '" opacity=".22" class="tr8-team-fill"/>';
    var cr = '';
    for (var i = -4; i <= 4; i++) cr += 'M' + f(cx + i * 12 - 2.5) + ' ' + f(cy + front * (h / 2 - 2)) + 'h5';
    s += '<path d="' + cr + '" stroke="' + STONE.dk + '" stroke-width="2.4"/>';
    s += '<rect x="' + f(cx - 11) + '" y="' + f(front < 0 ? cy - h / 2 - 1 : cy + h / 2 - 8) + '" width="22" height="9" rx="2" fill="#4A3A28"/>';
    s += tower(cx - w / 2 + 3, cy, 12, ROOF.cn) + tower(cx + w / 2 - 3, cy, 12, ROOF.cn);
    // tent-hall in the middle in team colour
    s += '<path d="M' + f(cx - 22) + ' ' + f(cy + 9) + 'L' + f(cx) + ' ' + f(cy - 11) + 'L' + f(cx + 22) + ' ' + f(cy + 9) + 'Z" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1.6" class="tr8-team-fill"/>' +
      '<path d="M' + f(cx) + ' ' + f(cy - 11) + 'V' + f(cy + 9) + '" stroke="' + p.hi + '" stroke-width="1.6"/>';
    s += flagShape(cx + 32, cy + 4, sd, 0.75, 'tr8-camp-flag') + flagShape(cx - 32, cy + 4, sd, 0.75, 'tr8-camp-flag');
    if (o.cracked) {
      s += '<g class="tr8-cracks" fill="none" stroke="#3B2E22" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M' + f(cx - 40) + ' ' + f(cy - 22) + 'l6 9l-5 6l8 8"/><path d="M' + f(cx + 18) + ' ' + f(cy - 23) + 'l-4 8l7 5l-3 9"/>' +
        '<path d="M' + f(cx + 44) + ' ' + f(cy + 22) + 'l-7 -8l4 -6"/><path d="M' + f(cx - 12) + ' ' + f(cy + 24) + 'l3 -7l-5 -5"/></g>' +
        '<g fill="' + STONE.dk + '"><circle cx="' + f(cx - 50) + '" cy="' + f(cy + 30 * -front) + '" r="2.5"/><circle cx="' + f(cx + 54) + '" cy="' + f(cy + 28 * -front) + '" r="2"/></g>';
    }
    return s + '</g>';
  }

  /* ------------------------------------------------------------------ PIXEL: draught animals, carts, cannons, horses */
  /* all drawn in a 64×64 box facing UP (the animal / muzzle at the top); p2 tokens rotate 180° */
  function ox(cx, top, k, col, horn) {
    // top-down ox / bull: body, head with horns, a yoke
    col = col || '#5B4636';
    return '<g transform="translate(' + f(cx) + ' ' + f(top) + ') scale(' + (k || 1) + ')">' +
      '<ellipse cx="0" cy="12" rx="7" ry="11" fill="' + col + '" stroke="' + INK + '" stroke-width="1.2" stroke-opacity=".55"/>' +
      '<ellipse cx="0" cy="0" rx="4.6" ry="5" fill="' + col + '" stroke="' + INK + '" stroke-width="1.2" stroke-opacity=".55"/>' +
      '<path d="M-4 -2 Q-10 -4 -10 -9 M4 -2 Q10 -4 10 -9" stroke="' + (horn || '#EFE6D2') + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="0" cy="-3.5" rx="2.6" ry="1.6" fill="#E8B9A2"/><path d="M0 19 Q2 23 0 25" stroke="' + col + '" stroke-width="1.6" fill="none"/>' +
      '<ellipse cx="-2" cy="9" rx="2" ry="4" fill="#FFFFFF" opacity=".15"/></g>';
  }
  function cartJP(p, wreck) {
    // roofed two-wheeled ox-cart (lacquered black body, red trim, arched roof), ox in front
    var s = '';
    if (!wreck) s += ox(32, 7, 0.95, '#3E3430') + '<path d="M28 27 L27 34 M36 27 L37 34" stroke="' + WOOD.lo + '" stroke-width="2"/><path d="M24 22h16" stroke="' + WOOD.lo + '" stroke-width="2.2" stroke-linecap="round"/>';
    s += '<rect x="13" y="38" width="5" height="18" rx="2" fill="' + WOOD.lo + '"/><rect x="46" y="38" width="5" height="18" rx="2" fill="' + WOOD.lo + '"/>' +
      '<rect x="18" y="32" width="28" height="28" rx="4" fill="' + ROOF.jp + '" stroke="' + INK + '" stroke-width="1.4"/>' +
      '<path d="M18 36 Q32 31 46 36 M18 56 Q32 51 46 56" stroke="#C23B2E" stroke-width="2.2" fill="none"/>' +
      '<path d="M32 33 V59" stroke="#7B6F80" stroke-width="1.4"/><rect x="18" y="32" width="28" height="28" rx="4" fill="none" stroke="' + p.c + '" stroke-width="2.4" class="tr8-team-stroke"/>';
    return s;
  }
  function cartCN(p, wreck) {
    // wooden-ox supply wagon: open plank bed with sacks, a bull in front
    var s = '';
    if (!wreck) s += ox(32, 6, 1, '#A8763E', '#F3E9D2') + '<path d="M27 28 L26 34 M37 28 L38 34" stroke="' + WOOD.lo + '" stroke-width="2"/>';
    s += '<rect x="12" y="40" width="5" height="16" rx="2" fill="' + WOOD.lo + '"/><rect x="47" y="40" width="5" height="16" rx="2" fill="' + WOOD.lo + '"/>' +
      '<rect x="17" y="33" width="30" height="27" rx="2.5" fill="' + WOOD.c + '" stroke="' + WOOD.lo + '" stroke-width="1.6"/>' +
      '<path d="M17 40h30M17 47h30M17 54h30" stroke="' + WOOD.lo + '" stroke-opacity=".6" stroke-width="1.1"/>' +
      '<ellipse cx="26" cy="43" rx="6" ry="5" fill="#E2CFA0" stroke="#8C7444" stroke-width="1.1"/><ellipse cx="38" cy="47" rx="6" ry="5" fill="#E2CFA0" stroke="#8C7444" stroke-width="1.1"/>' +
      '<rect x="17" y="33" width="30" height="27" rx="2.5" fill="none" stroke="' + p.c + '" stroke-width="2.4" class="tr8-team-stroke"/>';
    return s;
  }
  function cartIN(p, wreck) {
    // elephant with a howdah (top-down): ears, trunk forward, canopy on the back
    var s = '';
    if (!wreck) {
      s += '<path d="M32 3 Q30 9 32 14" stroke="#8E8B90" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="32" cy="38" rx="17" ry="22" fill="#9C99A0" stroke="' + INK + '" stroke-width="1.3" stroke-opacity=".55"/>' +
        '<path d="M20 17 Q8 16 9 28 Q14 30 21 25 Z M44 17 Q56 16 55 28 Q50 30 43 25 Z" fill="#8B8890" stroke="' + INK + '" stroke-width="1.1" stroke-opacity=".5"/>' +
        '<ellipse cx="32" cy="18" rx="9" ry="8" fill="#A7A4AB" stroke="' + INK + '" stroke-width="1.2" stroke-opacity=".5"/>' +
        '<path d="M27 13 L25 8 M37 13 L39 8" stroke="#F4EEDD" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M32 59 Q34 62 32 63" stroke="#8E8B90" stroke-width="1.6" fill="none"/>';
    } else {
      s += '<ellipse cx="32" cy="40" rx="18" ry="14" fill="#8B8890" opacity=".5"/>';
    }
    s += '<rect x="21" y="30" width="22" height="20" rx="3" fill="#B8322A" stroke="' + INK + '" stroke-width="1.2"/>' +
      '<rect x="24" y="33" width="16" height="14" rx="2" fill="' + ROOF.in + '"/><path d="M24 33 L40 47 M40 33 L24 47" stroke="#FFE3A0" stroke-width="1.2"/>' +
      '<circle cx="32" cy="40" r="2.5" fill="' + GOLD.c + '"/>' +
      '<rect x="21" y="30" width="22" height="20" rx="3" fill="none" stroke="' + p.c + '" stroke-width="2.4" class="tr8-team-stroke"/>';
    return s;
  }
  function wreckBits() {
    return '<g class="tr8-wreck-bits"><path d="M10 50 l9 -4 M52 30 l6 5 M44 60 l8 -1" stroke="' + WOOD.lo + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="14" cy="36" r="6" fill="none" stroke="' + WOOD.lo + '" stroke-width="2"/><path d="M14 30 v12 M8 36 h12" stroke="' + WOOD.lo + '" stroke-width="1.2"/>' +
      '<g class="tr8-smoke"><circle cx="40" cy="22" r="6" fill="#8D8A83" opacity=".55"/><circle cx="46" cy="14" r="4.5" fill="#A9A69F" opacity=".45"/><circle cx="36" cy="10" r="3.5" fill="#C4C1BA" opacity=".4"/></g></g>';
  }
  function horseShape(p, col) {
    // top-down horse facing up: head + ears at the top, neck, barrel body, tail at the bottom; a team saddle cloth
    col = col || '#8A5A34';
    return '<g class="tr8-horse">' +
      '<path d="M32 56 Q26 61 28 64" stroke="#3B2717" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M19 30 l-4 -3 M45 30 l4 -3 M19 50 l-4 3 M45 50 l4 3" stroke="#3B2717" stroke-width="3" stroke-linecap="round"/>' +
      '<ellipse cx="32" cy="40" rx="15" ry="19" fill="' + col + '" stroke="' + INK + '" stroke-width="1.3" stroke-opacity=".55"/>' +
      '<path d="M25 25 Q32 13 39 25 Z" fill="' + col + '"/>' +
      '<ellipse cx="32" cy="12" rx="5" ry="9" fill="' + col + '" stroke="' + INK + '" stroke-width="1.2" stroke-opacity=".55"/>' +
      '<path d="M29 5 l-1.6 -4 M35 5 l1.6 -4" stroke="' + col + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M32 4 V24" stroke="#3B2717" stroke-width="2.2" stroke-linecap="round"/>' +
      '<ellipse cx="32" cy="18.5" rx="2" ry="1.3" fill="#2A1C10" opacity=".6"/>' +
      '<rect x="17" y="30" width="30" height="21" rx="6" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1.2" class="tr8-team-fill"/>' +
      '<path d="M19 48 h26" stroke="' + p.hi + '" stroke-width="1.6"/></g>';
  }
  function cannonShape(p, o) {
    o = o || {};
    var ang = clamp(+o.angle || 0, -80, 80);
    var s = '<circle cx="32" cy="38" r="22" fill="' + p.c + '" opacity=".28" class="tr8-team-fill"/>' +
      '<circle cx="32" cy="38" r="22" fill="none" stroke="' + p.c + '" stroke-width="2.6" class="tr8-team-stroke"/>' +
      '<g transform="rotate(' + f(ang) + ' 32 40)">' +
      '<rect x="15" y="34" width="6" height="16" rx="2.4" fill="#4A3524" stroke="' + INK + '" stroke-width="1"/><rect x="43" y="34" width="6" height="16" rx="2.4" fill="#4A3524" stroke="' + INK + '" stroke-width="1"/>' +
      '<path d="M16 37h4M16 42h4M16 47h4M44 37h4M44 42h4M44 47h4" stroke="#7A5A3E" stroke-width="1"/>' +
      '<path d="M22 30 L42 30 L40 56 L24 56 Z" fill="' + WOOD.c + '" stroke="' + WOOD.lo + '" stroke-width="1.5"/>' +
      '<rect x="27.5" y="9" width="9" height="38" rx="4" fill="#3E4248" stroke="#15181C" stroke-width="1.3" class="tr8-barrel"/>' +
      '<rect x="26" y="8" width="12" height="5" rx="2" fill="#53585F" stroke="#15181C" stroke-width="1.2"/>' +
      '<path d="M30 14 V44" stroke="#FFFFFF" stroke-opacity=".28" stroke-width="1.6" stroke-linecap="round"/>' +
      '<circle cx="32" cy="48" r="3.4" fill="#3E4248" stroke="#15181C" stroke-width="1.1"/>';
    if (o.reload) s += '<g class="tr8-fuse"><path d="M32 51 q3 3 1 6" stroke="#6B4F2A" stroke-width="1.4" fill="none"/><circle cx="33" cy="57.5" r="1.6" fill="#FF8A2A"/>' +
      '<g class="tr8-smoke"><circle cx="36" cy="55" r="3" fill="#B9B6AF" opacity=".7"/><circle cx="40" cy="51" r="2.4" fill="#CFCCC5" opacity=".6"/></g></g>';
    s += '</g>';
    return s;
  }

  /* ------------------------------------------------------------------ PIXEL: tokens */
  function pips(cx, y, hp, max, side) {
    max = Math.max(1, Math.min(10, max | 0)); hp = clamp(hp | 0, 0, max);
    var w = max > 6 ? 4.6 : 6, gap = max > 6 ? 1.4 : 2, tot = max * w + (max - 1) * gap, x0 = cx - tot / 2, p = pal(side);
    var s = '<g class="tr8-pips"><rect x="' + f(x0 - 2.5) + '" y="' + f(y - 2.5) + '" width="' + f(tot + 5) + '" height="7.6" rx="3.8" fill="#14240E" opacity=".55"/>';
    for (var i = 0; i < max; i++) s += '<rect x="' + f(x0 + i * (w + gap)) + '" y="' + f(y - 0.6) + '" width="' + f(w) + '" height="3.8" rx="1.6" fill="' + (i < hp ? '#7CE38B' : '#5A5A5A') + '"' + (i < hp ? ' class="tr8-pip-on"' : ' class="tr8-pip-off"') + '/>';
    return s + '</g>';
  }
  function numBadge(cx, cy, r, txt, fill, ink, cls) {
    return '<g class="' + (cls || 'tr8-nb') + '"><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" fill="' + fill + '" stroke="' + (ink || INK) + '" stroke-width="1.4"/>' +
      '<text x="' + f(cx) + '" y="' + f(cy + r * 0.38) + '" text-anchor="middle" font-family="Rubik,Arial Black,system-ui,sans-serif" font-weight="900" font-size="' + f(r * 1.12) + '" fill="#FFFFFF" stroke="' + (ink || INK) + '" stroke-width="' + f(r * 0.22) + '" paint-order="stroke">' + esc(txt) + '</text></g>';
  }
  function coin(cx, cy, r, n) {
    return '<g class="tr8-coin"><circle cx="' + f(cx) + '" cy="' + f(cy + 1) + '" r="' + f(r) + '" fill="' + GOLD.ink + '"/>' +
      '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" fill="' + GOLD.c + '" stroke="' + GOLD.ink + '" stroke-width="1.3"/>' +
      '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r * 0.68) + '" fill="none" stroke="' + GOLD.lo + '" stroke-width="1"/>' +
      (n != null ? '<text x="' + f(cx) + '" y="' + f(cy + r * 0.4) + '" text-anchor="middle" font-family="Rubik,Arial Black,system-ui,sans-serif" font-weight="900" font-size="' + f(r * 1.15) + '" fill="' + GOLD.ink + '">' + esc(n) + '</text>' : '') + '</g>';
  }
  function facingNotch(cx, cy, r, side, p) {
    // a small triangle on the ring rim showing which way the unit faces (p1 up, p2 down)
    var d = sideOf(side) === 'p2' ? 1 : -1, y = cy + d * (r + 1.5);
    return '<path d="M' + f(cx - 4.5) + ' ' + f(y) + ' L' + f(cx) + ' ' + f(y + d * 5) + ' L' + f(cx + 4.5) + ' ' + f(y) + ' Z" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1" class="tr8-team-fill"/>';
  }

  /** token(o) → PIXEL '<svg>' for one unit.
   *  o = { type: 'foot'|'horse'|'cart'|'cannon'|'guard'|'general', side: 'p1'|'p2'|'npc',
   *        art (assets/cut/… path) | army + slot | skin ('npc-thug'…), army (culture for carts), size (px),
   *        hp, hpMax, men (count badge), gold (carried; gold chip), sel, free (engaged «free» ring), fresh, dim,
   *        reload, captured (cannon: flag of the capturer), wrecked (cart), angle (cannon barrel, deg), label (aria) } */
  function token(o) {
    o = o || {};
    var type = o.type || 'foot', side = sideOf(o.side || (type === 'guard' ? 'npc' : 'p1')), p = pal(side);
    var size = o.size || SIZE[type] || 44, flip = side === 'p2';
    var src = artSrc(o), body = '', bust = '', cls = 'tr8-svg tr8-tok tr8-tok--' + type + ' tr8-' + side;
    if (o.sel) cls += ' is-sel'; if (o.free) cls += ' is-free'; if (o.fresh) cls += ' is-fresh'; if (o.dim) cls += ' is-dim';
    if (o.gold > 0) cls += ' is-carrying'; if (o.wrecked) cls += ' is-wrecked';
    var under = '<ellipse cx="32" cy="58" rx="17" ry="4.6" fill="#14240E" opacity=".30" class="tr8-shadow"/>';
    var rings = '';
    if (o.sel) rings += '<circle cx="32" cy="32" r="30" fill="none" stroke="' + GOLD.c + '" stroke-width="3" class="tr8-sel-ring"/>';
    if (o.free) rings += '<circle cx="32" cy="32" r="30" fill="none" stroke="#FF4A3D" stroke-width="2.6" stroke-dasharray="6 4" class="tr8-free-ring"/>';
    var overlays = '';
    var mirror = flip;  // portraits face the enemy: the art faces right by default
    if (type === 'foot' || type === 'guard' || type === 'general') {
      var R = type === 'general' ? 22 : 20;
      body += '<circle cx="32" cy="30" r="' + (R + 4) + '" fill="' + p.lo + '" class="tr8-team-lo"/>' +
        '<circle cx="32" cy="30" r="' + (R + 3) + '" fill="' + p.c + '" class="tr8-team-fill"/>' +
        (type === 'general' ? '<circle cx="32" cy="30" r="' + (R + 3) + '" fill="none" stroke="' + GOLD.c + '" stroke-width="2.4"/>' : '') +
        facingNotch(32, 30, R + 3, side, p) + portrait(src, 32, 30, R, mirror) +
        '<circle cx="32" cy="30" r="' + R + '" fill="none" stroke="#FFFFFF" stroke-opacity=".75" stroke-width="1.3"/>';
      if (type === 'guard') {
        body += '<path d="M8 50 L13 8 M56 50 L51 8" stroke="#6E5A3C" stroke-width="2.2" stroke-linecap="round"/><path d="M11 12 l2 -7 l2 7 Z M49 12 l2 -7 l2 7 Z" fill="#C9CED4" stroke="#4B5158" stroke-width=".8"/>';
      }
      if (type === 'general') body += '<path d="M22 6 l4 6 l6 -8 l6 8 l4 -6 l-2 10 h-16 Z" fill="' + GOLD.c + '" stroke="' + GOLD.ink + '" stroke-width="1.2" stroke-linejoin="round"/>';
    } else if (type === 'horse') {
      body += '<g' + (flip ? ' transform="rotate(180 32 34)"' : '') + '>' + horseShape(p, o.coat) + '</g>';
      var hy = flip ? 28 : 40;  // the rider sits on the horse's back, behind its head
      body += '<circle cx="32" cy="' + hy + '" r="14" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1.4" class="tr8-team-fill"/>' +
        portrait(src, 32, hy, 11.8, mirror) + '<circle cx="32" cy="' + hy + '" r="11.8" fill="none" stroke="#FFFFFF" stroke-opacity=".75" stroke-width="1.2"/>';
    } else if (type === 'cart') {
      var cu = cultureOf(o.army || o.culture);
      var cart = cu === 'in' ? cartIN(p, o.wrecked) : cu === 'cn' ? cartCN(p, o.wrecked) : cartJP(p, o.wrecked);
      body += '<g' + (flip ? ' transform="rotate(180 32 32)"' : '') + (o.wrecked ? ' class="tr8-wrecked-body"' : '') + '>' +
        (o.wrecked ? '<g transform="rotate(14 32 44)">' + cart + '</g>' + wreckBits() : cart) + '</g>';
      bust = '<circle cx="50" cy="' + (flip ? 14 : 50) + '" r="12" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1.3" class="tr8-team-fill"/>' + portrait(src, 50, flip ? 14 : 50, 10, mirror);
    } else if (type === 'cannon') {
      body += '<g' + (flip ? ' transform="rotate(180 32 34)"' : '') + '>' + cannonShape(p, o) + '</g>';
      bust = '<circle cx="51" cy="' + (flip ? 13 : 51) + '" r="11" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1.3" class="tr8-team-fill"/>' + portrait(src, 51, flip ? 13 : 51, 9, mirror);
      if (o.captured) overlays += flagShape(12, 30, o.captured === true ? side : o.captured, 0.55, 'tr8-captured-flag');
    }
    if (o.hp != null && o.hpMax) overlays += pips(32, 61, o.hp, o.hpMax, side);
    if (o.men != null) {
      if (type === 'guard') overlays += numBadge(52, 50, 11.5, o.men, '#6E5A3C', INK, 'tr8-men');
      else overlays += numBadge(type === 'cart' || type === 'cannon' ? 13 : 53, type === 'cart' || type === 'cannon' ? (flip ? 52 : 14) : 48, 8.5, o.men, p.lo, INK, 'tr8-men');
    }
    if (o.gold > 0) overlays += coin(type === 'cart' || type === 'cannon' ? 53 : 11, type === 'cart' || type === 'cannon' ? (flip ? 50 : 14) : 12, 8.5, o.gold);
    var inner = '<g class="tr8-tok-in">' + under + rings + body + bust + overlays + '</g>';
    if (o.fresh) inner += '<g class="tr8-fresh-mark"><path d="M8 8 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 Z" fill="#FFFFFF" opacity=".9"/></g>';
    var label = o.label ? ' role="img" aria-label="' + esc(o.label) + '"' : ' aria-hidden="true"';
    return svg(size, size, '0 0 64 64', cls, inner, ' data-type="' + type + '" data-side="' + side + '"' + label);
  }

  /** guard(o) → the gate chip: an NPC bust + ×n. o = { skin | island ('big'|'w'|'e'), n, facing: 'p1'|'p2', size } */
  function guard(o) {
    o = o || {};
    return token({ type: 'guard', side: 'npc', skin: o.skin || NPC_SKIN[o.island] || 'npc-thug', men: o.n != null ? o.n : 4, size: o.size || SIZE.guard,
      sel: o.sel, dim: o.dim, label: o.label }).replace('data-side="npc"', 'data-side="npc" data-facing="' + (o.facing === 'p2' ? 'p2' : 'p1') + '"');
  }
  function cartArt(o) { o = o || {}; var p = pal(o.side), cu = cultureOf(o.army || o.culture), c = cu === 'in' ? cartIN(p, o.wrecked) : cu === 'cn' ? cartCN(p, o.wrecked) : cartJP(p, o.wrecked);
    return svg(o.size || 56, o.size || 56, '0 0 64 64', 'tr8-svg tr8-cart tr8-' + sideOf(o.side), '<g' + (sideOf(o.side) === 'p2' ? ' transform="rotate(180 32 32)"' : '') + '>' + (o.wrecked ? '<g transform="rotate(14 32 44)">' + c + '</g>' + wreckBits() : c) + '</g>', ' aria-hidden="true"'); }
  function cannonArt(o) { o = o || {}; var p = pal(o.side);
    return svg(o.size || 48, o.size || 48, '0 0 64 64', 'tr8-svg tr8-cannon tr8-' + sideOf(o.side), '<g' + (sideOf(o.side) === 'p2' ? ' transform="rotate(180 32 34)"' : '') + '>' + cannonShape(p, o) + '</g>' + (o.captured ? flagShape(12, 30, o.captured === true ? o.side : o.captured, 0.55, 'tr8-captured-flag') : ''), ' aria-hidden="true"'); }
  function horseArt(o) { o = o || {}; var p = pal(o.side);
    return svg(o.size || 48, o.size || 48, '0 0 64 64', 'tr8-svg tr8-horse-art tr8-' + sideOf(o.side), '<g' + (sideOf(o.side) === 'p2' ? ' transform="rotate(180 32 34)"' : '') + '>' + horseShape(p, o.coat) + '</g>', ' aria-hidden="true"'); }

  /** goldChip(n, o) — the carried-gold marker on its own (coin + number). */
  function goldChip(n, o) { o = o || {}; var s = o.size || 22; return svg(s, s, '0 0 24 24', 'tr8-svg tr8-goldchip', coin(12, 11.5, 10, n), ' aria-hidden="true"'); }
  /** sack(o) — a dropped gold sack on the field (PIXEL). o = { gold, size } */
  function sack(o) {
    o = o || {}; var s = o.size || 34;
    var inner = '<ellipse cx="32" cy="57" rx="17" ry="4.5" fill="#14240E" opacity=".3"/>' +
      '<path d="M18 54 Q10 36 24 26 L22 18 Q32 14 42 18 L40 26 Q54 36 46 54 Q32 60 18 54 Z" fill="#C9A26A" stroke="#6E5230" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M23 25 Q32 29 41 25" stroke="#6E5230" stroke-width="2.4" fill="none"/><path d="M26 19 l-4 -6 M38 19 l4 -6" stroke="#6E5230" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M22 40 Q24 32 30 30" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      coin(32, 43, 8, null) + '<text x="32" y="46.5" text-anchor="middle" font-family="Rubik,Arial Black,system-ui,sans-serif" font-weight="900" font-size="9" fill="' + GOLD.ink + '">' + (o.gold != null ? esc(o.gold) : '$') + '</text>';
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-sack', inner, ' aria-hidden="true"');
  }
  /** chest(o) — treasure chest (PIXEL). o = { open, size } */
  function chest(o) { o = o || {}; var s = o.size || 40; return svg(s, s * 0.8, '-16 -16 32 26', 'tr8-svg tr8-chest', '<ellipse cx="0" cy="8.5" rx="14" ry="2.5" fill="#14240E" opacity=".3"/>' + chestShape(0, 0, 1.15, !!o.open), ' aria-hidden="true"'); }
  /** pile(o) — island gold pile by level 0..3 (PIXEL, for HUD / shop). */
  function pile(o) { o = o || {}; var s = o.size || 48; return svg(s, s * 0.75, '-26 -18 52 32', 'tr8-svg tr8-pile', goldPile(0, 0, o.level == null ? 3 : o.level, 1), ' aria-hidden="true"'); }

  /** ring(kind, o) — a standalone ring (PIXEL) to sit under / around a DOM token. kind: 'select'|'free'|'target'|'join'|'lift' */
  function ring(kind, o) {
    o = o || {}; var s = o.size || 56, c = kind === 'free' ? '#FF4A3D' : kind === 'target' ? '#FF4A3D' : kind === 'join' ? '#7CE38B' : GOLD.c, inner;
    if (kind === 'lift') inner = '<ellipse cx="32" cy="40" rx="24" ry="8" fill="#14240E" opacity=".28"/>';
    else inner = '<circle cx="32" cy="32" r="28" fill="' + c + '" opacity=".14"/><circle cx="32" cy="32" r="28" fill="none" stroke="' + c + '" stroke-width="3.2"' +
      (kind === 'free' ? ' stroke-dasharray="7 5"' : '') + (kind === 'target' ? ' stroke-dasharray="3 5" stroke-linecap="round"' : '') + '/>' +
      (kind === 'target' ? '<path d="M32 0v9M32 55v9M0 32h9M55 32h9" stroke="' + c + '" stroke-width="3" stroke-linecap="round"/>' : '');
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-ring tr8-ring--' + kind, inner, ' aria-hidden="true"');
  }

  /* ------------------------------------------------------------------ FIELD: command + aim FX */
  function seg(a, b) { var dx = b.x - a.x, dy = b.y - a.y; return Math.sqrt(dx * dx + dy * dy); }
  function sp(pt) { return { x: pt.x, y: Y(pt.y) }; }  // engine → svg

  /** path(o) → FIELD '<g>' move path: solid up to this turn's reach, dotted beyond, a tick per turn, an arrowhead.
   *  o = { points: [{x,y}…] (engine), reach (tenths per turn), side, attack: bool (red + crossed swords at the end),
   *        carry: bool (gold sack at the end), ghost: bool (enemy's last move: faint) } */
  function path(o) {
    o = o || {};
    var pts = (o.points || []).map(sp); if (pts.length < 2) return '<g class="tr8-path"></g>';
    var p = pal(o.side), col = o.attack ? '#FF4A3D' : o.ghost ? '#FFFFFF' : p.hi, reach = o.reach || 0;
    var total = 0, i; for (i = 1; i < pts.length; i++) total += seg(pts[i - 1], pts[i]);
    // split the polyline at `reach`
    var solid = 'M' + f(pts[0].x) + ' ' + f(pts[0].y), dotted = '', acc = 0, split = null;
    for (i = 1; i < pts.length; i++) {
      var L = seg(pts[i - 1], pts[i]);
      if (split == null && reach > 0 && acc + L >= reach) {
        var t = (reach - acc) / L; split = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
        solid += 'L' + f(split.x) + ' ' + f(split.y); dotted = 'M' + f(split.x) + ' ' + f(split.y) + 'L' + f(pts[i].x) + ' ' + f(pts[i].y);
      } else if (split == null) solid += 'L' + f(pts[i].x) + ' ' + f(pts[i].y);
      else dotted += 'L' + f(pts[i].x) + ' ' + f(pts[i].y);
      acc += L;
    }
    var s = '<g class="tr8-path' + (o.ghost ? ' is-ghost' : '') + (o.attack ? ' is-attack' : '') + ' tr8-' + sideOf(o.side) + '" fill="none" stroke-linecap="round" stroke-linejoin="round">';
    var under = '<path d="' + solid + (dotted ? dotted.replace(/^M[^L]*/, '') : '') + '" stroke="#14240E" stroke-opacity=".35" stroke-width="11"/>';
    s += o.ghost ? '' : under;
    s += '<path d="' + solid + '" stroke="' + col + '" stroke-width="' + (o.ghost ? 4 : 6.5) + '"' + (o.ghost ? ' stroke-dasharray="10 9" stroke-opacity=".55"' : '') + ' class="tr8-path-solid"/>';
    if (dotted) s += '<path d="' + dotted + '" stroke="' + col + '" stroke-width="5" stroke-dasharray="1 11" stroke-opacity=".9" class="tr8-path-dots"/>';
    // ticks at each multiple of reach
    if (reach > 0 && !o.ghost) {
      for (var k = reach; k < total - 4; k += reach) {
        var q = pointAt(pts, k), dir = dirAt(pts, k);
        s += '<path d="M' + f(q.x - dir.y * 9) + ' ' + f(q.y + dir.x * 9) + 'L' + f(q.x + dir.y * 9) + ' ' + f(q.y - dir.x * 9) + '" stroke="#FFFFFF" stroke-width="3.4"/>';
      }
    }
    // arrowhead
    var end = pts[pts.length - 1], d2 = dirAt(pts, total), ah = o.ghost ? 11 : 16;
    s += '<path d="M' + f(end.x - d2.x * ah - d2.y * ah * 0.7) + ' ' + f(end.y - d2.y * ah + d2.x * ah * 0.7) + 'L' + f(end.x) + ' ' + f(end.y) + 'L' + f(end.x - d2.x * ah + d2.y * ah * 0.7) + ' ' + f(end.y - d2.y * ah - d2.x * ah * 0.7) + '" stroke="' + col + '" stroke-width="' + (o.ghost ? 4 : 6.5) + '"' + (o.ghost ? ' stroke-opacity=".55"' : '') + '/>';
    if (o.attack) s += swordsG(end.x, end.y - 24, 0.9);
    else if (o.carry) s += sackG(end.x, end.y - 22, 0.8);
    return s + '</g>';
  }
  function pointAt(pts, d) { var acc = 0; for (var i = 1; i < pts.length; i++) { var L = seg(pts[i - 1], pts[i]); if (acc + L >= d) { var t = L ? (d - acc) / L : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; } acc += L; } return pts[pts.length - 1]; }
  function dirAt(pts, d) { var acc = 0; for (var i = 1; i < pts.length; i++) { var L = seg(pts[i - 1], pts[i]); if (acc + L >= d - 0.001 || i === pts.length - 1) { return L ? { x: (pts[i].x - pts[i - 1].x) / L, y: (pts[i].y - pts[i - 1].y) / L } : { x: 0, y: -1 }; } acc += L; } return { x: 0, y: -1 }; }
  function swordsG(x, y, k) {
    return '<g class="tr8-swords" transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + (k || 1) + ')" stroke-linecap="round">' +
      '<circle r="17" fill="#FF4A3D" stroke="#7A1610" stroke-width="2"/>' +
      '<path d="M-9 -9 L8 8 M9 -9 L-8 8" stroke="#FFFFFF" stroke-width="3.6"/><path d="M-11 3 L-3 11 M11 3 L3 11" stroke="#FFE3A0" stroke-width="3"/></g>';
  }
  function sackG(x, y, k) {
    return '<g class="tr8-sackmark" transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + (k || 1) + ')">' +
      '<circle r="17" fill="' + GOLD.c + '" stroke="' + GOLD.ink + '" stroke-width="2"/>' +
      '<path d="M-7 9 Q-11 -1 -3 -5 L-4 -9 Q0 -11 4 -9 L3 -5 Q11 -1 7 9 Q0 12 -7 9 Z" fill="#C9A26A" stroke="#6E5230" stroke-width="1.6"/></g>';
  }

  /** rings(o) → FIELD '<g>' the cannon range rings around the cannon: 333 / 500 / 666 tenths labelled 80 / 60 / 40 %.
   *  o = { at: {x,y} (engine), side ('p1' forward = up), radii, labels, aim: {x,y} (labels keep away from it) } */
  function rings(o) {
    o = o || {};
    var c = sp(o.at || { x: 300, y: 85 }), R = o.radii || [333, 500, 666], lab = o.labels || ['80%', '60%', '40%'], cols = [ACC.good, ACC.mid, ACC.bad];
    var up = sideOf(o.side) === 'p2' ? 1 : -1, s = '<g class="tr8-rings">';
    // soft fill bands so the accuracy zones read at a glance
    s += '<circle cx="' + f(c.x) + '" cy="' + f(c.y) + '" r="' + R[2] + '" fill="' + ACC.bad + '" opacity=".06"/>' +
      '<circle cx="' + f(c.x) + '" cy="' + f(c.y) + '" r="' + R[1] + '" fill="' + ACC.mid + '" opacity=".07"/>' +
      '<circle cx="' + f(c.x) + '" cy="' + f(c.y) + '" r="' + R[0] + '" fill="' + ACC.good + '" opacity=".08"/>';
    // label angle (deg from forward): on the field, as far from the aim direction as possible
    var cand = [-35, 35, -60, 60, 0, -85, 85], aimAng = null;
    if (o.aim) { var t = sp(o.aim), dx0 = t.x - c.x, dy0 = (t.y - c.y) * up; aimAng = Math.atan2(dx0, dy0) * 180 / Math.PI; }
    var angFor = function (rr) {  // per ring: the candidate on the field farthest from the aim (default: first that fits)
      var pick = cand.filter(function (deg) { var q = labelAt(c, rr, deg, up); return q.x >= 34 && q.x <= 566 && q.y >= 22 && q.y <= 978; });
      if (aimAng != null) pick.sort(function (a, b) { return Math.abs(b - aimAng) - Math.abs(a - aimAng); });
      return pick.length ? pick[0] : 0;
    };
    for (var i = 0; i < 3; i++) {
      s += '<circle cx="' + f(c.x) + '" cy="' + f(c.y) + '" r="' + R[i] + '" fill="none" stroke="#14240E" stroke-opacity=".35" stroke-width="6"/>' +
        '<circle cx="' + f(c.x) + '" cy="' + f(c.y) + '" r="' + R[i] + '" fill="none" stroke="' + cols[i] + '" stroke-width="3.2" stroke-dasharray="14 8" class="tr8-ring-' + i + '"/>';
    }
    for (i = 0; i < 3; i++) {
      var q = labelAt(c, R[i], angFor(R[i]), up);
      s += '<g class="tr8-ring-label" transform="translate(' + f(q.x) + ' ' + f(q.y) + ')"><rect x="-26" y="-15" width="52" height="30" rx="15" fill="' + cols[i] + '" stroke="#14240E" stroke-width="2"/>' +
        '<text y="8" text-anchor="middle" font-family="Rubik,Arial Black,system-ui,sans-serif" font-weight="900" font-size="22" fill="#FFFFFF" stroke="#14240E" stroke-width="3" paint-order="stroke">' + esc(lab[i]) + '</text></g>';
    }
    return s + '</g>';
  }

  function labelAt(c, r, deg, up) { var a = deg * Math.PI / 180; return { x: c.x + Math.sin(a) * r, y: c.y + up * Math.cos(a) * r }; }

  /** aim(o) → FIELD '<g>' the slingshot arrow from the barrel to the aim point + the reticle with live % and the accuracy
   *  ring (spread grows as p drops). o = { from: {x,y}, to: {x,y} (engine), p (0..100), locked: bool, label ('62%') } */
  function aim(o) {
    o = o || {};
    var a = sp(o.from || { x: 300, y: 85 }), b = sp(o.to || { x: 300, y: 410 }), p = o.p == null ? 60 : o.p;
    var col = accColor(p), L = seg(a, b) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, nx = -uy, ny = ux;
    var gid = uid('a'), head = 30, w0 = 4, w1 = 11, hx = b.x - ux * (head + 14), hy = b.y - uy * (head + 14);
    var s = '<g class="tr8-aim tr8-acc-' + accKey(p) + (o.locked ? ' is-locked' : '') + '">' +
      '<defs><linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(hx) + '" y2="' + f(hy) + '">' +
      '<stop offset="0" stop-color="#FFFFFF" stop-opacity=".25"/><stop offset=".55" stop-color="' + col + '" stop-opacity=".85"/><stop offset="1" stop-color="' + col + '"/></linearGradient></defs>';
    var poly = function (k) {
      var ww0 = w0 + k, ww1 = w1 + k, hh = head + k * 1.4, hw = 24 + k * 1.4;
      return 'M' + f(a.x + nx * ww0) + ' ' + f(a.y + ny * ww0) + 'L' + f(hx + nx * ww1) + ' ' + f(hy + ny * ww1) + 'L' + f(hx + nx * hw) + ' ' + f(hy + ny * hw) +
        'L' + f(hx + ux * hh) + ' ' + f(hy + uy * hh) + 'L' + f(hx - nx * hw) + ' ' + f(hy - ny * hw) + 'L' + f(hx - nx * ww1) + ' ' + f(hy - ny * ww1) + 'L' + f(a.x - nx * ww0) + ' ' + f(a.y - ny * ww0) + 'Z';
    };
    s += '<path d="' + poly(3) + '" fill="#14240E" opacity=".38"/><path d="' + poly(0) + '" fill="url(#' + gid + ')" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round" class="tr8-aim-arrow"/>';
    s += reticleG(b.x, b.y, p, o.locked, o.label);
    return s + '</g>';
  }
  function reticleG(x, y, p, locked, label) {
    var col = accColor(p), spread = 16 + (100 - p) * 0.55;
    var s = '<g class="tr8-reticle' + (locked ? ' is-locked' : '') + '" transform="translate(' + f(x) + ' ' + f(y) + ')">' +
      '<circle r="' + f(spread) + '" fill="' + col + '" fill-opacity=".14" stroke="' + col + '" stroke-width="2.4" stroke-dasharray="5 5" class="tr8-spread"/>' +
      '<g class="tr8-ret-cross"><circle r="13" fill="none" stroke="#FFFFFF" stroke-width="3.4"/><circle r="13" fill="none" stroke="' + col + '" stroke-width="2"/>' +
      '<path d="M0 -22 V-8 M0 8 V22 M-22 0 H-8 M8 0 H22" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M0 -21 V-9 M0 9 V21 M-21 0 H-9 M9 0 H21" stroke="' + col + '" stroke-width="1.8" stroke-linecap="round"/></g>';
    if (locked) s += '<g class="tr8-lock"><path d="M-30 -20 v-10 h10 M30 -20 v-10 h-10 M-30 20 v10 h10 M30 20 v10 h-10" stroke="#FFFFFF" stroke-width="4" fill="none" stroke-linecap="round"/></g>';
    var txt = label != null ? label : Math.round(p) + '%';
    s += '<g transform="translate(0 ' + f(-spread - 22) + ')"><rect x="-32" y="-17" width="64" height="32" rx="16" fill="' + col + '" stroke="#14240E" stroke-width="2.4"/>' +
      '<text y="8" text-anchor="middle" font-family="Rubik,Arial Black,system-ui,sans-serif" font-weight="900" font-size="23" fill="#FFFFFF" stroke="#14240E" stroke-width="3" paint-order="stroke">' + esc(txt) + '</text></g>';
    return s + '</g>';
  }
  /** reticle(o) → FIELD '<g>' alone (the tap-cannon-then-tap-target fallback). o = { at, p, locked, label } */
  function reticle(o) { o = o || {}; var b = sp(o.at || { x: 300, y: 500 }); return reticleG(b.x, b.y, o.p == null ? 60 : o.p, o.locked, o.label); }

  /** impact(o) → FIELD '<g>' at an engine point. kind: 'hit' (burst + dust), 'miss' (crater + dirt), 'splash' (moat water),
   *  'smoke' (muzzle smoke). The CSS animates .tr8-fx-* once (≈600 ms); remove the node afterwards. */
  function impact(o) {
    o = o || {}; var c = sp(o.at || { x: 300, y: 500 }), k = o.kind || 'hit', s = '<g class="tr8-fx tr8-fx-' + k + '" transform="translate(' + f(c.x) + ' ' + f(c.y) + ')"><g class="tr8-fx-in">';
    if (k === 'hit') {
      s += '<path d="M0 -34 L8 -12 L30 -18 L14 -2 L32 12 L9 10 L4 32 L-5 11 L-28 18 L-13 0 L-30 -14 L-8 -11 Z" fill="#FFB238" stroke="#B5451B" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M0 -18 L5 -6 L16 -8 L8 1 L15 10 L3 6 L0 16 L-4 6 L-14 9 L-7 0 L-15 -8 L-4 -6 Z" fill="#FFF3B0"/>' +
        '<g fill="#8D7A5E" opacity=".75"><circle cx="-30" cy="22" r="6"/><circle cx="30" cy="24" r="5"/><circle cx="-6" cy="34" r="4.5"/></g>';
    } else if (k === 'miss') {
      s += '<ellipse cx="0" cy="4" rx="22" ry="12" fill="#6E5236" opacity=".85"/><ellipse cx="0" cy="2" rx="14" ry="7" fill="#3E2C1C"/>' +
        '<g fill="#7C5E3E"><circle cx="-26" cy="-8" r="4"/><circle cx="24" cy="-12" r="3.5"/><circle cx="-12" cy="-20" r="3"/><circle cx="14" cy="-24" r="2.6"/><circle cx="30" cy="6" r="3"/></g>' +
        '<g fill="#B9B3A6" opacity=".6"><circle cx="-8" cy="-14" r="9"/><circle cx="8" cy="-18" r="7"/></g>';
    } else if (k === 'splash') {
      s += '<ellipse cx="0" cy="6" rx="26" ry="10" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".8"/>' +
        '<path d="M-14 4 Q-18 -22 -8 -30 M0 2 Q0 -30 4 -38 M14 4 Q20 -20 12 -30" stroke="#BDE8FA" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<g fill="#E6F7FF"><circle cx="-8" cy="-32" r="4"/><circle cx="4" cy="-40" r="4.5"/><circle cx="12" cy="-32" r="3.5"/><circle cx="-22" cy="-8" r="3"/><circle cx="24" cy="-6" r="3"/></g>';
    } else {
      s += '<g fill="#D6D2CA"><circle cx="0" cy="0" r="14" opacity=".9"/><circle cx="-12" cy="-10" r="10" opacity=".8"/><circle cx="12" cy="-12" r="11" opacity=".75"/><circle cx="2" cy="-24" r="9" opacity=".6"/></g>' +
        '<circle cx="0" cy="4" r="7" fill="#FFB238" opacity=".85"/>';
    }
    return s + '</g></g>';
  }
  /** ball(o) → FIELD '<g>' a cannonball at an engine point (the UI animates its arc by transform). */
  function ball(o) { o = o || {}; var c = sp(o.at || { x: 300, y: 300 }), r = o.r || 8; return '<g class="tr8-ball" transform="translate(' + f(c.x) + ' ' + f(c.y) + ')"><circle r="' + r + '" fill="#23262B" stroke="#000000" stroke-width="1.5"/><circle cx="' + f(-r * 0.35) + '" cy="' + f(-r * 0.35) + '" r="' + f(r * 0.3) + '" fill="#FFFFFF" opacity=".55"/></g>'; }

  /** flag(o) → FIELD '<g>' the «castle captured» flag planted at an engine point, with a burst ring (CSS once).
   *  o = { at, side, white: bool (guards surrender) } */
  function flag(o) {
    o = o || {}; var c = sp(o.at || { x: 300, y: 500 });
    if (o.white) {
      return '<g class="tr8-flagplant tr8-white" transform="translate(' + f(c.x) + ' ' + f(c.y) + ')">' +
        '<path d="M0 0 V-46" stroke="#5B4A36" stroke-width="3" stroke-linecap="round"/><g class="tr8-flag-cloth"><path d="M2 -46 Q14 -50 26 -44 Q34 -40 42 -44 L42 -26 Q34 -22 26 -26 Q14 -32 2 -28 Z" fill="#FFFFFF" stroke="#9C9586" stroke-width="1.6"/></g></g>';
    }
    return '<g class="tr8-flagplant tr8-' + sideOf(o.side) + '" transform="translate(' + f(c.x) + ' ' + f(c.y) + ')">' +
      '<circle r="34" fill="none" stroke="' + pal(o.side).hi + '" stroke-width="4" class="tr8-burst"/>' +
      '<ellipse cx="0" cy="2" rx="10" ry="4" fill="#14240E" opacity=".3"/>' + flagShape(0, 0, o.side, 1.6, 'tr8-big-flag') + '</g>';
  }

  /** overlay(fragments, o) → wraps FIELD '<g>' fragments into an '<svg viewBox="0 0 600 1000">' that sits exactly over the
   *  field svg (pointer-events: none). */
  function overlay(frags, o) {
    o = o || {};
    var inner = Array.isArray(frags) ? frags.join('') : String(frags || '');
    return '<svg ' + XMLNS + ' class="tr8-svg tr8-overlay" width="' + (o.width != null ? o.width : '100%') + '" height="' + (o.height != null ? o.height : '100%') +
      '" viewBox="0 0 600 1000" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + inner + '</svg>';
  }

  /* ------------------------------------------------------------------ PIXEL: badges, cursors, flyers, banners */
  /** badge(kind, n, o) — odds plate badges: 'sword' (attack joiner) · 'shield' (defence joiner) · 'spear' (spear wall) ·
   *  'cover' (−15 % in walls) · 'terrain' (castle / isle bonus) · 'castle'. n → count digit. */
  function badge(kind, n, o) {
    o = o || {}; var s = o.size || 26, g = '';
    var bg = { sword: '#E8513D', shield: '#3A7BEA', spear: '#8A5A34', cover: '#6B7280', terrain: '#2FBF6A', castle: '#9C6ADE' }[kind] || '#6B7280';
    g += '<circle cx="16" cy="16" r="14.5" fill="' + bg + '" stroke="' + INK + '" stroke-width="2"/>';
    if (kind === 'sword') g += '<path d="M9 23 L22 10 M20 8 L24 8 L24 12 M8 20 L12 24 M7 25 L9 23" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" fill="none"/>';
    else if (kind === 'shield') g += '<path d="M16 7 L24 10 V16 Q24 23 16 26 Q8 23 8 16 V10 Z" fill="#FFFFFF"/><path d="M16 10 V23" stroke="' + bg + '" stroke-width="2"/>';
    else if (kind === 'spear') g += '<path d="M10 26 L10 9 M16 26 L16 7 M22 26 L22 9" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><path d="M8 11 l2 -5 l2 5 Z M14 9 l2 -5 l2 5 Z M20 11 l2 -5 l2 5 Z" fill="#E5E7EB"/>';
    else if (kind === 'cover') g += '<path d="M7 24 V12 H11 V9 H14 V12 H18 V9 H21 V12 H25 V24 Z" fill="#FFFFFF"/><rect x="14" y="17" width="4" height="7" fill="' + bg + '"/>';
    else if (kind === 'castle') g += '<path d="M7 25 V13 L10 10 L13 13 V16 H19 V13 L22 10 L25 13 V25 Z" fill="#FFFFFF"/>';
    else g += '<path d="M5 24 L12 13 L16 18 L20 11 L27 24 Z" fill="#FFFFFF"/>';
    if (n != null) g += numBadge(26, 7, 6.5, n, INK, INK, 'tr8-badge-n');
    return svg(s, s, '0 0 34 34', 'tr8-svg tr8-badge tr8-badge--' + kind, '<g transform="translate(1 1)">' + g + '</g>', ' aria-hidden="true"');
  }
  /** cursor(kind, o) — drag cursors: 'swords' (attack target) · 'sack' (unload at home) · 'move'. */
  function cursor(kind, o) {
    o = o || {}; var s = o.size || 40, g;
    if (kind === 'swords') g = swordsG(20, 20, 1.05);
    else if (kind === 'sack') g = sackG(20, 20, 1.05);
    else g = '<circle cx="20" cy="20" r="16" fill="#FFFFFF" fill-opacity=".9" stroke="' + INK + '" stroke-width="2"/><path d="M20 9 V31 M9 20 H31 M20 9 l-4 4 M20 9 l4 4 M20 31 l-4 -4 M20 31 l4 -4 M9 20 l4 -4 M9 20 l4 4 M31 20 l-4 -4 M31 20 l-4 4" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round" fill="none"/>';
    return svg(s, s, '0 0 40 40', 'tr8-svg tr8-cursor tr8-cursor--' + kind, g, ' aria-hidden="true"');
  }
  /** coinFly(o) — the «+n» gold flyer (PIXEL). o = { n, size } */
  function coinFly(o) {
    o = o || {}; var n = o.n == null ? '' : '+' + o.n, s = o.size || 44;
    return svg(s * 1.6, s, '0 0 70 44', 'tr8-svg tr8-coinfly', coin(18, 22, 13, null) + '<text x="36" y="30" font-family="Rubik,Arial Black,system-ui,sans-serif" font-weight="900" font-size="22" fill="' + GOLD.c + '" stroke="' + INK + '" stroke-width="4" paint-order="stroke">' + esc(n) + '</text>', ' aria-hidden="true"');
  }
  /** stamp(kind, text, o) — the big «ПОПАЛ / МИМО» stamp (PIXEL). kind 'hit'|'miss'; text from i18n (tr.hit / tr.miss). */
  function stamp(kind, text, o) {
    o = o || {}; var w = o.width || 150, hit = kind === 'hit', c = hit ? '#E8513D' : '#6B7280';
    return svg(w, w * 0.42, '0 0 150 63', 'tr8-svg tr8-stamp tr8-stamp--' + (hit ? 'hit' : 'miss'),
      '<g transform="rotate(-8 75 31)"><rect x="8" y="9" width="134" height="45" rx="10" fill="#FFFFFF" fill-opacity=".92" stroke="' + c + '" stroke-width="5"/>' +
      '<rect x="14" y="15" width="122" height="33" rx="6" fill="none" stroke="' + c + '" stroke-width="1.6" stroke-dasharray="4 3"/>' +
      '<text x="75" y="42" text-anchor="middle" font-family="Rubik,Arial Black,system-ui,sans-serif" font-weight="900" font-size="27" letter-spacing="1" fill="' + c + '">' + esc(text) + '</text></g>', ' aria-hidden="true"');
  }
  /** banner(kind, text, o) — ribbon for 'walls' (Camp walls crack) · 'drums' (last turns) · 'overtime' · 'gold' · 'castle'. */
  function banner(kind, text, o) {
    o = o || {}; var w = o.width || 300;
    var c = { walls: ['#8A5A34', '#5A3A1E'], drums: ['#9C6ADE', '#5B2E9E'], overtime: ['#E8513D', '#8E2216'], gold: ['#F2B52B', '#9A6510'], castle: ['#2FBF6A', '#14703B'] }[kind] || ['#6B7280', '#374151'];
    var icon = kind === 'walls' ? '<path d="M-10 6 V-4 H-6 V-8 H-2 V-4 H2 V-8 H6 V-4 H10 V6 Z" fill="#FFFFFF"/><path d="M-3 -4 l2 4 l-2 3 l3 3" stroke="' + c[1] + '" stroke-width="1.6" fill="none"/>'
      : kind === 'drums' ? '<ellipse cx="0" cy="-3" rx="9" ry="4" fill="#FFFFFF"/><path d="M-9 -3 V5 Q0 10 9 5 V-3" fill="#FFFFFF" fill-opacity=".8"/><path d="M-6 -12 L-1 -5 M6 -12 L1 -5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>'
      : kind === 'gold' ? coin(0, 0, 9, null) : kind === 'castle' ? '<path d="M-10 8 V-2 L-6 -6 L-2 -2 V0 H2 V-2 L6 -6 L10 -2 V8 Z" fill="#FFFFFF"/>'
      : '<circle r="9" fill="none" stroke="#FFFFFF" stroke-width="2.4"/><path d="M0 -5 V0 L4 3" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" fill="none"/>';
    return svg(w, w * 0.2, '0 0 300 60', 'tr8-svg tr8-banner tr8-banner--' + esc(kind),
      '<path d="M4 14 L24 14 L24 50 L4 50 L14 32 Z M296 14 L276 14 L276 50 L296 50 L286 32 Z" fill="' + c[1] + '"/>' +
      '<rect x="18" y="6" width="264" height="40" rx="8" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="3"/>' +
      '<path d="M24 12 H276" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="2"/>' +
      '<g transform="translate(46 26)">' + icon + '</g>' +
      '<text x="160" y="34" text-anchor="middle" font-family="Rubik,Arial Black,system-ui,sans-serif" font-weight="900" font-size="20" fill="#FFFFFF" stroke="' + c[1] + '" stroke-width="3" paint-order="stroke">' + esc(text) + '</text>', ' aria-hidden="true"');
  }
  /** shopIcon(type, o) — the shop tray tile art: 'foot'|'horse'|'cart'|'cannon' in the side's colours (no portrait). */
  function shopIcon(type, o) {
    o = o || {}; var p = pal(o.side), s = o.size || 44, g;
    if (type === 'horse') g = horseShape(p, o.coat);
    else if (type === 'cart') { var cu = cultureOf(o.army || o.culture); g = cu === 'in' ? cartIN(p) : cu === 'cn' ? cartCN(p) : cartJP(p); }
    else if (type === 'cannon') g = cannonShape(p, {});
    else g = '<circle cx="32" cy="22" r="10" fill="#F1D3B0" stroke="' + INK + '" stroke-width="1.4"/><path d="M20 22 Q32 4 44 22 Z" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1.4"/>' +
      '<path d="M16 58 Q16 36 32 34 Q48 36 48 58 Z" fill="' + p.c + '" stroke="' + p.lo + '" stroke-width="1.6"/><path d="M50 60 L50 10" stroke="#6E5A3C" stroke-width="2.6" stroke-linecap="round"/><path d="M47 14 l3 -9 l3 9 Z" fill="#C9CED4" stroke="#4B5158" stroke-width="1"/>';
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-shop tr8-shop--' + type + ' tr8-' + sideOf(o.side), g, ' aria-hidden="true"');
  }

  /* ------------------------------------------------------------------ helpers for the UI */
  function setBase(b) { base = b == null ? '' : String(b); return base; }
  function getBase() { return base; }
  /** el(html) → Element (browser only): parse one builder string into a node. */
  function el(html) {
    if (typeof document === 'undefined') return null;
    var t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstChild;
  }
  /** toPx(x, y, box) → screen px of an engine point inside a field box { left, top, width, height } (letterboxed, uniform). */
  function toPx(x, y, box) {
    var s = Math.min(box.width / 60, box.height / 100), w = 60 * s, h = 100 * s;
    var left = box.left + (box.width - w) / 2, top = box.top + (box.height - h) / 2;
    return { x: left + x / 10 * s, y: top + (100 - y / 10) * s, s: s };
  }

  var api = {
    VERSION: 1, SIZE: SIZE, PAL: PAL, ISLANDS: ISLANDS, CROP: CROP, NPC_SKIN: NPC_SKIN,
    // field space
    field: field, island: island, camp: camp, path: path, rings: rings, aim: aim, reticle: reticle, impact: impact, ball: ball, flag: flag, overlay: overlay,
    // pixel space
    token: token, guard: guard, cart: cartArt, cannon: cannonArt, horse: horseArt, goldChip: goldChip, sack: sack, chest: chest, pile: pile,
    ring: ring, badge: badge, cursor: cursor, coinFly: coinFly, stamp: stamp, banner: banner, shopIcon: shopIcon,
    // helpers
    artFor: artFor, culture: cultureOf, setBase: setBase, getBase: getBase, el: el, toPx: toPx, Y: Y, accColor: accColor, goldLevel: goldLevel
  };
  return { art8: api };
});
