/* art-treasure.js — V8 «Сокровища» / Treasure art (BC.art8), v2 (owner correction #1: minimal, calm, full figures).
 *
 * Look: a soft green field with barely-there tiles, raised grassy mounds for the three islands (a minimal castle on the big
 * one, a wooden watchtower on each small one, gold piles by gold left), two low Camps with a team pavilion. Units are the
 * game's FULL-BODY cutout figures (assets/cut/*.webp) standing on a soft blurred ground shadow — no portrait circles, no
 * coloured rings, no outlines around figures or forts, no moats, no dashed lines, no "men" badges. Team identity = a small
 * team-coloured pennant on the figure's back + enemy figures mirrored + a faint team tint in the shadow. Selection = lift and
 * scale (CSS) + a soft light pool under the feet. The token's own HP bar (a tiny 2–4 segment bar) shows only when wounded in a
 * fight; ADDENDUM 27 C: the field screen draws its own always-on thin HP bar under every figure (HTML, css/treasure-life.css)
 * and lays the head flag's cloth over the token as its own HTML box (tokenParts + o.flagLayer) so it flutters cheaply.
 * Cavalry = rider figures (Japanese horse riders, Indian elephant riders). Carts = a minimal ox (JP/CN) or elephant (IN)
 * cart with 4 small faces of 4 different infantry peeking over the rail. Cannons = a minimal cannon + one infantry gunner.
 * Cannon aim = one thin faint line + a small reticle with a single %, optional faint ticks at 1/3 · 1/2 · 2/3.
 *
 * Two coordinate spaces:
 *   FIELD  — builders that take engine coordinates (integer tenths, x ∈ [0, 600], y ∈ [0, 1000], y = 0 is p1's back edge at
 *            the BOTTOM of the screen). They return a '<g>' fragment drawn in an SVG whose viewBox is "0 0 600 1000"
 *            (y is flipped inside: svgY = 1000 − y). field() and overlay() return the whole '<svg>'.
 *            The screen maps the viewBox uniformly (s = min(W/60, H/100)), so preserveAspectRatio="xMidYMid meet" is right.
 *   PIXEL  — unit tokens, chips, badges, cursors, flyers: standalone '<svg width=size height=size viewBox="0 0 64 64">'
 *            strings for DOM elements positioned by transform (the UI's job). The token is centred on the unit point; the
 *            figure's feet stand at y ≈ 60 of 64 and tall figures overflow the top a little (overflow: visible). For a
 *            correct 3/4 overlap the UI should stack tokens by screen y (z-index = y).
 *
 * Colours: terrain colours are written twice — a fallback presentation attribute (works with no CSS) plus a class that
 * css/treasure-art.css re-themes (.tr8-dusk / [data-theme="dark"] / .tr8-theme-auto + prefers-color-scheme).
 * Cheap on phones: flat fills + a few gradients (shadows are pre-blurred radial gradients), no SVG filters, no blur;
 * animations only on transform/opacity (CSS classes, all stopped under prefers-reduced-motion).
 *
 * V9 «Экономика и командование» (OWNER-FIX-2 ADDENDUM 29): FIELD forest(o) / forestParts(o) (a clump of crowns = the fog
 * area, with a translucent canopy layer for over own units), village(o) (bread) and rice(o) (rice) — capture points with the
 * holder's pennant and a capture ring — and laneLines() (thirds); PIXEL resIcon(kind, size) (gold / bread / rice),
 * starBadge(size) (a merged group's General) and whoosh(size) (the group-drop dust puff). The towers show their GUNNER on the
 * platform; the Ставка has ONE cannon of its own at the General (hqGunAt / towerGunAt give the muzzles for shot FX).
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
  var FONT = 'Rubik,Arial Black,system-ui,sans-serif';
  var INK = '#1B2A14';
  var PAL = {
    p1: { c: '#3D7BF0', hi: '#9CC2FF', lo: '#2453B8', sh: '#1A3C98' },   // sh = the team tint of the soft ground shadow
    p2: { c: '#EE5544', hi: '#FFB2A6', lo: '#B5302A', sh: '#8E1E14' },
    npc: { c: '#F3EAD3', hi: '#FFFFFF', lo: '#C9BC9A', sh: '#33363A' }
  };
  var GOLD = { c: '#FFC93C', hi: '#FFE89A', lo: '#D9961F', dk: '#A86A12', ink: '#6B4300' };
  var T = {   // day terrain + buildings (classes re-theme them at dusk)
    top: '#A6D46E', topHi: '#C2E68C', cliff: '#B08758', cliffLo: '#8A6540', sand: '#EBD9A8', sandLo: '#D7BF86',
    stone: '#F3EAD8', stoneTop: '#FFFBF2', stoneSh: '#DCCDB0', open: '#5C4535',
    roof: '#D9573F', roofSh: '#B0412F',
    wood: '#B98149', woodSh: '#8E5D31', woodHi: '#D9A266', woodDk: '#5F3F22', pole: '#5B4631'
  };
  var ACC = { good: '#33C46F', mid: '#F5B731', bad: '#F05A45' };
  var ACC_TXT = { good: '#9DF5B9', mid: '#FFE08A', bad: '#FFAE9F' };
  /* default token size (px) per type. r3 (OWNER-FIX-2 ADDENDUM 5): the on-field figures are scaled DOWN ~1.5–2× so the
     compact low formation fits with breathing room — recommended TREASURE_V8.UI.tokenPx { foot: 30, archer: 30, horse: 40,
     cannon: 34, camp: 46, gate: 32 }. Buy/shop tiles keep BIG figures (they pass their own size). cart/guard remain only as
     dead builders for a clean partial merge — the single BASH BATTLE mode no longer deploys them. */
  var SIZE = { foot: 30, archer: 30, horse: 40, cart: 44, cannon: 34, guard: 34, general: 42, camp: 46, gate: 32,
    shield: 48, mortar: 42, skirmisher: 44 };   // V10 (ADDENDUM 30 §2): tokenPx of the three new troop types
  /* the standard islands (contract §2.1) — used when field() is called without o.islands */
  var ISLANDS = [
    { id: 'big', x: 300, y: 500, r: 80, gold: 14, max: 14, owner: 'npc' },
    { id: 'w', x: 90, y: 500, r: 55, gold: 8, max: 8, owner: 'npc' },
    { id: 'e', x: 510, y: 500, r: 55, gold: 8, max: 8, owner: 'npc' }
  ];
  /* cutout art: [imgW, imgH, head centre x fraction, head centre y fraction, head height fraction]. The images are tightly
     cropped (feet on the bottom edge). Head numbers are used to crop the 4 faces peeking out of a cart. Unknown → DEF_CROP. */
  var DEF_CROP = [300, 370, 0.48, 0.19, 0.40];
  var CROP = {
    'china-bishop': [383, 384, 0.50, 0.17, 0.36], 'china-king': [354, 384, 0.49, 0.19, 0.40], 'china-knight': [276, 384, 0.55, 0.16, 0.34],
    'china-pawn': [191, 384, 0.50, 0.22, 0.32], 'china-knight-r': [276, 293, 0.55, 0.21, 0.44], 'china-queen': [314, 384, 0.45, 0.26, 0.38], 'china-rook': [297, 384, 0.47, 0.28, 0.42],
    'in-archer': [292, 368, 0.42, 0.29, 0.40], 'in-bhairav': [325, 329, 0.46, 0.21, 0.42], 'in-brute': [325, 329, 0.46, 0.21, 0.42],
    'in-elephant-rider': [330, 363, 0.50, 0.15, 0.30], 'in-elephant': [261, 358, 0.52, 0.12, 0.26], 'in-king': [307, 367, 0.50, 0.19, 0.40],
    'in-mace-warrior': [313, 368, 0.55, 0.29, 0.40], 'in-queen': [179, 364, 0.56, 0.17, 0.34], 'in-spear-maiden': [276, 370, 0.51, 0.25, 0.33],
    'in-warrior': [300, 345, 0.52, 0.30, 0.39], 'jp-archer': [303, 358, 0.43, 0.29, 0.40], 'jp-ashigaru': [336, 348, 0.46, 0.34, 0.41],
    'jp-cavalry-shingen': [303, 368, 0.48, 0.15, 0.32], 'jp-dark-samurai': [317, 345, 0.45, 0.31, 0.44], 'jp-fortress-general': [301, 366, 0.46, 0.20, 0.40],
    'jp-ieyasu-alt': [288, 365, 0.47, 0.19, 0.40], 'jp-kabuto-warlord': [280, 370, 0.47, 0.21, 0.40], 'jp-king': [271, 363, 0.46, 0.19, 0.40],
    'jp-musashi-hideyoshi': [334, 347, 0.44, 0.21, 0.42], 'jp-queen': [340, 320, 0.40, 0.22, 0.42], 'jp-rider': [245, 329, 0.46, 0.14, 0.28],
    'jp-ronin-kenshin': [276, 335, 0.42, 0.20, 0.42], 'jp-shogun-ieyasu': [280, 370, 0.49, 0.19, 0.40], 'jp-young-samurai': [351, 370, 0.46, 0.27, 0.40],
    /* owner V10 set5: the sent clan cutouts (arquebusier, elite samurai, warrior monk, ashigaru spear, bow) — 360 px tall */
    'jp-arquebus': [249, 360, 0.47, 0.27, 0.42], 'jp-samurai': [212, 360, 0.47, 0.25, 0.43], 'jp-sohei': [273, 360, 0.46, 0.24, 0.42],
    'jp-yari': [236, 360, 0.47, 0.26, 0.42], 'jp-yumi': [208, 360, 0.44, 0.27, 0.41],
    'npc-monk': [233, 384, 0.47, 0.18, 0.36], 'npc-robber': [231, 384, 0.46, 0.18, 0.36], 'npc-speller': [208, 384, 0.54, 0.18, 0.36],
    'npc-thief': [266, 384, 0.56, 0.18, 0.36], 'npc-thug': [322, 384, 0.52, 0.19, 0.38]
  };
  var CULTURE = { tokugawa: 'jp', maurya: 'in', china: 'cn' };
  var FALLBACK_ART = { jp: 'assets/cut/jp-ashigaru.webp', in: 'assets/cut/in-warrior.webp', cn: 'assets/cut/china-pawn.webp' };
  var NPC_SKIN = { big: 'npc-thug', w: 'npc-robber', e: 'npc-monk' };
  var NPC_CREW = ['npc-thug', 'npc-robber', 'npc-thief', 'npc-monk'];
  /* cavalry = rider figures only (owner: horse riders for Japan, elephant riders for India) */
  /* r2: every rider stands on the ground with only the soft shadow, in the stylised high-detail look of the other figures —
     the plinth / rock cutouts are swapped: the low-poly samurai on a rock → the stylised horse rider, the elephant on rocks → the
     detailed war elephant, the Shu rider → its copy with the rock plinth cut away (assets/cut/china-knight-r.webp) */
  var RIDER = { jp: ['jp-rider'], in: ['in-elephant'], cn: ['china-knight-r'] };
  /* archers (OWNER-FIX-2 #7 / ADDENDUM 5): a ranged foot unit of its own, drawn with the archer cutout of the culture */
  var ARCHER = { jp: 'jp-archer', in: 'in-archer', cn: 'china-queen' };
  var RIDER_SWAP = { 'jp-cavalry-shingen': 'jp-rider', 'in-elephant-rider': 'in-elephant', 'china-knight': 'china-knight-r' };
  var LIGHT_RIDER = { jp: 'jp-cavalry-shingen', in: 'in-elephant-rider', cn: 'china-knight' };
  var IS_RIDER = { 'jp-rider': 1, 'jp-cavalry-shingen': 1, 'in-elephant-rider': 1, 'in-elephant': 1, 'china-knight': 1, 'china-knight-r': 1 };
  /** riderArt(name) → the art key a rider of that art is drawn with (plinth-free, one style) */
  function riderArt(n) { return RIDER_SWAP[n] || n; }
  /* one art style per field: the two faceted low-poly infantry cutouts are drawn as stylised ones of the same culture */
  var FOOT_SWAP = { 'jp-ronin-kenshin': 'jp-kabuto-warlord', 'china-bishop': 'china-rook' };
  function footArt(n) { return FOOT_SWAP[n] || n; }
  /* four DIFFERENT infantry per culture: the faces in a cart, the fallback foot / gunner art */
  var CREW = { jp: ['jp-ashigaru', 'jp-young-samurai', 'jp-archer', 'jp-kabuto-warlord'], in: ['in-warrior', 'in-spear-maiden', 'in-archer', 'in-mace-warrior'],
    cn: ['china-rook', 'china-queen', 'china-pawn', 'china-king'] };
  /* owner V10 set5: the sent clan cutouts replace the code-drawn RT «players» where a culture has one — grenadier = arquebusier,
     skirmisher = yumi bow, shield = sohei monk. mortar keeps its drawn device (no humanoid cutout). Other cultures have no sent
     cutout yet, so they keep the drawn fallback (no regression). rtCut(type, army) → the cutout art name, or null. */
  // owner: India's code-drawn arquebusier / skirmisher / monk are replaced by real cutouts never used before (a red-turban
  // musketeer, a scarf raider, the Rook brute); China's drawn monk by its Rook
  var RT_CUT = { grenadier: { jp: 'jp-arquebus' }, skirmisher: { jp: 'jp-yumi' }, shield: { jp: 'jp-sohei' } };
  // owner COMMANDER «за индусов бегут нарисованные персонажи — замени»: in COMMANDER (setCmdArt(true)) India's arquebusier /
  // skirmisher / monk get cutouts never used before; the plain mode keeps its code-drawn figures
  var CMD_CUT = { grenadier: { in: 'npc-robber' }, skirmisher: { in: 'npc-thief' }, shield: { in: 'in-brute', cn: 'china-rook' } }, CMD_ART = false;
  function setCmdArt(on) { CMD_ART = !!on; }
  // COMMANDER IV: the shield type is the chess ROOK — a slow armoured tank drawn as each army's Rook piece (setRook(true))
  var ROOK = { jp: 'jp-fortress-general', in: 'in-brute', cn: 'china-rook' }, ROOK_ON = false;
  function setRook(on) { ROOK_ON = !!on; }
  function rtCut(type, army) { if (ROOK_ON && type === 'shield') return ROOK[cultureOf(army)] || null; var c = cultureOf(army), m = RT_CUT[type], k = CMD_ART && CMD_CUT[type]; return (k && k[c]) || (m && m[c]) || null; }

  var base = '';               // asset URL prefix (the preview page lives in tools/ → setBase('../'))
  var seq = 0;
  function uid(p) { seq = (seq + 1) % 2147483647; return 'tr8' + p + seq.toString(36); }
  function f(v) { return String(Math.round(v * 10) / 10); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function Y(y) { return FH - y; }
  /* the field's horizontal stretch (round 1: a phone wider than 60 : 100 fills its width): engine x maps to x · AX in the
     viewBox ("0 0 600·AX 1000"); shapes (islands, figures, FX) keep their proportions, only positions spread */
  var AX = 1;
  function XS(x) { return x * AX; }
  function setAspect(a) { a = +a; AX = isFinite(a) && a > 0 ? Math.max(0.8, Math.min(1.4, a)) : 1; return AX; }
  function sideOf(s) { return s === 'p2' ? 'p2' : s === 'npc' ? 'npc' : 'p1'; }
  function pal(s) { return PAL[sideOf(s)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function accColor(p) { return p >= 70 ? ACC.good : p >= 50 ? ACC.mid : ACC.bad; }
  function accKey(p) { return p >= 70 ? 'good' : p >= 50 ? 'mid' : 'bad'; }
  function cultureOf(army) { return CULTURE[army] || (army === 'jp' || army === 'cn' || army === 'in' ? army : 'jp'); }
  function hash(s) { s = String(s == null ? '' : s); var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function svg(w, h, vb, cls, inner, extra) {
    return '<svg ' + XMLNS + ' class="' + cls + '" width="' + f(w) + '" height="' + f(h) + '" viewBox="' + vb + '"' + (extra || '') + '>' + inner + '</svg>';
  }
  function txt(x, y, size, fill, s, o) {
    o = o || {};
    return '<text x="' + f(x) + '" y="' + f(y) + '" text-anchor="' + (o.anchor || 'middle') + '" font-family="' + FONT + '" font-weight="900" font-size="' + f(size) + '" fill="' + fill + '"' +
      (o.stroke ? ' stroke="' + o.stroke + '" stroke-width="' + f(o.sw || size * 0.16) + '" stroke-linejoin="round" paint-order="stroke"' : '') + (o.ls ? ' letter-spacing="' + o.ls + '"' : '') +
      (o.tl ? ' textLength="' + f(o.tl) + '" lengthAdjust="spacingAndGlyphs"' : '') + '>' + esc(s) + '</text>';   // o.tl: cap the drawn width so a long caption squeezes to fit instead of clipping
  }

  /* ------------------------------------------------------------------ art lookup */
  function artFor(army, slot) {
    var R = root && root.BC && root.BC.roster;
    if (!R && typeof require === 'function') { try { R = require('./data-roster.js').roster; } catch (e) { R = null; } }
    var c = R && R.cardForKey ? R.cardForKey(army + '.' + slot) : null;
    return c && c.art ? c.art : FALLBACK_ART[cultureOf(army)];
  }
  function artName(src) { var m = /([\w-]+)\.(webp|png|jpg)$/.exec(String(src || '')); return m ? m[1] : ''; }
  function cut(name) { return base + 'assets/cut/' + name + '.webp'; }
  function artSrc(o) {
    if (o.art) return /^(https?:|data:|\/)/.test(o.art) ? o.art : base + o.art;
    if (o.skin) return cut(o.skin);
    if (o.army && o.slot) return base + artFor(o.army, o.slot);
    return base + FALLBACK_ART[cultureOf(o.army)];
  }
  /** unitArt(o) → the image URL a token of o.type draws: riders always get a rider figure (horse / elephant), foot and
   *  gunners never get a mounted one. o.art / o.skin win. */
  function unitArt(o) {
    o = o || {};
    var type = o.type || 'foot', src = artSrc(o), n = artName(src), cu = cultureOf(o.army || o.culture);
    if (o.light) return cut(LIGHT_RIDER[cu] || 'jp-cavalry-shingen');   // COMMANDER IV: a light rider (skirmisher on horseback)
    if (type === 'archer' && !o.art && !o.skin) return cut(ARCHER[cu]);
    if (type === 'horse' && RIDER_SWAP[n]) return cut(RIDER_SWAP[n]);
    if (type !== 'horse' && FOOT_SWAP[n]) return cut(FOOT_SWAP[n]);
    if (o.art || o.skin) return src;
    if (type === 'horse' && !IS_RIDER[n]) { var L = RIDER[cu]; return cut(L[hash(o.slot || o.id) % L.length]); }
    if ((type === 'foot' || type === 'cannon') && IS_RIDER[n]) { var F = CREW[cu]; return cut(F[hash(o.slot || o.id) % F.length]); }
    return src;
  }

  /** owner «в лучшем бойце — реальный боец»: the cutout a figure of this troop wears on the field (the results' best-fighter
   *  card shows the SAME picture). o = { type (engine type), army, art (cut name), slot, id, light, rook }; null: a gun */
  function figSrc(o) {
    o = o || {}; var t = o.type, cu = cultureOf(o.army);
    if (t === 'cannon' || t === 'mortar' || t === 'cart') return null;
    if (o.light) return cut(LIGHT_RIDER[cu] || 'jp-cavalry-shingen');
    if (t === 'grenadier' || t === 'shield' || t === 'skirmisher') { var rc = (t === 'shield' && o.rook && ROOK[cu]) || rtCut(t, cu); if (rc) return cut(rc); }
    var ut = t === 'gunner' || t === 'grenadier' || t === 'shield' || t === 'skirmisher' ? 'foot' : t;
    return unitArt({ type: ut, army: o.army, slot: o.slot, id: o.id, art: o.art && (ut === 'foot' || ut === 'horse') ? 'assets/cut/' + o.art + '.webp' : null });
  }

  /* ------------------------------------------------------------------ shared pieces */
  /* a soft pre-blurred ground shadow: a radial gradient (no filters); the stop colour carries a faint team tint */
  function shadowDef(id, tint, a) {
    return '<radialGradient id="' + id + '"><stop offset="0" stop-color="' + (tint || INK) + '" stop-opacity="' + (a == null ? 0.42 : a) + '"/>' +
      '<stop offset=".55" stop-color="' + (tint || INK) + '" stop-opacity="' + Math.round((a == null ? 0.42 : a) * 55) / 100 + '"/><stop offset="1" stop-color="' + (tint || INK) + '" stop-opacity="0"/></radialGradient>';
  }
  function glowDef(id, col) {
    return '<radialGradient id="' + id + '"><stop offset="0" stop-color="' + (col || '#FFFFFF') + '" stop-opacity=".75"/><stop offset=".6" stop-color="' + (col || '#FFFFFF') + '" stop-opacity=".28"/>' +
      '<stop offset="1" stop-color="' + (col || '#FFFFFF') + '" stop-opacity="0"/></radialGradient>';
  }
  /* a full figure: the cutout standing with its feet on (cx, gy), h tall; mirror = faces the other way */
  function figImg(src, cx, gy, h, mirror, cls) {
    var c = CROP[artName(src)] || DEF_CROP, w = h * c[0] / c[1], x = cx - w / 2, y = gy - h;
    var t = mirror ? ' transform="translate(' + f(2 * cx) + ' 0) scale(-1 1)"' : '';
    return { s: '<image class="' + (cls || 'tr8-figimg') + '" href="' + esc(src) + '" x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" preserveAspectRatio="none"' + t + '/>', w: w };
  }
  /* a face cropped from a cutout (head + a bit of shoulders) centred on (cx, cy), head height hh — for the cart passengers.
     The clip is a soft rounded shape; the art's transparency gives the real silhouette, the cart rail hides the bottom. */
  function face(src, cx, cy, hh, mirror, tight) {
    var c = CROP[artName(src)] || DEF_CROP, id = uid('f');
    var H = hh / c[4], W = H * c[0] / c[1], x = cx - c[2] * W, y = cy - c[3] * H;
    var t = mirror ? ' transform="translate(' + f(2 * cx) + ' 0) scale(-1 1)"' : '';
    // tight = the face and the helmet only (no shoulders, no weapons): an oval from the helmet top to the chin
    var clip = tight ? '<ellipse cx="' + f(cx) + '" cy="' + f(cy - hh * 0.08) + '" rx="' + f(hh * 0.45) + '" ry="' + f(hh * 0.62) + '"/>'
      : '<rect x="' + f(cx - hh * 0.62) + '" y="' + f(cy - hh * 0.78) + '" width="' + f(hh * 1.24) + '" height="' + f(hh * 1.7) + '" rx="' + f(hh * 0.5) + '"/>';
    return '<clipPath id="' + id + '">' + clip + '</clipPath>' +
      '<g clip-path="url(#' + id + ')"><image href="' + esc(src) + '" x="' + f(x) + '" y="' + f(y) + '" width="' + f(W) + '" height="' + f(H) + '" preserveAspectRatio="none"' + t + '/></g>';
  }
  /* a small team pennant on a thin pole (sashimono-like): pole foot at (x, top + L), cloth flies to dir (−1 left, +1 right) */
  function pennant(x, top, side, k, dir) {
    var p = pal(side), d = dir || -1, L = 26 * k, cw = 9 * k, ch = 12 * k, n = 2.6 * k;
    return '<g class="tr8-pennant tr8-' + sideOf(side) + '">' +
      '<path d="M' + f(x) + ' ' + f(top + L) + 'V' + f(top) + '" stroke="' + T.pole + '" stroke-width="' + f(1.7 * k) + '" stroke-linecap="round"/>' +
      '<g class="tr8-pennant-cloth"><path d="M' + f(x) + ' ' + f(top + 1) + 'h' + f(d * cw) + 'v' + f(ch) + 'l' + f(-d * cw / 2) + ' ' + f(-n) + 'l' + f(-d * cw / 2) + ' ' + f(n) + 'Z" fill="' + p.c + '" class="tr8-team-fill"/>' +
      '<path d="M' + f(x) + ' ' + f(top + 1) + 'h' + f(d * cw) + 'v' + f(2.8 * k) + 'h' + f(-d * cw) + 'Z" fill="' + p.hi + '" opacity=".85"/></g>' +
      '<circle cx="' + f(x) + '" cy="' + f(top - 0.4 * k) + '" r="' + f(1.8 * k) + '" fill="' + GOLD.c + '"/></g>';
  }
  /* OWNER-FIX-2 ADDENDUM 9/13: sashimono — a VISIBLE thin flagpole that rises from behind the back, with a small team flag at
     the TOP, over the head (blue = you, red = enemy). As in the first iteration / «правки 2». The caller passes `by` = the
     helmet-top y; the staff foot drops into the upper back and the flag sits above the head. A touch to the side so the staff
     runs beside the head, not across the face. */
  function headFlagGeo(cx, by, side, k) {
    k = k || 1; var sd = sideOf(side), dir = sd === 'p2' ? 1 : -1;
    return { side: sd, dir: dir, k: k, px: cx + dir * 3.5 * k, topY: by - 12 * k, footY: by + 22 * k, cw: 12 * k, ch: 9 * k, notch: 3 * k };
  }
  /* ADDENDUM 27 C: noCloth = the pole and its gold knob only — the cloth is then drawn by clothHtml() as its own small HTML box,
     so the screen can flutter it on the compositor (no animation runs inside a token SVG during the live battle) */
  function headFlag(cx, by, side, k, noCloth) {
    var g = headFlagGeo(cx, by, side, k), p = pal(side), sd = g.side, dir = g.dir;
    var px = g.px, topY = g.topY, footY = g.footY, cw = g.cw, ch = g.ch, notch = g.notch;
    k = g.k;
    return '<g class="tr8-headflag tr8-' + sd + '">' +
      '<path d="M' + f(px) + ' ' + f(footY) + 'V' + f(topY) + '" stroke="' + T.pole + '" stroke-width="' + f(1.8 * k) + '" stroke-linecap="round"/>' +
      '<circle cx="' + f(px) + '" cy="' + f(topY - 0.8 * k) + '" r="' + f(1.9 * k) + '" fill="' + GOLD.c + '"/>' + (noCloth ? '' :
      '<g class="tr8-pennant-cloth">' +
      '<path d="M' + f(px) + ' ' + f(topY + 0.6 * k) + 'h' + f(dir * cw) + 'v' + f(ch) + 'l' + f(-dir * notch) + ' ' + f(-ch * 0.32) + 'l' + f(-dir * (cw - notch)) + ' ' + f(ch * 0.32) + 'Z" fill="' + p.c + '" class="tr8-team-fill"/>' +
      '<path d="M' + f(px) + ' ' + f(topY + 0.6 * k) + 'h' + f(dir * cw) + 'v' + f(2.8 * k) + 'h' + f(-dir * cw) + 'Z" fill="' + p.hi + '" opacity=".85"/></g>') + '</g>';
  }
  /** clothHtml(geo) → the head flag's cloth as a small absolutely placed HTML box (percent of the 64 × 64 token box) holding its
      own tiny SVG; the pole edge is its transform origin (class is-l when the cloth flies to the left). ADDENDUM 27 C. */
  function clothHtml(g) {
    if (!g) return '';
    var p = pal(g.side), cw = g.cw, ch = g.ch, n = g.notch, k = g.k, x0 = g.dir > 0 ? g.px : g.px - cw, y0 = g.topY + 0.6 * k;
    var pc = function (v) { return String(Math.round(v / 64 * 10000) / 100) + '%'; };
    var inner = '<path d="M0 0h' + f(cw) + 'v' + f(ch) + 'l' + f(-n) + ' ' + f(-ch * 0.32) + 'l' + f(-(cw - n)) + ' ' + f(ch * 0.32) + 'Z" fill="' + p.c + '" class="tr8-team-fill"/>' +
      '<path d="M0 0h' + f(cw) + 'v' + f(2.8 * k) + 'h' + f(-cw) + 'Z" fill="' + p.hi + '" opacity=".85"/>';
    if (g.dir < 0) inner = '<g transform="translate(' + f(cw) + ' 0) scale(-1 1)">' + inner + '</g>';
    return '<i class="tr8-cloth tr8-' + g.side + (g.dir < 0 ? ' is-l' : '') + '" aria-hidden="true" style="left:' + pc(x0) + ';top:' + pc(y0) + ';width:' + pc(cw) + ';height:' + pc(ch) + '">' +
      '<svg ' + XMLNS + ' viewBox="0 0 ' + f(cw) + ' ' + f(ch) + '" preserveAspectRatio="none">' + inner + '</svg></i>';
  }
  /* rank chevrons (OWNER-FIX-2 #9, same idea as the earlier modes' meta chevrons): n small stacked ‹ marks, gold on a dark
     tab, pinned low under the feet. Minimal. */
  function chevrons(cx, y, n, k) {
    n = clamp(n | 0, 0, 5); if (!n) return ''; k = k || 1;
    var w = 4.6 * k, s = '<g class="tr8-chev">';
    for (var i = 0; i < n; i++) { var x = cx + (i - (n - 1) / 2) * (w + 1.4 * k);
      s += '<path d="M' + f(x - w / 2) + ' ' + f(y + 1.6 * k) + 'L' + f(x) + ' ' + f(y - 1.6 * k) + 'L' + f(x + w / 2) + ' ' + f(y + 1.6 * k) + '" fill="none" stroke="' + GOLD.ink + '" stroke-opacity=".5" stroke-width="' + f(2.4 * k) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M' + f(x - w / 2) + ' ' + f(y + 1.6 * k) + 'L' + f(x) + ' ' + f(y - 1.6 * k) + 'L' + f(x + w / 2) + ' ' + f(y + 1.6 * k) + '" fill="none" stroke="' + GOLD.c + '" stroke-width="' + f(1.5 * k) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
    return s + '</g>';
  }
  /* a small gold crown (a veteran / a hero), centred at cx with its base at y */
  function crownMark(cx, y, k) {
    k = k || 1; var w = 7 * k, hgt = 5.2 * k;
    var d = 'M' + f(cx - w) + ' ' + f(y) + 'L' + f(cx - w) + ' ' + f(y - hgt) + 'L' + f(cx - w / 2) + ' ' + f(y - hgt * 0.45) + 'L' + f(cx) + ' ' + f(y - hgt * 1.15) +
      'L' + f(cx + w / 2) + ' ' + f(y - hgt * 0.45) + 'L' + f(cx + w) + ' ' + f(y - hgt) + 'L' + f(cx + w) + ' ' + f(y) + 'Z';
    return '<path class="tr8-crown" d="' + d + '" fill="' + GOLD.c + '" stroke="' + GOLD.ink + '" stroke-width="' + f(1.1 * k) + '" stroke-linejoin="round"/>';
  }
  /* a small red droplet = wounded (OWNER-FIX-2 #9), pinned top-right of the token */
  function droplet(cx, cy, k) {
    k = k || 1; var r = 3.4 * k;
    return '<g class="tr8-wound"><path d="M' + f(cx) + ' ' + f(cy - r * 1.4) + 'q' + f(r) + ' ' + f(r * 1.3) + ' ' + f(r) + ' ' + f(r * 1.9) + 'a' + f(r) + ' ' + f(r) + ' 0 1 1 ' + f(-2 * r) + ' 0q0 ' + f(-r * 0.6) + ' ' + f(r) + ' ' + f(-r * 1.9) + 'Z" fill="#C8241C"/>' +
      '<ellipse cx="' + f(cx - r * 0.3) + '" cy="' + f(cy + r * 0.3) + '" rx="' + f(r * 0.3) + '" ry="' + f(r * 0.45) + '" fill="#FF8A80" opacity=".8"/></g>';
  }
  /* a small shield = defending (OWNER-FIX-2 #9), pinned top-left of the token */
  function shieldMark(cx, cy, side, k) {
    k = k || 1; var p = pal(side === 'npc' ? 'p1' : side), w = 7 * k, h = 8.5 * k;
    return '<g class="tr8-def"><path d="M' + f(cx) + ' ' + f(cy - h / 2) + 'l' + f(w / 2) + ' ' + f(h * 0.22) + 'v' + f(h * 0.32) + 'q0 ' + f(h * 0.36) + ' ' + f(-w / 2) + ' ' + f(h * 0.46) + 'q' + f(-w / 2) + ' ' + f(-h * 0.1) + ' ' + f(-w / 2) + ' ' + f(-h * 0.46) + 'v' + f(-h * 0.32) + 'Z" fill="' + p.c + '" stroke="#FFFFFF" stroke-width="' + f(1 * k) + '"/>' +
      '<path d="M' + f(cx) + ' ' + f(cy - h * 0.28) + 'v' + f(h * 0.5) + '" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="' + f(1 * k) + '"/></g>';
  }
  /* a tall banner (nobori) for the Generals and the Camps */
  function nobori(x, top, side, k, dir) {
    var p = pal(side), d = dir || 1, L = 42 * k, cw = 10 * k, ch = 24 * k;
    return '<g class="tr8-nobori tr8-' + sideOf(side) + '">' +
      '<path d="M' + f(x) + ' ' + f(top + L) + 'V' + f(top) + '" stroke="' + T.pole + '" stroke-width="' + f(2 * k) + '" stroke-linecap="round"/>' +
      '<path d="M' + f(x) + ' ' + f(top + 2 * k) + 'h' + f(d * (cw + 2 * k)) + '" stroke="' + T.pole + '" stroke-width="' + f(1.6 * k) + '" stroke-linecap="round"/>' +
      '<g class="tr8-pennant-cloth"><path d="M' + f(x) + ' ' + f(top + 3 * k) + 'h' + f(d * cw) + 'v' + f(ch) + 'h' + f(-d * cw) + 'Z" fill="' + p.c + '" class="tr8-team-fill"/>' +
      '<path d="M' + f(x) + ' ' + f(top + 3 * k) + 'h' + f(d * cw) + 'v' + f(4 * k) + 'h' + f(-d * cw) + 'Z" fill="' + p.hi + '" opacity=".85"/>' +
      '<circle cx="' + f(x + d * cw / 2) + '" cy="' + f(top + 3 * k + ch * 0.58) + '" r="' + f(2.8 * k) + '" fill="' + p.hi + '" opacity=".9"/></g>' +
      '<circle cx="' + f(x) + '" cy="' + f(top - 0.6 * k) + '" r="' + f(2.2 * k) + '" fill="' + GOLD.c + '"/></g>';
  }
  function coin(cx, cy, r, n) {
    return '<g class="tr8-coin"><circle cx="' + f(cx) + '" cy="' + f(cy + r * 0.14) + '" r="' + f(r) + '" fill="' + GOLD.dk + '"/>' +
      '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r * 0.92) + '" fill="' + GOLD.c + '"/>' +
      '<path d="M' + f(cx - r * 0.55) + ' ' + f(cy - r * 0.35) + 'A' + f(r * 0.65) + ' ' + f(r * 0.65) + ' 0 0 1 ' + f(cx + r * 0.35) + ' ' + f(cy - r * 0.6) + '" stroke="' + GOLD.hi + '" stroke-width="' + f(r * 0.22) + '" stroke-linecap="round" fill="none"/>' +
      (n != null ? txt(cx, cy + r * 0.4, r * 1.12, GOLD.ink, n) : '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r * 0.38) + '" fill="' + GOLD.lo + '"/>') + '</g>';
  }
  function swordsGlyph(x, y, k, col) {
    col = col || '#FFFFFF';
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + f(k || 1) + ')"><g class="tr8-swords" stroke-linecap="round" fill="none">' +
      '<path d="M-7 -7 L7 7 M7 -7 L-7 7" stroke="' + INK + '" stroke-opacity=".28" stroke-width="5.4"/>' +
      '<path d="M-7 -7 L7 7 M7 -7 L-7 7" stroke="' + col + '" stroke-width="2.8"/>' +
      '<path d="M-8.5 2.5 L-2.5 8.5 M8.5 2.5 L2.5 8.5" stroke="' + col + '" stroke-width="2.4"/></g></g>';
  }
  function sackGlyph(x, y, k) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + f(k || 1) + ')"><g class="tr8-sackmark">' +
      '<ellipse cx="0" cy="11" rx="10" ry="2.8" fill="' + INK + '" opacity=".22"/>' +
      '<path d="M-9 10 Q-14 -1 -5 -5 L-6.5 -10 Q0 -12.5 6.5 -10 L5 -5 Q14 -1 9 10 Q0 13 -9 10 Z" fill="#DDB373"/>' +
      '<path d="M1 -5 Q14 -1 9 10 Q5 12 1 12.4 Z" fill="#B88A4E" opacity=".7"/>' +
      '<path d="M-5 -5 Q0 -3 5 -5" stroke="#8E6A3A" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M-3 -10 l-2.5 -3.5 M3 -10 l2.5 -3.5" stroke="#8E6A3A" stroke-width="1.8" stroke-linecap="round"/>' +
      coin(0, 3.5, 4.6, null) + '</g></g>';
  }

  /* ------------------------------------------------------------------ FIELD: terrain */
  /** field(o) → '<svg viewBox="0 0 600 1000">' — the whole static ground: grass, faint tiles, very subtle base bands, a few
   *  bushes, the islands and the Camps, a soft vignette. o = { theme: 'day'|'dusk', grid: bool (the faint tiles; default on),
   *  islands: [island…] (default the three of the contract), camps: { p1: {cracked}, p2: {…} } | false, width, height } */
  function field(o) {
    o = o || {};
    var g = uid('g'), tile = uid('t'), vig = uid('v'), bandA = uid('b'), bandB = uid('b');
    var defs = '<defs>' +
      '<linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#8BC660" class="tr8-g0"/><stop offset=".5" stop-color="#97CE6B" class="tr8-g1"/><stop offset="1" stop-color="#8BC660" class="tr8-g0"/></linearGradient>' +
      '<pattern id="' + tile + '" width="100" height="100" patternUnits="userSpaceOnUse" patternTransform="matrix(' + f(AX) + ' 0 0 1 ' + f(25 * AX) + ' 0)">' +
        '<rect width="50" height="50" fill="#FFFFFF"/><rect x="50" y="50" width="50" height="50" fill="#FFFFFF"/></pattern>' +
      '<radialGradient id="' + vig + '" cx=".5" cy=".5" r=".78"><stop offset=".6" stop-color="#16300C" stop-opacity="0" class="tr8-vig"/><stop offset="1" stop-color="#16300C" stop-opacity=".14" class="tr8-vig"/></radialGradient>' +
      '<linearGradient id="' + bandA + '" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="' + PAL.p1.c + '" stop-opacity=".13" class="tr8-band-p1"/><stop offset="1" stop-color="' + PAL.p1.c + '" stop-opacity="0" class="tr8-band-p1"/></linearGradient>' +
      '<linearGradient id="' + bandB + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PAL.p2.c + '" stop-opacity=".12" class="tr8-band-p2"/><stop offset="1" stop-color="' + PAL.p2.c + '" stop-opacity="0" class="tr8-band-p2"/></linearGradient>' +
      '</defs>';
    var FWX = f(600 * AX);
    var s = defs + '<rect width="' + FWX + '" height="1000" fill="url(#' + g + ')" class="tr8-grass"/>';
    if (o.grid !== false) s += '<rect width="' + FWX + '" height="1000" fill="url(#' + tile + ')" opacity=".045" class="tr8-tiles tr8-grid"/>';
    // base bands (unload zones): p1 bottom (y ≤ 160), p2 top — a soft tint that fades out, no edge line
    s += '<rect x="0" y="' + Y(BAND) + '" width="' + FWX + '" height="' + BAND + '" fill="url(#' + bandA + ')" class="tr8-band"/>' +
      '<rect x="0" y="0" width="' + FWX + '" height="' + BAND + '" fill="url(#' + bandB + ')" class="tr8-band"/>';
    // a few decorative bushes / pebbles far from play spots (fixed, so the field is identical every match)
    s += bush(22, 300, 1) + bush(580, 700, 1.1) + bush(16, 735, 0.8) + bush(586, 285, 0.9) + bush(200, 640, 0.6) + bush(410, 360, 0.6) +
      pebble(195, 335) + pebble(405, 665) + pebble(250, 765, 0.8) + pebble(355, 230, 0.8);
    var isl = o.islands || ISLANDS;
    for (var k = 0; k < isl.length; k++) s += island(isl[k], { theme: o.theme });
    if (o.camps !== false) {
      var cp = o.camps || {};
      s += camp('p1', cp.p1 || {}) + camp('p2', cp.p2 || {});
    }
    s += '<rect width="' + FWX + '" height="1000" fill="url(#' + vig + ')" pointer-events="none"/>';
    s += '<rect width="' + FWX + '" height="1000" fill="#1E1550" opacity="0" class="tr8-veil" pointer-events="none"/>';
    var w = o.width != null ? o.width : '100%', h = o.height != null ? o.height : '100%';
    return '<svg ' + XMLNS + ' class="tr8-svg tr8-field-svg' + (o.theme === 'dusk' ? ' tr8-dusk' : '') + '" width="' + w + '" height="' + h +
      '" viewBox="0 0 ' + FWX + ' 1000" preserveAspectRatio="xMidYMid meet" role="img" aria-hidden="true">' + s + '</svg>';
  }
  function bush(x, y, k) {
    k = k || 1;
    return '<g class="tr8-deco" transform="translate(' + f(XS(x)) + ' ' + f(Y(y)) + ') scale(' + k + ')">' +
      '<ellipse cx="1" cy="8" rx="17" ry="4.5" fill="' + INK + '" opacity=".14"/>' +
      '<circle cx="-7" cy="1" r="8.5" fill="#6CAA4A" class="tr8-bush"/><circle cx="7" cy="1" r="8" fill="#6CAA4A" class="tr8-bush"/>' +
      '<circle cx="0" cy="-4" r="10" fill="#7DBB55" class="tr8-bush2"/><circle cx="-3" cy="-8" r="4.2" fill="#FFFFFF" opacity=".16"/></g>';
  }
  function pebble(x, y, k) {
    k = k || 1;
    return '<g class="tr8-deco" transform="translate(' + f(XS(x)) + ' ' + f(Y(y)) + ') scale(' + k + ')">' +
      '<ellipse cx="1" cy="3.5" rx="8" ry="2.6" fill="' + INK + '" opacity=".14"/>' +
      '<path d="M-6 2.5 Q-7 -3 -1 -4.5 Q6 -5.5 6.5 0 Q6.5 3 3 3.5 Z" fill="#D7D1C2" class="tr8-rock"/><path d="M-3.5 -2.5 Q0 -4.5 3 -3" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>';
  }

  /** goldPile(cx, cy, level, k) — FIELD-px fragment centred on svg point (cx, cy): level 0 empty spot, 1 coin heap,
   *  2 chest + coins, 3 two chests + a big heap. k = scale. No outlines: depth from darker fills. */
  function goldPile(cx, cy, level, k) {
    k = k || 1;
    var s = '<g class="tr8-gold tr8-gold-' + level + '" transform="translate(' + f(cx) + ' ' + f(cy) + ') scale(' + k + ')">';
    if (level <= 0) {
      s += '<ellipse cx="0" cy="3" rx="12" ry="3.6" fill="#7A5A2E" opacity=".16"/><ellipse cx="-4" cy="2" rx="2.2" ry="1.3" fill="' + GOLD.lo + '" opacity=".75"/><ellipse cx="5" cy="3.4" rx="1.8" ry="1.1" fill="' + GOLD.lo + '" opacity=".6"/>';
      return s + '</g>';
    }
    s += '<ellipse cx="0" cy="6" rx="' + (level === 3 ? 25 : level === 2 ? 19 : 13) + '" ry="4.6" fill="' + INK + '" opacity=".18"/>';
    if (level >= 3) s += chestShape(-11, -1, 0.78, true) + chestShape(11, 0, 0.78, false) + coinHeap(0, 5, 1.05);
    else if (level === 2) s += chestShape(-5, -1, 0.86, true) + coinHeap(8, 4, 0.82);
    else s += coinHeap(0, 3, 0.95);
    return s + '</g>';
  }
  function coinHeap(x, y, k) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + k + ')">' +
      '<path d="M-11 3 Q-8 -8 0 -9 Q8 -8 11 3 Q0 6 -11 3 Z" fill="' + GOLD.c + '"/>' +
      '<path d="M0 -9 Q8 -8 11 3 Q5 5 0 5.4 Z" fill="' + GOLD.lo + '" opacity=".75"/>' +
      '<circle cx="-4" cy="-3" r="1.7" fill="' + GOLD.hi + '"/><circle cx="1" cy="-6" r="1.3" fill="' + GOLD.hi + '"/><circle cx="-6" cy="1" r="1.1" fill="' + GOLD.hi + '"/>' +
      '<ellipse cx="11" cy="4" rx="3.3" ry="1.8" fill="' + GOLD.c + '"/><ellipse cx="-12" cy="4.6" rx="2.6" ry="1.5" fill="' + GOLD.lo + '"/></g>';
  }
  function chestShape(x, y, k, open) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + k + ')">' +
      '<rect x="-11" y="-3" width="22" height="12" rx="2.4" fill="' + T.wood + '"/>' +
      '<rect x="-11" y="5" width="22" height="4" rx="2" fill="' + T.woodSh + '"/>' +
      (open ? '<path d="M-10 -3 Q0 -12 10 -3 Z" fill="' + GOLD.c + '"/><circle cx="-3" cy="-6" r="1.5" fill="' + GOLD.hi + '"/><circle cx="3.5" cy="-6.5" r="1.3" fill="' + GOLD.hi + '"/>' +
        '<path d="M-11 -3 Q-12 -11 -6 -13 L-4 -5 Z" fill="' + T.woodHi + '"/>'
        : '<path d="M-11 -2 Q-11 -10 0 -10 Q11 -10 11 -2 Z" fill="' + T.woodHi + '"/>') +
      '<rect x="-8" y="-3" width="2.6" height="12" fill="' + GOLD.lo + '"/><rect x="5.4" y="-3" width="2.6" height="12" fill="' + GOLD.lo + '"/>' +
      '<rect x="-2" y="-1" width="4" height="4.6" rx="1" fill="' + GOLD.c + '"/></g>';
  }
  function goldLevel(gold, max) { if (!(gold > 0)) return 0; var q = gold / (max || gold); return q > 2 / 3 ? 3 : q > 1 / 3 ? 2 : 1; }

  /* a soft organic blob (closed Catmull-Rom through gently wobbling ellipse points) — the islands' mounds */
  function blob(cx, cy, rx, ry, seed) {
    var n = 16, pts = [], i;
    for (i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, w = 1 + 0.035 * Math.sin(a * 3 + seed) + 0.022 * Math.sin(a * 5 + seed * 2.3);
      pts.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w]);
    }
    var d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
    }
    return d + 'Z';
  }

  /** island(isl, o) → FIELD '<g>' : a raised grassy mound (soft shadow, earth face, lit top), worn sand ramps at the two
   *  gates (south = p1 side, north = p2 side), the castle (big) or a watchtower fort (small), gold piles by gold left and
   *  the owner's flag. No moat, no rings, no outlines. isl = { id: 'big'|'w'|'e', x, y, r, gold, max, owner } */
  function island(isl, o) {
    o = o || {};
    var cx = XS(isl.x), cy = Y(isl.y), r = isl.r, big = isl.id === 'big' || r >= 70, own = isl.owner || 'npc';
    var lvl = goldLevel(isl.gold, isl.max || (big ? 14 : 8));
    var sh = uid('s');
    var s = '<g class="tr8-island tr8-island-' + esc(isl.id || (big ? 'big' : 'small')) + ' tr8-own-' + sideOf(own) + '" data-island="' + esc(isl.id || '') + '">';
    // OWNER-FIX-2 ADDENDUM 2 §5 / ADDENDUM 5 §4: the castle / forts sit FLUSH on the grass — no mound, no earth rim, no island
    // shape, no sand ramps. Only a soft contact shadow so the building reads as an object standing in the open field.
    s += '<defs>' + shadowDef(sh, INK, 0.28) + '</defs>';
    s += '<ellipse cx="' + f(cx) + '" cy="' + f(cy + (big ? 30 : 20)) + '" rx="' + f((big ? 60 : 40) * FSCB) + '" ry="' + f((big ? 13 : 9) * FSCB) + '" fill="url(#' + sh + ')"/>';
    // owner, after Stage B (FORTS.wear): a destroyed fort / castle is a heap of rubble — passable, no flag, no window
    if (isl.rubble) return s + rubble(cx, cy + (big ? 16 : 14), big ? 96 : 64, own, false) + '</g>';
    if (big) s += castle(cx, cy + 10, own, lvl);
    else s += fort(cx, cy + 12, own, lvl);
    return s + fortWear(isl, cx, bldFoot(isl) + 5, big) + '</g>';
  }
  /** fortWear(isl, cx, y, big) → the thin wear bar under a fort (FORTS.wear: the battles fought at it; cannon hits too) — what is
   *  left of it in notches (castle 6, fort 5), shown once it is worn at all; '' while untouched */
  function fortWear(isl, cx, y, big) {
    var a = isl.wearMax > 0 ? clamp(num(isl.wear, 0) / isl.wearMax, 0, 1) : 0, b = isl.hpMax > 0 ? clamp(1 - num(isl.hp, isl.hpMax) / isl.hpMax, 0, 1) : 0;
    var used = Math.max(a, b);
    if (!(used > 0)) return '';
    var n = big ? 6 : 5, left = 1 - used, on = left <= 0 ? 0 : Math.max(1, Math.ceil(left * n - 1e-9)), w = big ? 10 : 8, gap = 2, tot = n * w + (n - 1) * gap, x0 = cx - tot / 2;
    var col = left > 0.5 ? '#9BEA7A' : left > 0.25 ? '#FFD45E' : '#FF7B66';
    var g = '<g class="tr8-fort-wear" data-wear="' + Math.round(used * 100) + '"><rect x="' + f(x0 - 3) + '" y="' + f(y - 2.5) + '" width="' + f(tot + 6) + '" height="9" rx="4.5" fill="#13210D" opacity=".62"/>';
    for (var i = 0; i < n; i++) g += '<rect x="' + f(x0 + i * (w + gap)) + '" y="' + f(y) + '" width="' + f(w) + '" height="4" rx="2" fill="' + (i < on ? col : '#FFFFFF') + '"' + (i < on ? ' class="tr8-wear-on"' : ' opacity=".2" class="tr8-wear-off"') + '/>';
    return g + '</g>';
  }
  function flagShape(x, y, side, k, cls) {
    var p = pal(side), npc = sideOf(side) === 'npc';
    return '<g class="tr8-flag tr8-' + sideOf(side) + '" transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + (k || 1) + ')"><g class="' + (cls || 'tr8-flag-in') + '">' +
      '<path d="M0 0 V-30" stroke="' + T.pole + '" stroke-width="2.2" stroke-linecap="round"/>' +
      '<g class="tr8-flag-cloth"><path d="M1 -30 Q9 -33 17 -29 Q24 -26 30 -29 L30 -16 Q24 -13 17 -16 Q9 -20 1 -17 Z" fill="' + p.c + '" class="tr8-team-fill"/>' +
      '<path d="M1 -23 Q9 -26 17 -22 Q24 -19 30 -22 L30 -16 Q24 -13 17 -16 Q9 -20 1 -17 Z" fill="' + (npc ? p.lo : p.lo) + '" opacity=".45"/></g>' +
      '<circle cx="0" cy="-31" r="2.3" fill="' + GOLD.c + '"/></g></g>';
  }
  /* a round tower (3/4 view): body with a lit left half, a cone roof, a slit window. x = centre, yb = base, w, h, rh = roof */
  function towerC(x, yb, w, h, rh) {
    var hw = w / 2, yt = yb - h, ey = w * 0.2, rw = hw + 3;
    return '<g class="tr8-tower">' +
      '<path d="M' + f(x - hw) + ' ' + f(yt) + 'V' + f(yb) + 'A' + f(hw) + ' ' + f(ey) + ' 0 0 0 ' + f(x + hw) + ' ' + f(yb) + 'V' + f(yt) + 'Z" fill="' + T.stone + '" class="tr8-stone"/>' +
      '<path d="M' + f(x + hw * 0.15) + ' ' + f(yt) + 'V' + f(yb + ey * 0.99) + 'A' + f(hw) + ' ' + f(ey) + ' 0 0 0 ' + f(x + hw) + ' ' + f(yb) + 'V' + f(yt) + 'Z" fill="' + T.stoneSh + '" class="tr8-stone-sh"/>' +
      '<path d="M' + f(x - 1.6) + ' ' + f(yt + h * 0.62) + 'v' + f(-h * 0.22) + 'a1.6 1.6 0 0 1 3.2 0v' + f(h * 0.22) + 'Z" fill="' + T.open + '" class="tr8-open"/>' +
      '<path d="M' + f(x - rw) + ' ' + f(yt) + 'A' + f(rw) + ' ' + f(ey + 1) + ' 0 0 0 ' + f(x + rw) + ' ' + f(yt) + 'L' + f(x) + ' ' + f(yt - rh) + 'Z" fill="' + T.roof + '" class="tr8-roof"/>' +
      '<path d="M' + f(x) + ' ' + f(yt + ey + 1) + 'A' + f(rw) + ' ' + f(ey + 1) + ' 0 0 0 ' + f(x + rw) + ' ' + f(yt) + 'L' + f(x) + ' ' + f(yt - rh) + 'Z" fill="' + T.roofSh + '" class="tr8-roof-sh"/></g>';
  }
  /* a straight wall: a lit top strip + the front face + a soft shade at the foot; merlons along the top when asked */
  function wallB(x0, x1, yt, h, merl, gapL, gapR) {
    var s = '<rect x="' + f(x0) + '" y="' + f(yt - 4) + '" width="' + f(x1 - x0) + '" height="4" fill="' + T.stoneTop + '" class="tr8-stone-top"/>' +
      '<rect x="' + f(x0) + '" y="' + f(yt) + '" width="' + f(x1 - x0) + '" height="' + f(h) + '" fill="' + T.stone + '" class="tr8-stone"/>' +
      '<rect x="' + f(x0) + '" y="' + f(yt + h - 3) + '" width="' + f(x1 - x0) + '" height="3" fill="' + T.stoneSh + '" class="tr8-stone-sh"/>';
    if (merl) for (var x = x0 + 3; x + 6 <= x1 - 2; x += 11) {
      if (gapL != null && x + 6 > gapL && x < gapR) continue;
      s += '<rect x="' + f(x) + '" y="' + f(yt - 9) + '" width="6" height="5" fill="' + T.stoneTop + '" class="tr8-stone-top"/><rect x="' + f(x) + '" y="' + f(yt - 5) + '" width="6" height="1.4" fill="' + T.stoneSh + '" class="tr8-stone-sh"/>';
    }
    return s;
  }
  /* the big castle (3/4 view) centred on (cx, cy): back towers + wall, a pagoda keep, the front wall with the gate, two
     front towers, the owner's flag on the keep, gold piles in front of the gate; a sand path runs down to the south ramp */
  /* owner: the window of the castle keep / the fort's hut — built into the building, dark (empty) while nobody holds it, its
     thin frame in the holder's colour; the UI shows the capturer's face INSIDE it (an HTML box clipped to the same arch).
     Buildings are drawn a bit bigger (BLD.k, scaled about their foot) so the tower clearly rises above the window.
     Geometry in building units: x0 / top / w / h of the window box from the building origin; piv = the scale pivot below it. */
  var BLD = { big: { k: 1.3, piv: 18, x0: -8.5, top: -40, w: 17, h: 21 }, fort: { k: 1.25, piv: 14, x0: -7.5, top: -30, w: 15, h: 17 } };
  // owner COMMANDER «форты на 20 % меньше»: setFortScale(sc) shrinks the castle / fort buildings and their
  // shadows by the same factor as the engine's fort radius; 1 = the plain size
  var FSCB = 1;
  function setFortScale(sc) { var b = sc > 0 && sc !== 1 ? sc : 1; FSCB = b; BLD.big.k = 1.3 * b; BLD.fort.k = 1.25 * b; }
  function bldWrap(cx, cyb, B) { return '<g class="tr8-bld" transform="translate(' + f(cx) + ' ' + f(cyb + B.piv) + ') scale(' + B.k + ') translate(' + f(-cx) + ' ' + f(-(cyb + B.piv)) + ')">'; }
  function winShape(x, yt, w, h, own) {
    var r = w / 2, sd = sideOf(own), held = sd === 'p1' || sd === 'p2', id = uid('w');
    var d = 'M' + f(x) + ' ' + f(yt + h) + 'V' + f(yt + r) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x + w) + ' ' + f(yt + r) + 'V' + f(yt + h) + 'Z';
    return '<g class="tr8-win' + (held ? ' tr8-win-' + sd : '') + '"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140C07"/><stop offset="1" stop-color="#3A2818"/></linearGradient></defs>' +
      '<path d="' + d + '" fill="url(#' + id + ')" stroke="' + (held ? pal(sd).c : T.stoneSh) + '" stroke-width="' + (held ? 1.3 : 1) + '" class="tr8-win-in"/>' +
      '<rect x="' + f(x - 1.5) + '" y="' + f(yt + h - 0.4) + '" width="' + f(w + 3) + '" height="2.6" rx="0.8" fill="' + T.stoneTop + '" class="tr8-stone-top"/></g>';
  }
  /** winGeom(isl) → the building window's box in FIELD svg units { x, y, w, h } (top-left), after the building's scale. The UI
   *  maps it to stage px (× s / 10) and lays the face box exactly over it. */
  function winGeom(isl) {
    var big = isl.id === 'big' || isl.r >= 70, B = big ? BLD.big : BLD.fort;
    var cx = XS(isl.x), cyb = Y(isl.y) + (big ? 10 : 12), py = cyb + B.piv;
    return { x: cx + B.k * B.x0, y: py + B.k * (cyb + B.top - py), w: B.k * B.w, h: B.k * B.h, big: big };
  }
  /** bldFoot(isl) → the y (FIELD svg units) of the building's foot line — the front base of the castle's front towers / the fort's
   *  legs, where its contact shadow sits. The UI stacks a figure whose feet are above this line BEHIND the building, below it in
   *  front (the building is drawn in the figures' layer at this depth). */
  function bldFoot(isl) {
    var big = isl.id === 'big' || isl.r >= 70, B = big ? BLD.big : BLD.fort;
    return Y(isl.y) + (big ? 10 : 12) + B.piv;
  }
  function castle(cx, cy, own, lvl, rampY) {
    var s = '<g class="tr8-castle">' + bldWrap(cx, cy, BLD.big), X = function (v) { return cx + v; }, Yc = function (v) { return cy + v; };
    if (rampY != null) s += '<path d="M' + f(X(-10)) + ' ' + f(Yc(14)) + 'L' + f(X(10)) + ' ' + f(Yc(14)) + 'L' + f(cx + 14) + ' ' + f(rampY - 9) + 'L' + f(cx - 14) + ' ' + f(rampY - 9) + 'Z" fill="' + T.sand + '" class="tr8-sand"/>';
    s += '<ellipse cx="' + f(cx) + '" cy="' + f(Yc(18)) + '" rx="56" ry="9" fill="' + INK + '" opacity=".16"/>';
    s += towerC(X(-38), Yc(-22), 17, 24, 15) + towerC(X(38), Yc(-22), 17, 24, 15);
    s += wallB(X(-38), X(38), Yc(-34), 14, false);
    s += '<rect x="' + f(X(-38)) + '" y="' + f(Yc(-20)) + '" width="76" height="18" fill="' + T.sand + '" class="tr8-sand"/>';
    s += '<rect x="' + f(X(-42)) + '" y="' + f(Yc(-34)) + '" width="7" height="32" fill="' + T.stoneTop + '" class="tr8-stone-top"/><rect x="' + f(X(35)) + '" y="' + f(Yc(-34)) + '" width="7" height="32" fill="' + T.stoneTop + '" class="tr8-stone-top"/>';
    // the keep: body, lower roof, upper storey, top roof
    s += '<rect x="' + f(X(-18)) + '" y="' + f(Yc(-48)) + '" width="36" height="34" fill="' + T.stone + '" class="tr8-stone"/>' +
      '<rect x="' + f(X(8)) + '" y="' + f(Yc(-48)) + '" width="10" height="34" fill="' + T.stoneSh + '" class="tr8-stone-sh"/>' +
      winShape(X(BLD.big.x0), Yc(BLD.big.top), BLD.big.w, BLD.big.h, own) +
      '<path d="M' + f(X(-26)) + ' ' + f(Yc(-45)) + 'Q' + f(X(-20)) + ' ' + f(Yc(-47)) + ' ' + f(X(-18)) + ' ' + f(Yc(-56)) + 'H' + f(X(18)) + 'Q' + f(X(20)) + ' ' + f(Yc(-47)) + ' ' + f(X(26)) + ' ' + f(Yc(-45)) + 'Z" fill="' + T.roof + '" class="tr8-roof"/>' +
      '<path d="M' + f(cx) + ' ' + f(Yc(-45.6)) + 'H' + f(X(26)) + 'Q' + f(X(20)) + ' ' + f(Yc(-47)) + ' ' + f(X(18)) + ' ' + f(Yc(-56)) + 'H' + f(cx) + 'Z" fill="' + T.roofSh + '" class="tr8-roof-sh"/>' +
      '<rect x="' + f(X(-10)) + '" y="' + f(Yc(-63)) + '" width="20" height="8" fill="' + T.stone + '" class="tr8-stone"/><rect x="' + f(X(4)) + '" y="' + f(Yc(-63)) + '" width="6" height="8" fill="' + T.stoneSh + '" class="tr8-stone-sh"/>' +
      '<path d="M' + f(X(-17)) + ' ' + f(Yc(-61)) + 'Q' + f(X(-11)) + ' ' + f(Yc(-63)) + ' ' + f(cx) + ' ' + f(Yc(-78)) + 'Q' + f(X(11)) + ' ' + f(Yc(-63)) + ' ' + f(X(17)) + ' ' + f(Yc(-61)) + 'Z" fill="' + T.roof + '" class="tr8-roof"/>' +
      '<path d="M' + f(cx) + ' ' + f(Yc(-61.4)) + 'H' + f(X(17)) + 'Q' + f(X(11)) + ' ' + f(Yc(-63)) + ' ' + f(cx) + ' ' + f(Yc(-78)) + 'Z" fill="' + T.roofSh + '" class="tr8-roof-sh"/>';
    s += flagShape(cx, Yc(-77), own, 0.68, 'tr8-castle-flag');
    // front wall with the gate
    s += wallB(X(-44), X(44), Yc(-2), 17, true, X(-12), X(12));
    s += '<path d="M' + f(X(-8.5)) + ' ' + f(Yc(15)) + 'V' + f(Yc(5)) + 'A8.5 8.5 0 0 1 ' + f(X(8.5)) + ' ' + f(Yc(5)) + 'V' + f(Yc(15)) + 'Z" fill="' + T.open + '" class="tr8-open"/>' +
      '<path d="M' + f(X(-6)) + ' ' + f(Yc(15)) + 'V' + f(Yc(6)) + 'A6 6 0 0 1 ' + f(X(6)) + ' ' + f(Yc(6)) + 'V' + f(Yc(15)) + 'Z" fill="' + T.woodSh + '" class="tr8-wood-sh"/>' +
      '<path d="M' + f(cx) + ' ' + f(Yc(0.5)) + 'V' + f(Yc(15)) + '" stroke="' + T.open + '" stroke-width="1.2" class="tr8-open-s"/>';
    s += towerC(X(-45), Yc(18), 22, 32, 19) + towerC(X(45), Yc(18), 22, 32, 19);
    s += goldPile(X(-27), Yc(30), lvl >= 1 ? Math.min(lvl, 2) : 0, 1) + goldPile(X(27), Yc(31), lvl >= 2 ? lvl - 1 : 0, 1);
    return s + '</g></g>';
  }
  /* small fort: a curved wooden palisade, a watchtower with a roof, the owner's flag, gold by level */
  function fort(cx, cy, own, lvl, rampY) {
    var s = '<g class="tr8-fort">' + bldWrap(cx, cy, BLD.fort), st = '', sh = '', x, B = BLD.fort;
    if (rampY != null) s += '<path d="M' + f(cx - 7) + ' ' + f(cy + 12) + 'L' + f(cx + 7) + ' ' + f(cy + 12) + 'L' + f(cx + 11) + ' ' + f(rampY - 9) + 'L' + f(cx - 11) + ' ' + f(rampY - 9) + 'Z" fill="' + T.sand + '" class="tr8-sand"/>';
    s += '<ellipse cx="' + f(cx) + '" cy="' + f(cy + 14) + '" rx="36" ry="7" fill="' + INK + '" opacity=".16"/>';
    for (x = -32; x <= 32; x += 6.4) {
      var yb = cy - 6 + (x * x) / (32 * 32) * 12, top = yb - 17;
      st += 'M' + f(cx + x - 3) + ' ' + f(yb) + 'V' + f(top + 4) + 'L' + f(cx + x) + ' ' + f(top) + 'L' + f(cx + x + 3) + ' ' + f(top + 4) + 'V' + f(yb) + 'Z';
      sh += 'M' + f(cx + x + 0.6) + ' ' + f(yb) + 'V' + f(top + 1) + 'L' + f(cx + x + 3) + ' ' + f(top + 4) + 'V' + f(yb) + 'Z';
    }
    s += '<path d="' + st + '" fill="' + T.wood + '" class="tr8-wood"/><path d="' + sh + '" fill="' + T.woodSh + '" class="tr8-wood-sh"/>';
    // watchtower: legs, brace, cabin, roof (kept low so the north gate guards stand clear of it)
    s += '<path d="M' + f(cx - 10) + ' ' + f(cy + 12) + 'V' + f(cy - 10) + 'M' + f(cx + 10) + ' ' + f(cy + 12) + 'V' + f(cy - 10) + '" stroke="' + T.woodDk + '" stroke-width="4" stroke-linecap="round" class="tr8-wood-dk"/>' +
      '<path d="M' + f(cx - 10) + ' ' + f(cy + 9) + 'L' + f(cx + 10) + ' ' + f(cy - 6) + 'M' + f(cx + 10) + ' ' + f(cy + 9) + 'L' + f(cx - 10) + ' ' + f(cy - 6) + '" stroke="' + T.woodDk + '" stroke-width="2" class="tr8-wood-dk"/>' +
      '<rect x="' + f(cx - 15) + '" y="' + f(cy - 34) + '" width="30" height="24" rx="1.5" fill="' + T.woodHi + '" class="tr8-wood-hi"/>' +
      '<rect x="' + f(cx + 7) + '" y="' + f(cy - 34) + '" width="8" height="24" fill="' + T.wood + '" class="tr8-wood"/>' +
      winShape(cx + B.x0, cy + B.top, B.w, B.h, own) +
      '<rect x="' + f(cx - 16.5) + '" y="' + f(cy - 11) + '" width="33" height="3.4" rx="1.2" fill="' + T.woodSh + '" class="tr8-wood-sh"/>' +
      '<path d="M' + f(cx - 21) + ' ' + f(cy - 32) + 'L' + f(cx) + ' ' + f(cy - 48) + 'L' + f(cx + 21) + ' ' + f(cy - 32) + 'Z" fill="' + T.roof + '" class="tr8-roof"/>' +
      '<path d="M' + f(cx) + ' ' + f(cy - 32) + 'L' + f(cx) + ' ' + f(cy - 48) + 'L' + f(cx + 21) + ' ' + f(cy - 32) + 'Z" fill="' + T.roofSh + '" class="tr8-roof-sh"/>';
    s += flagShape(cx, cy - 47, own, 0.5, 'tr8-fort-flag');
    s += goldPile(cx - 22, cy + 18, lvl >= 1 ? Math.min(lvl, 2) : 0, 0.9) + (lvl >= 3 ? goldPile(cx + 22, cy + 19, 1, 0.8) : '');
    return s + '</g></g>';
  }

  /* ------------------------------------------------------------------ FIELD: the Ставка and the cannon towers (ADDENDUM 27 B)
     Placeholder vector art (stylised, flat fills + the same soft shading as the props; no filters). Real bitmap art can come
     later: pass o.img (a path under assets/, e.g. 'assets/struct/tower-p1.webp') and the builder draws that image in the
     same box instead of the vector body — the damage marks, the HP bar and the destroyed state stay on top.
     Every builder is FIELD space: engine (x, y) of the structure's centre, drawn centred there (the body rises up-screen a
     little; the far side's structures stay mostly on the field). States: 'ok' (hp > 2/3), 'hit' (cracks, a broken crenel /
     torn cloth), 'low' (hp ≤ 1/3: a lean, smoke), 'down' (a rubble / burnt heap, a fallen flag). The HP bar shows only while
     damaged and not destroyed. o = { hp, hpMax, down, img, flash (a hit flash class), lane } */
  /* merge pass (phone read): the structures are drawn ST_K × their design size, scaled about their centre, so a tower stands
     ~1.4 × a rider and the Ставка is clearly the biggest thing in the back row. They take the same display step off their
     engine spot as the start formation (homeOut: the General's CAMP_SPOT step — the near side 13 up, the far side 55 in), so a
     figure on a neighbouring back-row cell stands level with them and the far ones keep their tops on the field. */
  var ST_K = { tower: 1.5, hq: 1.75 }, TENT_K = 1.3, ST_STEP = { p1: -13, p2: 55 };
  function stAt(side, y) { return Y(y) + ST_STEP[sideOf(side) === 'p2' ? 'p2' : 'p1']; }
  function stScale(cx, cy, k) { return ' transform="translate(' + f(cx) + ' ' + f(cy) + ') scale(' + k + ') translate(' + f(-cx) + ' ' + f(-cy) + ')"'; }
  /** structFoot(S) → FIELD-svg y of a structure's depth lines ({ kind, side, x, y }): back = where the Ставка's tent meets the
   *  ground (its back half: the shadow, back stakes, the tent, the flags), front = the front of its palisade ring / a tower's
   *  footing. The UI stacks each part in the figures' layer at that line (a figure whose feet are above it is drawn behind). */
  function structFoot(S) {
    var cy = stAt(S.side, S.y);
    if (S.kind === 'hq') return { back: cy + 4 * ST_K.hq, front: cy + 22 * ST_K.hq };
    return { back: cy + 20 * ST_K.tower, front: cy + 20 * ST_K.tower };
  }
  /** hqGeneral(side) → FIELD-svg y where the General's feet stand: inside the palisade ring, in front of the tent door and
   *  behind the front stakes (between structFoot back and front) */
  function hqGeneral(side, y) { return stAt(side, y == null ? (sideOf(side) === 'p2' ? 975 : 25) : y) + 14 * ST_K.hq; }
  function structState(o) {
    if (o.down) return 'down';
    var p = o.hpMax > 0 ? o.hp / o.hpMax : 1;
    return p > 2 / 3 ? 'ok' : p > 1 / 3 ? 'hit' : 'low';
  }
  function structBar(cx, top, w, o, side) {
    if (o.down || !(o.hpMax > 0) || o.hp >= o.hpMax) return '';
    var p = Math.max(0, Math.min(1, o.hp / o.hpMax)), c = p > 0.5 ? ACC.good : p > 0.25 ? ACC.mid : ACC.bad;
    return '<g class="tr8-st-hp" data-hp="' + Math.round(o.hp) + '"><rect x="' + f(cx - w / 2 - 1.5) + '" y="' + f(top - 1.5) + '" width="' + f(w + 3) + '" height="8" rx="4" fill="' + INK + '" opacity=".55"/>' +
      '<rect x="' + f(cx - w / 2) + '" y="' + f(top) + '" width="' + f(w) + '" height="5" rx="2.5" fill="#FFFFFF" opacity=".25"/>' +
      '<rect x="' + f(cx - w / 2) + '" y="' + f(top) + '" width="' + f(Math.max(1, w * p)) + '" height="5" rx="2.5" fill="' + c + '"/>' +
      '<rect x="' + f(cx - w / 2) + '" y="' + f(top) + '" width="3" height="5" rx="1.5" fill="' + pal(side).c + '"/></g>';
  }
  function smoke(cx, cy, k) {
    return '<g class="tr8-st-smoke" opacity=".55"><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(6 * k) + '" fill="#6B6B6B"/>' +
      '<circle cx="' + f(cx + 5 * k) + '" cy="' + f(cy - 7 * k) + '" r="' + f(5 * k) + '" fill="#8A8A8A"/><circle cx="' + f(cx - 2 * k) + '" cy="' + f(cy - 13 * k) + '" r="' + f(4 * k) + '" fill="#A5A5A5"/></g>';
  }
  function flagPole(x, base, h, side, d, fallen) {
    var p = pal(side);
    if (fallen) return '<g class="tr8-st-flag is-fallen"><path d="M' + f(x) + ' ' + f(base) + 'l' + f(d * h * 0.9) + ' ' + f(-h * 0.25) + '" stroke="' + T.pole + '" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M' + f(x + d * h * 0.55) + ' ' + f(base - h * 0.16) + 'l' + f(d * 10) + ' ' + f(-3) + 'l' + f(-d * 2) + ' 7z" fill="' + p.lo + '" opacity=".8"/></g>';
    return '<g class="tr8-st-flag"><path d="M' + f(x) + ' ' + f(base) + 'V' + f(base - h) + '" stroke="' + T.pole + '" stroke-width="2" stroke-linecap="round"/>' +
      '<g class="tr8-pennant-cloth tr8-flutter"><path d="M' + f(x) + ' ' + f(base - h + 1) + 'q' + f(d * 7) + ' -3 ' + f(d * 14) + ' 1q' + f(-d * 3) + ' 4 0 9q' + f(-d * 7) + ' -3 ' + f(-d * 14) + ' -1z" fill="' + p.c + '" class="tr8-team-fill"/>' +
      '<path d="M' + f(x) + ' ' + f(base - h + 1) + 'q' + f(d * 7) + ' -3 ' + f(d * 14) + ' 1l' + f(-d * 1) + ' 2q' + f(-d * 7) + ' -3 ' + f(-d * 13) + ' 0z" fill="' + p.hi + '" opacity=".8"/></g>' +
      '<circle cx="' + f(x) + '" cy="' + f(base - h - 1) + '" r="2" fill="' + GOLD.c + '"/></g>';
  }
  function rubble(cx, cy, w, side, burnt) {
    var c = burnt ? '#5A4636' : T.stoneSh, c2 = burnt ? '#3E3026' : '#BBAA8C';
    return '<g class="tr8-st-rubble"><ellipse cx="' + f(cx) + '" cy="' + f(cy + 6) + '" rx="' + f(w * 0.62) + '" ry="' + f(w * 0.2) + '" fill="' + INK + '" opacity=".22"/>' +
      '<path d="M' + f(cx - w * 0.5) + ' ' + f(cy + 6) + 'q' + f(w * 0.12) + ' ' + f(-w * 0.3) + ' ' + f(w * 0.3) + ' ' + f(-w * 0.26) + 'l' + f(w * 0.1) + ' ' + f(-w * 0.14) + 'l' + f(w * 0.22) + ' ' + f(w * 0.08) +
        'q' + f(w * 0.24) + ' ' + f(-w * 0.04) + ' ' + f(w * 0.38) + ' ' + f(w * 0.32) + 'z" fill="' + c + '"/>' +
      '<path d="M' + f(cx - w * 0.22) + ' ' + f(cy - 2) + 'h' + f(w * 0.16) + 'v' + f(w * 0.12) + 'h' + f(-w * 0.16) + 'z M' + f(cx + w * 0.08) + ' ' + f(cy + 1) + 'h' + f(w * 0.18) + 'v' + f(w * 0.1) + 'h' + f(-w * 0.18) + 'z" fill="' + c2 + '"/>' +
      '<path d="M' + f(cx - w * 0.36) + ' ' + f(cy + 2) + 'l' + f(w * 0.34) + ' ' + f(-w * 0.18) + 'M' + f(cx + w * 0.02) + ' ' + f(cy - 4) + 'l' + f(w * 0.3) + ' ' + f(w * 0.14) + '" stroke="' + T.woodDk + '" stroke-width="3" stroke-linecap="round"/>' +
      smoke(cx + w * 0.1, cy - w * 0.25, 0.8) + '</g>';
  }
  function cracks(cx, cy, k) {
    return '<g class="tr8-st-cracks" fill="none" stroke="#4A3A2A" stroke-width="' + f(1.4 * k) + '" stroke-linecap="round" stroke-linejoin="round" opacity=".75">' +
      '<path d="M' + f(cx - 6 * k) + ' ' + f(cy - 10 * k) + 'l' + f(3 * k) + ' ' + f(5 * k) + 'l' + f(-3 * k) + ' ' + f(4 * k) + 'l' + f(4 * k) + ' ' + f(5 * k) + '"/>' +
      '<path d="M' + f(cx + 7 * k) + ' ' + f(cy - 4 * k) + 'l' + f(-3 * k) + ' ' + f(4 * k) + 'l' + f(3 * k) + ' ' + f(3 * k) + '"/></g>';
  }
  /* V9 (ADDENDUM 29 §3): the tower's gunner — a full cutout figure (the same art a cannon token's gunner gets: unitArt with
     type 'cannon', so the culture's plain infantry) standing on the platform top (cy − 30, pre-scale) behind the gun's breech,
     with his linstock. o.gunner === false hides him; o.gunnerArt (a path under assets/) overrides the art; o.army picks the
     culture (default jp). The figure is a raster <image> like every token — no filters. */
  function towerGunner(cx, cy, d, o) {
    if (o.gunner === false) return '';
    var src = o.gunnerArt ? (/^(https?:|data:|\/)/.test(o.gunnerArt) ? o.gunnerArt : base + o.gunnerArt) : unitArt({ type: 'cannon', army: o.army, slot: o.gunnerSlot });
    var gx = cx - 11.5 * d, gy = cy - 30, gh = 25;
    return '<g class="tr8-st-gunner">' + linstock(gx - 7 * d, gy, gh * 0.82, -d) + figImg(src, gx, gy, gh, d < 0, 'tr8-figimg tr8-st-gunner-img').s + '</g>';
  }
  /** towerGunAt(side, x, y) → FIELD-svg point { x, y } of a tower's muzzle (for the shot FX), after the structure's scale */
  function towerGunAt(side, x, y) {
    var sd = sideOf(side), cx = XS(x), cy = stAt(sd, y), d = x < 300 ? 1 : -1, K = ST_K.tower;
    return { x: cx + 15.5 * d * K, y: cy - 42.5 * K };
  }
  /* owner V12 «небольшой деревянный забор вокруг боковых фортов»: a low palisade ring of pointed stakes around a side tower's
     foot, in place of a bare base. Drawn before the tower body so the front stakes sit below the stone footing and the back
     stakes tuck behind the tower. Pure decoration — the structure's foot line is unchanged. */
  function towerFence(cx, cy, side) {
    var rx = 27, ry = 7, by = cy + 16, N = 16, st = '', sh = '', i, a, sx, sy, hh = 9;
    for (i = 0; i < N; i++) {
      a = (i / N) * Math.PI * 2; sx = cx + Math.cos(a) * rx; sy = by + Math.sin(a) * ry;
      st += 'M' + f(sx - 2) + ' ' + f(sy) + 'V' + f(sy - hh + 2) + 'L' + f(sx) + ' ' + f(sy - hh) + 'L' + f(sx + 2) + ' ' + f(sy - hh + 2) + 'V' + f(sy) + 'Z';
      sh += 'M' + f(sx + 0.5) + ' ' + f(sy) + 'V' + f(sy - hh + 3) + 'L' + f(sx + 2) + ' ' + f(sy - hh + 2) + 'V' + f(sy) + 'Z';
    }
    return '<g class="tr8-tower-fence">' +
      '<ellipse cx="' + f(cx) + '" cy="' + f(by - 2) + '" rx="' + f(rx - 1) + '" ry="' + f(ry) + '" fill="none" stroke="' + T.woodDk + '" stroke-width="1.6" opacity=".85"/>' +
      '<path d="' + st + '" fill="' + T.wood + '" class="tr8-wood"/><path d="' + sh + '" fill="' + T.woodSh + '" class="tr8-wood-sh"/></g>';
  }
  /** tower(side, x, y, o) → FIELD '<g>': a stone-footed wooden watchtower with a small cannon on its top, its GUNNER standing
   *  behind the gun (V9), the team pennant. o = { hp, hpMax, down, img, flash, id, army, gunner: false, gunnerArt } */
  function tower(side, x, y, o) {
    o = o || {};
    // the far (p2) side's structures stand a little further in (as its General does, CAMP_SPOT): the body rises up-screen, so
    // drawn on its own back edge most of it would leave the field under the top bar
    var sd = sideOf(side), p = pal(sd), st = structState(o), cx = XS(x), cy = stAt(sd, y), sh = uid('s'), wg = uid('w'), sg = uid('g');
    var d = x < 300 ? 1 : -1;                                      // the gun points toward the field centre
    var lean = st === 'low' ? ' transform="rotate(' + (-4 * d) + ' ' + f(cx) + ' ' + f(cy + 18) + ')"' : '';
    var s = '<g class="tr8-struct tr8-tower tr8-' + sd + ' is-' + st + (o.flash ? ' is-flash' : '') + '" data-id="' + esc(o.id || ('tower:' + sd)) + '" data-state="' + st + '">' +
      '<defs>' + shadowDef(sh, p.sh, 0.4) + vgrad(wg, T.wood) + vgrad(sg, T.stone, 0.2, 0.2) + '</defs><g class="tr8-st-k"' + stScale(cx, cy, ST_K.tower) + '>' +
      '<ellipse cx="' + f(cx) + '" cy="' + f(cy + 20) + '" rx="30" ry="9" fill="url(#' + sh + ')"/>';
    if (st === 'down') return s + rubble(cx, cy + 10, 44, sd, false) + flagPole(cx - 6, cy + 14, 22, sd, d, true) + '</g></g>';
    if (o.img) return s + '<image href="' + esc(o.img) + '" x="' + f(cx - 30) + '" y="' + f(cy - 42) + '" width="60" height="66" preserveAspectRatio="xMidYMax meet"/>' +
      (st !== 'ok' ? cracks(cx, cy, 1) : '') + (st === 'low' ? smoke(cx + 8, cy - 40, 1) : '') + structBar(cx, sd === 'p2' ? cy + 26 : cy - 50, 40, o, sd) + '</g></g>';
    s += towerFence(cx, cy, sd) + flagPole(cx - 16 * d, cy - 30, 22, sd, -d, false) + '<g class="tr8-st-body"' + lean + '>' +
      // stone footing
      '<path d="M' + f(cx - 20) + ' ' + f(cy + 20) + 'L' + f(cx - 17) + ' ' + f(cy + 6) + 'H' + f(cx + 17) + 'L' + f(cx + 20) + ' ' + f(cy + 20) + 'Z" fill="url(#' + sg + ')" class="tr8-stone"/>' +
      '<path d="M' + f(cx - 18) + ' ' + f(cy + 13) + 'H' + f(cx + 18) + 'M' + f(cx - 6) + ' ' + f(cy + 6) + 'V' + f(cy + 13) + 'M' + f(cx + 8) + ' ' + f(cy + 13) + 'V' + f(cy + 20) + '" stroke="' + T.stoneSh + '" stroke-width="1.2"/>' +
      // wooden legs and braces
      '<path d="M' + f(cx - 14) + ' ' + f(cy + 7) + 'L' + f(cx - 11) + ' ' + f(cy - 22) + 'M' + f(cx + 14) + ' ' + f(cy + 7) + 'L' + f(cx + 11) + ' ' + f(cy - 22) + '" stroke="' + T.woodSh + '" stroke-width="4.5" stroke-linecap="round"/>' +
      '<path d="M' + f(cx - 13) + ' ' + f(cy + 4) + 'L' + f(cx + 12) + ' ' + f(cy - 18) + 'M' + f(cx + 13) + ' ' + f(cy + 4) + 'L' + f(cx - 12) + ' ' + f(cy - 18) + '" stroke="' + T.wood + '" stroke-width="2.6" stroke-linecap="round"/>' +
      // the platform with a plank parapet
      '<rect x="' + f(cx - 19) + '" y="' + f(cy - 30) + '" width="38" height="10" rx="2" fill="url(#' + wg + ')" class="tr8-wood"/>' +
      '<path d="M' + f(cx - 19) + ' ' + f(cy - 25) + 'H' + f(cx + 19) + '" stroke="' + T.woodDk + '" stroke-width="1" opacity=".5"/>' +
      (st === 'ok' ? '<path d="M' + f(cx - 17) + ' ' + f(cy - 30) + 'v-5h6v5M' + f(cx + 11) + ' ' + f(cy - 30) + 'v-5h6v5" fill="' + T.woodHi + '"/>'
        : '<path d="M' + f(cx + 11) + ' ' + f(cy - 30) + 'v-5h6v5" fill="' + T.woodHi + '"/><path d="M' + f(cx - 17) + ' ' + f(cy - 30) + 'l3 -3l3 3" fill="' + T.woodSh + '"/>') +
      // V9 (ADDENDUM 29 §3): the GUNNER stands on the platform behind the gun, on its breech side, facing the way it fires
      towerGunner(cx, cy, d, o) +
      // the cannon on top (a dark barrel on a little carriage), pointing toward the field centre
      '<g class="tr8-st-gun"><rect x="' + f(cx - 7) + '" y="' + f(cy - 37) + '" width="14" height="6" rx="2" fill="' + T.woodSh + '"/>' +
      '<path d="M' + f(cx - 3 * d) + ' ' + f(cy - 41) + 'L' + f(cx + 15 * d) + ' ' + f(cy - 45) + 'L' + f(cx + 16 * d) + ' ' + f(cy - 40) + 'L' + f(cx - 3 * d) + ' ' + f(cy - 35) + 'Z" fill="#3A3F47"/>' +
      '<circle cx="' + f(cx - 3 * d) + '" cy="' + f(cy - 38) + '" r="4.2" fill="#2B2F35"/><circle cx="' + f(cx + 15.5 * d) + '" cy="' + f(cy - 42.5) + '" r="1.6" fill="#15181C"/>' +
      '<circle cx="' + f(cx - 5) + '" cy="' + f(cy - 31) + '" r="2.6" fill="' + T.woodDk + '"/><circle cx="' + f(cx + 5) + '" cy="' + f(cy - 31) + '" r="2.6" fill="' + T.woodDk + '"/></g>' +
      // a team band on the platform
      '<rect x="' + f(cx - 19) + '" y="' + f(cy - 22) + '" width="38" height="3" fill="' + p.c + '" class="tr8-team-fill" opacity=".9"/>' +
      (st !== 'ok' ? cracks(cx, cy - 4, 1) : '') + '</g>' +
      (st === 'low' ? smoke(cx + 6 * d, cy - 46, 1) : '');
    return s + structBar(cx, sd === 'p2' ? cy + 26 : cy - 58, 40, o, sd) + '</g></g>';   // the far side's bar under it (on the field)
  }
  /* the Ставка gun's geometry (pre-scale, relative to the structure centre): a low wooden deck at the tent door's right, the
     gun on it facing outward and toward the enemy (p1: muzzle up-screen; p2: muzzle down-screen, toward the field) */
  var HQ_GUN = { dx: 31, deck: -7, k: 1.3, ang: { p1: -32, p2: 22 }, len: 13 };
  /* the gun's local geometry (before the emplacement's own scale HQ_GUN.k about its foot (x, top + 14)) and the muzzle after it */
  function hqGunGeo(cx, cy, sd) {
    var a = HQ_GUN.ang[sd === 'p2' ? 'p2' : 'p1'], x = cx + HQ_GUN.dx, top = cy + HQ_GUN.deck, ax = x + 1, ay = top - 5.5, r = a * Math.PI / 180;
    var mx = ax + Math.cos(r) * HQ_GUN.len, my = ay + Math.sin(r) * HQ_GUN.len, px = x, py = top + 14, K = HQ_GUN.k;
    return { a: a, x: x, top: top, ax: ax, ay: ay, px: px, py: py, mx: px + (mx - px) * K, my: py + (my - py) * K };
  }
  function hqGun(cx, cy, sd) {
    var g = hqGunGeo(cx, cy, sd), x = g.x, top = g.top;
    return '<g class="tr8-hq-gun"' + stScale(g.px, g.py, HQ_GUN.k) + '>' +
      // the emplacement: a short stand (stone footing, two posts) under a plank deck — tall enough that the palisade's front
      // stakes hide only its foot
      '<ellipse cx="' + f(x) + '" cy="' + f(top + 14) + '" rx="12" ry="3.2" fill="' + INK + '" opacity=".22"/>' +
      '<path d="M' + f(x - 10) + ' ' + f(top + 14) + 'L' + f(x - 9) + ' ' + f(top + 8) + 'H' + f(x + 9) + 'L' + f(x + 10) + ' ' + f(top + 14) + 'Z" fill="' + T.stone + '" class="tr8-stone"/>' +
      '<path d="M' + f(x - 7) + ' ' + f(top + 8) + 'V' + f(top) + 'M' + f(x + 7) + ' ' + f(top + 8) + 'V' + f(top) + '" stroke="' + T.woodSh + '" stroke-width="3" stroke-linecap="round"/>' +
      '<rect x="' + f(x - 12) + '" y="' + f(top - 1.5) + '" width="24" height="4" rx="1.2" fill="' + T.wood + '" class="tr8-wood"/>' +
      '<rect x="' + f(x - 12) + '" y="' + f(top + 1.2) + '" width="24" height="1.3" fill="' + T.woodDk + '" opacity=".45"/>' +
      // the carriage trail, the barrel (rotated about its axle), the wheel, a tiny pyramid of balls
      '<path d="M' + f(x - 9) + ' ' + f(top - 1.5) + 'L' + f(g.ax) + ' ' + f(g.ay - 1.5) + 'L' + f(g.ax + 2.5) + ' ' + f(g.ay + 1.5) + 'L' + f(x - 6) + ' ' + f(top - 1.5) + 'Z" fill="' + T.woodSh + '"/>' +
      '<g transform="rotate(' + g.a + ' ' + f(g.ax) + ' ' + f(g.ay) + ')"><rect x="' + f(g.ax - 5) + '" y="' + f(g.ay - 2.8) + '" width="' + f(HQ_GUN.len + 5) + '" height="5.6" rx="2.6" fill="#3A3F47"/>' +
        '<rect x="' + f(g.ax + HQ_GUN.len - 2.2) + '" y="' + f(g.ay - 3.3) + '" width="2.6" height="6.6" rx="1" fill="#2B2F35"/><circle cx="' + f(g.ax - 5) + '" cy="' + f(g.ay) + '" r="2.3" fill="#2B2F35"/>' +
        '<rect x="' + f(g.ax - 3) + '" y="' + f(g.ay - 2.2) + '" width="' + f(HQ_GUN.len) + '" height="1.3" rx=".6" fill="#FFFFFF" opacity=".2"/></g>' +
      '<circle cx="' + f(g.ax) + '" cy="' + f(g.ay + 1.5) + '" r="4.2" fill="' + T.woodDk + '"/><circle cx="' + f(g.ax) + '" cy="' + f(g.ay + 1.5) + '" r="1.5" fill="' + T.woodHi + '"/>' +
      '<circle cx="' + f(x - 8.5) + '" cy="' + f(top - 3.2) + '" r="1.7" fill="#2B2F35"/><circle cx="' + f(x - 5.3) + '" cy="' + f(top - 3.2) + '" r="1.7" fill="#2B2F35"/><circle cx="' + f(x - 6.9) + '" cy="' + f(top - 5.8) + '" r="1.7" fill="#3A3F47"/>' +
      '</g>';
  }
  /** hqGunAt(side, x, y) → FIELD-svg point { x, y } of the Ставка gun's muzzle (for the shot FX), after the structure's scale */
  function hqGunAt(side, x, y) {
    var sd = sideOf(side), cx = XS(x), cy = stAt(sd, y == null ? (sd === 'p2' ? 975 : 25) : y), g = hqGunGeo(cx, cy, sd), K = ST_K.hq;
    return { x: cx + (g.mx - cx) * K, y: cy + (g.my - cy) * K };
  }
  /** hq(side, x, y, o) → FIELD '<g>': the Ставка — a team pavilion (tent) inside a ring of wooden palisade stakes with two
   *  fluttering team flags; the General's token stands in front of the tent (campSpot). V9: ONE cannon of its own at the
   *  General, on a low emplacement by the tent door (o.gun === false hides it). */
  function hq(side, x, y, o) {
    o = o || {};
    var sd = sideOf(side), p = pal(sd), st = structState(o), cx = XS(x), cy = stAt(sd, y), sh = uid('s'), tg = uid('t'), K0 = ST_K.hq;
    var part = o.part === 'back' || o.part === 'front' ? o.part : null;
    // V92 owner «ставка убирается — только командир со своей свитой»: o.bare draws no palisade / tent / gun — only a trodden
    // patch under the General and his guard, with the Ставка's HP bar once it is hurt
    if (o.bare) {
      if (part === 'front' || st === 'down') return '';
      var bs = uid('s');
      return '<g class="tr8-struct tr8-hq tr8-hq-bare tr8-' + sd + ' is-' + st + (o.flash ? ' is-flash' : '') + '" data-id="' + esc(o.id || ('hq:' + sd)) + '" data-state="' + st + '">' +
        '<defs>' + shadowDef(bs, p.sh, 0.3) + '</defs><g class="tr8-st-k"' + stScale(cx, cy, K0) + '>' +
        '<ellipse cx="' + f(cx) + '" cy="' + f(cy + 6) + '" rx="58" ry="22" fill="url(#' + bs + ')"/>' +
        '<ellipse cx="' + f(cx) + '" cy="' + f(cy + 4) + '" rx="46" ry="16" fill="' + T.sand + '" opacity=".35" class="tr8-sand"/>' +
        structBar(cx, sd === 'p2' ? cy + 30 : cy - 62, 52, o, sd) + '</g></g>';
    }
    // the stakes of the palisade ring (ellipse rx 46 / ry 18 round the tent); front = the near half (drawn over the General)
    var stakes = function (from, to, front) {
      var out = '', sh2 = '', n = 0;
      for (var a = from; a <= to + 1e-6; a += 0.7, n++) {
        var t = a / 14 * Math.PI, sx = cx + Math.cos(t) * 46, sy = cy + 4 + Math.sin(t) * 18;
        var ai = Math.round(a);
        if ((st !== 'ok' && (ai === 3 || ai === 9 || ai === 20)) || (st === 'low' && (ai === 5 || ai === 11 || ai === 16 || ai === 24))) continue;   // broken stakes
        var hgt = (front ? 15 : 12) + (n % 3 === 1 ? 1.5 : 0);
        out += 'M' + f(sx - 3) + ' ' + f(sy) + 'V' + f(sy - hgt) + 'l3 -4l3 4V' + f(sy) + 'Z';
        sh2 += 'M' + f(sx + 0.6) + ' ' + f(sy) + 'V' + f(sy - hgt - 0.5) + 'l2.4 3.2V' + f(sy) + 'Z';
      }
      if (!out) return '';
      // two rope bindings run along the ring through the stakes (the ring reads as one fence, not loose sticks)
      var rail = function (h) {
        var d = '', t0 = from / 14 * Math.PI, t1 = to / 14 * Math.PI, k = 12;
        for (var q = 0; q <= k; q++) { var tt = t0 + (t1 - t0) * q / k; d += (q ? 'L' : 'M') + f(cx + Math.cos(tt) * 46) + ' ' + f(cy + 4 + Math.sin(tt) * 18 - h); }
        return d;
      };
      return '<g class="tr8-palisade' + (front ? ' is-front' : '') + '"><path d="' + out + '" fill="' + (front ? T.wood : T.woodSh) + '" stroke="' + T.woodDk + '" stroke-width=".8" class="tr8-wood"/>' +
        '<path d="' + sh2 + '" fill="' + (front ? T.woodSh : T.woodDk) + '" opacity=".55"/>' +
        '<path d="' + rail(front ? 4 : 3) + rail(front ? 10 : 8) + '" fill="none" stroke="' + T.woodDk + '" stroke-width="1.3" opacity=".8"/></g>';
    };
    var cls = function (extra) { return 'tr8-' + sd + ' is-' + st + (o.flash ? ' is-flash' : '') + extra; };
    // HQ FIX (o.shield): while both towers stand the Ставка is covered — a faint glass dome over the ring (team-tinted rim, a
    // soft highlight) and a small shield badge on its shoulder; drawn over the General (the front part / the whole ring)
    var shield = function () {
      if (!o.shield || st === 'down') return '';
      var dg = uid('d'), top = cy - 50, bx = cx + 36, by = cy - 30;
      return '<g class="tr8-hq-shield" data-shield="1"><defs><radialGradient id="' + dg + '" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".22"/>' +
        '<stop offset=".7" stop-color="' + p.hi + '" stop-opacity=".12"/><stop offset="1" stop-color="' + p.c + '" stop-opacity=".28"/></radialGradient></defs>' +
        '<g class="tr8-hq-dome"><path d="M' + f(cx - 52) + ' ' + f(cy + 6) + 'C' + f(cx - 52) + ' ' + f(top - 4) + ' ' + f(cx + 52) + ' ' + f(top - 4) + ' ' + f(cx + 52) + ' ' + f(cy + 6) + 'Z" fill="url(#' + dg + ')"/>' +
        '<path d="M' + f(cx - 52) + ' ' + f(cy + 6) + 'C' + f(cx - 52) + ' ' + f(top - 4) + ' ' + f(cx + 52) + ' ' + f(top - 4) + ' ' + f(cx + 52) + ' ' + f(cy + 6) + '" fill="none" stroke="' + p.hi + '" stroke-width="1.6" stroke-opacity=".75" stroke-dasharray="5 3"/>' +
        '<path d="M' + f(cx - 30) + ' ' + f(cy - 30) + 'Q' + f(cx - 18) + ' ' + f(top + 2) + ' ' + f(cx + 2) + ' ' + f(top + 1) + '" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-opacity=".55"/></g>' +
        '<g class="tr8-hq-badge"><path d="M' + f(bx) + ' ' + f(by - 8) + 'l7 2.6v4.6c0 4.4-3 7.4-7 9c-4-1.6-7-4.6-7-9v-4.6z" fill="' + p.c + '" stroke="#FFFFFF" stroke-width="1.4" class="tr8-team-fill"/>' +
        '<path d="M' + f(bx - 2.8) + ' ' + f(by + 0.5) + 'l2 2.2l3.8 -4.2" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g></g>';
    };
    if (part === 'front') {
      if (st === 'down') return '';
      return '<g class="tr8-struct-front tr8-hq-front ' + cls('') + '" data-of="' + esc(o.id || ('hq:' + sd)) + '"><g class="tr8-st-k"' + stScale(cx, cy, K0) + '>' +
        '<g class="tr8-st-body">' + stakes(0, 14, true) + '</g>' + shield() + '</g></g>';
    }
    var s = '<g class="tr8-struct tr8-hq ' + cls('') + '" data-id="' + esc(o.id || ('hq:' + sd)) + '" data-state="' + st + '">' +
      '<defs>' + shadowDef(sh, p.sh, 0.38) + vgrad(tg, p.c, 0.3, 0.25) + '</defs><g class="tr8-st-k"' + stScale(cx, cy, K0) + '>' +
      '<ellipse cx="' + f(cx) + '" cy="' + f(cy + 8) + '" rx="56" ry="23" fill="url(#' + sh + ')"/>' +
      // trodden ground inside the ring
      '<ellipse cx="' + f(cx) + '" cy="' + f(cy + 4) + '" rx="44" ry="17" fill="' + T.sand + '" opacity=".6" class="tr8-sand"/>';
    if (st === 'down') return s + rubble(cx, cy + 2, 60, sd, true) + flagPole(cx - 30, cy + 8, 26, sd, 1, true) + flagPole(cx + 30, cy + 8, 26, sd, -1, true) + '</g></g>';
    s += '<g class="tr8-st-body">' + stakes(14, 28, false);
    // the pavilion stands a size up inside the ring (TENT_K about its door sill), so it shows round the General in front of it
    s += '<g class="tr8-hq-tent"' + stScale(cx, cy + 4, TENT_K) + '>';
    if (o.img) s += '<image href="' + esc(o.img) + '" x="' + f(cx - 32) + '" y="' + f(cy - 40) + '" width="64" height="50" preserveAspectRatio="xMidYMax meet"/>';
    else s +=
      // the pavilion: a pitched roof over a cloth wall, team-coloured, a gold finial and a dark door flap
      '<path d="M' + f(cx - 24) + ' ' + f(cy + 4) + 'V' + f(cy - 12) + 'H' + f(cx + 24) + 'V' + f(cy + 4) + 'Z" fill="#F3EAD3"/>' +
      '<path d="M' + f(cx + 8) + ' ' + f(cy + 4) + 'V' + f(cy - 12) + 'H' + f(cx + 24) + 'V' + f(cy + 4) + 'Z" fill="#D9CCAE"/>' +
      '<path d="M' + f(cx - 24) + ' ' + f(cy - 12) + 'H' + f(cx + 24) + 'V' + f(cy - 8) + 'H' + f(cx - 24) + 'Z" fill="' + p.lo + '" opacity=".7"/>' +
      '<path d="M' + f(cx - 30) + ' ' + f(cy - 11) + 'Q' + f(cx - 10) + ' ' + f(cy - 20) + ' ' + f(cx) + ' ' + f(cy - 34) + 'Q' + f(cx + 10) + ' ' + f(cy - 20) + ' ' + f(cx + 30) + ' ' + f(cy - 11) + 'Z" fill="url(#' + tg + ')" stroke="' + p.lo + '" stroke-width="1" class="tr8-team-fill"/>' +
      '<path d="M' + f(cx) + ' ' + f(cy - 34) + 'V' + f(cy - 11) + 'M' + f(cx - 15) + ' ' + f(cy - 17) + 'L' + f(cx - 13) + ' ' + f(cy - 11) + 'M' + f(cx + 15) + ' ' + f(cy - 17) + 'L' + f(cx + 13) + ' ' + f(cy - 11) + '" stroke="' + p.hi + '" stroke-width="1.2" opacity=".7"/>' +
      // a scalloped valance along the roof's edge
      '<path d="M' + f(cx - 28) + ' ' + f(cy - 11) + 'q3.5 4 7 0q3.5 4 7 0q3.5 4 7 0q3.5 4 7 0q3.5 4 7 0q3.5 4 7 0q3.5 4 7 0q3.5 4 7 0" fill="' + GOLD.c + '" opacity=".85"/>' +
      '<path d="M' + f(cx - 6) + ' ' + f(cy + 4) + 'V' + f(cy - 6) + 'Q' + f(cx) + ' ' + f(cy - 10) + ' ' + f(cx + 6) + ' ' + f(cy - 6) + 'V' + f(cy + 4) + 'Z" fill="' + T.open + '"/>' +
      (st !== 'ok' ? '<path d="M' + f(cx + 10) + ' ' + f(cy - 22) + 'l6 4l-3 3l5 3" stroke="' + p.lo + '" stroke-width="2" fill="none" stroke-linecap="round"/>' + cracks(cx - 14, cy - 2, 0.8) : '');
    s += (o.img ? '' : flagPole(cx, cy - 33, 20, sd, 1, false)) + '</g>';
    // V9 (ADDENDUM 29 §3): the Ставка's ONE cannon, at the General — on a low raised emplacement beside the tent door, so the
    // palisade's front stakes never hide it; it auto-fires like the towers (hqGunAt gives its muzzle)
    if (o.gun !== false) s += hqGun(cx, cy, sd);
    // the whole ring when not split (the UI draws the front half as its own part, in front of the General)
    s += (part ? '' : stakes(0, 14, true)) + '</g>' +
      // the team banner on the tent's ridge and a flag on each side of the ring (they flutter: .tr8-pennant-cloth)
      flagPole(cx - 44, cy + 3, 34, sd, 1, false) + flagPole(cx + 44, cy + 3, 34, sd, -1, false) +
      (st === 'low' ? smoke(cx + 16, cy - 30, 1.1) : '') + (part ? '' : shield());
    return s + structBar(cx, sd === 'p2' ? cy + 30 : cy - 62, 52, o, sd) + '</g></g>';
  }
  /** structs(list, o) → '<svg viewBox>' the same box as field(): every structure of `list` ({ id, kind 'hq'|'tower', side, x, y,
   *  hp, hpMax, down, img?, army?, gunner?, gun? }), the far ones first; o = { flash: { id: true }, img: { 'hq:p1': path, … } |
   *  fn(s), army: 'tokugawa' | { p1, p2 } (the tower gunners' culture), gunner: false, gun: false } */
  function structs(list, o) {
    o = o || {};
    var L = (list || []).slice().sort(function (a, b) { return b.y - a.y; }), s = '';
    L.forEach(function (S) {
      var img = S.img || (typeof o.img === 'function' ? o.img(S) : o.img && o.img[S.id]) || null;
      var army = S.army || (o.army && typeof o.army === 'object' ? o.army[sideOf(S.side)] : o.army) || null;
      var so = { id: S.id, hp: S.hp, hpMax: S.hpMax, down: !!S.down, img: img, flash: !!(o.flash && o.flash[S.id]), part: o.part || null, shield: !!S.shield,
        army: army, gunner: S.gunner === false || o.gunner === false ? false : undefined, gun: S.gun === false || o.gun === false ? false : undefined, bare: !!(S.bare || o.bare) };
      s += S.kind === 'hq' ? hq(S.side, S.x, S.y, so) : tower(S.side, S.x, S.y, so);
    });
    var FWX = f(600 * AX), w = o.width != null ? o.width : '100%', h = o.height != null ? o.height : '100%';
    return '<svg ' + XMLNS + ' class="tr8-svg tr8-structs-svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + FWX + ' 1000" preserveAspectRatio="xMidYMid meet" overflow="visible" aria-hidden="true">' + s + '</svg>';
  }
  /* where the General figure stands on its Camp (engine coords), for a General token of SIZE.general·k px: the figures are
     drawn in 3/4 view (they rise up-screen from their feet), so the far Camp's General stands a little further in */
  var CAMP_SPOT = { p1: { x: 300, y: 38 }, p2: { x: 300, y: 920 } };   // r2: the enemy General a step lower — its head stays on the field
  function campSpot(side) { var c = CAMP_SPOT[sideOf(side) === 'p2' ? 'p2' : 'p1']; return { x: c.x, y: c.y }; }
  /** camp(side, o) → FIELD '<g>' : the side's Camp — OWNER-FIX-2 #3 / ADDENDUM 2: NO ground plate / dais / carpet and no
   *  banners (ADDENDUM 6). The General stands on the grass with only a soft team-tinted shadow (a token at campSpot(side), which
   *  carries its own back-banner head flag). The HP bar shows ONLY during a fight (drawn on the token), never at rest.
   *  Cracks when o.cracked (sudden death) as a subtle scorched-ground cue. */
  function camp(side, o) {
    o = o || {};
    var sd = sideOf(side), cx = XS(300), cy = sd === 'p2' ? 80 : 980, sh = uid('s');
    var s = '<g class="tr8-camp tr8-' + sd + (o.cracked ? ' is-cracked' : '') + '"><defs>' + shadowDef(sh, pal(sd).sh, 0.42) + '</defs>';
    s += '<ellipse cx="' + f(cx) + '" cy="' + f(cy) + '" rx="40" ry="10" fill="url(#' + sh + ')"/>';
    if (o.cracked) {
      s += '<g class="tr8-cracks" fill="none" stroke="#6E5B40" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".6">' +
        '<path d="M' + f(cx - 28) + ' ' + f(cy) + 'l6 4l-4 5l7 4"/><path d="M' + f(cx + 26) + ' ' + f(cy + 2) + 'l-5 4l6 3l-3 5"/></g>';
    }
    return s + '</g>';
  }

  /* ------------------------------------------------------------------ PIXEL: carts and cannons (64 × 64, facing right) */
  function wheel(x, y, r) {
    var sp = '';
    for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 + 0.3; sp += 'M' + f(x) + ' ' + f(y) + 'L' + f(x + Math.cos(a) * r * 0.78) + ' ' + f(y + Math.sin(a) * r * 0.78); }
    return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '" fill="' + T.woodDk + '"/><circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r * 0.78) + '" fill="' + T.woodSh + '"/>' +
      '<path d="' + sp + '" stroke="' + T.woodHi + '" stroke-width="' + f(r * 0.17) + '" stroke-linecap="round"/><circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r * 0.26) + '" fill="' + T.woodHi + '"/>';
  }
  /* colour helpers for the soft-shaded props (cart, draught animal, cannon): mix toward white / black */
  function hx(c) { var n = parseInt(String(c).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mixC(c, to, t) { var a = hx(c), b = hx(to); return '#' + a.map(function (v, i) { var x = Math.round(v + (b[i] - v) * t); return (x < 16 ? '0' : '') + x.toString(16); }).join(''); }
  function lit(c, t) { return mixC(c, '#FFFFFF', t); }
  function drk(c, t) { return mixC(c, '#000000', t); }
  /* a vertical light → dark gradient (top lit, bottom in shade): the props get the same soft 3D read as the painted figures */
  function vgrad(id, c, up, dn) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + lit(c, up == null ? 0.28 : up) + '"/>' +
      '<stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="' + drk(c, dn == null ? 0.32 : dn) + '"/></linearGradient>';
  }
  /* a soft radial body light (upper-left key light) for round shapes */
  function rgrad(id, c) {
    return '<radialGradient id="' + id + '" cx=".38" cy=".3" r=".78"><stop offset="0" stop-color="' + lit(c, 0.3) + '"/><stop offset=".6" stop-color="' + c + '"/>' +
      '<stop offset="1" stop-color="' + drk(c, 0.34) + '"/></radialGradient>';
  }
  function contact(x, y, rx, a) { return '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(rx) + '" ry="' + f(Math.max(1, rx * 0.36)) + '" fill="#10180A" opacity="' + (a || 0.32) + '"/>'; }
  function oxShape(col, horn, x0) {
    // a friendly side-view ox facing right, body centre ≈ (x0 + 10, 42); soft-shaded body, rim light along the back, hoof shadows
    var x = x0 || 40, gB = uid('o'), gL = uid('o'), gH = uid('o'), dk = drk(col, 0.22);
    var leg = function (lx, ly, h, fill) { return '<rect x="' + f(lx) + '" y="' + f(ly) + '" width="3.8" height="' + f(h) + '" rx="1.9" fill="' + fill + '"/>'; };
    return '<g class="tr8-ox"><defs>' + rgrad(gB, col) + vgrad(gL, col, 0.12, 0.4) + rgrad(gH, col) + '</defs>' +
      contact(x + 4, 57.4, 3.4) + contact(x + 15.5, 57.4, 3.4) + contact(x + 7.5, 58, 3.4) + contact(x + 19, 58, 3.4) +
      leg(x + 2, 44, 13, dk) + leg(x + 13.5, 44, 13, dk) +
      '<path d="M' + f(x - 1) + ' 38 Q' + f(x - 4) + ' 42 ' + f(x - 3) + ' 47" stroke="' + dk + '" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="' + f(x + 10) + '" cy="41" rx="12.6" ry="8.6" fill="url(#' + gB + ')"/>' +
      '<path d="M' + f(x + 1) + ' 36.4 Q' + f(x + 9) + ' 31.6 ' + f(x + 19.5) + ' 35.2" stroke="#FFF4E0" stroke-opacity=".55" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
      leg(x + 5.5, 45, 12.5, 'url(#' + gL + ')') + leg(x + 17, 45, 12.5, 'url(#' + gL + ')') +
      '<ellipse cx="' + f(x + 24.4) + '" cy="38.4" rx="6" ry="5.4" fill="url(#' + gH + ')"/>' +
      '<ellipse cx="' + f(x + 28) + '" cy="41.3" rx="3.6" ry="2.7" fill="#EDC7AE"/><ellipse cx="' + f(x + 28.6) + '" cy="40.6" rx="1.6" ry=".8" fill="#FFFFFF" opacity=".45"/>' +
      '<path d="M' + f(x + 21.5) + ' 34.5 Q' + f(x + 19) + ' 29.5 ' + f(x + 22.5) + ' 27.5" stroke="' + (horn || '#F4ECD8') + '" stroke-width="2.3" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="' + f(x + 19.6) + '" cy="36.4" rx="2.3" ry="1.4" fill="' + dk + '" transform="rotate(-25 ' + f(x + 19.6) + ' 36.4)"/>' +
      '<circle cx="' + f(x + 25.4) + '" cy="37" r="1.1" fill="#1B140F"/><circle cx="' + f(x + 25.7) + '" cy="36.6" r=".4" fill="#FFFFFF"/>' +
      '<path d="M' + f(x + 22) + ' 34 Q' + f(x + 25) + ' 32.6 ' + f(x + 28.5) + ' 34.6" stroke="#FFF4E0" stroke-opacity=".5" stroke-width="1.1" fill="none" stroke-linecap="round"/></g>';
  }
  function elephantShape(x0) {
    var x = x0 || 36, c = '#A9A6B2', d = '#8C8994', gB = uid('e'), gH = uid('e'), gL = uid('e');
    return '<g class="tr8-elephant"><defs>' + rgrad(gB, c) + rgrad(gH, c) + vgrad(gL, c, 0.1, 0.38) + '</defs>' +
      contact(x + 6, 57.4, 4.4) + contact(x + 20, 57.4, 4.4) + contact(x + 10, 58, 4.4) + contact(x + 24, 58, 4.4) +
      '<rect x="' + f(x + 3) + '" y="42" width="6" height="15" rx="3" fill="' + d + '"/><rect x="' + f(x + 17) + '" y="42" width="6" height="15" rx="3" fill="' + d + '"/>' +
      '<path d="M' + f(x - 1) + ' 36 Q' + f(x - 4) + ' 40 ' + f(x - 3) + ' 45" stroke="' + d + '" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="' + f(x + 13) + '" cy="37" rx="15" ry="11.5" fill="url(#' + gB + ')"/>' +
      '<path d="M' + f(x + 2) + ' 31 Q' + f(x + 12) + ' 24 ' + f(x + 24) + ' 29" stroke="#FFFFFF" stroke-opacity=".45" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
      '<rect x="' + f(x + 7) + '" y="43" width="6.4" height="14.5" rx="3.2" fill="url(#' + gL + ')"/><rect x="' + f(x + 21) + '" y="43" width="6.4" height="14.5" rx="3.2" fill="url(#' + gL + ')"/>' +
      '<path d="M' + f(x + 33) + ' 34 Q' + f(x + 37) + ' 42 ' + f(x + 35.5) + ' 50 Q' + f(x + 35) + ' 53.5 ' + f(x + 38) + ' 53" stroke="' + c + '" stroke-width="4.6" fill="none" stroke-linecap="round"/>' +
      '<circle cx="' + f(x + 29) + '" cy="31" r="8.5" fill="url(#' + gH + ')"/>' +
      '<path d="M' + f(x + 31.5) + ' 39 Q' + f(x + 35) + ' 41.5 ' + f(x + 37.5) + ' 40" stroke="#F6F0E0" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="' + f(x + 24.5) + '" cy="33" rx="5.4" ry="7.4" fill="' + d + '"/>' +
      '<path d="M' + f(x + 22) + ' 23.5 Q' + f(x + 29) + ' 20.5 ' + f(x + 35) + ' 25 L' + f(x + 33) + ' 28 Q' + f(x + 28) + ' 25 ' + f(x + 23.5) + ' 27 Z" fill="#C7372D"/>' +
      '<circle cx="' + f(x + 29) + '" cy="23.4" r="1.5" fill="' + GOLD.c + '"/>' +
      '<circle cx="' + f(x + 32.2) + '" cy="30" r="1.1" fill="#1B140F"/><circle cx="' + f(x + 32.5) + '" cy="29.6" r=".4" fill="#FFFFFF"/></g>';
  }
  function crewList(o, cu) {
    var L = Array.isArray(o.crew) && o.crew.length ? o.crew : CREW[cu] || CREW.jp;
    return L.map(function (a) { a = FOOT_SWAP[a] || a; return /[./]/.test(a) ? (/^(https?:|data:|\/)/.test(a) ? a : base + a) : cut(a); });
  }
  /* the cart, side view facing right: 4 passenger faces over the rail (o.men 0–4) — big, each on a soft warm back-light so
     the four read as four people, not one dark mass — the draught animal in front, a pennant (back units keep the team flag) */
  function cartG(o, side, mirror) {
    var cu = cultureOf(o.army || o.culture), men = o.men == null ? 4 : clamp(Math.round(num(o.men, 4)), 0, 4);
    var IN = cu === 'in', body = IN ? '#C2402F' : cu === 'cn' ? T.wood : '#9A6A40', trim = IN ? GOLD.c : cu === 'cn' ? T.woodSh : '#C24A35', rim = IN ? '#E2785C' : cu === 'cn' ? T.woodHi : '#C9925C';
    var bx0 = IN ? -4 : -1, bx1 = IN ? 33 : 38, s = '', gB = uid('c'), gW = uid('c');
    if (o.wrecked) {
      s += '<g class="tr8-wrecked-body" transform="rotate(10 20 50)">' +
        '<rect x="' + f(bx0) + '" y="38" width="' + f(bx1 - bx0) + '" height="14" rx="3" fill="' + body + '"/><rect x="' + f(bx0) + '" y="38" width="' + f(bx1 - bx0) + '" height="3" rx="1.5" fill="' + rim + '"/>' +
        '<rect x="' + f(bx0) + '" y="44" width="' + f(bx1 - bx0) + '" height="2" fill="' + trim + '" opacity=".8"/></g>' +
        '<g transform="translate(44 55) scale(1 .42)">' + wheel(0, 0, 9) + '</g>' +
        '<path d="M8 57 l7 -2 M30 58 l6 1" stroke="' + T.woodSh + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '<g class="tr8-smoke"><circle cx="24" cy="30" r="6" fill="#9A968E" opacity=".5"/><circle cx="30" cy="22" r="4.6" fill="#B3AFA7" opacity=".42"/><circle cx="22" cy="16" r="3.4" fill="#CBC7BF" opacity=".36"/></g>';
      return s;
    }
    s += '<defs>' + vgrad(gB, body, 0.22, 0.38) + '<radialGradient id="' + gW + '"><stop offset="0" stop-color="#FFF3D6" stop-opacity=".42"/><stop offset=".6" stop-color="#FFE7B8" stop-opacity=".12"/><stop offset="1" stop-color="#FFE7B8" stop-opacity="0"/></radialGradient></defs>';
    s += contact(bx0 + 17, 58.6, 11, 0.3);
    s += pennant(bx0 + 3, 4, side, 0.9, mirror ? 1 : -1);
    s += IN ? elephantShape(34) : oxShape(cu === 'cn' ? '#B88552' : '#8A6248', cu === 'cn' ? '#F6EEDA' : '#F1E7D2', 41);
    s += '<path d="M' + f(bx1 - 1) + ' 45 L' + f(IN ? 40 : 45) + ' 42" stroke="' + T.woodDk + '" stroke-width="2.4" stroke-linecap="round"/>';
    // r2 passengers: FOUR different heads (face + helmet only), evenly spaced in one row just above the rim — in front of the
    // cart's back panel, behind its front panel; heads sized to the slot (no overlap), alternate ones a hair higher
    var L = crewList(o, cu), bw = bx1 - bx0, hh = Math.min(12, bw / 4 / 0.9);
    s += '<rect x="' + f(bx0 + 1) + '" y="28.5" width="' + f(bw - 2) + '" height="8" rx="2.4" fill="' + drk(body, 0.42) + '"/>' +
      '<rect x="' + f(bx0 + 1) + '" y="28.5" width="' + f(bw - 2) + '" height="2" rx="1" fill="' + drk(rim, 0.25) + '"/>';
    for (var i = 0; i < men; i++) {
      var hx0 = bx0 + bw * (i + 0.5) / 4, hy = 30 - (i % 2) * 1.4;
      s += face(L[i % L.length], hx0, hy, hh, mirror ? i % 2 === 0 : i % 2 === 1, true);
    }
    s += '<rect x="' + f(bx0) + '" y="35" width="' + f(bx1 - bx0) + '" height="15" rx="3" fill="url(#' + gB + ')"/>' +
      '<rect x="' + f(bx0) + '" y="35" width="' + f(bx1 - bx0) + '" height="3" rx="1.5" fill="' + rim + '"/>' +
      '<rect x="' + f(bx0 + 1.5) + '" y="35.6" width="' + f(bx1 - bx0 - 3) + '" height="1" rx=".5" fill="#FFFFFF" opacity=".35"/>' +
      '<rect x="' + f(bx0) + '" y="41" width="' + f(bx1 - bx0) + '" height="2.2" fill="' + trim + '"/>' +
      '<rect x="' + f(bx0) + '" y="47" width="' + f(bx1 - bx0) + '" height="3" rx="1.5" fill="rgba(0,0,0,.18)"/>';
    s += wheel(bx0 + 17, 50, 8.8) + '<path d="M' + f(bx0 + 10.2) + ' 46 A8 8 0 0 1 ' + f(bx0 + 17) + ' 41.6" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="1.2" fill="none" stroke-linecap="round"/>';
    return s;
  }
  /* a carriage wheel seen three-quarter from the side: a slightly narrow ellipse, six spokes, an iron hub, a lit rim arc.
     far = the wheel behind the carriage (darker, no rim light) */
  function wheelSide(x, y, rx, ry, far) {
    var dk = far ? drk(T.woodDk, 0.25) : T.woodDk, md = far ? drk(T.woodSh, 0.25) : T.woodSh, hi = far ? drk(T.woodHi, 0.3) : T.woodHi, sp = '';
    for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 + 0.26; sp += 'M' + f(x) + ' ' + f(y) + 'L' + f(x + Math.cos(a) * rx * 0.74) + ' ' + f(y + Math.sin(a) * ry * 0.74); }
    return '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" fill="' + dk + '"/>' +
      '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(rx * 0.76) + '" ry="' + f(ry * 0.78) + '" fill="' + md + '"/>' +
      '<path d="' + sp + '" stroke="' + hi + '" stroke-width="' + f(Math.max(1.1, rx * 0.16)) + '" stroke-linecap="round"/>' +
      '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(rx * 0.26) + '" ry="' + f(ry * 0.24) + '" fill="#59606A"/>' +
      '<ellipse cx="' + f(x - rx * 0.06) + '" cy="' + f(y - ry * 0.07) + '" rx="' + f(rx * 0.11) + '" ry="' + f(ry * 0.1) + '" fill="#AEB7C2"/>' +
      (far ? '' : '<path d="M' + f(x - rx * 0.86) + ' ' + f(y + ry * 0.4) + 'A' + f(rx) + ' ' + f(ry) + ' 0 0 1 ' + f(x - rx * 0.1) + ' ' + f(y - ry * 0.98) + '" stroke="#FFE2B0" stroke-opacity=".6" stroke-width="1.2" fill="none" stroke-linecap="round"/>');
  }
  /** cannonPose(o, flip) → {dir, e}: which way the gun faces (+1 right, −1 left: toward the field centre or the aim; o.dir
   *  forces it) and the barrel elevation in deg (your guns lift toward the far enemy, the enemy's guns tilt down toward you) */
  function cannonPose(o, flip) {
    var a = num(o.angle, 0), right = flip ? a <= 0 : a >= 0;
    if (o.dir === 1 || o.dir === -1) right = o.dir > 0;
    var m = Math.min(70, Math.abs(a));
    return { dir: right ? 1 : -1, e: flip ? -clamp(16 - m * 0.15, 5, 16) : clamp(36 - m * 0.3, 16, 36) };
  }
  /* r2: the cannon in three-quarter side view — a SHORT, CHUNKY iron barrel (round shading, two reinforcing bands, a muzzle
     swell, the dark bore) on a wooden carriage: the trail on the ground behind, the cheek, two spoked wheels (the near one in
     full, the far one peeking out behind) — pointing toward the enemy. Drawn facing right around (cx, ground y 55) and mirrored
     for dir −1; the token moves the ground onto GY. o.wrecked = silenced / ruined: the barrel slumped onto the ground, the near
     wheel lying flat, a wisp of smoke. o.reload = a puff at the muzzle. */
  function cannonG(o, flip) {
    var wr = !!o.wrecked, P = cannonPose(o, flip), cx = num(o.cx, 32);
    var gI = uid('k'), gW = uid('k'), gC = uid('k');
    var X = function (v) { return f(cx + v); };
    var s = '<defs><linearGradient id="' + gI + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A7B1BD"/><stop offset=".2" stop-color="#65707C"/>' +
      '<stop offset=".58" stop-color="#3F4650"/><stop offset="1" stop-color="#181B20"/></linearGradient>' + vgrad(gW, T.wood, 0.22, 0.36) + vgrad(gC, T.woodSh, 0.12, 0.34) + '</defs>';
    s += contact(cx - 1, 55, 20, 0.3);
    // the barrel in local axes (origin = the trunnions, +x = toward the muzzle)
    var bar = '<circle cx="-15" cy="0" r="2.7" fill="#2A2F36"/><circle cx="-15.6" cy="-.8" r=".9" fill="#AEB7C2" opacity=".7"/>' +
      '<path d="M-12.6 -6.4 L10.6 -4.6 L10.6 4.6 L-12.6 6.4 Q-15.4 0 -12.6 -6.4 Z" fill="url(#' + gI + ')"/>' +
      '<rect x="-10.4" y="-6.6" width="2.6" height="13.2" rx="1.2" fill="url(#' + gI + ')"/><rect x="-1.4" y="-5.9" width="2.2" height="11.8" rx="1.1" fill="url(#' + gI + ')"/>' +
      '<rect x="9.6" y="-5.8" width="5.6" height="11.6" rx="2.4" fill="url(#' + gI + ')"/>' +
      '<path d="M-11.4 -3.9 L9.8 -2.8" stroke="#FFFFFF" stroke-opacity=".38" stroke-width="1.3" stroke-linecap="round"/>' +
      '<ellipse cx="15.2" cy="0" rx="1.9" ry="5.6" fill="#7C8692"/><ellipse cx="15.5" cy="0" rx="1.15" ry="3.7" fill="#0C0E11"/>';
    if (wr) {
      s += '<path d="M' + X(-19) + ' 55 L' + X(-16) + ' 52 L' + X(2) + ' 46 L' + X(5) + ' 49 Z" fill="url(#' + gC + ')"/>';
      s += '<g transform="rotate(14 ' + X(6) + ' 46)">' + wheelSide(cx + 6, 46.5, 6.2, 8.4, true) + '</g>';
      s += '<path d="M' + X(-12) + ' 52 L' + X(7) + ' 45 L' + X(9) + ' 48.5 L' + X(-9) + ' 54.5 Z" fill="url(#' + gW + ')"/>';
      s += '<g transform="translate(' + X(2) + ' 50) rotate(12)">' + bar + '</g>';
      s += '<g transform="translate(' + X(-12) + ' 55.5) scale(1 .34)">' + wheelSide(0, 0, 8, 9.6, false) + '</g>';
      s += '<g class="tr8-smoke"><circle cx="' + X(3) + '" cy="38" r="5" fill="#8E8A83" opacity=".5"/><circle cx="' + X(7) + '" cy="30" r="3.8" fill="#A9A59E" opacity=".42"/><circle cx="' + X(3) + '" cy="23" r="2.6" fill="#C4C0B9" opacity=".36"/></g>';
      // owner V10: the wreck sinks a little into the grass — a few blades at the carriage base, so a field of wrecks does not pile up
      if (o.sunk) s += grassTuft(cx - 14, 56.5, 7, 2, '#5E8F44') + grassTuft(cx - 4, 57, 9, -2, '#79B85A') + grassTuft(cx + 8, 56.5, 7, 2, '#5E8F44') + grassTuft(cx + 16, 57, 6, -2, '#A9DB7C');
    } else {
      s += '<path d="M' + X(-19) + ' 55 L' + X(-16) + ' 51.5 L' + X(3) + ' 41.5 L' + X(6) + ' 45 Z" fill="url(#' + gC + ')"/>';
      s += wheelSide(cx + 6, 44.5, 6.4, 8.6, true);
      s += '<path d="M' + X(-12) + ' 50 L' + X(8) + ' 39.5 L' + X(11) + ' 43 L' + X(-8) + ' 53 Z" fill="url(#' + gW + ')"/>' +
        '<path d="M' + X(-11) + ' 49.6 L' + X(8) + ' 39.6" stroke="#FFE2B0" stroke-opacity=".45" stroke-width="1" stroke-linecap="round"/>';
      s += '<g class="tr8-barrel" transform="translate(' + X(3) + ' 38.5) rotate(' + f(-P.e) + ')">' + bar + '</g>';
      s += wheelSide(cx - 3, 46.5, 8, 9.6, false);
      if (o.reload) {
        var r = P.e * Math.PI / 180, mx = cx + 3 + Math.cos(r) * 18, my = 38.5 - Math.sin(r) * 18;
        s += '<g class="tr8-smoke"><circle cx="' + f(mx + 2) + '" cy="' + f(my - 3) + '" r="4.2" fill="#C9C5BD" opacity=".75"/><circle cx="' + f(mx + 6) + '" cy="' + f(my - 9) + '" r="3.2" fill="#DAD6CF" opacity=".6"/><circle cx="' + f(mx + 2) + '" cy="' + f(my - 13) + '" r="2.4" fill="#E7E4DE" opacity=".5"/></g>';
      }
    }
    return P.dir < 0 ? '<g transform="translate(' + f(2 * cx) + ' 0) scale(-1 1)">' + s + '</g>' : s;
  }
  /* ------------------------------------------------------------------ PIXEL: unit tokens */
  /* the tiny HP bar under the feet — only when wounded; 2–4 segments */
  function hpBar(cx, y, hp, max) {
    max = Math.max(1, num(max, 1) | 0); hp = clamp(num(hp, max) | 0, 0, max);
    if (hp >= max) return '';
    var n = clamp(max, 2, 4), on = hp <= 0 ? 0 : Math.max(1, Math.round(hp / max * n)), w = 6.4, gap = 1.6, tot = n * w + (n - 1) * gap, x0 = cx - tot / 2;
    var col = on / n > 0.5 ? '#9BEA7A' : on / n > 0.25 ? '#FFD45E' : '#FF7B66';
    var s = '<g class="tr8-hp"><rect x="' + f(x0 - 2) + '" y="' + f(y - 2) + '" width="' + f(tot + 4) + '" height="7.4" rx="3.7" fill="#13210D" opacity=".62"/>';
    for (var i = 0; i < n; i++) s += '<rect x="' + f(x0 + i * (w + gap)) + '" y="' + f(y) + '" width="' + f(w) + '" height="3.4" rx="1.7" fill="' + (i < on ? col : '#FFFFFF') + '"' + (i < on ? ' class="tr8-hp-on"' : ' opacity=".2" class="tr8-hp-off"') + '/>';
    return s + '</g>';
  }
  function sparkle(x, y, k) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + f(k || 1) + ')"><g class="tr8-fresh-mark"><path d="M0 -6 Q1 -1 6 0 Q1 1 0 6 Q-1 1 -6 0 Q-1 -1 0 -6 Z" fill="#FFFFFF"/></g></g>';
  }
  /* owner V10: one blade of grass rising from (x, y), h tall, leaning `lean` px */
  function grassTuft(x, y, h, lean, col) {
    return '<path d="M' + f(x) + ' ' + f(y) + ' Q' + f(x + lean * 0.5) + ' ' + f(y - h * 0.6) + ' ' + f(x + lean) + ' ' + f(y - h) + '" stroke="' + col + '" stroke-width="2" fill="none" stroke-linecap="round" opacity=".92"/>';
  }
  /* owner V10: the remains a fallen warrior leaves on the grass — a dropped weapon half-sunk into the turf (grass blades cover its
     lower half). Pixel space (viewBox 0 0 64 64). o.w = 'bow' | 'shield' | 'gun' | 'sword' (default). Render-only scenery: no hit box,
     no card, never blocks a march. */
  function debris(o) {
    o = o || {}; var w = o.w || 'sword', side = sideOf(o.side), s = '', gy = 50, cx = 32, wn = ' opacity=".9"';
    s += '<ellipse cx="' + f(cx) + '" cy="' + f(gy + 1) + '" rx="15" ry="4" fill="#10180A" opacity=".24"/>';
    if (w === 'bow') {
      s += '<path d="M' + f(cx - 13) + ' ' + f(gy - 6) + ' Q' + f(cx) + ' ' + f(gy - 17) + ' ' + f(cx + 13) + ' ' + f(gy - 6) + '" stroke="#6E4E32" stroke-width="2.6" fill="none" stroke-linecap="round"' + wn + '/>' +
        '<path d="M' + f(cx - 13) + ' ' + f(gy - 6) + ' L' + f(cx + 13) + ' ' + f(gy - 6) + '" stroke="#C9B48A" stroke-width="1" opacity=".5"/>' +
        '<path d="M' + f(cx - 9) + ' ' + f(gy - 1) + ' L' + f(cx + 11) + ' ' + f(gy - 10) + '" stroke="#8A6A46" stroke-width="1.8" stroke-linecap="round"' + wn + '/><path d="M' + f(cx + 11) + ' ' + f(gy - 10) + ' l3 -1 -2 3.2 Z" fill="#C3C9D2"/>';
    } else if (w === 'shield') {
      s += '<g transform="rotate(-18 ' + f(cx) + ' ' + f(gy - 5) + ')"><ellipse cx="' + f(cx) + '" cy="' + f(gy - 5) + '" rx="11" ry="13" fill="' + (side === 'p2' ? '#8A3D34' : '#3C567E') + '"' + wn + '/>' +
        '<ellipse cx="' + f(cx) + '" cy="' + f(gy - 5) + '" rx="11" ry="13" fill="none" stroke="#2A2016" stroke-width="2"/><circle cx="' + f(cx) + '" cy="' + f(gy - 5) + '" r="2.6" fill="#C9B06A"/></g>';
    } else if (w === 'gun') {
      s += '<g transform="rotate(-8 ' + f(cx) + ' ' + f(gy - 6) + ')"><rect x="' + f(cx - 11) + '" y="' + f(gy - 9) + '" width="22" height="6" rx="3" fill="#3F4650"' + wn + '/><circle cx="' + f(cx - 10) + '" cy="' + f(gy - 6) + '" r="2.4" fill="#0C0E11"/></g>';
    } else if (w === 'spear') {
      // a spear lying across the turf: a long haft and a leaf blade
      s += '<g transform="rotate(-20 ' + f(cx) + ' ' + f(gy - 4) + ')"><rect x="' + f(cx - 15) + '" y="' + f(gy - 5.4) + '" width="26" height="2.6" rx="1.3" fill="#6E4E32"' + wn + '/>' +
        '<rect x="' + f(cx - 15) + '" y="' + f(gy - 5.4) + '" width="26" height="1" fill="#8A6A46" opacity=".5"/>' +
        '<path d="M' + f(cx + 11) + ' ' + f(gy - 4.1) + ' l6 -1.4 -6 -1.4 Z" fill="#C3C9D2"/><path d="M' + f(cx + 11) + ' ' + f(gy - 4.1) + ' l6 -1.4 -6 -1.4 Z" fill="none" stroke="#8A8F98" stroke-width=".6"/></g>';
    } else if (w === 'grenade') {
      // a spent iron grenade with a burnt fuse, resting in the grass
      s += '<circle cx="' + f(cx) + '" cy="' + f(gy - 4) + '" r="5.2" fill="#22262C"' + wn + '/><circle cx="' + f(cx) + '" cy="' + f(gy - 4) + '" r="5.2" fill="none" stroke="#0C0E11" stroke-width="1"/>' +
        '<ellipse cx="' + f(cx - 1.8) + '" cy="' + f(gy - 5.6) + '" rx="1.6" ry="1" fill="#5A626D" opacity=".7"/>' +
        '<rect x="' + f(cx - 1.2) + '" y="' + f(gy - 11.2) + '" width="2.4" height="3" rx="1" fill="#7A5A3A"/>' +
        '<path d="M' + f(cx) + ' ' + f(gy - 10.8) + ' q3 -2 1 -5" stroke="#4A371F" stroke-width="1.2" fill="none" stroke-linecap="round"/>';
    } else {
      s += '<g transform="rotate(-24 ' + f(cx) + ' ' + f(gy - 4) + ')"><rect x="' + f(cx - 12) + '" y="' + f(gy - 6) + '" width="20" height="3.2" rx="1.6" fill="#C3C9D2"' + wn + '/>' +
        '<rect x="' + f(cx - 12) + '" y="' + f(gy - 6) + '" width="20" height="1.2" fill="#F2F5F9" opacity=".55"/>' +
        '<rect x="' + f(cx + 7) + '" y="' + f(gy - 7.6) + '" width="4.6" height="6.2" rx="1.4" fill="#6E4E32"/><rect x="' + f(cx + 8.6) + '" y="' + f(gy - 10.4) + '" width="1.8" height="11" rx=".9" fill="#4A371F"/></g>' +
        '<path d="M' + f(cx - 15) + ' ' + f(gy - 1) + ' L' + f(cx - 2) + ' ' + f(gy - 8) + '" stroke="#6E4E32" stroke-width="2.4" stroke-linecap="round"' + wn + '/>';
    }
    // grass over the lower half — the weapon lies half-buried in the turf
    s += grassTuft(cx - 12, gy + 2, 9, 2, '#5E8F44') + grassTuft(cx - 5, gy + 3, 11, -2, '#79B85A') + grassTuft(cx + 3, gy + 2, 10, 2, '#5E8F44') + grassTuft(cx + 11, gy + 3, 8, -2, '#79B85A') + grassTuft(cx - 1, gy + 3, 7, 1, '#A9DB7C');
    return '<svg ' + XMLNS + ' width="' + f(o.size || 64) + '" height="' + f(o.size || 64) + '" viewBox="0 0 64 64" class="tr8-svg tr8-debris" aria-hidden="true">' + s + '</svg>';
  }
  /* owner V10: a lit grenade (iron ball, short fuse, a spark) — so a grenadier reads as a grenadier, not a plain footman / samurai */
  function grenadeMark(x, y, k) {
    k = k || 1;
    return '<g class="tr8-gren" transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + f(k) + ')">' +
      '<circle cx="0" cy="0" r="5.4" fill="#22262C"/><circle cx="0" cy="0" r="5.4" fill="none" stroke="#0C0E11" stroke-width="1"/>' +
      '<ellipse cx="-1.8" cy="-2" rx="1.7" ry="1.1" fill="#5A626D" opacity=".75"/>' +
      '<rect x="-1.3" y="-8" width="2.6" height="3.4" rx="1" fill="#7A5A3A"/>' +
      '<path d="M0 -7.6 q3.4 -2.6 1.2 -6.2" stroke="#C9A24A" stroke-width="1.4" fill="none" stroke-linecap="round"/>' +
      '<circle cx="1.4" cy="-14.2" r="3.6" fill="#FFB24D" opacity=".35"/><circle cx="1.4" cy="-14.2" r="2.4" fill="#FFD36B"/><circle cx="1.4" cy="-14.2" r="1.2" fill="#FFF4D4"/></g>';
  }
  var GY = 48;
  /* a gunner's linstock: a thin staff held upright beside him (foot on the ground at x, leaning out by `dir`), topped by the
     forked match-holder with a glowing slow match and a wisp of smoke — reads at token size as "the man who fires the gun" */
  function linstock(x, gy, h, dir) {
    var tx = x + dir * 4, ty = gy - h * 1.02;
    return '<g class="tr8-linstock"><path d="M' + f(x) + ' ' + f(gy) + 'L' + f(tx) + ' ' + f(ty) + '" stroke="#5A3A1C" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M' + f(tx - 2.6) + ' ' + f(ty - 3.4) + 'Q' + f(tx) + ' ' + f(ty + 1.2) + ' ' + f(tx + 2.6) + ' ' + f(ty - 3.4) + '" stroke="#3A2A1A" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="' + f(tx + dir * 2.6) + '" cy="' + f(ty - 3.8) + '" r="2.6" fill="#FF7A1A"/><circle cx="' + f(tx + dir * 2.6) + '" cy="' + f(ty - 3.8) + '" r="1.2" fill="#FFE27A"/>' +
      '<path d="M' + f(tx + dir * 3) + ' ' + f(ty - 6.5) + 'q' + f(dir * 2.4) + ' -2.6 0 -5.2q' + f(-dir * 2.2) + ' -2.4 ' + f(dir * 0.6) + ' -5" stroke="#E8E4DC" stroke-opacity=".7" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>';
  }
  /* the cutouts that already hold a bow */
  var BOW_ART = { 'jp-archer': 1, 'in-archer': 1 };
  function hasBow(src) { return !!BOW_ART[artName(src)]; }
  /* a simple recurve bow held upright at the figure's front (centre y cy, length L): wooden limbs + the string */
  function bowGlyph(x, cy, L, dir) {
    var t = cy - L / 2, b = cy + L / 2, bend = dir * L * 0.26;
    return '<g class="tr8-bow"><path d="M' + f(x) + ' ' + f(t) + 'Q' + f(x + bend * 0.2) + ' ' + f(t + L * 0.08) + ' ' + f(x + bend * 0.75) + ' ' + f(t + L * 0.3) +
      'Q' + f(x + bend * 1.05) + ' ' + f(cy) + ' ' + f(x + bend * 0.75) + ' ' + f(b - L * 0.3) + 'Q' + f(x + bend * 0.2) + ' ' + f(b - L * 0.08) + ' ' + f(x) + ' ' + f(b) + '" stroke="#3B2412" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M' + f(x) + ' ' + f(t) + 'Q' + f(x + bend * 0.2) + ' ' + f(t + L * 0.08) + ' ' + f(x + bend * 0.75) + ' ' + f(t + L * 0.3) +
      'Q' + f(x + bend * 1.05) + ' ' + f(cy) + ' ' + f(x + bend * 0.75) + ' ' + f(b - L * 0.3) + 'Q' + f(x + bend * 0.2) + ' ' + f(b - L * 0.08) + ' ' + f(x) + ' ' + f(b) + '" stroke="#B9783A" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '<path d="M' + f(x) + ' ' + f(t) + 'L' + f(x) + ' ' + f(b) + '" stroke="#F4EBD8" stroke-opacity=".85" stroke-width=".8"/></g>';
  }
  /* ------------------------------------------------------------------ PIXEL: V10 new troop types (ADDENDUM 30 §2) — three
   *  code-drawn SVG figures (no image cutouts) in the same soft-shaded style as the cannon / cart / ox / elephant, each in the
   *  three armies' own palette. They share the token layer's facing (p2 mirrors the whole body) and the automatic breathing
   *  (the figure sits in <g class="tr8-fig">, which .tr8-tok …breath animates). Team identity stays the head back-banner + the
   *  tinted shadow, exactly like foot / archer / cannon — the body colour is the ARMY, not the side.
   *   - shield  «Щитоносец»  : a planted tank behind a big round/tower shield, heavy armour.
   *   - mortar  «Мортира»    : a short fat stubby tube angled up on a heavy bed (no wheels — distinct from the cannon) + a crew.
   *   - skirmisher «Застрельщик»: a light, fast runner, minimal armour, javelin cocked, a dynamic lean-forward pose. */
  var ARMY_ART = {
    jp: { armor: '#4A586B', armorHi: '#71809A', cloth: '#C4382A', trim: '#E8C45A', metal: '#B7C0CB', skin: '#E9C49E', wood: '#6A4A2C' },  // Tokugawa: steel-blue lacquer, red cords, gold
    in: { armor: '#B4752A', armorHi: '#D7A24C', cloth: '#C8402E', trim: '#F0C64A', metal: '#E6CE86', skin: '#C98A58', wood: '#7A4A24' },  // Maurya: brass / ochre + saffron-crimson
    cn: { armor: '#9A362B', armorHi: '#C25646', cloth: '#D79A2E', trim: '#E8C45A', metal: '#CBA450', skin: '#E7B98A', wood: '#7A4A24' }   // Shu: lacquer red + bronze
  };
  function armyArt(army) { return ARMY_ART[cultureOf(army)] || ARMY_ART.jp; }
  /** the sprite key the roster / UI names a V10 unit by: jp-/in-/china- + type (china, not cn, to match the cutout keys). */
  var NEW_TYPES = ['shield', 'mortar', 'skirmisher'];
  function spriteKey(type, army) { var cu = cultureOf(army); return (cu === 'cn' ? 'china' : cu) + '-' + type; }
  /* a tiny code-drawn crew soldier standing beside a piece (the mortar's gunner): h ≈ 26, feet on (x, gy), dir = which way he
     reaches toward the piece. Army-coloured like the mortar he serves. */
  function crewFig(x, gy, cu, dir) {
    var A = armyArt(cu), g = uid('cf'), lg = drk(A.armor, 0.22);
    return '<g class="tr8-mortar-crew"><defs>' + vgrad(g, A.cloth, 0.2, 0.38) + '</defs>' +
      contact(x, gy, 7, 0.3) +
      '<rect x="' + f(x - 3.6) + '" y="' + f(gy - 12) + '" width="3" height="12" rx="1.5" fill="' + lg + '"/>' +
      '<rect x="' + f(x + 0.6) + '" y="' + f(gy - 12) + '" width="3" height="12" rx="1.5" fill="' + lg + '"/>' +
      '<path d="M' + f(x - 4) + ' ' + f(gy - 22) + ' q4 -2.4 8 0 l1 11 q-5 2 -10 0 z" fill="url(#' + g + ')"/>' +
      '<path d="M' + f(x + 3) + ' ' + f(gy - 20) + ' q' + f(dir * 7) + ' 1 ' + f(dir * 10) + ' 6" stroke="' + A.skin + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
      '<circle cx="' + f(x + 1) + '" cy="' + f(gy - 25.5) + '" r="3.6" fill="' + A.skin + '"/>' +
      '<path d="M' + f(x - 2.6) + ' ' + f(gy - 26) + ' q3.6 -5 7.2 0 z" fill="' + drk(A.armor, 0.1) + '"/></g>';
  }
  /* «Щитоносец» — the tank: planted wide, heavy cuirass, a big round shield covering the front (the enemy side, right), a spear
     poking up behind the shoulder. Drawn facing right around the feet at (32, 48); the token mirrors it for p2. */
  function shieldG(o, cu) {
    var A = armyArt(cu), gB = uid('sh'), gS = uid('sh'), gH = uid('sh'), gD = uid('sh');
    var boot = function (bx) { return '<path d="M' + f(bx - 3) + ' 42 h7 q1.6 0 1.6 2 v1.6 q0 1.6 -1.6 1.6 h-7 q-1.6 0 -1.6 -1.6 v-1.6 q0 -2 1.6 -2 z" fill="' + drk(A.armor, 0.34) + '"/>'; };
    var sxC = 44, syC = 28;
    return '<g class="tr8-shieldman"><defs>' + vgrad(gB, A.armor, 0.24, 0.4) + vgrad(gS, A.cloth, 0.2, 0.36) + rgrad(gH, A.armorHi) + rgrad(gD, A.metal) + '</defs>' +
      contact(32, 48, 18, 0.34) +
      '<path d="M23 7 L27 44" stroke="' + A.wood + '" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M23 6.4 l-2.4 4.2 l4.8 0 z" fill="' + A.metal + '"/>' +
      '<rect x="24.5" y="30" width="6" height="13" rx="2.6" fill="url(#' + gB + ')"/>' +
      '<rect x="32" y="30" width="6" height="13" rx="2.6" fill="url(#' + gB + ')"/>' + boot(27) + boot(35) +
      '<path d="M22 26.5 h17 l2 8.5 q-10.5 3 -21 0 z" fill="url(#' + gS + ')"/>' +
      '<path d="M22.5 14.5 q7.5 -3.4 15 0 l1.5 13.5 q-8.5 3 -17 0 z" fill="url(#' + gB + ')"/>' +
      '<path d="M30 12.5 v15.5" stroke="#FFFFFF" stroke-opacity=".16" stroke-width="1.4"/>' +
      '<ellipse cx="23.5" cy="15.5" rx="4.8" ry="3.8" fill="url(#' + gH + ')"/>' +
      '<path d="M31 2.6 q3.2 1 2.6 4.8 q-2.6 -1.2 -2.6 -4.8 z" fill="' + A.cloth + '" class="tr8-crest"/>' +
      '<circle cx="31" cy="9.2" r="5.6" fill="url(#' + gH + ')"/>' +
      '<path d="M25.2 9 q5.8 -8.4 11.6 0 z" fill="' + drk(A.armor, 0.14) + '"/>' +
      '<rect x="25.2" y="8.2" width="11.6" height="2.3" rx="1.1" fill="' + A.trim + '"/>' +
      '<ellipse cx="31" cy="11.6" rx="3.2" ry="2.7" fill="' + A.skin + '"/>' +
      '<ellipse cx="' + sxC + '" cy="' + syC + '" rx="12.5" ry="15.4" fill="url(#' + gD + ')" stroke="' + drk(A.armor, 0.36) + '" stroke-width="1.6"/>' +
      '<ellipse cx="' + sxC + '" cy="' + syC + '" rx="12.5" ry="15.4" fill="none" stroke="' + A.trim + '" stroke-width="1.8" opacity=".92"/>' +
      '<circle cx="' + sxC + '" cy="' + syC + '" r="3.8" fill="' + A.metal + '" stroke="' + drk(A.metal, 0.3) + '" stroke-width="1"/>' +
      '<path d="M' + f(sxC - 6) + ' ' + f(syC - 10) + ' a12 15 0 0 0 0 20" stroke="#FFFFFF" stroke-opacity=".3" stroke-width="1.6" fill="none"/></g>';
  }
  /* «Мортира» — a short fat stubby tube angled up (~52°) on a heavy baseplate, NO wheels (so it never reads as the cannon), a
     crew soldier at its side. o.reload = a puff at the muzzle. Drawn facing right around the bed at (36, 44); token mirrors p2. */
  function mortarG(o, cu) {
    var A = armyArt(cu), gBed = uid('mo'), gT = uid('mo');
    var tube = '<g transform="rotate(-52 36 40)">' +
      '<rect x="30" y="18" width="12" height="24" rx="4.4" fill="url(#' + gT + ')"/>' +
      '<rect x="28.8" y="17.6" width="14.4" height="4" rx="2" fill="#2A2F36"/>' +
      '<ellipse cx="36" cy="19.4" rx="6" ry="2.4" fill="#0C0E11"/>' +
      '<rect x="30" y="26.5" width="12" height="2.4" fill="#2E333B"/>' +
      '<rect x="30" y="33.5" width="12" height="2.4" fill="#2E333B"/>' +
      '<circle cx="36" cy="42.5" r="4.6" fill="#33383F"/>' +
      '<path d="M31 20 L31 40" stroke="#FFFFFF" stroke-opacity=".3" stroke-width="1.4"/></g>';
    return '<g class="tr8-mortar"><defs>' + vgrad(gBed, A.wood, 0.22, 0.4) +
      '<linearGradient id="' + gT + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9AA3AE"/><stop offset=".45" stop-color="#5A626D"/><stop offset="1" stop-color="#23272E"/></linearGradient></defs>' +
      contact(32, 48, 21, 0.34) +
      crewFig(14, 48, cu, 1) +
      '<path d="M23 44.5 L49 44.5 L45 38 L27 38 Z" fill="url(#' + gBed + ')"/>' +
      '<rect x="22" y="43.6" width="28" height="3.4" rx="1.7" fill="' + drk(A.wood, 0.32) + '"/>' +
      '<rect x="22.5" y="43.9" width="27" height="1" rx=".5" fill="#FFFFFF" opacity=".25"/>' + tube +
      (o.reload ? '<g class="tr8-smoke"><circle cx="47" cy="13" r="4.4" fill="#C9C5BD" opacity=".72"/><circle cx="52" cy="7" r="3.2" fill="#DAD6CF" opacity=".55"/><circle cx="48" cy="3" r="2.4" fill="#E7E4DE" opacity=".45"/></g>' : '') +
      '</g>';
  }
  /* «Застрельщик» — the glass flanker: a dynamic lean-forward run, light tunic, a javelin cocked overhead, mid-stride legs.
     Drawn facing right (the way he runs) around the feet near (30, 48); the token mirrors it for p2. */
  function skirmisherG(o, cu) {
    var A = armyArt(cu), gS = uid('sk'), gH = uid('sk');
    return '<g class="tr8-skirmisher"><defs>' + vgrad(gS, A.cloth, 0.22, 0.36) + rgrad(gH, A.skin) + '</defs>' +
      contact(30, 48, 16, 0.32) +
      '<path d="M22 33 L15 45.5 l4 1.8 L26 35.5 z" fill="' + A.skin + '"/>' +
      '<path d="M13.5 44.5 h7.5 v3.2 h-8.5 z" fill="' + drk(A.wood, 0.2) + '"/>' +
      '<path d="M29.5 32.5 L40 39.5 l-2.6 3.6 L26.5 36 z" fill="' + A.skin + '"/>' +
      '<path d="M37 42 h7.5 v3.2 h-8.5 z" fill="' + drk(A.wood, 0.2) + '"/>' +
      '<path d="M21.5 19.5 q7 -3 13.5 1 l-3.2 14.5 q-6.5 2 -11.5 -1 z" fill="url(#' + gS + ')" transform="rotate(13 28 27)"/>' +
      '<path d="M23 23 l11.5 7.4" stroke="' + A.trim + '" stroke-width="2" stroke-linecap="round" opacity=".9"/>' +
      '<path d="M8 7 L47 25.5" stroke="' + A.wood + '" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M47 25.5 l5.4 2.2 l-3.2 -4.4 z" fill="' + A.metal + '"/>' +
      '<path d="M31 21.5 q6.5 -1 11.5 2.2" stroke="' + A.skin + '" stroke-width="2.8" fill="none" stroke-linecap="round"/>' +
      '<path d="M25.5 23.5 q-5.5 3 -9.5 2" stroke="' + A.skin + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
      '<circle cx="34" cy="12.5" r="4.7" fill="url(#' + gH + ')"/>' +
      '<path d="M29.3 12 q4.7 -6.2 9.4 0 z" fill="' + drk(A.cloth, 0.1) + '"/></g>';
  }
  /* «Гренадёр» — unmistakably a grenadier, not a samurai: a TALL mitre cap (the grenadier's signature), a long coat, a white
     crossbelt, a musket slung on the back, and the forward arm raising a LIT round grenade toward the enemy. Drawn facing right
     around the feet at (32, 48); the token mirrors the whole body for p2, like the other code-drawn figures. */
  function grenadierG(o, cu) {
    var A = armyArt(cu), gCoat = uid('gr'), gCap = uid('gr'), gH = uid('gr'), lg = drk(A.armor, 0.32);
    return '<g class="tr8-grenadier"><defs>' + vgrad(gCoat, A.cloth, 0.22, 0.4) + vgrad(gCap, A.armor, 0.2, 0.42) + rgrad(gH, A.skin) + '</defs>' +
      contact(32, 48, 16, 0.34) +
      // musket slung across the back
      '<path d="M20 45 L41 13" stroke="' + A.wood + '" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M41 13 l3.4 -2.2 -1 4.2 z" fill="' + A.metal + '"/>' +
      // legs + boots
      '<rect x="27" y="35" width="5" height="11" rx="2.2" fill="' + lg + '"/><rect x="33" y="35" width="5" height="11" rx="2.2" fill="' + lg + '"/>' +
      '<path d="M25.4 44 h6.6 v2.9 h-7.6 z" fill="' + drk(A.armor, 0.42) + '"/><path d="M32.4 44 h6.6 v2.9 h-7.6 z" fill="' + drk(A.armor, 0.42) + '"/>' +
      // long coat
      '<path d="M23.5 19.5 q8.5 -4 17 0 l3 19 q-11.5 3.6 -23 0 z" fill="url(#' + gCoat + ')"/>' +
      '<path d="M32 18.5 v20.5" stroke="#FFFFFF" stroke-opacity=".14" stroke-width="1.3"/>' +
      '<path d="M25.5 20.5 L40.5 35.5" stroke="#EDE7D6" stroke-width="2.6" opacity=".92"/>' +
      // back arm along the coat, forward arm raising the grenade
      '<path d="M25 21.5 q-3.4 7 -1.2 13.5" stroke="' + drk(A.cloth, 0.12) + '" stroke-width="4.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M39.5 21 q7.5 -2.6 10.5 -9.5" stroke="' + A.cloth + '" stroke-width="4.8" fill="none" stroke-linecap="round"/>' +
      '<path d="M49.5 11 q2 -1.4 3.4 -0.4" stroke="' + A.skin + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      // the lit grenade in the raised hand
      '<circle cx="53.5" cy="8.6" r="4.4" fill="#22262C"/><circle cx="53.5" cy="8.6" r="4.4" fill="none" stroke="#0C0E11" stroke-width="1"/>' +
      '<ellipse cx="52" cy="7.2" rx="1.4" ry="0.9" fill="#5A626D" opacity=".75"/>' +
      '<rect x="52.6" y="3.4" width="2" height="2.6" rx="1" fill="#7A5A3A"/>' +
      '<path d="M53.6 3.6 q2.6 -2 1 -4.4" stroke="#C9A24A" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="54.6" cy="-1.6" r="2.6" fill="#FFB24D" opacity=".4"/><circle cx="54.6" cy="-1.6" r="1.5" fill="#FFD36B"/>' +
      // head + tall mitre cap
      '<ellipse cx="32" cy="14.8" rx="4.3" ry="4.7" fill="url(#' + gH + ')"/>' +
      '<path d="M26.6 15 q-0.4 -13 5.4 -13 q5.8 0 5.4 13 z" fill="url(#' + gCap + ')"/>' +
      '<path d="M26.6 15 q-0.4 -13 5.4 -13 q5.8 0 5.4 13 z" fill="none" stroke="' + A.trim + '" stroke-width="1.4"/>' +
      '<path d="M27.4 11 q4.6 -3 9.2 0" stroke="' + A.trim + '" stroke-width="1.2" fill="none" opacity=".8"/>' +
      '<circle cx="32" cy="3.4" r="1.9" fill="' + A.trim + '"/></g>';
  }

  /** V13 COMMANDER: the General's guard on a sortie — up to 4 halberdiers (the culture's infantry cutout, smaller, each with a
      drawn halberd: a pole, an axe blade and a spike) standing on both sides behind him. */
  function guardRing(o, flip) {
    var n = clamp(Math.round(num(o.guard, 0)), 0, 4), gc = rtCut('shield', cultureOf(o.army || o.culture));
    var src = gc ? cut(gc) : unitArt({ type: 'foot', side: o.side, army: o.army, culture: o.culture, slot: 'G' });
    var spots = [[13, GY - 5], [51, GY - 5], [6, GY + 1], [58, GY + 1]], s = '';
    for (var i = 0; i < n; i++) {
      var x = spots[i][0], y = spots[i][1], H = i < 2 ? 44 : 40, d = x < 32 ? -1 : 1, hx = x + d * 7, top = y - H - 6;
      s += '<g class="tr-guard" opacity=".96">' + figImg(src, x, y, H, flip).s +
        '<line x1="' + hx + '" y1="' + (y - 3) + '" x2="' + hx + '" y2="' + top + '" stroke="#5a3a1c" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M' + hx + ' ' + (top + 2) + ' q' + (d * 7) + ' 2 ' + (d * 6) + ' 9 q' + (-d * 3) + ' -2 ' + (-d * 6) + ' -1 z" fill="#c9ced6" stroke="#59606a" stroke-width=".7"/>' +
        '<path d="M' + hx + ' ' + (top - 5) + ' l1.4 5 h-2.8 z" fill="#c9ced6"/></g>';
    }
    return s;
  }
  /** tokenInner(o) → { inner, type, side } — the drawing of one unit in the 64 × 64 box (shared by token / shopIcon / …) */
  function tokenInner(o) {
    var type = o.type || 'foot', side = sideOf(o.side || (type === 'guard' ? 'npc' : 'p1')), p = pal(side), flip = side === 'p2';
    var sh = uid('s'), gl = uid('l'), body = '', shadow, rxS = 16, sx = 32, flagBy = null, flagX = null;
    // OWNER-FIX-2 ADDENDUM 6: team identity = a small back-banner flag floating above the head (blue you / red enemy; no
    // visible pole), plus the team-tinted soft ground shadow (+ enemy mirrored). NPC guards keep a plain grey shadow and no flag.
    var defs = '<defs>' + shadowDef(sh, p.sh, side === 'npc' ? 0.4 : 0.55) + glowDef(gl) + '</defs>';
    if (o.gren) {
      // owner V10 set5: the grenadier is the sent arquebusier cutout (родовые) where the culture has one; other cultures keep
      // the drawn figure until their cutout is sent. The crooked code-drawn grenadier is gone for Japan.
      var gcu = cultureOf(o.army || o.culture), gCutN = rtCut('grenadier', gcu);
      if (gCutN) {
        var gH = 58, gf = figImg(cut(gCutN), 32, GY, gH, flip);
        body = gf.s; rxS = clamp(gf.w * 0.42, 12, 20); sx = 32; flagBy = GY - gH + 2;
      } else {
        var gfig = grenadierG(o, gcu);
        body = flip ? '<g transform="translate(64 0) scale(-1 1)">' + gfig + '</g>' : gfig;
        rxS = 16; sx = 32; flagBy = GY - 52;
      }
    } else if (type === 'foot' || type === 'general' || type === 'archer') {
      var H = type === 'general' ? 60 : type === 'archer' ? 56 : 58, fg = figImg(unitArt(o), 32, GY, H, flip);
      body = fg.s;
      // UI-FIXES #2: a cannon's crewman (the plain infantry art) carries a LINSTOCK — a staff with a smouldering match — so he
      // never reads as just another footman; UI-FIXES #5: an archer drawn with a non-archer cutout (Shu has none) gets a bow
      if (o.crewman) body = linstock(32 + (flip ? -1 : 1) * 15, GY, H, flip ? -1 : 1) + body;
      if (type === 'archer' && !hasBow(unitArt(o))) body += bowGlyph(32 + (flip ? -1 : 1) * 15, GY - H * 0.52, H * 0.62, flip ? -1 : 1);
      rxS = clamp(fg.w * 0.42, 12, 20); flagBy = GY - H + 2;
      // V13 COMMANDER «генерал окружён гвардией»: on a sortie his guard (1..4 halberdiers) flanks him, drawn behind him
      if (type === 'general' && num(o.guard, 0) > 0) { body = guardRing(o, flip) + body; rxS = 28; }
    } else if (type === 'horse') {
      var fr = figImg(unitArt(o), 32, GY + 1, 66, flip);
      body = fr.s;
      rxS = clamp(fr.w * 0.46, 15, 25); flagBy = GY - 64;
    } else if (type === 'guard') {
      var n = clamp(Math.round(num(o.men, 1)), 1, 4), main = artSrc(o), mi = NPC_CREW.indexOf(artName(main)), list = [];
      var spots = { 1: [[32, GY]], 2: [[21, GY - 1], [43, GY]], 3: [[20, GY - 5], [44, GY - 5], [32, GY + 1]], 4: [[19, GY - 6], [45, GY - 6], [25, GY + 1], [40, GY + 1]] }[n];
      for (var i = 0; i < n; i++) {
        var src = i === 0 ? main : cut(NPC_CREW[(mi + i + NPC_CREW.length) % NPC_CREW.length]);
        list.push(figImg(src, spots[i][0], spots[i][1], n === 1 ? 54 : 46, o.facing === 'p2'));
      }
      body = '';
      list.forEach(function (q) { body += q.s; });
      rxS = n === 1 ? 15 : 27;
    } else if (type === 'cart') {
      var cg = '<g transform="translate(0 ' + (GY - 58) + ')">' + cartG(o, side, flip) + '</g>';
      body = flip ? '<g transform="translate(64 0) scale(-1 1)">' + cg + '</g>' : cg;
      rxS = 33; sx = 32;
    } else if (type === 'cannon') {
      // OWNER-FIX-2 ADDENDUM 2 §8: ONE gunner beside the barrel (reverses OWNER-FIX-1 Addenda A/B). The gun FACES the enemy
      // (cannonPose) and the single gunner stands on the breech side so the muzzle stays clear, facing the enemy like the gun.
      var crewed = !(o.gunner === false || o.crew === 0), cdir = cannonPose(o, flip).dir;
      body = '<g transform="translate(0 ' + (GY - 55) + ')">' + cannonG(o, flip) + '</g>';
      if (crewed) body = figImg(unitArt(o), 32 - cdir * 20, GY, 40, cdir < 0).s + body;
      // UI-FIXES #6: ONE flag per gun group — the gunner's. The gun itself carries none; its built-in gunner (cards, shop) does.
      rxS = 24; sx = 32;
      if (crewed) { flagBy = GY - 40; flagX = 32 - cdir * 20; }
    } else if (type === 'shield' || type === 'mortar' || type === 'skirmisher') {
      // owner V10 set5: the humanoid RT roles (shield, skirmisher) now use the sent clan cutouts where a culture has one — the
      // crooked code-drawn «players» are gone for Japan. mortar keeps its drawn device. Other cultures keep the fallback.
      var ncu = cultureOf(o.army || o.culture), rCutN = rtCut(type, ncu);
      if (rCutN) {
        var rH = type === 'shield' ? (ROOK_ON ? 68 : 60) : 56, rf = figImg(cut(rCutN), 32, GY, rH, flip);
        body = rf.s; rxS = clamp(rf.w * 0.42, 12, 20); sx = 32; flagBy = GY - rH + 2;
      } else {
        var ng = type === 'shield' ? shieldG(o, ncu) : type === 'mortar' ? mortarG(o, ncu) : skirmisherG(o, ncu);
        body = flip ? '<g transform="translate(64 0) scale(-1 1)">' + ng + '</g>' : ng;
        rxS = type === 'mortar' ? 22 : type === 'shield' ? 20 : 15;
        sx = 32;
        flagBy = type === 'mortar' ? GY - 34 : GY - 50;
      }
    }
    var flagGeo = null;
    if (flagBy != null && side !== 'npc') {
      flagGeo = headFlagGeo(flagX != null ? flagX : sx, flagBy, side, type === 'horse' ? 1 : 0.92);
      body = headFlag(flagX != null ? flagX : sx, flagBy, side, type === 'horse' ? 1 : 0.92, !!o.flagLayer) + body;
    }
    shadow = '<ellipse class="tr8-shd" cx="' + f(sx) + '" cy="' + f(GY) + '" rx="' + f(rxS) + '" ry="' + f(Math.max(4.2, rxS * 0.3)) + '" fill="url(#' + sh + ')"/>';
    var glow = '<ellipse class="tr8-glow" cx="' + f(sx) + '" cy="' + f(GY) + '" rx="' + f(rxS + 9) + '" ry="' + f(rxS * 0.36 + 4) + '" fill="url(#' + gl + ')" opacity="' + (o.sel ? 1 : 0) + '"/>';
    var marks = '';
    // HP bar only during a fight (o.fight) or when explicitly given hp<max; rank chevrons low under the feet; wounded = a red
    // droplet top-right; defending = a shield top-left (OWNER-FIX-2 #9). All minimal.
    var wounded = o.wounded || (o.hp != null && o.hpMax && num(o.hp, 0) < num(o.hpMax, 0));
    if (o.hp != null && o.hpMax && o.fight) marks += hpBar(32, GY + 5, o.hp, o.hpMax);
    var top = type === 'horse' ? GY - 52 : type === 'cart' ? GY - 40 : (type === 'cannon' || type === 'mortar') ? GY - 34 : GY - 46;
    if (o.rank > 0 && type !== 'cart' && type !== 'guard') marks += chevrons(32, GY + 11, o.rank, 0.9);
    // owner «короны тем, кто растёт в ранге»: a veteran (rank ≥ 2) wears a small gold crown over the head — bigger at rank 4+;
    // a named hero always wears the big one
    if (((o.hero && !o.heroMulti) || o.rank >= 2) && type !== 'cart' && type !== 'guard' && type !== 'cannon') marks += crownMark(32, (flagBy != null ? flagBy : top) - 6, o.hero && !o.heroMulti ? 1.25 : o.hero || o.rank >= 4 ? 1.05 : 0.8);
    if (wounded) marks += droplet(type === 'cart' ? 52 : 46, top + 2, 0.95);
    if (o.defend) marks += shieldMark(type === 'cart' ? 12 : 18, top + 2, side, 0.95);
    if (o.gold > 0) marks += coin(type === 'cart' ? (flip ? 14 : 50) : 50, top, 7.4, o.gold);
    if (o.free) marks += swordsGlyph(type === 'cart' ? (flip ? 50 : 14) : 14, top, 0.62);
    var sprite = NEW_TYPES.indexOf(type) >= 0 ? spriteKey(type, o.army || o.culture) : null;
    return { type: type, side: side, flag: flagGeo, sprite: sprite, inner: defs + '<g class="tr8-ground">' + glow + shadow + '</g><g class="tr8-fig">' + body + '</g>' + marks };
  }

  /** token(o) → PIXEL '<svg>' for one unit, a full figure on a soft shadow.
   *  o = { type: 'foot'|'horse'|'cart'|'cannon'|'guard'|'general', side: 'p1'|'p2'|'npc',
   *        art (assets/cut/… path) | army + slot | skin ('npc-thug'…), army (culture for carts / riders), size (px),
   *        hp, hpMax (bar only when hp < hpMax), men (cart: faces 0–4 · guard: figures 1–4; never a number badge),
   *        gold (carried: a small coin), sel (lift + light pool), free (engaged: tiny swords), fresh (sparkle, faded),
   *        dim, reload (cannon smoke), gunner: false | crew: 0 (silenced cannon: no gunner), crew: [art…] (cart faces),
   *        captured, wrecked (cart), angle (cannon barrel, deg), label (aria) } */
  function token(o) { return tokenParts(o).svg; }
  /** tokenParts(o) → { svg, cloth }: token(o), plus — with o.flagLayer — the head flag's cloth as its own HTML box (clothHtml)
   *  that the screen lays over the SVG (the SVG then carries the pole only). ADDENDUM 27 C: flags flutter on the compositor. */
  function tokenParts(o) {
    o = o || {};
    var r = tokenInner(o), size = o.size || SIZE[r.type] || 44;
    var cls = 'tr8-svg tr8-tok tr8-tok--' + r.type + ' tr8-' + r.side;
    if (o.sel) cls += ' is-sel'; if (o.free) cls += ' is-free'; if (o.fresh) cls += ' is-fresh'; if (o.dim) cls += ' is-dim';
    if (o.gold > 0) cls += ' is-carrying'; if (o.wrecked) cls += ' is-wrecked';
    if (o.hp != null && o.hpMax && num(o.hp, 0) < num(o.hpMax, 0)) cls += ' is-hurt';
    var label = o.label ? ' role="img" aria-label="' + esc(o.label) + '"' : ' aria-hidden="true"';
    var sprite = r.sprite ? ' data-sprite="' + esc(r.sprite) + '"' : '';
    return { svg: svg(size, size, '0 0 64 64', cls, r.inner, ' data-type="' + r.type + '" data-side="' + r.side + '"' + sprite + label), cloth: o.flagLayer ? clothHtml(r.flag) : '' };
  }

  /** guard(o) → the gate guards: 1–4 NPC figures standing together (the count IS the number of figures).
   *  o = { skin | island ('big'|'w'|'e'), n, facing: 'p1'|'p2', size, sel, dim } */
  function guard(o) {
    o = o || {};
    return token({ type: 'guard', side: 'npc', skin: o.skin || NPC_SKIN[o.island] || 'npc-thug', men: o.n != null ? o.n : 2, size: o.size || SIZE.guard,
      sel: o.sel, dim: o.dim, label: o.label, facing: o.facing, hp: o.hp, hpMax: o.hpMax }).replace('data-side="npc"', 'data-side="npc" data-facing="' + (o.facing === 'p2' ? 'p2' : 'p1') + '"');
  }
  function cartArt(o) { o = o || {}; var r = tokenInner(Object.assign({}, o, { type: 'cart' })), s = o.size || SIZE.cart;
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-cart tr8-' + r.side, r.inner, ' aria-hidden="true"'); }
  function cannonArt(o) { o = o || {}; var r = tokenInner(Object.assign({}, o, { type: 'cannon' })), s = o.size || SIZE.cannon;
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-cannon tr8-' + r.side, r.inner, ' aria-hidden="true"'); }
  /** horse(o) — a cavalry figure on its own (rider on a horse / an elephant) */
  function horseArt(o) { o = o || {}; var r = tokenInner(Object.assign({}, o, { type: 'horse' })), s = o.size || SIZE.horse;
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-horse-art tr8-' + r.side, r.inner, ' aria-hidden="true"'); }
  /** figure(o) — any unit figure without the token states (cards, shop, lists): same options as token() */
  function figure(o) { o = o || {}; var r = tokenInner({ type: o.type, side: o.side, army: o.army, slot: o.slot, art: o.art, art2: o.art2, skin: o.skin, men: o.men, angle: o.angle, dir: o.dir, crew: o.crew, gunner: o.gunner, wrecked: o.wrecked, gren: o.gren }), s = o.size || 64;
    return svg(o.w || s, o.h || s, o.vb || '0 0 64 64', 'tr8-svg tr8-figure tr8-' + r.side, r.inner, ' aria-hidden="true"'); }

  /** goldChip(n, o) — the carried-gold marker on its own (coin + number). */
  function goldChip(n, o) { o = o || {}; var s = o.size || 22; return svg(s, s, '0 0 24 24', 'tr8-svg tr8-goldchip', coin(12, 11.5, 10, n), ' aria-hidden="true"'); }
  /** sack(o) — a dropped gold sack on the field (PIXEL). o = { gold, size } */
  function sack(o) {
    o = o || {}; var s = o.size || 34, sh = uid('s');
    var inner = '<defs>' + shadowDef(sh, INK, 0.38) + '</defs><ellipse cx="32" cy="57" rx="17" ry="4.6" fill="url(#' + sh + ')"/>' +
      '<path d="M18 54 Q10 36 24 26 L22 18 Q32 14 42 18 L40 26 Q54 36 46 54 Q32 60 18 54 Z" fill="#D8AE6E"/>' +
      '<path d="M33 25 Q52 34 46 54 Q40 57.4 33 57.6 Z" fill="#B98C50" opacity=".7"/>' +
      '<path d="M23 25 Q32 29 41 25" stroke="#8B6638" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M26 19 l-4 -6 M38 19 l4 -6" stroke="#8B6638" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M22 42 Q23 33 29 30" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
      coin(32, 43, 8.5, o.gold != null ? o.gold : null);
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-sack', inner, ' aria-hidden="true"');
  }
  /** chest(o) — treasure chest (PIXEL). o = { open, size } */
  function chest(o) { o = o || {}; var s = o.size || 40; return svg(s, s * 0.8, '-16 -16 32 26', 'tr8-svg tr8-chest', '<ellipse cx="0" cy="8.5" rx="13" ry="2.4" fill="' + INK + '" opacity=".22"/>' + chestShape(0, 0, 1.15, !!o.open), ' aria-hidden="true"'); }
  /** pile(o) — island gold pile by level 0..3 (PIXEL, for HUD / shop). */
  function pile(o) { o = o || {}; var s = o.size || 48; return svg(s, s * 0.75, '-26 -18 52 32', 'tr8-svg tr8-pile', goldPile(0, 0, o.level == null ? 3 : o.level, 1), ' aria-hidden="true"'); }

  /** ring(kind, o) — a soft light pool (PIXEL) to sit under a DOM token — NOT a ring any more (owner: no circles).
   *  kind: 'select' (white) · 'free' / 'target' (coral) · 'join' (mint) · 'lift' (a shadow) */
  function ring(kind, o) {
    o = o || {}; var s = o.size || 56, id = uid('r');
    var col = kind === 'free' || kind === 'target' ? '#FF7A5C' : kind === 'join' ? '#9CF0B0' : '#FFFFFF';
    var def = kind === 'lift' ? shadowDef(id, INK, 0.36) : glowDef(id, col);
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-ring tr8-ring--' + esc(kind), '<defs>' + def + '</defs><ellipse cx="32" cy="52" rx="27" ry="9" fill="url(#' + id + ')"/>', ' aria-hidden="true"');
  }

  /* ------------------------------------------------------------------ FIELD: command + aim FX */
  function seg(a, b) { var dx = b.x - a.x, dy = b.y - a.y; return Math.sqrt(dx * dx + dy * dy); }
  function sp(pt) { return { x: XS(num(pt.x, 0)), y: Y(num(pt.y, 0)) }; }  // engine → svg

  /** path(o) → FIELD '<g>' move path, minimal: a thin soft line up to this turn's reach, dots beyond, a small dot per turn,
   *  a small chevron. o = { points: [{x,y}…] (engine), reach (tenths per turn), side, attack: bool (coral + small crossed
   *  swords at the end), carry: bool (a small sack at the end), ghost: bool (enemy's last move: faint, no head) } */
  function path(o) {
    o = o || {};
    var pts = (o.points || []).map(sp); if (pts.length < 2) return '<g class="tr8-path"></g>';
    var col = o.attack ? '#FF6F5B' : '#FFFFFF', reach = o.reach || 0;
    var total = 0, i; for (i = 1; i < pts.length; i++) total += seg(pts[i - 1], pts[i]);
    var solid = 'M' + f(pts[0].x) + ' ' + f(pts[0].y), dotted = '', acc = 0, split = null;
    for (i = 1; i < pts.length; i++) {
      var L = seg(pts[i - 1], pts[i]);
      if (split == null && reach > 0 && acc + L >= reach) {
        var t = L ? (reach - acc) / L : 0; split = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
        solid += 'L' + f(split.x) + ' ' + f(split.y); dotted = 'M' + f(split.x) + ' ' + f(split.y) + 'L' + f(pts[i].x) + ' ' + f(pts[i].y);
      } else if (split == null) solid += 'L' + f(pts[i].x) + ' ' + f(pts[i].y);
      else dotted += 'L' + f(pts[i].x) + ' ' + f(pts[i].y);
      acc += L;
    }
    var s = '<g class="tr8-path' + (o.ghost ? ' is-ghost' : '') + (o.attack ? ' is-attack' : '') + (o.quiet ? ' is-quiet' : '') + ' tr8-' + sideOf(o.side) + '" fill="none" stroke-linecap="round" stroke-linejoin="round">';
    var end = pts[pts.length - 1], d2 = dirAt(pts, total), ah = 10;
    if (o.ghost) {
      // UI-FIXES #9: the enemy's last move reads as THEIRS — a faint line in the team colour with a small arrowhead at its end
      var gc = sideOf(o.side) === 'p2' ? '#FF8F7E' : sideOf(o.side) === 'p1' ? '#8DB4FF' : '#FFFFFF', gh = 7;
      s += '<path d="' + solid + (dotted ? dotted.replace(/^M[^L]*/, '') : '') + '" stroke="' + gc + '" stroke-opacity=".55" stroke-width="3" class="tr8-path-solid"/>' +
        '<path d="M' + f(end.x - d2.x * gh - d2.y * gh * 0.8) + ' ' + f(end.y - d2.y * gh + d2.x * gh * 0.8) + 'L' + f(end.x) + ' ' + f(end.y) + 'L' + f(end.x - d2.x * gh + d2.y * gh * 0.8) + ' ' + f(end.y - d2.y * gh - d2.x * gh * 0.8) + '" stroke="' + gc + '" stroke-opacity=".7" stroke-width="3"/>';
      return s + '</g>';
    }
    // o.quiet: a standing order of a figure that is not selected — the same path, thinner and softer (a calm field)
    var qa = o.quiet ? 0.62 : 1, sw = o.quiet ? 3 : 4;
    s += '<path d="' + solid + (dotted ? dotted.replace(/^M[^L]*/, '') : '') + '" stroke="' + INK + '" stroke-opacity="' + f(0.12 * qa) + '" stroke-width="' + (sw * 2) + '"/>';
    s += '<path d="' + solid + '" stroke="' + col + '" stroke-opacity="' + f(0.9 * qa) + '" stroke-width="' + sw + '" class="tr8-path-solid"/>';
    if (dotted) s += '<path d="' + dotted + '" stroke="' + col + '" stroke-opacity="' + f(0.8 * qa) + '" stroke-width="' + f(sw + 0.6) + '" stroke-dasharray="0.1 11" class="tr8-path-dots"/>';
    if (reach > 0) {
      for (var k = reach; k < total - 8; k += reach) { var q = pointAt(pts, k); s += '<circle cx="' + f(q.x) + '" cy="' + f(q.y) + '" r="' + (o.quiet ? 3.4 : 4.4) + '" fill="' + col + '" fill-opacity="' + f(qa) + '" stroke="none"/>'; }
    }
    if (o.attack) s += swordsGlyph(end.x, end.y, o.quiet ? 0.95 : 1.15, '#FFFFFF');
    else if (o.carry) s += sackGlyph(end.x, end.y - 6, 1.35);
    else if (o.end === 'dot') {
      // UI-FIXES #1/#7: a plain march ends on a plain end dot — where the figure will stand (a soft ground ring + a white dot)
      s += '<ellipse class="tr8-path-end" cx="' + f(end.x) + '" cy="' + f(end.y) + '" rx="' + (o.quiet ? 9 : 11) + '" ry="' + (o.quiet ? 4.6 : 5.6) + '" fill="' + INK + '" fill-opacity="' + f(0.22 * qa) + '" stroke="' + col + '" stroke-opacity="' + f(0.85 * qa) + '" stroke-width="2.4"/>' +
        '<circle cx="' + f(end.x) + '" cy="' + f(end.y) + '" r="' + (o.quiet ? 3 : 3.8) + '" fill="' + col + '" fill-opacity="' + f(0.95 * qa) + '" stroke="none"/>';
    } else s += '<path d="M' + f(end.x - d2.x * ah - d2.y * ah * 0.75) + ' ' + f(end.y - d2.y * ah + d2.x * ah * 0.75) + 'L' + f(end.x) + ' ' + f(end.y) + 'L' + f(end.x - d2.x * ah + d2.y * ah * 0.75) + ' ' + f(end.y - d2.y * ah - d2.x * ah * 0.75) + '" stroke="' + col + '" stroke-opacity=".9" stroke-width="4"/>';
    return s + '</g>';
  }
  function pointAt(pts, d) { var acc = 0; for (var i = 1; i < pts.length; i++) { var L = seg(pts[i - 1], pts[i]); if (acc + L >= d) { var t = L ? (d - acc) / L : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; } acc += L; } return pts[pts.length - 1]; }
  function dirAt(pts, d) { var acc = 0; for (var i = 1; i < pts.length; i++) { var L = seg(pts[i - 1], pts[i]); if (acc + L >= d - 0.001 || i === pts.length - 1) { return L ? { x: (pts[i].x - pts[i - 1].x) / L, y: (pts[i].y - pts[i - 1].y) / L } : { x: 0, y: -1 }; } acc += L; } return { x: 0, y: -1 }; }

  /** rings(o) → FIELD '<g>' the cannon accuracy hint, minimal: three extremely faint short tick arcs at 1/3 · 1/2 · 2/3 of
   *  the field (333 / 500 / 666 tenths) across the aim direction (forward when there is no aim yet). No big arcs, no labels.
   *  o = { at: {x,y} (engine), side ('p1' forward = up), radii, aim: {x,y} } */
  function rings(o) {
    o = o || {};
    var c = sp(o.at || { x: 300, y: 85 }), R = o.radii || [333, 500, 666], up = sideOf(o.side) === 'p2' ? 1 : -1;
    var a0 = up < 0 ? -Math.PI / 2 : Math.PI / 2;
    if (o.aim) { var t = sp(o.aim); if (seg(c, t) > 1) a0 = Math.atan2(t.y - c.y, t.x - c.x); }
    var s = '<g class="tr8-rings" fill="none" stroke-linecap="round">';
    for (var i = 0; i < R.length; i++) {
      var hw = 15 / R[i], x1 = c.x + Math.cos(a0 - hw) * R[i], y1 = c.y + Math.sin(a0 - hw) * R[i], x2 = c.x + Math.cos(a0 + hw) * R[i], y2 = c.y + Math.sin(a0 + hw) * R[i];
      s += '<path d="M' + f(x1) + ' ' + f(y1) + 'A' + R[i] + ' ' + R[i] + ' 0 0 1 ' + f(x2) + ' ' + f(y2) + '" stroke="#FFFFFF" stroke-opacity=".34" stroke-width="3" class="tr8-tick tr8-tick-' + i + '"/>';
    }
    return s + '</g>';
  }

  /** aim(o) → FIELD '<g>' one thin faint aim line from the cannon to the aim point + the small reticle with one %.
   *  o = { from: {x,y}, to: {x,y} (engine), p (0..100), locked: bool, label ('62%') } */
  function aim(o) {
    o = o || {};
    var a = sp(o.from || { x: 300, y: 85 }), b = sp(o.to || { x: 300, y: 410 }), p = clamp(num(o.p, 60), 0, 100);
    var L = seg(a, b), gid = uid('a'), rr = 12 + (100 - p) * 0.14;
    var ux = L ? (b.x - a.x) / L : 0, uy = L ? (b.y - a.y) / L : -1, ex = b.x - ux * (rr + 3), ey = b.y - uy * (rr + 3);
    var s = '<g class="tr8-aim tr8-acc-' + accKey(p) + (o.locked ? ' is-locked' : '') + '">' +
      '<defs><linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(b.x) + '" y2="' + f(b.y + (L ? 0 : 1)) + '">' +
      '<stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset=".25" stop-color="#FFFFFF" stop-opacity=".55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".9"/></linearGradient></defs>';
    if (L > rr + 8) {
      s += '<path d="M' + f(a.x) + ' ' + f(a.y) + 'L' + f(ex) + ' ' + f(ey) + '" stroke="' + INK + '" stroke-opacity=".12" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M' + f(a.x) + ' ' + f(a.y) + 'L' + f(ex) + ' ' + f(ey) + '" stroke="url(#' + gid + ')" stroke-width="2.6" stroke-linecap="round" class="tr8-aim-line"/>';
    }
    s += reticleG(b.x, b.y, p, o.locked, o.label);
    return s + '</g>';
  }
  function reticleG(x, y, p, locked, label) {
    var k = accKey(p), col = ACC[k], rr = 12 + (100 - p) * 0.14;
    var s = '<g class="tr8-reticle' + (locked ? ' is-locked' : '') + '" transform="translate(' + f(x) + ' ' + f(y) + ')">' +
      '<g class="tr8-ret-cross"><circle r="' + f(rr) + '" fill="' + col + '" fill-opacity="' + (locked ? 0.26 : 0.12) + '"/>' +
      '<circle r="' + f(rr) + '" fill="none" stroke="#FFFFFF" stroke-opacity=".92" stroke-width="2.4"/>' +
      '<path d="M0 ' + f(-rr - 5) + 'V' + f(-rr + 3) + 'M0 ' + f(rr - 3) + 'V' + f(rr + 5) + 'M' + f(-rr - 5) + ' 0H' + f(-rr + 3) + 'M' + f(rr - 3) + ' 0H' + f(rr + 5) + '" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle r="2.6" fill="#FFFFFF"/></g>';
    var tx = label != null ? String(label) : Math.round(p) + '%', w = 14 + tx.length * 11;
    s += '<g class="tr8-ret-label" transform="translate(0 ' + f(-Math.max(rr + 24, 60)) + ')"><rect x="' + f(-w / 2) + '" y="-14" width="' + f(w) + '" height="26" rx="13" fill="#15220F" fill-opacity=".74"/>' +
      txt(0, 6, 18, ACC_TXT[k], tx) + '</g>';
    return s + '</g>';
  }
  /** reticle(o) → FIELD '<g>' alone (the tap-cannon-then-tap-target fallback). o = { at, p, locked, label } */
  function reticle(o) { o = o || {}; var b = sp(o.at || { x: 300, y: 500 }); return reticleG(b.x, b.y, clamp(num(o.p, 60), 0, 100), o.locked, o.label); }

  /** impact(o) → FIELD '<g>' at an engine point. kind: 'hit' (soft burst + dust), 'miss' (dirt puff + small crater),
   *  'splash' (a ring of dust — there is no water), 'smoke' (muzzle smoke). CSS animates .tr8-fx-* once; remove after.
   *  o.scale (0.3–1, default 1): a smaller puff (the AI's / automatic shots on a busy field). */
  function impact(o) {
    o = o || {}; var c = sp(o.at || { x: 300, y: 500 }), k = o.kind || 'hit', sc = o.scale != null ? clamp(num(o.scale, 1), 0.3, 1) : 1;
    var s = '<g class="tr8-fx tr8-fx-' + esc(k) + '" transform="translate(' + f(c.x) + ' ' + f(c.y) + ')' + (sc !== 1 ? ' scale(' + f(sc) + ')' : '') + '"><g class="tr8-fx-in">';
    if (k === 'hit') {
      s += '<g fill="#EADFC8" opacity=".9"><circle cx="-24" cy="10" r="9"/><circle cx="22" cy="12" r="8"/><circle cx="-4" cy="20" r="7"/></g>' +
        '<path d="M0 -30 Q4 -10 22 -18 Q8 -4 28 6 Q8 6 10 26 Q0 10 -10 26 Q-8 6 -28 6 Q-8 -4 -22 -18 Q-4 -10 0 -30 Z" fill="#FFD25C"/>' +
        '<path d="M0 -16 Q2 -5 12 -9 Q4 -1 14 4 Q3 4 5 13 Q0 5 -5 13 Q-3 4 -14 4 Q-4 -1 -12 -9 Q-2 -5 0 -16 Z" fill="#FFF6D0"/>';
    } else if (k === 'miss') {
      s += '<ellipse cx="0" cy="5" rx="17" ry="7" fill="#7A5B3C" opacity=".55"/><ellipse cx="0" cy="4" rx="10" ry="4" fill="#4E3A26" opacity=".7"/>' +
        '<g fill="#E1D4BA" opacity=".9"><circle cx="-10" cy="-8" r="9"/><circle cx="8" cy="-12" r="8"/><circle cx="0" cy="-22" r="6"/></g>' +
        '<g fill="#8C6A46"><circle cx="-20" cy="-4" r="2.6"/><circle cx="19" cy="-6" r="2.2"/><circle cx="-6" cy="-28" r="1.8"/><circle cx="14" cy="-24" r="1.6"/></g>';
    } else if (k === 'splash') {
      s += '<g fill="#E6DAC2" opacity=".85"><circle cx="-20" cy="2" r="7"/><circle cx="20" cy="2" r="7"/><circle cx="-11" cy="-12" r="6"/><circle cx="11" cy="-12" r="6"/><circle cx="0" cy="8" r="6"/><circle cx="0" cy="-18" r="5"/></g>';
    } else {
      s += '<g fill="#E2DED6"><circle cx="0" cy="0" r="12" opacity=".9"/><circle cx="-11" cy="-9" r="9" opacity=".8"/><circle cx="11" cy="-11" r="10" opacity=".75"/><circle cx="2" cy="-22" r="8" opacity=".6"/></g>' +
        '<circle cx="0" cy="3" r="6" fill="#FFC14D" opacity=".85"/>';
    }
    return s + '</g></g>';
  }
  /** ball(o) → FIELD '<g>' a cannonball at an engine point (the UI animates its arc by transform). */
  function ball(o) { o = o || {}; var c = sp(o.at || { x: 300, y: 300 }), r = num(o.r, 7);
    return '<g class="tr8-ball" transform="translate(' + f(c.x) + ' ' + f(c.y) + ')"><circle r="' + f(r) + '" fill="#2A2E35"/><circle cx="' + f(r * 0.25) + '" cy="' + f(r * 0.25) + '" r="' + f(r * 0.72) + '" fill="#1A1D22" opacity=".6"/><circle cx="' + f(-r * 0.35) + '" cy="' + f(-r * 0.35) + '" r="' + f(r * 0.28) + '" fill="#FFFFFF" opacity=".55"/></g>'; }

  /** mortarMuzzle(o) → the engine-space point the mortar's tube mouth sits at, so the UI can spawn the lobbed shot (mortarArc /
   *  ball) from the barrel, not the feet. o = { x, y (the unit's ground point, engine), side ('p1' fires up-field), dir }. The
   *  mouth is raised and nudged toward the enemy; mirrors the token's facing. */
  function mortarMuzzle(o) {
    o = o || {}; var x = num(o.x, 300), y = num(o.y, 500), fwd = sideOf(o.side) === 'p2' ? -1 : 1;
    var dir = o.dir === 1 || o.dir === -1 ? o.dir : fwd;
    return { x: x + dir * 6, y: y + fwd * 11 };
  }
  /** mortarArc(o) → FIELD '<g>' the high lobbed trajectory of a mortar shell: a dashed parabola from the muzzle to the target
   *  with a soft landing ring (the mortar fires in an arc, not flat like the cannon). o = { from, to (engine points), side,
   *  attack (default true: a warm shell line; false: a neutral white preview) }. The dots march (CSS .tr8-arc-dots). */
  function mortarArc(o) {
    o = o || {};
    var a = sp(o.from || { x: 300, y: 120 }), b = sp(o.to || { x: 300, y: 620 }), side = sideOf(o.side);
    var col = o.attack === false ? '#FFFFFF' : '#FFCB5C', L = seg(a, b);
    var mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - L * 0.42 - 24;   // the apex, well above the higher end
    var d = 'M' + f(a.x) + ' ' + f(a.y) + 'Q' + f(mx) + ' ' + f(my) + ' ' + f(b.x) + ' ' + f(b.y);
    return '<g class="tr8-mortar-arc tr8-' + side + '" fill="none" stroke-linecap="round">' +
      '<path d="' + d + '" stroke="' + INK + '" stroke-opacity=".12" stroke-width="5"/>' +
      '<path d="' + d + '" stroke="' + col + '" stroke-opacity=".85" stroke-width="2.6" stroke-dasharray="0.1 9" class="tr8-arc-dots"/>' +
      '<ellipse cx="' + f(b.x) + '" cy="' + f(b.y) + '" rx="11" ry="5.4" fill="' + col + '" fill-opacity=".2" stroke="' + col + '" stroke-opacity=".8" stroke-width="2.2"/></g>';
  }

  /** flag(o) → FIELD '<g>' the «castle captured» flag planted at an engine point, with a soft flash (CSS once).
   *  o = { at, side, white: bool (guards surrender) } */
  function flag(o) {
    o = o || {}; var c = sp(o.at || { x: 300, y: 500 });
    if (o.white) {
      return '<g class="tr8-flagplant tr8-white" transform="translate(' + f(c.x) + ' ' + f(c.y) + ')">' +
        '<ellipse cx="0" cy="1" rx="8" ry="3" fill="' + INK + '" opacity=".25"/><path d="M0 0 V-46" stroke="' + T.pole + '" stroke-width="3" stroke-linecap="round"/>' +
        '<g class="tr8-flag-cloth"><path d="M2 -46 Q14 -50 26 -44 Q34 -40 42 -44 L42 -26 Q34 -22 26 -26 Q14 -32 2 -28 Z" fill="#FFFFFF"/><path d="M2 -36 Q14 -40 26 -34 Q34 -30 42 -34 L42 -26 Q34 -22 26 -26 Q14 -32 2 -28 Z" fill="#DCD5C6"/></g></g>';
    }
    var id = uid('h');
    return '<g class="tr8-flagplant tr8-' + sideOf(o.side) + '" transform="translate(' + f(c.x) + ' ' + f(c.y) + ')">' +
      '<defs>' + glowDef(id, pal(o.side).hi) + '</defs><ellipse cx="0" cy="0" rx="46" ry="20" fill="url(#' + id + ')" class="tr8-burst"/>' +
      '<ellipse cx="0" cy="2" rx="10" ry="3.6" fill="' + INK + '" opacity=".28"/>' + flagShape(0, 0, o.side, 1.5, 'tr8-big-flag') + '</g>';
  }

  /** JUDGE §2.6 «Фланги»: the five flank command icons, one 24 × 24 glyph each in currentColor (the strip, the fan, the field
   *  banners, the enemy's command marks). flankIcon(cmd, size, cls?) → '<svg …>'; 'advance' draws as 'attack'; unknown → ''. */
  var FLANK_ICON = {
    // Держать линию: a shield with a bar across (the line)
    hold: '<path d="M12 2.6l7.6 2.9v5.6c0 4.8-3.2 8.6-7.6 10.4C7.6 19.7 4.4 15.9 4.4 11.1V5.5z" fill="currentColor" opacity=".28"/>' +
      '<path d="M12 2.6l7.6 2.9v5.6c0 4.8-3.2 8.6-7.6 10.4C7.6 19.7 4.4 15.9 4.4 11.1V5.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M7.4 11.6h9.2" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    // Атаковать: two chevrons up the field
    attack: '<path d="M5.4 12.4L12 5.8l6.6 6.6M5.4 19L12 12.4l6.6 6.6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    // Штурм замка: a battlemented tower with a pennant
    storm: '<path d="M5 21.4V10.6h2.4V8.2h2.4v2.4h1.2V8.2h2v2.4h1.2V8.2h2.4v2.4H19v10.8z" fill="currentColor"/>' +
      '<path d="M10.2 21.4v-3.6a1.8 1.8 0 0 1 3.6 0v3.6z" fill="#140A33" opacity=".55"/><path d="M12 7.8V2.2" stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M12.3 2.4h5.2l-1.5 1.7 1.5 1.7h-5.2z" fill="currentColor"/>',
    // Обстрел: a cannonball with a burst
    bombard: '<circle cx="11" cy="13" r="6" fill="currentColor"/><circle cx="9" cy="11" r="1.7" fill="#fff" opacity=".45"/>' +
      '<path d="M17 7l2.6-2.6M19 10.6h3M14 4.4V1.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    // Отступить: two chevrons back home
    retreat: '<path d="M5.4 5L12 11.6 18.6 5M5.4 11.6L12 18.2l6.6-6.6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    // ADDENDUM 27 A3 — Захватить форт: a flag planted on a mound
    capture: '<path d="M3.4 21.2c2.2-3.4 5.2-5 8.6-5s6.4 1.6 8.6 5z" fill="currentColor" opacity=".45"/><path d="M8 18.4V2.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M8.6 3.2h10.2l-2.6 3.3 2.6 3.3H8.6z" fill="currentColor"/>',
    // На помощь: an arrow bending sideways to a neighbour, with a plus
    help: '<path d="M4.6 20.4v-6.2a5 5 0 0 1 5-5h8.2" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>' +
      '<path d="M14.6 5.4l3.8 3.8-3.8 3.8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M17.4 15.6v6M14.4 18.6h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'
  };
  function flankIcon(cmd, size, cls) {
    var g = FLANK_ICON[cmd === 'advance' ? 'attack' : cmd];
    if (!g) return '';
    var s = size || 22;
    return '<svg ' + XMLNS + ' class="tr-flic' + (cls ? ' ' + cls : '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" aria-hidden="true">' + g + '</svg>';
  }

  /** overlay(fragments, o) → wraps FIELD '<g>' fragments into an '<svg viewBox="0 0 600 1000">' that sits exactly over the
   *  field svg (pointer-events: none). */
  function overlay(frags, o) {
    o = o || {};
    var inner = Array.isArray(frags) ? frags.join('') : String(frags || '');
    return '<svg ' + XMLNS + ' class="tr8-svg tr8-overlay" width="' + (o.width != null ? o.width : '100%') + '" height="' + (o.height != null ? o.height : '100%') +
      '" viewBox="0 0 ' + f(600 * AX) + ' 1000" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + inner + '</svg>';
  }

  /* ------------------------------------------------------------------ PIXEL: badges, cursors, flyers, banners */
  /** badge(kind, n, o) — odds plate chips (flat, no outline): 'sword' (attack joiner) · 'shield' (defence joiner) ·
   *  'spear' (spear wall) · 'cover' (in walls) · 'terrain' (castle / isle bonus) · 'castle'. n → a small count. */
  function badge(kind, n, o) {
    o = o || {}; var s = o.size || 26, g = '';
    var bg = { sword: '#F0604B', shield: '#3D7BF0', spear: '#A0703F', cover: '#7A8291', terrain: '#33B866', castle: '#8E6BE0' }[kind] || '#7A8291';
    g += '<circle cx="16" cy="16.8" r="15" fill="#000000" opacity=".16"/><circle cx="16" cy="16" r="15" fill="' + bg + '"/><path d="M5 12 A12 12 0 0 1 27 12" stroke="#FFFFFF" stroke-opacity=".22" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
    if (kind === 'sword') g += '<path d="M9 23 L22 10 M20 8 L24 8 L24 12 M8 20 L12 24 M7 25 L9 23" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" fill="none"/>';
    else if (kind === 'shield') g += '<path d="M16 7 L24 10 V16 Q24 23 16 26 Q8 23 8 16 V10 Z" fill="#FFFFFF"/><path d="M16 10 V23" stroke="' + bg + '" stroke-width="2"/>';
    else if (kind === 'spear') g += '<path d="M10 26 L10 10 M16 26 L16 8 M22 26 L22 10" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><path d="M8 12 l2 -5 l2 5 Z M14 10 l2 -5 l2 5 Z M20 12 l2 -5 l2 5 Z" fill="#FFFFFF"/>';
    else if (kind === 'cover') g += '<path d="M7 24 V12 H11 V9 H14 V12 H18 V9 H21 V12 H25 V24 Z" fill="#FFFFFF"/><rect x="14" y="17" width="4" height="7" fill="' + bg + '"/>';
    else if (kind === 'castle') g += '<path d="M7 25 V13 L10 10 L13 13 V16 H19 V13 L22 10 L25 13 V25 Z" fill="#FFFFFF"/>';
    else g += '<path d="M5 24 L12 13 L16 18 L20 11 L27 24 Z" fill="#FFFFFF"/>';
    if (n != null) g += '<rect x="20" y="0" width="13" height="12" rx="6" fill="' + INK + '"/>' + txt(26.5, 9.2, 9.5, '#FFFFFF', n);
    return svg(s, s, '0 0 34 34', 'tr8-svg tr8-badge tr8-badge--' + esc(kind), '<g transform="translate(1 1)">' + g + '</g>', ' aria-hidden="true"');
  }
  /** cursor(kind, o) — drag cursors: 'swords' (attack target) · 'sack' (unload at home) · 'move'. */
  function cursor(kind, o) {
    o = o || {}; var s = o.size || 40, g = '<circle cx="20" cy="21" r="16" fill="#000000" opacity=".14"/><circle cx="20" cy="20" r="16" fill="#FFFFFF" fill-opacity=".94"/>';
    if (kind === 'swords') g += swordsGlyph(20, 20, 1, '#F0604B');
    else if (kind === 'sack') g += sackGlyph(20, 19, 1);
    else g += '<path d="M20 9 V31 M9 20 H31 M20 9 l-4 4 M20 9 l4 4 M20 31 l-4 -4 M20 31 l4 -4 M9 20 l4 -4 M9 20 l4 4 M31 20 l-4 -4 M31 20 l-4 4" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round" fill="none"/>';
    return svg(s, s, '0 0 40 40', 'tr8-svg tr8-cursor tr8-cursor--' + esc(kind), g, ' aria-hidden="true"');
  }
  /** coinFly(o) — the «+n» gold flyer (PIXEL). o = { n, size } */
  function coinFly(o) {
    o = o || {}; var n = o.n == null ? '' : '+' + o.n, s = o.size || 44;
    return svg(s * 1.6, s, '0 0 70 44', 'tr8-svg tr8-coinfly', coin(18, 22, 12, null) + txt(35, 30, 22, '#FFFFFF', n, { anchor: 'start', stroke: 'rgba(40,24,0,.55)', sw: 3.6 }), ' aria-hidden="true"');
  }
  /** stamp(kind, text, o) — the short «ПОПАЛ / МИМО» stamp (PIXEL). kind 'hit'|'miss'; text from i18n (tr.hit / tr.miss). */
  function stamp(kind, text, o) {
    o = o || {}; var w = o.width || o.size || 150, hit = kind === 'hit', c = hit ? '#F0604B' : '#6E7787';
    return svg(w, w * 0.42, '0 0 150 63', 'tr8-svg tr8-stamp tr8-stamp--' + (hit ? 'hit' : 'miss'),
      '<g transform="rotate(-6 75 31)"><rect x="12" y="15" width="126" height="40" rx="20" fill="#000000" opacity=".16"/>' +
      '<rect x="12" y="11" width="126" height="40" rx="20" fill="' + c + '"/><rect x="20" y="15" width="110" height="10" rx="5" fill="#FFFFFF" opacity=".16"/>' +
      txt(75, 40, 25, '#FFFFFF', text, { ls: 1 }) + '</g>', ' aria-hidden="true"');
  }
  /** banner(kind, text, o) — ribbon for 'walls' (Camp walls crack) · 'drums' (last turns) · 'overtime' · 'gold' · 'castle'. */
  function banner(kind, text, o) {
    o = o || {}; var w = o.width || 300;
    var c = { walls: ['#B07A45', '#7E5329'], drums: ['#8E6BE0', '#5E3FB0'], overtime: ['#F0604B', '#B23A2A'], gold: ['#F5B731', '#B97F12'], castle: ['#33B866', '#1E7F43'] }[kind] || ['#7A8291', '#4B5260'];
    var icon = kind === 'walls' ? '<path d="M-10 6 V-4 H-6 V-8 H-2 V-4 H2 V-8 H6 V-4 H10 V6 Z" fill="#FFFFFF"/><path d="M-3 -4 l2 4 l-2 3 l3 3" stroke="' + c[1] + '" stroke-width="1.6" fill="none"/>'
      : kind === 'drums' ? '<ellipse cx="0" cy="-3" rx="9" ry="4" fill="#FFFFFF"/><path d="M-9 -3 V5 Q0 10 9 5 V-3" fill="#FFFFFF" fill-opacity=".8"/><path d="M-6 -12 L-1 -5 M6 -12 L1 -5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>'
      : kind === 'gold' ? coin(0, 0, 9, null) : kind === 'castle' ? '<path d="M-10 8 V-2 L-6 -6 L-2 -2 V0 H2 V-2 L6 -6 L10 -2 V8 Z" fill="#FFFFFF"/>'
      : '<circle r="9" fill="none" stroke="#FFFFFF" stroke-width="2.4"/><path d="M0 -5 V0 L4 3" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" fill="none"/>';
    return svg(w, w * 0.2, '0 0 300 60', 'tr8-svg tr8-banner tr8-banner--' + esc(kind),
      '<path d="M8 18 L30 18 L30 50 L8 50 L17 34 Z M292 18 L270 18 L270 50 L292 50 L283 34 Z" fill="' + c[1] + '"/>' +
      '<rect x="20" y="12" width="260" height="38" rx="19" fill="#000000" opacity=".14"/>' +
      '<rect x="20" y="8" width="260" height="38" rx="19" fill="' + c[0] + '"/><rect x="34" y="12" width="232" height="9" rx="4.5" fill="#FFFFFF" opacity=".16"/>' +
      '<g transform="translate(46 27)">' + icon + '</g>' + txt(160, 34, 19, '#FFFFFF', text), ' aria-hidden="true"');
  }
  /** shopIcon(type, o) — the shop tray tile art: the full figure of 'foot'|'horse'|'cart'|'cannon' for the side's army. */
  function shopIcon(type, o) {
    o = o || {}; var s = o.size || 44, cu = cultureOf(o.army || o.culture);
    // owner V10 set5: the grenadier draws through the o.gren path (arquebusier cutout where the culture has one, else the drawn
    // figure); tokenInner has no bare 'grenadier' type, so map it here.
    var gren = type === 'grenadier', iType = gren ? 'foot' : type;
    var r = tokenInner({ type: iType, gren: gren, side: o.side || 'p1', army: o.army || o.culture, art: iType === 'foot' && !gren ? 'assets/cut/' + CREW[cu][0] + '.webp' : null, slot: type === 'horse' ? 'N1' : 'P1' });
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-shop tr8-shop--' + esc(type) + ' tr8-' + r.side, r.inner, ' aria-hidden="true"');
  }

  /** buyTile(o) → PIXEL '<svg>' the price-split shop / quick-buy tile (OWNER-FIX-2 ADDENDUM 3): the TOP ⅔ is the big piece
   *  figure on a team-tinted (deep blue you / deep red enemy) background, cropped to the rounded top (NO price over it); a thin
   *  caption bar carries the unit NAME; the BOTTOM ⅓ is a solid GOLD band with a coin + the gold price. An optional small
   *  elixir (purple drop) chip sits at the band's right edge as the secondary price. Locked / unaffordable → the band greys out.
   *  o = { type:'foot'|'archer'|'horse'|'cannon', side, army, slot, name, gold, elixir, locked, w, h } */
  function buyTile(o) {
    o = o || {};
    // HUD r4 (OWNER-FIX-2 ADDENDUM 14/17): the tile is drawn at the widget's REAL pixel size (the UI measures it), so the crop
    // is exact for any aspect — tall phone widgets, the low 360 × 640 row, the desktop 2 × 2 grid.
    var w = Math.max(40, num(o.w, 72)), h = Math.max(48, num(o.h, 100)), side = sideOf(o.side || 'p1'), type = o.type || 'foot', locked = !!o.locked;
    var rr = Math.round(Math.min(14, w * 0.2)), bandH = Math.round(clamp(h * 0.22, 20, 32)), topH = h - bandH;
    var gid = uid('bt'), cid = uid('bt'), bid = uid('bt');
    var bgTop = side === 'p2' ? '#6A1E2A' : '#2B3E8E', bgBot = side === 'p2' ? '#2A0A10' : '#0E1536';
    var defs = '<defs>' +
      '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + bgTop + '"/><stop offset="1" stop-color="' + bgBot + '"/></linearGradient>' +
      '<linearGradient id="' + bid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + GOLD.hi + '"/><stop offset=".5" stop-color="' + GOLD.c + '"/><stop offset="1" stop-color="' + GOLD.lo + '"/></linearGradient>' +
      '<clipPath id="' + cid + '"><path d="M0 ' + rr + 'Q0 0 ' + rr + ' 0H' + f(w - rr) + 'Q' + w + ' 0 ' + w + ' ' + rr + 'V' + topH + 'H0Z"/></clipPath></defs>';
    var s = defs + '<g clip-path="url(#' + cid + ')"><rect width="' + f(w) + '" height="' + f(topH) + '" fill="url(#' + gid + ')"/>' +
      '<ellipse cx="' + f(w / 2) + '" cy="' + f(topH * 0.34) + '" rx="' + f(w * 0.62) + '" ry="' + f(topH * 0.42) + '" fill="#FFFFFF" opacity=".07"/>' +
      tilePicture(type, o, w, topH) + '</g>';
    // the name: a slim dark caption just above the price band (dropped when the picture is too short to spare it)
    if (o.name != null && topH >= 52) {
      var fs = Math.round(clamp(w * 0.15, 9.5, 13)), capH = fs + 6, maxW = w - 7;   // a long род-войск name (Боевой монах) squeezes to the tile width instead of clipping
      var estW = String(o.name).length * fs * 0.56;                                 // rough glyph width; only compress when it would overrun
      s += '<rect x="0" y="' + f(topH - capH) + '" width="' + f(w) + '" height="' + f(capH) + '" fill="#0A0C18" opacity=".6"/>' +
        txt(w / 2, topH - capH / 2 + fs * 0.36, fs, '#F2EEFF', o.name, estW > maxW ? { tl: maxW } : { ls: '.01em' });
    }
    // design21 V2: the squad card's «×2» — a small dark pill on the art, top left (one card places n figures)
    if (num(o.n, 1) > 1) {
      var bs = Math.round(clamp(w * 0.17, 10, 15)), bh = bs + 7, bw = bs * (String(o.n).length * 0.62 + 0.9) + 8;
      s += '<g class="tr8-squad" data-n="' + esc(o.n) + '"><rect x="4" y="4" width="' + f(bw) + '" height="' + f(bh) + '" rx="' + f(bh / 2) + '" fill="#0A0C18" opacity=".78"/>' +
        txt(4 + bw / 2, 4 + bh / 2 + bs * 0.36, bs, '#FFD36B', '×' + o.n, {}) + '</g>';
    }
    // OWNER-FIX-2 ADDENDUM 24: gold: null → an elixir-only band (purple, a drop + the price, centred) — troops cost elixir only
    var band = '<path d="M0 ' + topH + 'H' + f(w) + 'V' + f(h - rr) + 'Q' + f(w) + ' ' + f(h) + ' ' + f(w - rr) + ' ' + f(h) + 'H' + rr + 'Q0 ' + f(h) + ' 0 ' + f(h - rr) + 'Z"';
    if (o.gold === null && o.elixir != null) {
      var bE = uid('bt'), ys = bandH * 0.66, yb = topH + bandH / 2, dw = ys * 0.62, tw = String(o.elixir).length * ys * 0.6, x0 = w / 2 - (dw + 3 + tw) / 2, dh = ys * 0.86;
      s = s.replace('</defs>', '<linearGradient id="' + bE + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C46BFF"/><stop offset=".5" stop-color="#9A3FE0"/><stop offset="1" stop-color="#6A1FB0"/></linearGradient></defs>');
      s += band + ' fill="url(#' + bE + ')"/><rect x="0" y="' + f(topH) + '" width="' + f(w) + '" height="1.6" fill="#FFFFFF" opacity=".4"/>' +
        '<path d="M' + f(x0 + dw / 2) + ' ' + f(yb - dh / 2) + 'q' + f(dw * 0.5) + ' ' + f(dh * 0.5) + ' ' + f(dw * 0.5) + ' ' + f(dh * 0.68) + 'a' + f(dw / 2) + ' ' + f(dw / 2) + ' 0 0 1 -' + f(dw) + ' 0q0 -' + f(dh * 0.18) + ' ' + f(dw * 0.5) + ' -' + f(dh * 0.68) + 'z" fill="#F4D4FF"/>' +
        txt(x0 + dw + 3, yb + ys * 0.36, ys, '#FFFFFF', o.elixir, { anchor: 'start' });
      if (locked) s += '<path d="M0 ' + rr + 'Q0 0 ' + rr + ' 0H' + f(w - rr) + 'Q' + w + ' 0 ' + w + ' ' + rr + 'V' + f(h - rr) + 'Q' + w + ' ' + h + ' ' + f(w - rr) + ' ' + h + 'H' + rr + 'Q0 ' + h + ' 0 ' + f(h - rr) + 'Z" fill="#10121C" opacity=".52"/>';
      return svg(w, h, '0 0 ' + f(w) + ' ' + f(h), 'tr8-svg tr8-buytile tr8-elx-only tr8-' + side + (locked ? ' is-locked' : ''), s, (o.label ? ' role="img" aria-label="' + esc(o.label) + '"' : ' aria-hidden="true"'));
    }
    // the price band: gold (coin + price) on the left, the elixir price as a small purple chip on the right
    s += band + ' fill="url(#' + bid + ')"/>' +
      '<rect x="0" y="' + f(topH) + '" width="' + f(w) + '" height="1.6" fill="#FFFFFF" opacity=".4"/>';
    var by = topH + bandH / 2, cr = bandH * 0.29, gs = bandH * 0.64, hasE = o.elixir != null;
    var gx = hasE ? w * 0.08 + cr : w / 2 - cr - gs * 0.18;
    s += coin(gx, by - 0.5, cr, null) + txt(gx + cr + 2.5, by + gs * 0.36, gs, GOLD.ink, o.gold != null ? o.gold : '', { anchor: 'start' });
    if (hasE) {
      var es = bandH * 0.44, ew = Math.max(bandH * 0.92, es * (String(o.elixir).length * 0.62 + 0.9) + 4), eh = bandH * 0.64, ex = w - ew - Math.max(3, w * 0.05), ey = by - eh / 2;
      s += '<rect x="' + f(ex) + '" y="' + f(ey) + '" width="' + f(ew) + '" height="' + f(eh) + '" rx="' + f(eh / 2) + '" fill="#7E2BC2"/>' +
        '<path d="M' + f(ex + eh * 0.42) + ' ' + f(ey + eh * 0.16) + 'q' + f(eh * 0.26) + ' ' + f(eh * 0.34) + ' ' + f(eh * 0.26) + ' ' + f(eh * 0.48) + 'a' + f(eh * 0.26) + ' ' + f(eh * 0.26) + ' 0 0 1 -' + f(eh * 0.52) + ' 0q0 -' + f(eh * 0.14) + ' ' + f(eh * 0.26) + ' -' + f(eh * 0.48) + 'z" fill="#E7A6FF"/>' +
        txt(ex + ew - es * 0.5 - (String(o.elixir).length - 1) * es * 0.28 - 2, by + es * 0.36, es, '#FFFFFF', o.elixir);
    }
    if (locked) s += '<path d="M0 ' + rr + 'Q0 0 ' + rr + ' 0H' + f(w - rr) + 'Q' + w + ' 0 ' + w + ' ' + rr + 'V' + f(h - rr) + 'Q' + w + ' ' + h + ' ' + f(w - rr) + ' ' + h + 'H' + rr + 'Q0 ' + h + ' 0 ' + f(h - rr) + 'Z" fill="#10121C" opacity=".52"/>';
    var cls = 'tr8-svg tr8-buytile tr8-' + side + (locked ? ' is-locked' : '');
    return svg(w, h, '0 0 ' + f(w) + ' ' + f(h), cls, s, (o.label ? ' role="img" aria-label="' + esc(o.label) + '"' : ' aria-hidden="true"'));
  }
  /* the buy tile's picture, in tile px (w × ph = the area above the price band). Foot / archers / riders: the cutout is placed by
     its measured HEAD (CROP: head centre + head height) — the head top sits a fixed margin inside the top edge and the face is
     centred, so the face + upper body always show and the head is never cut, whatever the tile's aspect. The cannon: its
     gunner (waist-up, head inside) stands behind the gun, the gun in front at the bottom. No team flag (the tile is the team). */
  var TILE_FIG = { foot: [1.38, 0.07], archer: [1.38, 0.07], general: [1.38, 0.07], horse: [1.2, 0.06] };   // [figure height, head-top margin] × ph
  function headPlace(src, cxT, ph, k, m) {
    var c = CROP[artName(src)] || DEF_CROP, H = ph * k, W = H * c[0] / c[1];
    var hx = c[2] * 0.75 + 0.5 * 0.25;                                   // mostly the face, a little of the body's centre
    // the head top (hair, turban, helmet crest) reaches a little above the measured head box: 0.62 of its height above the centre
    return { x: cxT - hx * W, y: ph * m - (c[3] - c[4] * 0.62) * H, w: W, h: H };
  }
  /* UI-FIXES #8: per-cutout tile framing — [zoom × TILE_FIG height, extra head-top margin × ph]. Big headgear (the Maurya turban,
     the Shu helmet crest) and the big-headed cutouts are drawn ~15 % smaller with more headroom, so the head is never cut and
     more of the body shows. */
  var TILE_ADJ = { 'in-warrior': [0.84, 0.05], 'china-pawn': [0.84, 0.06], 'china-rook': [0.9, 0.03], 'china-queen': [0.92, 0.02], 'jp-ashigaru': [0.9, 0.02],
    'in-archer': [0.94, 0.02], 'jp-archer': [0.95, 0.01], 'in-elephant': [0.92, 0.03], 'china-knight-r': [0.94, 0.02] };
  function tilePicture(type, o, w, ph) {
    var army = o.army, slot = o.slot || (type === 'horse' ? 'N1' : 'P1');
    if (type === 'cannon') {
      // UI-FIXES #2: the GUN is the picture — barrel + wheels fill ~60 % of the tile, low and in front; its gunner (the plain
      // infantryman who crews the guns on the field, smaller, with his linstock) stands behind it, upper left
      var gsrc = o.art ? artSrc(o) : cut(CREW[cultureOf(army)][0]), gc = CROP[artName(gsrc)] || DEF_CROP;
      var gH = Math.min(ph * 0.8, w * 1.0), gW = gH * gc[0] / gc[1], gxF = w * 0.27, gyF = ph * 0.06 + gH;
      var k = Math.min(w * 0.82 / 38, ph * 0.56 / 26), gx = w * 0.6 - 32 * k, gy = ph * 0.97 - 56 * k;
      var gun = cannonG({ dir: 1, angle: 0 }, false);
      return linstock(gxF + gW * 0.32, gyF, gH * 0.74, 1) +
        '<image href="' + esc(gsrc) + '" x="' + f(gxF - gW / 2) + '" y="' + f(gyF - gH) + '" width="' + f(gW) + '" height="' + f(gH) + '" preserveAspectRatio="none"/>' +
        '<g transform="translate(' + f(gx) + ' ' + f(gy) + ') scale(' + f(k) + ')">' + gun + '</g>';
    }
    // V10 (ADDENDUM 30 §2): the new types are code-drawn figures — scale the 64-box figure to fill the tile's picture area.
    // owner V10: grenadier joins them so the deploy card shows a GRENADIER (mitre cap + lit grenade), not a samurai cutout.
    if (type === 'shield' || type === 'mortar' || type === 'skirmisher' || type === 'grenadier') {
      // owner V10 set5: the deploy card shows the sent clan cutout where the culture has one (arquebusier, yumi, sohei); mortar
      // and the other cultures keep the drawn figure.
      var icCutN = rtCut(type, army);
      if (icCutN) {
        var icS = cut(icCutN), K4 = TILE_FIG.foot, icAdj = TILE_ADJ[icCutN] || [1, 0];
        var ip = headPlace(icS, w / 2, ph, K4[0] * icAdj[0], K4[1] + icAdj[1]);
        return '<image href="' + esc(icS) + '" x="' + f(ip.x) + '" y="' + f(ip.y) + '" width="' + f(ip.w) + '" height="' + f(ip.h) + '" preserveAspectRatio="none"/>';
      }
      var ncu = cultureOf(army), nfn = type === 'shield' ? shieldG : type === 'mortar' ? mortarG : type === 'grenadier' ? grenadierG : skirmisherG;
      var nk = Math.min(w * 0.86 / 56, ph * 0.94 / 52), ngx = w / 2 - 32 * nk, ngy = ph * 0.97 - 48 * nk;
      return '<g transform="translate(' + f(ngx) + ' ' + f(ngy) + ') scale(' + f(nk) + ')">' + nfn(o, ncu) + '</g>';
    }
    var src = unitArt({ type: type, army: army, slot: slot, art: o.art }), K2 = TILE_FIG[type] || TILE_FIG.foot, adj = TILE_ADJ[artName(src)] || [1, 0];
    // design21 V2 squad card (o.n > 1): a second comrade stands a step behind, left and a little smaller, the leader in front
    var sq = num(o.n, 1) > 1, pic = '';
    if (sq) {
      var pb = headPlace(src, w * 0.24, ph, K2[0] * adj[0] * 0.84, K2[1] + adj[1] + 0.05);
      pic += '<image class="tr8-squad-2" href="' + esc(src) + '" x="' + f(pb.x) + '" y="' + f(pb.y) + '" width="' + f(pb.w) + '" height="' + f(pb.h) + '" preserveAspectRatio="none" opacity=".82"/>';
    }
    var p = headPlace(src, sq ? w * 0.64 : w / 2, ph, K2[0] * adj[0] * (sq ? 0.94 : 1), K2[1] + adj[1]);
    pic += '<image href="' + esc(src) + '" x="' + f(p.x) + '" y="' + f(p.y) + '" width="' + f(p.w) + '" height="' + f(p.h) + '" preserveAspectRatio="none"/>';
    if (type === 'archer' && !hasBow(src)) pic += bowGlyph(w * 0.74, ph * 0.62, ph * 0.66, 1);
    return pic;
  }
  /** portrait(o) → PIXEL '<svg>' a General's FACE for the HUD: head + a little of the shoulders cropped from the cutout (CROP
   *  head data) in a round team-tinted medallion; the enemy faces left (toward the centre of the bar).
   *  o = { army, side, slot ('K'), art, size } */
  function portrait(o) {
    o = o || {};
    var s = Math.max(16, num(o.size, 44)), side = sideOf(o.side || 'p1'), P = pal(side);
    var src = o.art ? artSrc(o) : unitArt({ type: 'general', army: o.army, slot: o.slot || 'K' });
    var c = CROP[artName(src)] || DEF_CROP, gid = uid('pt'), cid = uid('pt');
    var hh = s * 0.66, H = hh / c[4], W = H * c[0] / c[1], cx = s / 2, cy = s * 0.47, flip = side === 'p2';
    var x = cx - c[2] * W, y = cy - c[3] * H;
    var t = flip ? ' transform="translate(' + f(2 * cx) + ' 0) scale(-1 1)"' : '';
    var inner = '<defs><radialGradient id="' + gid + '" cx=".5" cy=".38" r=".7"><stop offset="0" stop-color="' + lit(P.c, 0.18) + '"/><stop offset="1" stop-color="' + drk(P.lo, 0.35) + '"/></radialGradient>' +
      '<clipPath id="' + cid + '"><circle cx="' + f(cx) + '" cy="' + f(cx) + '" r="' + f(s / 2) + '"/></clipPath></defs>' +
      '<circle cx="' + f(cx) + '" cy="' + f(cx) + '" r="' + f(s / 2) + '" fill="url(#' + gid + ')"/>' +
      '<g clip-path="url(#' + cid + ')"><image href="' + esc(src) + '" x="' + f(x) + '" y="' + f(y) + '" width="' + f(W) + '" height="' + f(H) + '" preserveAspectRatio="none"' + t + '/></g>';
    return svg(s, s, '0 0 ' + f(s) + ' ' + f(s), 'tr8-svg tr8-portrait tr8-' + side, inner, ' aria-hidden="true"');
  }

  /** peek(o) → PIXEL '<svg>' the capturer's FACE for a castle / fort window: head + shoulders cropped from the cutout (CROP head
   *  data, like portrait) over a dark window interior; the UI frames it (an arched team-colour window) and pops it up. The p2 face
   *  looks left. o = { art | army + slot | type, side, size } */
  function peek(o) {
    o = o || {};
    var s = Math.max(14, num(o.size, 30)), side = sideOf(o.side || 'p1');
    var src = o.type ? unitArt({ type: o.type, art: o.art, army: o.army, slot: o.slot }) : (o.art ? artSrc(o) : unitArt({ type: 'general', army: o.army, slot: o.slot || 'K' }));
    // a cutout without measured head data would show a torso: the army's General looks out instead
    if (!CROP[artName(src)] && o.army) src = unitArt({ type: 'general', army: o.army, slot: 'K' });
    var c = CROP[artName(src)] || DEF_CROP;
    var hh = s * 0.74, H = hh / c[4], W = H * c[0] / c[1], cx = s / 2, cy = s * 0.5, flip = side === 'p2';
    var x = cx - c[2] * W, y = cy - c[3] * H;
    var t = flip ? ' transform="translate(' + f(2 * cx) + ' 0) scale(-1 1)"' : '';
    var inner = '<image href="' + esc(src) + '" x="' + f(x) + '" y="' + f(y) + '" width="' + f(W) + '" height="' + f(H) + '" preserveAspectRatio="none"' + t + '/>';
    return svg(s, s, '0 0 ' + f(s) + ' ' + f(s), 'tr8-svg tr8-peek tr8-' + side, inner, ' aria-hidden="true" data-art="' + esc(artName(src)) + '"');
  }

  /* ================================================================== V9 «Экономика и командование» (ADDENDUM 29 §2–3, 6–7)
     The map areas (forest / village / rice field: FIELD '<g>'), the resource icons, the General's star, the lane lines and the
     group-drop puff. Same look as the rest: flat fills, soft pre-blurred radial shadows, no outlines, no filters. The areas are
     sized by engine units (o.r, or o.w × o.h) around (o.x, o.y), so they line up with the engine's own zones; the x extent
     follows the field's horizontal stretch (AX), the drawings inside keep their proportions. */
  /* a small seeded RNG (LCG) — the same id always draws the same clump */
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  /* an area's footprint in svg units: centre + half extents (o.w/o.h win over o.r) */
  function areaBox(o, defR) {
    var r = num(o.r, defR), hw = o.w != null ? num(o.w, 2 * r) / 2 : r, hh = o.h != null ? num(o.h, 2 * r) / 2 : r;
    return { cx: XS(num(o.x, 300)), cy: Y(num(o.y, 500)), rx: Math.max(8, hw) * AX, ry: Math.max(8, hh) };
  }
  function ownerOf(o) { return o.owner === 'p1' || o.owner === 'p2' ? o.owner : null; }
  /* the capture progress ring (V9 village / rice field; same timer as the forts): a faint track on the ground round the area and
     an arc filling in the captor's colour from the top, clockwise. pathLength=100 keeps the dash exact on an ellipse. Drawn only
     while 0 < o.capture ≤ 1. */
  function capRing(cx, cy, rx, ry, cap, capSide) {
    cap = clamp(num(cap, 0), 0, 1);
    if (!(cap > 0)) return '';
    var sd = capSide === 'p2' ? 'p2' : 'p1', d = 'M' + f(cx) + ' ' + f(cy - ry) + 'A' + f(rx) + ' ' + f(ry) + ' 0 1 1 ' + f(cx) + ' ' + f(cy + ry) + 'A' + f(rx) + ' ' + f(ry) + ' 0 1 1 ' + f(cx) + ' ' + f(cy - ry);
    return '<g class="tr8-cap tr8-' + sd + '" data-cap="' + Math.round(cap * 100) + '" data-cap-side="' + sd + '" pointer-events="none">' +
      '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-opacity=".22" stroke-width="7"/>' +
      '<path d="' + d + '" fill="none" stroke="#FFFFFF" stroke-opacity=".38" stroke-width="3.4"/>' +
      '<path d="' + d + '" pathLength="100" fill="none" stroke="' + pal(sd).c + '" stroke-width="4.4" stroke-linecap="round" stroke-dasharray="' + f(cap * 100) + ' 100" class="tr8-team-stroke tr8-cap-arc"/></g>';
  }
  /* the holder's pennant on a short pole (null = a bare pole with its gold knob: nobody holds it) */
  function ownerFlag(x, y, owner, k) {
    if (owner) return flagShape(x, y, owner, k, 'tr8-area-flag');
    return '<g class="tr8-flag tr8-flag-none" transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + k + ')"><path d="M0 0 V-30" stroke="' + T.pole + '" stroke-width="2.2" stroke-linecap="round"/>' +
      '<circle cx="0" cy="-31" r="2.3" fill="' + GOLD.c + '"/></g>';
  }

  /* ------------------------------------------------------------------ FIELD: forest (fog of war, ADDENDUM 29 §2) */
  var TREE = [['#4E8F3A', '#3B7330'], ['#5FA044', '#487F35'], ['#6FAE4E', '#558C3C']];
  function forestCrowns(o, b) {
    var h = hash(o.id == null ? (Math.round(num(o.x, 0)) + ':' + Math.round(num(o.y, 0))) : o.id), R = rng(h), n = 8 + h % 7, L = [];
    var base = Math.sqrt(b.rx * b.ry / n) * 1.05;
    for (var i = 0; i < n; i++) {
      var rr = Math.sqrt((i + 0.5) / n) * 0.8, a = i * 2.39996 + (h % 628) / 100;
      L.push({ x: b.cx + Math.cos(a) * rr * b.rx + (R() - 0.5) * base * 0.35, y: b.cy + base * 0.3 + Math.sin(a) * rr * b.ry + (R() - 0.5) * base * 0.25,
        r: base * (0.82 + R() * 0.34), c: (h + i * 7 + Math.floor(R() * 3)) % 3 });
    }
    L.sort(function (p, q) { return p.y - q.y; });   // the far crowns first
    return L;
  }
  function crown(c, trunk) {
    var r = c.r, cy = c.y - r * 0.75, col = TREE[c.c];
    return (trunk ? '<rect x="' + f(c.x - r * 0.13) + '" y="' + f(c.y) + '" width="' + f(r * 0.26) + '" height="' + f(r * 0.55) + '" rx="' + f(r * 0.1) + '" fill="' + T.woodSh + '" class="tr8-wood-sh"/>' : '') +
      '<circle cx="' + f(c.x) + '" cy="' + f(cy + r * 0.1) + '" r="' + f(r) + '" fill="' + col[1] + '" class="tr8-tree' + c.c + '-sh"/>' +
      '<circle cx="' + f(c.x - r * 0.06) + '" cy="' + f(cy - r * 0.04) + '" r="' + f(r * 0.9) + '" fill="' + col[0] + '" class="tr8-tree' + c.c + '"/>' +
      '<circle cx="' + f(c.x - r * 0.32) + '" cy="' + f(cy - r * 0.34) + '" r="' + f(r * 0.4) + '" fill="#FFFFFF" opacity=".13"/>';
  }
  /** forestParts(o) → { ground, canopy }: the two layers of one forest (see forest()) */
  function forestParts(o) {
    o = o || {};
    var b = areaBox(o, 70), L = forestCrowns(o, b), sh = uid('s'), id = esc(o.id == null ? '' : o.id), i;
    var g = '<g class="tr8-forest" data-id="' + id + '"><defs>' + shadowDef(sh, INK, 0.3) + '</defs>' +
      '<ellipse cx="' + f(b.cx) + '" cy="' + f(b.cy + b.ry * 0.12) + '" rx="' + f(b.rx * 1.12) + '" ry="' + f(b.ry * 0.98) + '" fill="url(#' + sh + ')"/>' +
      '<path d="' + blob(b.cx, b.cy, b.rx * 0.98, b.ry * 0.92, hash(o.id) % 7) + '" fill="#5E9A45" opacity=".38" class="tr8-forest-floor"/>';
    for (i = 0; i < L.length; i++) g += crown(L[i], true);
    g += '</g>';
    var a = clamp(num(o.canopy, 0.5), 0, 1), c = '<g class="tr8-forest-canopy" data-id="' + id + '" opacity="' + Math.round(a * 100) / 100 + '" pointer-events="none">';
    for (i = 0; i < L.length; i++) c += crown(L[i], false);
    return { ground: g, canopy: c + '</g>', crowns: L.length };
  }
  /** forest(o) → FIELD '<g>': a clump of 8–14 rounded tree crowns (three greens, laid out by a seed of o.id — the same forest
   *  every match), on a soft shadow and a darker forest floor that marks the fog area. Sized by o.r (engine units, default 70)
   *  or o.w × o.h, centred on (o.x, o.y). With o.canopy (0..1) it returns ONLY the translucent top layer (the same crowns, no
   *  trunks / floor / shadow, opacity = o.canopy, pointer-events none) for the UI to lay OVER its own units inside the forest;
   *  forestParts(o) gives both layers at once. */
  function forest(o) {
    o = o || {};
    var P = forestParts(o);
    return o.canopy != null && o.canopy !== false ? P.canopy : P.ground;
  }

  /* ------------------------------------------------------------------ FIELD: village (bread, ADDENDUM 29 §1–2) */
  /* one hut, foot centre (x, y), scale k, per culture: jp = plaster + timber walls under a steep straw thatch; in = a round mud
     hut under a conical thatch; cn = white walls, red posts, a grey-blue tiled roof with upturned eaves */
  function hut(x, y, k, cu, flipped) {
    var w = 30 * k, hw = w / 2, wh = 13 * k, top = y - wh, s = '<g class="tr8-hut tr8-hut-' + cu + '">';
    s += '<ellipse cx="' + f(x + 2 * k) + '" cy="' + f(y + 1.2 * k) + '" rx="' + f(hw + 4 * k) + '" ry="' + f(4 * k) + '" fill="' + INK + '" opacity=".2"/>';
    if (cu === 'in') {
      s += '<path d="M' + f(x - hw) + ' ' + f(y) + 'V' + f(top + 3 * k) + 'Q' + f(x) + ' ' + f(top - 1 * k) + ' ' + f(x + hw) + ' ' + f(top + 3 * k) + 'V' + f(y) + 'Q' + f(x) + ' ' + f(y + 3 * k) + ' ' + f(x - hw) + ' ' + f(y) + 'Z" fill="#D9A86A" class="tr8-hut-wall"/>' +
        '<path d="M' + f(x + hw * 0.3) + ' ' + f(top + 1 * k) + 'Q' + f(x + hw * 0.8) + ' ' + f(top + 1.5 * k) + ' ' + f(x + hw) + ' ' + f(top + 3 * k) + 'V' + f(y) + 'Q' + f(x + hw * 0.7) + ' ' + f(y + 1.8 * k) + ' ' + f(x + hw * 0.3) + ' ' + f(y + 2.4 * k) + 'Z" fill="#B9874E" class="tr8-hut-wall-sh"/>' +
        '<path d="M' + f(x - 3.4 * k) + ' ' + f(y + 2 * k) + 'V' + f(y - 6 * k) + 'Q' + f(x) + ' ' + f(y - 9.5 * k) + ' ' + f(x + 3.4 * k) + ' ' + f(y - 6 * k) + 'V' + f(y + 2 * k) + 'Z" fill="' + T.open + '" class="tr8-open"/>' +
        '<path d="M' + f(x - hw - 4 * k) + ' ' + f(top + 4 * k) + 'Q' + f(x) + ' ' + f(top + 8 * k) + ' ' + f(x + hw + 4 * k) + ' ' + f(top + 4 * k) + 'L' + f(x) + ' ' + f(top - 17 * k) + 'Z" fill="#C79A55" class="tr8-thatch"/>' +
        '<path d="M' + f(x) + ' ' + f(top + 6 * k) + 'Q' + f(x + hw * 0.6) + ' ' + f(top + 5.6 * k) + ' ' + f(x + hw + 4 * k) + ' ' + f(top + 4 * k) + 'L' + f(x) + ' ' + f(top - 17 * k) + 'Z" fill="#A27B3F" class="tr8-thatch-sh"/>' +
        '<path d="M' + f(x - 1.5 * k) + ' ' + f(top - 15 * k) + 'l1.5 -3l1.5 3" fill="#7E5E2E"/>';
      return s + '</g>';
    }
    var wall = cu === 'cn' ? '#F1EADB' : '#EFE3C8', wallSh = cu === 'cn' ? '#D3C9B4' : '#D6C6A2';
    s += '<rect x="' + f(x - hw) + '" y="' + f(top) + '" width="' + f(w) + '" height="' + f(wh) + '" fill="' + wall + '" class="tr8-hut-wall"/>' +
      '<rect x="' + f(x + hw * 0.35) + '" y="' + f(top) + '" width="' + f(hw * 0.65) + '" height="' + f(wh) + '" fill="' + wallSh + '" class="tr8-hut-wall-sh"/>';
    var door = flipped ? x + hw * 0.45 : x - hw * 0.45;
    if (cu === 'cn') {
      s += '<rect x="' + f(x - hw) + '" y="' + f(top) + '" width="' + f(2.4 * k) + '" height="' + f(wh) + '" fill="#B5452F"/><rect x="' + f(x + hw - 2.4 * k) + '" y="' + f(top) + '" width="' + f(2.4 * k) + '" height="' + f(wh) + '" fill="#8E3424"/>' +
        '<rect x="' + f(door - 3.2 * k) + '" y="' + f(y - 9 * k) + '" width="' + f(6.4 * k) + '" height="' + f(9 * k) + '" fill="' + T.open + '" class="tr8-open"/>' +
        // the tiled roof: a low hip with upturned eave tips, a dark ridge
        '<path d="M' + f(x - hw - 6 * k) + ' ' + f(top - 3 * k) + 'Q' + f(x - hw - 1 * k) + ' ' + f(top + 1.5 * k) + ' ' + f(x - hw + 3 * k) + ' ' + f(top + 1 * k) + 'H' + f(x + hw - 3 * k) +
          'Q' + f(x + hw + 1 * k) + ' ' + f(top + 1.5 * k) + ' ' + f(x + hw + 6 * k) + ' ' + f(top - 3 * k) + 'L' + f(x + hw - 4 * k) + ' ' + f(top - 11 * k) + 'H' + f(x - hw + 4 * k) + 'Z" fill="#5E6E82" class="tr8-tile"/>' +
        '<path d="M' + f(x + 2 * k) + ' ' + f(top + 1 * k) + 'H' + f(x + hw - 3 * k) + 'Q' + f(x + hw + 1 * k) + ' ' + f(top + 1.5 * k) + ' ' + f(x + hw + 6 * k) + ' ' + f(top - 3 * k) + 'L' + f(x + hw - 4 * k) + ' ' + f(top - 11 * k) + 'H' + f(x + 2 * k) + 'Z" fill="#47546A" class="tr8-tile-sh"/>' +
        '<path d="M' + f(x - hw + 3 * k) + ' ' + f(top - 11.5 * k) + 'H' + f(x + hw - 3 * k) + '" stroke="#36404F" stroke-width="' + f(2.4 * k) + '" stroke-linecap="round"/>';
      return s + '</g>';
    }
    // jp: dark timber posts + a band, a steep thatched gable, a dark ridge cap
    s += '<path d="M' + f(x - hw + 1) + ' ' + f(top) + 'V' + f(y) + 'M' + f(x + hw - 1) + ' ' + f(top) + 'V' + f(y) + 'M' + f(x - hw) + ' ' + f(top + wh * 0.42) + 'H' + f(x + hw) + '" stroke="#6B4A2E" stroke-width="' + f(1.8 * k) + '"/>' +
      '<rect x="' + f(door - 3.4 * k) + '" y="' + f(y - 8.5 * k) + '" width="' + f(6.8 * k) + '" height="' + f(8.5 * k) + '" fill="' + T.open + '" class="tr8-open"/>' +
      '<path d="M' + f(x - hw - 5 * k) + ' ' + f(top + 2 * k) + 'L' + f(x - hw * 0.45) + ' ' + f(top - 15 * k) + 'H' + f(x + hw * 0.45) + 'L' + f(x + hw + 5 * k) + ' ' + f(top + 2 * k) + 'Z" fill="#C9A35A" class="tr8-thatch"/>' +
      '<path d="M' + f(x + 1 * k) + ' ' + f(top + 2 * k) + 'V' + f(top - 15 * k) + 'H' + f(x + hw * 0.45) + 'L' + f(x + hw + 5 * k) + ' ' + f(top + 2 * k) + 'Z" fill="#A88443" class="tr8-thatch-sh"/>' +
      '<path d="M' + f(x - hw * 0.45 - 1 * k) + ' ' + f(top - 15.5 * k) + 'H' + f(x + hw * 0.45 + 1 * k) + '" stroke="#5E4628" stroke-width="' + f(3 * k) + '" stroke-linecap="round"/>' +
      '<path d="M' + f(x - hw - 3 * k) + ' ' + f(top + 0.4 * k) + 'H' + f(x + hw + 3 * k) + '" stroke="#FFFFFF" stroke-opacity=".2" stroke-width="' + f(1.2 * k) + '"/>';
    return s + '</g>';
  }
  /* the village well: a stone ring, dark water, a little roofed frame with a bucket */
  function well(x, y, k) {
    return '<g class="tr8-well"><ellipse cx="' + f(x + 1 * k) + '" cy="' + f(y + 1.5 * k) + '" rx="' + f(11 * k) + '" ry="' + f(3.6 * k) + '" fill="' + INK + '" opacity=".2"/>' +
      '<path d="M' + f(x - 8 * k) + ' ' + f(y - 6 * k) + 'V' + f(y) + 'A' + f(8 * k) + ' ' + f(3 * k) + ' 0 0 0 ' + f(x + 8 * k) + ' ' + f(y) + 'V' + f(y - 6 * k) + 'Z" fill="' + T.stone + '" class="tr8-stone"/>' +
      '<path d="M' + f(x + 2 * k) + ' ' + f(y - 6 * k) + 'V' + f(y + 2.9 * k) + 'A' + f(8 * k) + ' ' + f(3 * k) + ' 0 0 0 ' + f(x + 8 * k) + ' ' + f(y) + 'V' + f(y - 6 * k) + 'Z" fill="' + T.stoneSh + '" class="tr8-stone-sh"/>' +
      '<ellipse cx="' + f(x) + '" cy="' + f(y - 6 * k) + '" rx="' + f(8 * k) + '" ry="' + f(3 * k) + '" fill="' + T.stoneTop + '" class="tr8-stone-top"/>' +
      '<ellipse cx="' + f(x) + '" cy="' + f(y - 6 * k) + '" rx="' + f(5.6 * k) + '" ry="' + f(1.9 * k) + '" fill="#2E4A5C" class="tr8-water-dk"/>' +
      '<path d="M' + f(x - 7 * k) + ' ' + f(y - 6 * k) + 'V' + f(y - 19 * k) + 'M' + f(x + 7 * k) + ' ' + f(y - 6 * k) + 'V' + f(y - 19 * k) + '" stroke="' + T.woodDk + '" stroke-width="' + f(1.8 * k) + '" stroke-linecap="round"/>' +
      '<path d="M' + f(x - 10 * k) + ' ' + f(y - 17 * k) + 'L' + f(x) + ' ' + f(y - 24 * k) + 'L' + f(x + 10 * k) + ' ' + f(y - 17 * k) + 'Z" fill="' + T.roof + '" class="tr8-roof"/>' +
      '<path d="M' + f(x) + ' ' + f(y - 17 * k) + 'V' + f(y - 24 * k) + 'L' + f(x + 10 * k) + ' ' + f(y - 17 * k) + 'Z" fill="' + T.roofSh + '" class="tr8-roof-sh"/>' +
      '<path d="M' + f(x) + ' ' + f(y - 17 * k) + 'V' + f(y - 11 * k) + '" stroke="' + T.pole + '" stroke-width="' + f(0.8 * k) + '"/>' +
      '<path d="M' + f(x - 2.4 * k) + ' ' + f(y - 11 * k) + 'h' + f(4.8 * k) + 'l' + f(-0.6 * k) + ' ' + f(3.6 * k) + 'h' + f(-3.6 * k) + 'Z" fill="' + T.wood + '" class="tr8-wood"/></g>';
  }
  /** village(o) → FIELD '<g>': 3–4 small huts round a well on a trodden patch, drawn in the army's flavour (o.army 'jp' | 'in' |
   *  'cn', or a roster army id; default jp), the holder's pennant by the well (o.owner 'p1' | 'p2' | null = a bare pole) and the
   *  capture ring while o.capture (0..1) runs in o.capSide's colour. Sized by o.r (engine units, default 55) at (o.x, o.y);
   *  o.huts = 3 | 4 forces the count (else seeded by o.id). */
  function village(o) {
    o = o || {};
    var b = areaBox(o, 55), cu = cultureOf(o.army), own = ownerOf(o), k = clamp(Math.min(b.rx / AX, b.ry) / 55, 0.5, 2.2);
    var kx = clamp(b.rx / 55, 0.5, 3), ky = clamp(b.ry / 55, 0.5, 3);
    var nH = o.huts === 3 || o.huts === 4 ? o.huts : 3 + hash(o.id || 'village') % 2, sh = uid('s');
    var spots = [[-27, -16], [25, -19], [-31, 17], [29, 15]], L = [];
    for (var i = 0; i < nH; i++) L.push({ x: b.cx + spots[i][0] * kx, y: b.cy + spots[i][1] * ky, i: i });
    L.push({ x: b.cx + 2 * k, y: b.cy + 4 * k, well: true });
    L.sort(function (p, q) { return p.y - q.y; });
    var s = '<g class="tr8-village tr8-village-' + cu + ' tr8-own-' + (own || 'none') + '" data-id="' + esc(o.id == null ? '' : o.id) + '" data-owner="' + (own || '') + '" data-huts="' + nH + '">' +
      '<defs>' + shadowDef(sh, own ? pal(own).sh : INK, 0.2) + '</defs>' +
      '<ellipse cx="' + f(b.cx) + '" cy="' + f(b.cy + 4 * k) + '" rx="' + f(b.rx * 1.05) + '" ry="' + f(b.ry * 0.78) + '" fill="url(#' + sh + ')"/>' +
      '<path d="' + blob(b.cx, b.cy + 2 * k, b.rx * 0.82, b.ry * 0.6, hash(o.id) % 5 + 1) + '" fill="' + T.sand + '" opacity=".55" class="tr8-sand"/>';
    L.forEach(function (q) { s += q.well ? well(q.x, q.y, k * 0.95) : hut(q.x, q.y, k, cu, q.x > b.cx); });
    s += ownerFlag(b.cx + 14 * k, b.cy + 6 * k, own, 0.62 * k);
    return s + capRing(b.cx, b.cy + 4 * k, b.rx * 1.1, b.ry * 0.82, o.capture, o.capSide) + '</g>';
  }

  /* ------------------------------------------------------------------ FIELD: rice field (rice, ADDENDUM 29 §1–2) */
  function scarecrow(x, y, k) {
    return '<g class="tr8-scarecrow"><ellipse cx="' + f(x + 1 * k) + '" cy="' + f(y + 0.8 * k) + '" rx="' + f(5 * k) + '" ry="' + f(1.6 * k) + '" fill="' + INK + '" opacity=".22"/>' +
      '<path d="M' + f(x) + ' ' + f(y) + 'V' + f(y - 21 * k) + 'M' + f(x - 8 * k) + ' ' + f(y - 15 * k) + 'H' + f(x + 8 * k) + '" stroke="' + T.woodDk + '" stroke-width="' + f(1.6 * k) + '" stroke-linecap="round"/>' +
      '<path d="M' + f(x - 5 * k) + ' ' + f(y - 16.5 * k) + 'H' + f(x + 5 * k) + 'L' + f(x + 4 * k) + ' ' + f(y - 8 * k) + 'H' + f(x - 4 * k) + 'Z" fill="#B5683A"/>' +
      '<path d="M' + f(x + 0.5 * k) + ' ' + f(y - 16.5 * k) + 'H' + f(x + 5 * k) + 'L' + f(x + 4 * k) + ' ' + f(y - 8 * k) + 'H' + f(x + 0.5 * k) + 'Z" fill="#8E4F2A"/>' +
      '<path d="M' + f(x - 8.5 * k) + ' ' + f(y - 15 * k) + 'l' + f(-1.6 * k) + ' ' + f(2 * k) + 'M' + f(x + 8.5 * k) + ' ' + f(y - 15 * k) + 'l' + f(1.6 * k) + ' ' + f(2 * k) + '" stroke="#D9B860" stroke-width="' + f(1.2 * k) + '" stroke-linecap="round"/>' +
      '<circle cx="' + f(x) + '" cy="' + f(y - 19.5 * k) + '" r="' + f(2.6 * k) + '" fill="#E9D7A8"/>' +
      '<ellipse cx="' + f(x) + '" cy="' + f(y - 20.6 * k) + '" rx="' + f(6 * k) + '" ry="' + f(1.6 * k) + '" fill="#D9B860" class="tr8-straw"/>' +
      '<path d="M' + f(x - 3.4 * k) + ' ' + f(y - 20.8 * k) + 'L' + f(x) + ' ' + f(y - 25 * k) + 'L' + f(x + 3.4 * k) + ' ' + f(y - 20.8 * k) + 'Z" fill="#C9A44E" class="tr8-straw-sh"/></g>';
  }
  /** rice(o) → FIELD '<g>': a rice paddy — 3–4 terraced water-green beds stepping down the slope, each with an earth bank and
   *  rows of sprouts, a tiny scarecrow; the holder's pennant (o.owner) and the capture ring (o.capture 0..1, o.capSide) as
   *  village(). Sized by o.w × o.h (engine units, default 120 × 90) or o.r, at (o.x, o.y); o.beds = 3 | 4 forces the count. */
  function rice(o) {
    o = o || {};
    var b = areaBox(o.w == null && o.h == null && o.r == null ? Object.assign({}, o, { w: 120, h: 90 }) : o, 50), own = ownerOf(o);
    var n = o.beds === 3 || o.beds === 4 ? o.beds : 3 + hash(o.id || 'rice') % 2, R = rng(hash(o.id || 'rice') + 3), sh = uid('s');
    var k = clamp(b.ry / 45, 0.5, 2.2), x0 = b.cx - b.rx, W = b.rx * 2, y0 = b.cy - b.ry, H = b.ry * 2, bh = H / n;
    var s = '<g class="tr8-rice tr8-own-' + (own || 'none') + '" data-id="' + esc(o.id == null ? '' : o.id) + '" data-owner="' + (own || '') + '" data-beds="' + n + '">' +
      '<defs>' + shadowDef(sh, own ? pal(own).sh : INK, 0.2) + '</defs>' +
      '<ellipse cx="' + f(b.cx) + '" cy="' + f(b.cy + bh * 0.2) + '" rx="' + f(b.rx * 1.18) + '" ry="' + f(b.ry * 1.05) + '" fill="url(#' + sh + ')"/>';
    for (var i = 0; i < n; i++) {
      var ins = (R() - 0.5) * W * 0.08, bx = x0 + W * 0.03 * (i % 2 ? 1 : -1) + ins * 0.5, bw = W * (0.94 + R() * 0.06), by = y0 + i * bh, bank = Math.max(3, 3.4 * k), wh = bh - bank;
      s += '<g class="tr8-paddy">' +
        '<rect x="' + f(bx) + '" y="' + f(by) + '" width="' + f(bw) + '" height="' + f(bh) + '" rx="' + f(Math.min(6 * k, bh / 3)) + '" fill="#9C7A4C" class="tr8-bank"/>' +
        '<rect x="' + f(bx + 1.6 * k) + '" y="' + f(by + 1.2 * k) + '" width="' + f(bw - 3.2 * k) + '" height="' + f(wh - 1.2 * k) + '" rx="' + f(Math.min(5 * k, wh / 3)) + '" fill="#86C29A" class="tr8-paddy-water"/>' +
        '<rect x="' + f(bx + 1.6 * k) + '" y="' + f(by + 1.2 * k) + '" width="' + f(bw - 3.2 * k) + '" height="' + f(Math.max(1.5, wh * 0.28)) + '" rx="' + f(Math.min(4 * k, wh / 4)) + '" fill="#6FAE86" opacity=".6" class="tr8-paddy-deep"/>' +
        '<path d="M' + f(bx + bw * 0.12) + ' ' + f(by + wh * 0.62) + 'h' + f(bw * 0.22) + 'M' + f(bx + bw * 0.58) + ' ' + f(by + wh * 0.5) + 'h' + f(bw * 0.16) + '" stroke="#FFFFFF" stroke-opacity=".32" stroke-width="' + f(1.3 * k) + '" stroke-linecap="round"/>';
      // the sprouts: two rows of small tufts across the bed (one path per bed: cheap)
      var d = '', step = Math.max(6, 8.5 * k), rows = wh > 14 * k ? 2 : 1;
      for (var r = 0; r < rows; r++) {
        var ry = by + 1.2 * k + (wh - 1.2 * k) * (rows === 2 ? (r ? 0.82 : 0.46) : 0.7), off = r ? step / 2 : 0;
        for (var x = bx + 5 * k + off; x < bx + bw - 4 * k; x += step) d += 'M' + f(x) + ' ' + f(ry) + 'l' + f(-1.5 * k) + ' ' + f(-3.6 * k) + 'M' + f(x) + ' ' + f(ry) + 'v' + f(-4.6 * k) + 'M' + f(x) + ' ' + f(ry) + 'l' + f(1.5 * k) + ' ' + f(-3.6 * k);
      }
      s += '<path d="' + d + '" stroke="#3E8E3A" stroke-width="' + f(1.3 * k) + '" stroke-linecap="round" fill="none" class="tr8-sprout"/></g>';
    }
    s += scarecrow(x0 + W * 0.86, y0 + bh * 0.72, k) + ownerFlag(x0 + W * 0.06, y0 + bh * 0.62, own, 0.62 * k);
    return s + capRing(b.cx, b.cy, b.rx * 1.14, b.ry * 1.1, o.capture, o.capSide) + '</g>';
  }

  /** laneLines(o) → FIELD '<g>': two faint dashed vertical lines splitting the field into thirds (x = 200 and 400). o = { y0, y1
   *  (engine, default 0..1000), opacity (default .26) } */
  function laneLines(o) {
    o = o || {};
    var a = Y(num(o.y0, 0)), b = Y(num(o.y1, 1000)), op = clamp(num(o.opacity, 0.26), 0, 1), s = '<g class="tr8-lanes" pointer-events="none">';
    [200, 400].forEach(function (x) {
      s += '<path d="M' + f(XS(x)) + ' ' + f(a) + 'V' + f(b) + '" stroke="#FFFFFF" stroke-opacity="' + op + '" stroke-width="2.2" stroke-dasharray="16 14" stroke-linecap="round" class="tr8-lane-line" data-x="' + x + '"/>';
    });
    return s + '</g>';
  }

  /* ------------------------------------------------------------------ PIXEL: resources, the General's star, the drop puff */
  var RES_ICON = {
    gold: function () {
      var d = function (y, face) { return '<ellipse cx="12" cy="' + (y + 1.6) + '" rx="8" ry="3" fill="' + GOLD.dk + '"/><rect x="4" y="' + y + '" width="16" height="1.6" fill="' + GOLD.dk + '"/>' +
        '<ellipse cx="12" cy="' + y + '" rx="8" ry="3" fill="' + (face ? GOLD.c : GOLD.lo) + '"/>'; };
      return '<ellipse cx="12" cy="21" rx="9" ry="2" fill="' + INK + '" opacity=".25"/>' + d(17.4, false) + d(13.6, false) + d(9.8, false) + d(6, true) +
        '<ellipse cx="12" cy="6" rx="4.6" ry="1.5" fill="' + GOLD.lo + '" opacity=".55"/><path d="M6.6 5.2 Q9 3.6 12 3.6" stroke="' + GOLD.hi + '" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
        '<path d="M4.6 12.6 V15.6 M4.6 8.8 V11.8" stroke="' + GOLD.hi + '" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/>';
    },
    bread: function () {
      return '<ellipse cx="12" cy="20.4" rx="10" ry="2" fill="' + INK + '" opacity=".25"/>' +
        '<path d="M2.4 17.6 Q2 7 12 6.2 Q22 7 21.6 17.6 Q12 20.6 2.4 17.6 Z" fill="#C9822F"/>' +
        '<path d="M2.4 17.6 Q2.2 14.6 3 13 Q12 16.4 21 13 Q21.8 14.6 21.6 17.6 Q12 20.6 2.4 17.6 Z" fill="#9E5E22"/>' +
        '<path d="M5 12 Q5.6 8.2 12 7.6 Q17.6 8 18.6 11 Q12 9.4 5 12 Z" fill="#E9B062" opacity=".9"/>' +
        '<path d="M7.6 9.6 l2 3.4 M11.4 8.8 l2 3.6 M15.2 9.4 l1.8 3.2" stroke="#F7DDB0" stroke-width="1.5" stroke-linecap="round"/>';
    },
    rice: function () {
      return '<ellipse cx="12" cy="21" rx="8.5" ry="1.8" fill="' + INK + '" opacity=".25"/>' +
        '<path d="M4 11.5 Q4.6 4.6 12 4.4 Q19.4 4.6 20 11.5 Z" fill="#FFFDF5"/>' +
        '<path d="M12 4.4 Q19.4 4.6 20 11.5 H14 Q15 7 12 4.4 Z" fill="#E6DFCB"/>' +
        '<ellipse cx="9" cy="7.6" rx="1.1" ry=".6" fill="#E3DAC2"/><ellipse cx="12.4" cy="6.4" rx="1.1" ry=".6" fill="#E3DAC2"/><ellipse cx="15" cy="8.6" rx="1.1" ry=".6" fill="#D6CDB4"/><ellipse cx="7.4" cy="10" rx="1.1" ry=".6" fill="#E3DAC2"/>' +
        '<path d="M2.6 11.2 H21.4 Q21 18.6 12 19.6 Q3 18.6 2.6 11.2 Z" fill="#3D6FB6"/>' +
        '<path d="M12 11.2 H21.4 Q21 18.6 12 19.6 Z" fill="#2C5490"/>' +
        '<path d="M3.2 13.4 H20.8" stroke="#FFFFFF" stroke-opacity=".75" stroke-width="1.4"/>' +
        '<path d="M9 19.4 H15 V20.6 H9 Z" fill="#2C5490"/>';
    }
  };
  /** resIcon(kind, size) → PIXEL '<svg>' a resource icon readable at 16–24 px: 'gold' (a coin stack), 'bread' (a round loaf),
   *  'rice' (a bowl of rice). size = px (default 20); an unknown kind draws gold. */
  function resIcon(kind, size) {
    var k = RES_ICON[kind] ? kind : 'gold', s = num(size, 20);
    return svg(s, s, '0 0 24 24', 'tr8-svg tr8-res tr8-res--' + k, RES_ICON[k](), ' data-res="' + k + '" aria-hidden="true"');
  }
  /** starBadge(size) → PIXEL '<svg>' the gold General's star that sits above a figure's head (merge: the group's General).
   *  size = px (default 18). */
  function starBadge(size) {
    var s = num(size, 18), pts = [], i, cx = 12, cy = 12.4;
    for (i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.5 : 10.4; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    var P = function (dy) { return 'M' + pts.map(function (p) { return f(p[0]) + ' ' + f(p[1] + dy); }).join('L') + 'Z'; };
    // the lower-right facets in a deeper gold (centre → points 2..6): a cut-gem read with no outline
    var facet = 'M' + f(cx) + ' ' + f(cy) + 'L' + [2, 3, 4, 5, 6].map(function (j) { return f(pts[j][0]) + ' ' + f(pts[j][1]); }).join('L') + 'Z';
    var inner = '<path d="' + P(1.6) + '" fill="' + GOLD.ink + '" opacity=".55"/>' +
      '<path d="' + P(0) + '" fill="' + GOLD.c + '"/>' +
      '<path d="' + facet + '" fill="' + GOLD.lo + '" opacity=".85"/>' +
      '<path d="M' + f(cx) + ' ' + f(cy) + 'L' + f(pts[9][0]) + ' ' + f(pts[9][1]) + 'L' + f(pts[0][0]) + ' ' + f(pts[0][1]) + 'Z" fill="' + GOLD.hi + '" opacity=".9"/>' +
      '<circle cx="' + f(cx - 1.4) + '" cy="' + f(cy - 3.4) + '" r="1.1" fill="#FFFFFF" opacity=".9"/>';
    return svg(s, s, '0 0 24 24', 'tr8-svg tr8-star', inner, ' aria-hidden="true"');
  }
  /** whoosh(size) → PIXEL '<svg>' the group-drop landing puff: a flat ring of dust puffs on the ground round the drop point (the
   *  ground point is the box centre, (32, 40) of 64), a faint dust disc and a few rising speed streaks. A static frame — the UI
   *  animates it (scale / fade; css .tr8-whoosh.is-run does one cheap pass). size = px (default 64). */
  function whoosh(size) {
    var s = num(size, 64), cx = 32, cy = 40, rx = 25, ry = 8.5, n = 12, back = '', front = '', i;
    for (i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry, near = Math.sin(a) > 0, r = (near ? 5.6 : 4.2) + (i % 3) * 0.6;
      var c = '<circle cx="' + f(x) + '" cy="' + f(y - r * 0.35) + '" r="' + f(r) + '" fill="' + (near ? '#F2EAD6' : '#E4D8BC') + '" opacity="' + (near ? '.92' : '.7') + '" class="tr8-dust' + (near ? '' : ' is-far') + '"/>';
      if (near) front += c; else back += c;
    }
    var inner = '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="#E6D8B4" opacity=".35" class="tr8-dust-disc"/>' +
      '<g class="tr8-whoosh-ring">' + back +
      '<path d="M18 30 v-9 M27 26 v-12 M37 26 v-12 M46 30 v-9" stroke="#FFFFFF" stroke-opacity=".6" stroke-width="2" stroke-linecap="round" class="tr8-streak"/>' +
      front + '</g>';
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-whoosh', inner, ' aria-hidden="true"');
  }
  /** spellIcon(id, size) → '<svg>' a flat, code-drawn glyph for a COMMANDER tray spell / special force (owner V11). One 0 0 64 64
   *  viewBox per id, strong silhouette so it reads at ~30 px. No text, no external art. Unknown id → a neutral star. */
  function spellIcon(id, size) {
    var s = num(size, 32), g;
    switch (id) {
      case 'firearrows':   // three flaming arrows raining down
        g = '<g stroke="#5A2A12" stroke-width="2.4" stroke-linecap="round">' +
            '<path d="M16 12 v30 M30 8 v34 M44 12 v30"/></g>' +
            '<g fill="#FF8A3C"><path d="M16 46 l-5 -9 h10 z"/><path d="M30 50 l-5 -9 h10 z"/><path d="M44 46 l-5 -9 h10 z"/></g>' +
            '<g fill="#FFC94D"><path d="M16 44 l-3 -5 h6 z"/><path d="M30 48 l-3 -5 h6 z"/><path d="M44 44 l-3 -5 h6 z"/></g>' +
            '<g fill="none" stroke="#C9452A" stroke-width="2" stroke-linecap="round"><path d="M13 12 l3 4 3 -4 M27 8 l3 4 3 -4 M41 12 l3 4 3 -4"/></g>';
        break;
      case 'tsunami':      // a curling wave crest
        g = '<path d="M6 44 q10 -4 16 0 q10 5 18 0 q8 -4 18 -2" fill="none" stroke="#2E7BC4" stroke-width="3" stroke-linecap="round"/>' +
            '<path d="M8 36 q6 -20 24 -22 q18 -1 24 12 q-10 -6 -18 -1 q-10 6 -6 15 q-12 4 -18 -2 q-6 -1 -6 -2 z" fill="#4AA3E6"/>' +
            '<path d="M32 16 q12 0 16 10 q-8 -4 -14 0 q-6 4 -4 10 q-8 -2 -8 -12 q0 -8 10 -8 z" fill="#BFE3FB"/>';
        break;
      case 'quake':        // a jagged fissure splitting the ground
        g = '<rect x="6" y="40" width="52" height="16" rx="3" fill="#6B4A2A"/>' +
            '<rect x="6" y="40" width="52" height="5" fill="#8A6236"/>' +
            '<path d="M30 40 l-6 8 l8 4 l-5 8 l10 -6 l-6 -6 l7 -8 z" fill="#241711"/>' +
            '<g stroke="#C9452A" stroke-width="2.6" stroke-linecap="round"><path d="M22 20 l6 10 M44 16 l-5 12 M33 12 v10"/></g>';
        break;
      case 'rain':         // a storm cloud with downpour
        g = '<path d="M18 30 a10 10 0 0 1 20 -4 a9 9 0 0 1 8 14 h-30 a8 8 0 0 1 2 -10 z" fill="#8FB3CC"/>' +
            '<path d="M18 26 a10 10 0 0 1 20 -4 a9 9 0 0 1 4 6 h-24 z" fill="#B9D2E4"/>' +
            '<g stroke="#2E7BC4" stroke-width="2.6" stroke-linecap="round"><path d="M20 44 l-3 8 M30 44 l-3 8 M40 44 l-3 8 M48 44 l-3 8"/></g>';
        break;
      case 'gradostrel':   // a tight downward barrage of bolts
        g = '<g stroke="#3A4A5A" stroke-width="2.6" stroke-linecap="round"><path d="M24 8 v26 M32 6 v30 M40 8 v26"/></g>' +
            '<g fill="#AEBECb"><path d="M24 38 l-4 -7 h8 z"/><path d="M32 42 l-4 -7 h8 z"/><path d="M40 38 l-4 -7 h8 z"/></g>' +
            '<path d="M20 50 q12 6 24 0" fill="none" stroke="#C9452A" stroke-width="2.4" stroke-linecap="round"/>';
        break;
      case 'megacannon':   // a heavy cannon firing a burst
        g = '<circle cx="20" cy="40" r="12" fill="#2C2C32"/><circle cx="20" cy="40" r="5" fill="#55555E"/>' +
            '<rect x="22" y="33" width="24" height="12" rx="3" transform="rotate(-24 22 33)" fill="#3A3A42"/>' +
            '<circle cx="50" cy="20" r="8" fill="#FFC94D"/><circle cx="50" cy="20" r="4" fill="#FFF3C4"/>' +
            '<g stroke="#FF8A3C" stroke-width="2.4" stroke-linecap="round"><path d="M50 8 v-4 M62 20 h4 M58 10 l3 -3 M58 30 l3 3"/></g>';
        break;
      case 'ninja':        // a four-point shuriken
        g = '<path d="M32 6 l6 20 20 6 -20 6 -6 20 -6 -20 -20 -6 20 -6 z" fill="#2A2E36"/>' +
            '<path d="M32 16 l4 12 12 4 -12 4 -4 12 -4 -12 -12 -4 12 -4 z" fill="#4A515C"/>' +
            '<circle cx="32" cy="32" r="4" fill="#C9452A"/>';
        break;
      case 'spy':          // an eye, revealing
        g = '<path d="M6 32 q26 -22 52 0 q-26 22 -52 0 z" fill="#EDEFF2" stroke="#3A4450" stroke-width="2.4"/>' +
            '<circle cx="32" cy="32" r="9" fill="#2E7BC4"/><circle cx="32" cy="32" r="4" fill="#161B22"/>' +
            '<circle cx="29" cy="29" r="1.8" fill="#FFFFFF"/>';
        break;
      default:
        g = '<path d="M32 8 l7 16 18 2 -13 13 3 18 -15 -8 -15 8 3 -18 -13 -13 18 -2 z" fill="#FFC94D"/>';
    }
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-spic sp-' + esc(id), g, ' aria-hidden="true"');
  }
  /** blastRing(size) → PIXEL '<svg>' the expanding shock-ring of a cannon / mortar impact (ADDENDUM 30 §1: AoE punishes blobs,
   *  so the hit shows its reach). A static frame centred on the box; the UI drops it at the impact point and adds .is-run for one
   *  cheap pass (two rings expand, a hot flash fades, dust flies). size = px (default 64). */
  function blastRing(size) {
    var s = num(size, 64), cx = 32, cy = 32, gid = uid('br');
    // owner: read as a transparent EXPLOSION, not a solid capture-ring — a hot fireball core + flung debris, with the shock-rings
    // faint and thin so they're a see-through wave, never two hard circles.
    var inner = '<defs><radialGradient id="' + gid + '"><stop offset="0" stop-color="#FFF7D6" stop-opacity=".95"/><stop offset=".32" stop-color="#FFD15A" stop-opacity=".66"/><stop offset=".66" stop-color="#FF8A3C" stop-opacity=".28"/><stop offset="1" stop-color="#FF6A2A" stop-opacity="0"/></radialGradient></defs>' +
      '<g class="tr8-blast-in">' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="26" fill="none" stroke="#FFE39A" stroke-width="1.6" opacity=".28" class="tr8-blast-ring"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="17" fill="none" stroke="#FFB24D" stroke-width="1.4" opacity=".2" class="tr8-blast-ring2"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="19" fill="url(#' + gid + ')" class="tr8-blast-flash"/>' +
      '<g fill="#8C6A46" fill-opacity=".8" class="tr8-blast-debris"><circle cx="9" cy="19" r="2.2"/><circle cx="53" cy="22" r="2"/><circle cx="30" cy="6" r="1.8"/><circle cx="47" cy="49" r="1.8"/><circle cx="15" cy="47" r="1.6"/><circle cx="38" cy="15" r="1.4"/><circle cx="22" cy="51" r="1.4"/></g>' +
      '</g>';
    return svg(s, s, '0 0 64 64', 'tr8-svg tr8-blast', inner, ' aria-hidden="true"');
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
    VERSION: 3, figSrc: figSrc, SIZE: SIZE, PAL: PAL, ISLANDS: ISLANDS, CROP: CROP, NPC_SKIN: NPC_SKIN, RIDER: RIDER, ARCHER: ARCHER, CREW: CREW,
    // field space
    field: field, island: island, bldFoot: bldFoot, camp: camp, tower: tower, hq: hq, structs: structs, structState: structState, structFoot: structFoot, hqGeneral: hqGeneral, ST_K: ST_K, path: path, rings: rings, aim: aim, reticle: reticle, impact: impact, ball: ball, mortarArc: mortarArc, mortarMuzzle: mortarMuzzle, flag: flag, overlay: overlay,
    // pixel space
    token: token, tokenParts: tokenParts, guard: guard, figure: figure, debris: debris, grenadeMark: grenadeMark, cart: cartArt, cannon: cannonArt, horse: horseArt, goldChip: goldChip, sack: sack, chest: chest, pile: pile,
    ring: ring, badge: badge, cursor: cursor, coinFly: coinFly, stamp: stamp, banner: banner, shopIcon: shopIcon, buyTile: buyTile, portrait: portrait, peek: peek, winGeom: winGeom,
    flankIcon: flankIcon, FLANK_ICON: FLANK_ICON,
    // V9 «Экономика и командование» (ADDENDUM 29): the map areas (FIELD), resource / star / drop-puff icons (PIXEL), lane lines
    forest: forest, forestParts: forestParts, village: village, rice: rice, laneLines: laneLines, resIcon: resIcon, starBadge: starBadge, whoosh: whoosh,
    hqGunAt: hqGunAt, towerGunAt: towerGunAt,
    // V10 «Антисвалка» (ADDENDUM 30 §2): the three new code-drawn troop types draw through token / figure / shopIcon / buyTile
    // by type; blastRing = the cannon / mortar AoE shock-ring; mortarArc / mortarMuzzle = the lobbed-shot helpers.
    NEW_TYPES: NEW_TYPES, spriteKey: spriteKey, blastRing: blastRing, spellIcon: spellIcon,
    // helpers
    artFor: artFor, unitArt: unitArt, setRook: setRook, setCmdArt: setCmdArt, setFortScale: setFortScale, riderArt: riderArt, footArt: footArt, campSpot: campSpot, culture: cultureOf, setBase: setBase, getBase: getBase, el: el, toPx: toPx, Y: Y, setAspect: setAspect, aspect: function () { return AX; }, accColor: accColor, goldLevel: goldLevel
  };
  return { art8: api };
});
