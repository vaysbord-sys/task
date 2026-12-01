/* TIMURAJI · Battle Chess — util.js (BC.util)
 * Pure helpers shared by every module: deep clone, clamp, coordinate helpers, template fill.
 * Coordinates: "e4" ↔ index r*N + c with c = file − 'a', r = rank − 1 (BUILD_SPEC §2.1). */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace (none before util)
    return {};
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  const FILES = 'abcdefghijklmnopqrstuvwxyz';

  function clone(x) {
    if (typeof structuredClone === 'function') return structuredClone(x);
    return x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function sign(v) { return v > 0 ? 1 : (v < 0 ? -1 : 0); }

  /** "e4" → {c:4, r:3} */
  function sqToCR(sq) { return { c: sq.charCodeAt(0) - 97, r: parseInt(sq.slice(1), 10) - 1 }; }
  /** (4,3) → "e4" */
  function crToSq(c, r) { return FILES[c] + (r + 1); }
  /** "e4" → index on an N×N board; -1 if off-board or malformed */
  function sqToIdx(sq, size) {
    if (typeof sq !== 'string' || sq.length < 2) return -1;
    const c = sq.charCodeAt(0) - 97, r = parseInt(sq.slice(1), 10) - 1;
    if (!(c >= 0 && c < size && r >= 0 && r < size)) return -1;
    return r * size + c;
  }
  function idxToSq(i, size) { return FILES[i % size] + (Math.floor(i / size) + 1); }
  function onBoard(c, r, size) { return c >= 0 && r >= 0 && c < size && r < size; }
  /** Chebyshev distance between two indices on an N×N board */
  function cheb(a, b, size) {
    return Math.max(Math.abs((a % size) - (b % size)), Math.abs(Math.floor(a / size) - Math.floor(b / size)));
  }
  /** indices of the up-to-8 neighbours of i */
  function neighbours(i, size) {
    const c = i % size, r = (i - c) / size, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const cc = c + dc, rr = r + dr;
      if (cc >= 0 && rr >= 0 && cc < size && rr < size) out.push(rr * size + cc);
    }
    return out;
  }
  /** "Round {round}, {sq}" style template fill; unknown keys stay as-is */
  function fill(tpl, vars) {
    return String(tpl).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; });
  }
  /** in-place Fisher–Yates with a [0,1) generator */
  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  return { util: { FILES, clone, clamp, sign, sqToCR, crToSq, sqToIdx, idxToSq, onBoard, cheb, neighbours, fill, shuffle } };
});
