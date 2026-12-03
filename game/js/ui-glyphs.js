/* ui-glyphs.js — chunky Staunton chess glyphs and emoji-style badges as inline SVG (docs/V3.md §4.4, §4.8, §9.2).
 *
 *   BC.glyphs.svg(cls, team, size?) → '<svg …>'   cls K Q R B N P, team 'tk' | 'mr' | 'cn' | any army's team id.
 *        The fill is url(#bcg-<team>): one gradient per team, generated once at boot from ARMIES[id].glyphGrad, so a new
 *        army needs no code change. Outline = ink, 5 units, paint-order stroke (matches the stroked display text).
 *   BC.glyphs.badge(kind, n?) → '<svg …>'           kind star | shield | drop | bolt | crown | plus ("+N" disc).
 *        Count digit drawn when n > 1 (plus: always). Fills are url(#bcb-<kind>), defined once at boot.
 *   BC.glyphs.el(html) → Element                    parse one of the strings above into a node.
 *   BC.glyphs.char(cls) → '♟' …                     the Unicode glyph, for plain-text places (aria, toasts).
 *   BC.glyphs.ensureDefs()                          (re)build the hidden <svg> with every gradient; idempotent.
 * Pure string builders: the file loads in Node for tests (no DOM touched unless document exists).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.BC = root.BC || {}; root.BC.glyphs = api.glyphs; }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var INK = '#150630';
  /* viewBox 0 0 100 100; base + body per piece (docs/v3-proto/glyphs.js) */
  var BASE = 'M18 93 Q18 84 27 84 H73 Q82 84 82 93 Z M28 84 Q28 77 34 77 H66 Q72 77 72 84 Z';
  var G = {
    P: BASE + ' M37 77 C37 62 44 57 45 50 H41 Q37 50 37 46 Q37 42 42 42 H58 Q63 42 63 46 Q63 50 59 50 H55 C56 57 63 62 63 77 Z M50 15 A13 13 0 1 1 49.9 15 Z',
    R: BASE + ' M33 77 L36 44 H64 L67 77 Z M29 44 Q29 39 34 39 H66 Q71 39 71 44 Z M28 39 V17 H38 V25 H45 V17 H55 V25 H62 V17 H72 V39 Z',
    N: BASE + ' M30 77 C31 66 40 60 47 53 C41 56 33 58 27 55 C21 51 22 45 28 40 L42 27 C44 21 48 16 53 14 L55 6 L60 14 C73 17 81 32 79 50 C78 63 72 70 71 77 Z',
    B: BASE + ' M36 77 C38 66 44 62 44 58 H40 Q36 58 36 54 Q36 50 40 50 H60 Q64 50 64 54 Q64 58 60 58 H56 C56 62 62 66 64 77 Z M50 16 C62 24 66 34 64 42 Q62 50 50 50 Q38 50 36 42 C34 34 38 24 50 16 Z M50 5 A6 6 0 1 1 49.9 5 Z',
    Q: BASE + ' M32 77 C34 64 40 58 40 54 H60 C60 58 66 64 68 77 Z M34 54 L24 24 L38 38 L42 16 L50 34 L58 16 L62 38 L76 24 L66 54 Z M24 13 A5 5 0 1 1 23.9 13 Z M42 7 A5 5 0 1 1 41.9 7 Z M58 7 A5 5 0 1 1 57.9 7 Z M76 13 A5 5 0 1 1 75.9 13 Z M50 18 A5 5 0 1 1 49.9 18 Z',
    K: BASE + ' M33 77 C35 64 39 58 39 54 H61 C61 58 65 64 67 77 Z M32 54 C26 46 26 34 36 30 C42 28 47 31 50 36 C53 31 58 28 64 30 C74 34 74 46 68 54 Z M46 30 V22 H40 V15 H46 V8 H54 V15 H60 V22 H54 V30 Z'
  };
  var DETAIL = {
    N: '<circle cx="54" cy="27" r="3.4" fill="' + INK + '"/><path d="M62 18 C70 28 72 40 70 52" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".55"/>',
    B: '<path d="M54 26 L46 38" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/>',
    Q: '<path d="M38 50 H62" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round" opacity=".55"/>',
    K: '<path d="M38 50 H62" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round" opacity=".55"/>',
    R: '', P: ''
  };
  var CHAR = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  /* team gradients used when an army has no glyphGrad yet (V3 §8.2 colours) */
  var TEAM_GRAD = { tk: ['#C4B5FD', '#7C3AED', '#4C1D95'], mr: ['#FFD08A', '#FF9F1C', '#C26A00'], cn: ['#6EE7B7', '#1FA463', '#0B5E3A'] };
  var BADGE = {
    star: { d: 'm12 1.8 3.1 6.3 6.9.9-5 4.8 1.3 6.9L12 17.4l-6.3 3.3L7 13.8 2 9l6.9-.9z', f: ['#FFE27A', '#FFC93C', '#E09A12'] },
    shield: { d: 'M12 1.8 20.6 5v6.4c0 5.2-3.6 9.1-8.6 10.8-5-1.7-8.6-5.6-8.6-10.8V5z', f: ['#9FE7FF', '#3FA7F5', '#1E5FD0'] },
    drop: { d: 'M12 1.6c3.4 4.6 7.4 9 7.4 13.2A7.4 7.4 0 0 1 4.6 14.8C4.6 10.6 8.6 6.2 12 1.6z', f: ['#FF9BB0', '#FF4D6D', '#C4173C'] },
    bolt: { d: 'M13.6 1.5 4.5 13.6h6.2l-1.6 8.9 9.4-12.6h-6.3z', f: ['#F6C7FF', '#D946EF', '#9D1BC2'] },
    crown: { d: 'M2.5 7.5 7.5 11.5 12 4.2l4.5 7.3 5-4-2 12.5H4.5z', f: ['#FFE27A', '#FFC93C', '#E09A12'] },
    plus: { d: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20z', f: ['#6B4BC8', '#4A28A8', '#26105C'] }
  };

  function safeTeam(team) { return String(team || 'tk').replace(/[^\w-]/g, '') || 'tk'; }
  function svg(cls, team, size) {
    var c = G[cls] ? cls : 'P', t = safeTeam(team);
    var wh = size ? ' width="' + (+size) + '" height="' + (+size) + '"' : '';
    return '<svg class="glyph g-' + c + '" viewBox="0 0 100 100"' + wh + ' aria-hidden="true" focusable="false" data-team="' + t + '">' +
      '<path d="' + G[c] + '" fill="url(#bcg-' + t + ')" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/>' +
      DETAIL[c] + '</svg>';
  }
  function badge(kind, n) {
    var k = BADGE[kind] ? kind : 'star', b = BADGE[k];
    var num = k === 'plus' ? '+' + (n || 1) : (n > 1 ? String(n) : '');
    var fs = num.length > 2 ? 9 : 10.5;
    return '<svg class="badge b-' + k + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="' + b.d + '" fill="url(#bcb-' + k + ')" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke"/>' +
      (k === 'plus' ? '' : '<ellipse cx="9.5" cy="8" rx="2.6" ry="1.6" fill="#fff" opacity=".7" transform="rotate(-30 9.5 8)"/>') +
      (num ? '<text x="12" y="' + (k === 'drop' ? 17.6 : k === 'plus' ? 15.8 : 15.8) + '" text-anchor="middle" font-family="Rubik,Arial Black,sans-serif" font-weight="900" font-size="' + fs +
        '" fill="#fff" stroke="' + INK + '" stroke-width="2.4" paint-order="stroke">' + num + '</text>' : '') +
      '</svg>';
  }
  function grad(id, f) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + f[0] + '"/><stop offset=".55" stop-color="' + f[1] +
      '"/><stop offset="1" stop-color="' + f[2] + '"/></linearGradient>';
  }
  /** every team gradient: armies' glyphGrad first, then the fallback table */
  function teamGrads() {
    var out = {};
    Object.keys(TEAM_GRAD).forEach(function (t) { out[t] = TEAM_GRAD[t]; });
    try {
      var A = root.BC && root.BC.data && root.BC.data.ARMIES;
      if (A) Object.keys(A).forEach(function (id) {
        var a = A[id] || {};
        var t = a.team || (id === 'maurya' ? 'mr' : id === 'tokugawa' ? 'tk' : null);
        if (t && Array.isArray(a.glyphGrad) && a.glyphGrad.length === 3) out[safeTeam(t)] = a.glyphGrad;
      });
    } catch (e) { /* data not loaded */ }
    return out;
  }
  function defsMarkup() {
    var T = teamGrads(), s = '';
    Object.keys(T).forEach(function (t) { s += grad('bcg-' + t, T[t]); });
    Object.keys(BADGE).forEach(function (k) { s += grad('bcb-' + k, BADGE[k].f); });
    return s;
  }
  function ensureDefs() {
    if (typeof document === 'undefined' || !document.body) return;
    var host = document.getElementById('bc-glyph-defs');
    if (!host) {
      host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      host.setAttribute('id', 'bc-glyph-defs'); host.setAttribute('class', 'sprite'); host.setAttribute('aria-hidden', 'true');
      host.setAttribute('width', '0'); host.setAttribute('height', '0'); host.setAttribute('focusable', 'false');
      document.body.insertBefore(host, document.body.firstChild);
    }
    host.innerHTML = '<defs>' + defsMarkup() + '</defs>';
  }
  /* V52:speed (round 3) — put(el, markup): the glyph / badge markup parsed ONCE into a <template> and cloned after that. The
     battle screen's build parsed ~40 SVG strings with innerHTML (plates, badges, strips: ~10 ms of its 60 ms at CPU ×4) and every
     unit / tag / badge redraw on the board did the same; a clone of a parsed fragment is several times cheaper. */
  var TPL = {}, nTpl = 0;
  function put(target, html) {
    if (!target) return target;
    var t = TPL[html];
    if (!t && typeof document !== 'undefined' && document.createElement) {
      t = document.createElement('template');
      if (!('content' in t)) t = null; else { t.innerHTML = html; if (++nTpl > 500) { TPL = {}; nTpl = 1; } TPL[html] = t; }
    }
    if (!t) { target.innerHTML = html; return target; }
    target.textContent = '';
    target.appendChild(t.content.cloneNode(true));
    return target;
  }
  function el(html) {
    var d = document.createElement('div'); d.innerHTML = html;
    return d.firstChild;
  }
  function char(cls) { return CHAR[cls] || CHAR.P; }

  if (typeof document !== 'undefined') {
    if (document.body) ensureDefs();
    document.addEventListener('DOMContentLoaded', ensureDefs);
  }
  return { glyphs: { svg: svg, badge: badge, put: put, el: el, char: char, ensureDefs: ensureDefs, defsMarkup: defsMarkup, PATHS: G, BADGE: BADGE, TEAM_GRAD: TEAM_GRAD, CHAR: CHAR } };
});
