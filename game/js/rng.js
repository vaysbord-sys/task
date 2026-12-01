/* TIMURAJI · Battle Chess — rng.js (BC.rng)
 * All randomness in the product goes through here (BUILD_SPEC §7).
 * Match dice: d20(cfg.seed, state.ply, state.dieK++). Campaign dice: d20(seed, state.tick, k).
 * Shuffles: mulberry32(seed ^ 0x5EED ^ sideIdx). */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* missing file */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';

  function hash32(a, b, c) {
    let h = (a ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA77)) >>> 0;
    h ^= h >>> 16; h = Math.imul(h, 0x7FEB352D) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x846CA68B) >>> 0; h ^= h >>> 16;
    return h >>> 0;
  }
  function d20(seed, ply, k) { return 1 + (hash32(seed, ply, k) % 20); }
  /** generic die with the same keys: d8/d6/d10 rolls */
  function dN(seed, ply, k, n) { return 1 + (hash32(seed, ply, k) % n); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** new shuffled copy of arr using mulberry32(seed) */
  function shuffled(arr, seed) {
    const out = arr.slice(), rnd = mulberry32(seed >>> 0);
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  return { rng: { hash32, d20, dN, mulberry32, shuffled } };
});
