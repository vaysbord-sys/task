/* TIMURAJI · Battle Chess — audio.js (BC.audio)
 * GDD §6.9 / BUILD_SPEC §10.7. One AudioContext, created on the first pointerdown / keydown / touchstart. Every sound
 * is synthesised once, sample by sample in plain JS (Karplus–Strong strings, FM bells, modal metal and membranes,
 * filtered noise), into mono AudioBuffers — 19 primitives, ≤ 1.5 s each, 5.91 s in all — and cues are composed from
 * them at play time (pitch via playbackRate, layering, scheduling). No DelayNode feedback, no audio files.
 * Graph: voice → per-voice gain → SFX bus (0.8) → master (volume, default 0.6) → DynamicsCompressor (−18 dB, 3:1) → out.
 * Haptics: navigator.vibrate (feature-detected; Settings toggle) with the §6.9 patterns.
 *
 *   BC.audio.play(cue, {army?, gain?, rate?, haptic?})   cues: see CUES (camelCase aliases accepted: diceLand, checkOk …)
 *   BC.audio.setVolume(0..1) · getVolume() · mute(bool?) (no argument toggles) · isMuted()
 *   BC.audio.setHaptics(bool) · haptic(name) · setArmy('tokugawa'|'maurya') (default faction for plucks and bells)
 *   BC.audio.unlock() (also bound to the first gesture) · ready() · cues()
 * In Node (no AudioContext) everything is a silent no-op; BC.audio.synth exposes the pure renderers for tests/tools.
 */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  const G = typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : {});
  const TAU = Math.PI * 2;

  // ------------------------------------------------------------------ DSP helpers (pure)
  function rng(seed) {                       // deterministic noise (xorshift32)
    let x = (seed >>> 0) || 0x9E3779B9;
    return function () { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2147483648 - 1; };
  }
  function buf(sr, sec) { return new Float32Array(Math.max(1, Math.round(sr * sec))); }
  /** RBJ biquad, processed in place */
  function biquad(x, sr, type, f0, q, fEnd) {
    let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    function coef(f) {
      const w = TAU * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
      let n0, n1, n2;
      if (type === 'lp') { n0 = (1 - c) / 2; n1 = 1 - c; n2 = (1 - c) / 2; }
      else if (type === 'hp') { n0 = (1 + c) / 2; n1 = -(1 + c); n2 = (1 + c) / 2; }
      else { n0 = al; n1 = 0; n2 = -al; }                  // band-pass, 0 dB peak
      const d0 = 1 + al;
      b0 = n0 / d0; b1 = n1 / d0; b2 = n2 / d0; a1 = -2 * c / d0; a2 = (1 - al) / d0;
    }
    coef(f0);
    const n = x.length, sweep = fEnd && fEnd !== f0;
    for (let i = 0; i < n; i++) {
      if (sweep && (i & 31) === 0) coef(f0 * Math.pow(fEnd / f0, i / n));
      const xi = x[i], y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = xi; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
  }
  function normalize(x, peak) {
    let m = 0;
    for (let i = 0; i < x.length; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > m) m = a; }
    if (m > 0) { const g = peak / m; for (let i = 0; i < x.length; i++) x[i] *= g; }
    return x;
  }
  function fadeOut(x, sr, ms) {
    const n = Math.min(x.length, Math.round(sr * ms / 1000));
    for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n;
    return x;
  }
  function fadeIn(x, sr, ms) {
    const n = Math.min(x.length, Math.max(1, Math.round(sr * ms / 1000)));
    for (let i = 0; i < n; i++) x[i] *= i / n;
    return x;
  }
  /** add a decaying sine partial: freq (Hz, may glide to f1), amp, decay time constant (s), start (s) */
  function partial(x, sr, f, amp, tau, start, f1, phase) {
    const s0 = Math.round((start || 0) * sr);
    let ph = phase || 0;
    const n = x.length - s0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, fr = f1 ? f + (f1 - f) * (1 - Math.exp(-t / 0.06)) : f;
      ph += TAU * fr / sr;
      x[s0 + i] += amp * Math.exp(-t / tau) * Math.sin(ph);
    }
    return x;
  }
  /** a short noise burst with exponential decay, optionally filtered */
  function noiseBurst(sr, sec, tau, seed, filt) {
    const x = buf(sr, sec), r = rng(seed);
    for (let i = 0; i < x.length; i++) x[i] = r() * Math.exp(-(i / sr) / tau);
    if (filt) filt.forEach(function (f) { biquad(x, sr, f[0], f[1], f[2], f[3]); });
    return x;
  }
  function mix(dst, src, gain, offsetSec, sr) {
    const o = Math.round((offsetSec || 0) * sr);
    for (let i = 0; i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * gain;
    return dst;
  }
  /** Karplus–Strong string: f0, seconds, brightness 0..1, decay (0.990–0.999), pluck position, optional jawari buzz */
  function ks(sr, f0, sec, opts) {
    const x = buf(sr, sec), N = Math.max(2, Math.round(sr / f0)), line = new Float32Array(N), r = rng(opts.seed || 7);
    // excitation: noise shaped by pluck position (comb) and brightness (one-pole lowpass)
    let lp = 0;
    const pos = Math.max(1, Math.round(N * (opts.pos || 0.18)));
    const ex = new Float32Array(N);
    for (let i = 0; i < N; i++) { lp += (opts.bright || 0.6) * (r() - lp); ex[i] = lp; }
    for (let i = 0; i < N; i++) line[i] = ex[i] - (i >= pos ? ex[i - pos] : 0);
    const decay = opts.decay || 0.996, frac = (sr / f0) - N;      // fractional delay by a first-order allpass
    const ap = (1 - frac) / (1 + frac);
    let k = 0, prev = 0, apX = 0, apY = 0;
    for (let i = 0; i < x.length; i++) {
      const cur = line[k];
      let y = decay * 0.5 * (cur + prev);
      prev = cur;
      const z = ap * y + apX - ap * apY; apX = y; apY = z;      // tuning allpass
      y = z;
      if (opts.buzz) {                                          // sitar bridge: a soft one-sided clip on the string
        const t = opts.buzz;
        if (y > t) y = t + (y - t) * 0.25;
      }
      line[k] = y;
      x[i] = cur;
      k++; if (k >= N) k = 0;
    }
    return x;
  }

  // ------------------------------------------------------------------ the 19 primitives (seconds in the table)
  const NOTE = { D4: 293.66, C4: 261.63, Bb5: 932.33, Ab5: 830.61 };
  const PRIMS = {
    tap: [0.04, function (sr) {                                  // sine 880 Hz, 40 ms (+ a soft woody overtone)
      const x = buf(sr, 0.04);
      partial(x, sr, 880, 1, 0.012); partial(x, sr, 1760, 0.18, 0.006);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 6);
    }],
    pick: [0.04, function (sr) {                                 // bandpassed noise 1.8 kHz 25 ms + sine 520 Hz
      const x = noiseBurst(sr, 0.04, 0.008, 11, [['bp', 1800, 2.5]]);
      normalize(x, 0.7); partial(x, sr, 520, 0.6, 0.014);
      return fadeOut(fadeIn(x, sr, 0.8), sr, 5);
    }],
    place: [0.06, function (sr) {                                // noise 900 Hz 40 ms + sine 180 Hz: the wood "tock"
      const x = noiseBurst(sr, 0.06, 0.012, 12, [['bp', 900, 1.8]]);
      normalize(x, 0.6); partial(x, sr, 180, 0.9, 0.022, 0, 150); partial(x, sr, 1240, 0.12, 0.01);
      return fadeOut(fadeIn(x, sr, 0.6), sr, 8);
    }],
    click: [0.025, function (sr) {                               // one die click: highpassed tick + a hard ping
      const x = noiseBurst(sr, 0.025, 0.0025, 13, [['hp', 2500, 0.8]]);
      normalize(x, 0.8); partial(x, sr, 3150, 0.35, 0.005); partial(x, sr, 5230, 0.18, 0.003);
      return fadeOut(x, sr, 4);
    }],
    diceLand: [0.09, function (sr) {                             // sine 120 → 70 Hz 90 ms + click
      const x = buf(sr, 0.09);
      let ph = 0;
      for (let i = 0; i < x.length; i++) { const t = i / sr, f = 70 + 50 * Math.exp(-t / 0.03); ph += TAU * f / sr; x[i] = Math.sin(ph) * Math.exp(-t / 0.035); }
      mix(x, noiseBurst(sr, 0.02, 0.003, 14, [['hp', 2000, 0.7]]), 0.5, 0, sr);
      partial(x, sr, 2900, 0.12, 0.006);
      return fadeOut(fadeIn(x, sr, 0.5), sr, 10);
    }],
    taiko: [0.24, function (sr) {                                // sine 95 → 50 Hz 200 ms + lowpassed noise skin
      const x = buf(sr, 0.24);
      let ph = 0, ph2 = 0;
      for (let i = 0; i < x.length; i++) {
        const t = i / sr, f = 50 + 45 * Math.exp(-t / 0.05);
        ph += TAU * f / sr; ph2 += TAU * f * 1.59 / sr;            // membrane (0,1) and (1,1) modes
        x[i] = Math.sin(ph) * Math.exp(-t / 0.085) + 0.25 * Math.sin(ph2) * Math.exp(-t / 0.035);
      }
      mix(x, noiseBurst(sr, 0.06, 0.012, 15, [['lp', 900, 0.7], ['lp', 1400, 0.7]]), 0.9, 0, sr);
      mix(x, noiseBurst(sr, 0.01, 0.0015, 16, [['bp', 3000, 1.2]]), 0.25, 0, sr);   // stick on skin
      return fadeOut(fadeIn(x, sr, 0.4), sr, 25);
    }],
    shatter: [0.22, function (sr) {                              // highpassed shatter: noise + ~30 ceramic shard pings
      const x = noiseBurst(sr, 0.22, 0.045, 17, [['hp', 2600, 0.7], ['hp', 1800, 0.5]]);
      normalize(x, 0.55);
      const r = rng(18);
      for (let k = 0; k < 30; k++) {
        const t0 = Math.pow((r() + 1) / 2, 1.8) * 0.17, f = 2200 + (r() + 1) * 2800;
        partial(x, sr, f, 0.12 + 0.12 * (r() + 1) / 2, 0.006 + 0.01 * (r() + 1) / 2, t0);
      }
      return fadeOut(fadeIn(x, sr, 0.3), sr, 20);
    }],
    clangA: [0.28, function (sr) {                               // metallic 523 / 1307 / 2093 Hz (+ inharmonic shimmer)
      const x = buf(sr, 0.28);
      partial(x, sr, 523, 0.8, 0.12); partial(x, sr, 1307, 0.6, 0.07); partial(x, sr, 2093, 0.45, 0.045);
      partial(x, sr, 527.5, 0.3, 0.1); partial(x, sr, 3311, 0.18, 0.02); partial(x, sr, 4870, 0.1, 0.012);
      mix(x, noiseBurst(sr, 0.015, 0.002, 19, [['hp', 3000, 0.7]]), 0.5, 0, sr);
      return fadeOut(x, sr, 30);
    }],
    clangB: [0.28, function (sr) {                               // metallic 659 / 1650 / 2637 Hz
      const x = buf(sr, 0.28);
      partial(x, sr, 659, 0.8, 0.13); partial(x, sr, 1650, 0.55, 0.075); partial(x, sr, 2637, 0.4, 0.05);
      partial(x, sr, 663.8, 0.3, 0.11); partial(x, sr, 4013, 0.15, 0.02);
      mix(x, noiseBurst(sr, 0.015, 0.002, 20, [['hp', 3200, 0.7]]), 0.45, 0, sr);
      return fadeOut(x, sr, 30);
    }],
    bell: [0.5, function (sr) {                                 // Chowning FM bell at B♭5 (Tokugawa top note; A♭ by rate)
      const x = buf(sr, 0.5), fc = NOTE.Bb5, fm = fc * 1.4;
      let pc = 0, pm = 0;
      for (let i = 0; i < x.length; i++) {
        const t = i / sr, env = Math.exp(-t / 0.16), idx = 4.5 * Math.exp(-t / 0.09);
        pm += TAU * fm / sr; pc += TAU * fc / sr;
        x[i] = env * Math.sin(pc + idx * Math.sin(pm)) + 0.25 * Math.exp(-t / 0.3) * Math.sin(pc * 2.01);
      }
      return fadeOut(fadeIn(x, sr, 0.8), sr, 40);
    }],
    gong: [1.4, function (sr) {                                  // 98 + 147 + 311 Hz, 1.4 s decay, beating pairs, mallet
      const x = buf(sr, 1.4);
      partial(x, sr, 98, 0.9, 0.5); partial(x, sr, 98.6, 0.5, 0.45);
      partial(x, sr, 147, 0.7, 0.42); partial(x, sr, 146.3, 0.35, 0.4);
      partial(x, sr, 311, 0.55, 0.32, 0, 318); partial(x, sr, 312.2, 0.25, 0.3);
      partial(x, sr, 467, 0.18, 0.18); partial(x, sr, 622, 0.12, 0.12); partial(x, sr, 1051, 0.06, 0.07);
      mix(x, noiseBurst(sr, 0.08, 0.02, 21, [['lp', 700, 0.7]]), 0.8, 0, sr);   // felt mallet
      return fadeOut(fadeIn(x, sr, 2), sr, 120);
    }],
    pluckT: [0.32, function (sr) {                               // koto: bright Karplus–Strong at D4, plucked near the bridge
      const x = ks(sr, NOTE.D4, 0.32, { bright: 0.75, decay: 0.9965, pos: 0.12, seed: 31 });
      mix(x, noiseBurst(sr, 0.01, 0.0015, 32, [['hp', 2500, 0.7]]), 0.15, 0, sr);  // nail (tsume) attack
      return fadeOut(x, sr, 30);
    }],
    pluckM: [0.32, function (sr) {                               // sitar-ish: KS at C4 with a buzzing jawari bridge
      const x = ks(sr, NOTE.C4, 0.32, { bright: 0.6, decay: 0.9975, pos: 0.2, seed: 33, buzz: 0.12 });
      biquad(x, sr, 'hp', 140, 0.7);
      const sym = buf(sr, 0.32);                                  // a whisper of sympathetic strings
      partial(sym, sr, NOTE.C4 * 3, 0.05, 0.2, 0.02); partial(sym, sr, NOTE.C4 * 4.02, 0.04, 0.18, 0.03);
      mix(x, sym, 1, 0, sr);
      return fadeOut(x, sr, 30);
    }],
    bowl: [1.2, function (sr) {                                  // singing bowl 440 + 1102 Hz, 1.2 s, struck, slow beating
      const x = buf(sr, 1.2);
      partial(x, sr, 440, 0.8, 0.5); partial(x, sr, 440.9, 0.5, 0.47);
      partial(x, sr, 1102, 0.45, 0.33); partial(x, sr, 1103.6, 0.3, 0.3); partial(x, sr, 1962, 0.12, 0.14);
      mix(x, noiseBurst(sr, 0.02, 0.004, 22, [['bp', 2400, 1.0]]), 0.2, 0, sr);
      return fadeOut(fadeIn(x, sr, 3), sr, 100);
    }],
    breath: [0.45, function (sr) {                               // breathy falling tone (defeat)
      const x = noiseBurst(sr, 0.45, 10, 23, [['bp', 900, 3, 250], ['lp', 1500, 0.7]]);
      for (let i = 0; i < x.length; i++) { const t = i / 0.45 / sr; x[i] *= Math.sin(Math.PI * Math.min(1, t * 1.15)) ; }
      normalize(x, 0.6);
      let ph = 0;
      for (let i = 0; i < x.length; i++) { const t = i / sr, f = 196 + 134 * Math.exp(-t / 0.18); ph += TAU * f / sr; x[i] += 0.35 * Math.sin(ph) * Math.sin(Math.PI * Math.min(1, t / 0.45)); }
      return fadeOut(fadeIn(x, sr, 20), sr, 60);
    }],
    clapper: [0.08, function (sr) {                              // hyōshigi: two hardwood blocks
      const x = buf(sr, 0.08);
      partial(x, sr, 2380, 0.8, 0.012); partial(x, sr, 1130, 0.6, 0.016); partial(x, sr, 3910, 0.25, 0.006);
      mix(x, noiseBurst(sr, 0.01, 0.0012, 24, [['hp', 1500, 0.7]]), 0.6, 0, sr);
      return fadeOut(x, sr, 10);
    }],
    whoosh: [0.14, function (sr) {                               // the lunge: swept band-passed air
      const x = noiseBurst(sr, 0.14, 10, 25, [['bp', 380, 1.4, 2100], ['lp', 3000, 0.7]]);
      for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] *= Math.pow(Math.sin(Math.PI * t), 1.6); }
      return x;
    }],
    card: [0.11, function (sr) {                                 // card flip: paper flick + snap
      const x = noiseBurst(sr, 0.11, 0.03, 26, [['hp', 1800, 0.7], ['bp', 4200, 0.9]]);
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= (t < 0.05 ? t / 0.05 : 1); }
      mix(x, noiseBurst(sr, 0.012, 0.002, 27, [['bp', 3000, 1.5]]), 1.2, 0.055, sr);
      return fadeOut(x, sr, 15);
    }],
    stamp: [0.11, function (sr) {                                // hanko: wood on paper, low thump + crunch
      const x = buf(sr, 0.11);
      let ph = 0;
      for (let i = 0; i < x.length; i++) { const t = i / sr, f = 62 + 80 * Math.exp(-t / 0.018); ph += TAU * f / sr; x[i] = Math.sin(ph) * Math.exp(-t / 0.03); }
      mix(x, noiseBurst(sr, 0.05, 0.01, 28, [['lp', 1200, 0.8]]), 0.8, 0, sr);
      mix(x, noiseBurst(sr, 0.03, 0.006, 29, [['bp', 3500, 1.2]]), 0.25, 0.004, sr);
      return fadeOut(fadeIn(x, sr, 0.5), sr, 15);
    }]
  };
  const PRIM_LEVEL = {                    // loudness trims after peak normalisation
    tap: 0.45, pick: 0.5, place: 0.6, click: 0.45, diceLand: 0.75, taiko: 1, shatter: 0.6, clangA: 0.6, clangB: 0.6,
    bell: 0.5, gong: 0.95, pluckT: 0.7, pluckM: 0.7, bowl: 0.55, breath: 0.6, clapper: 0.7, whoosh: 0.5, card: 0.5, stamp: 0.9
  };
  function renderPrim(name, sr) {
    const p = PRIMS[name];
    return normalize(p[1](sr), 0.95 * (PRIM_LEVEL[name] || 0.7));
  }
  function totalSeconds() { return Object.keys(PRIMS).reduce(function (a, k) { return a + PRIMS[k][0]; }, 0); }

  // ------------------------------------------------------------------ cues (composition at play time)
  const SCALES = {                         // semitones above the pluck's root (Tokugawa in: D E♭ G A B♭ · Maurya C D♭ E G A♭)
    tokugawa: [0, 1, 5, 7, 8, 12, 13, 17],
    maurya: [0, 1, 4, 7, 8, 12, 13, 16]
  };
  function st(n) { return Math.pow(2, n / 12); }
  const HAPTIC = {
    select: 8, move: 12, illegal: [20, 40, 20], dieLand: 25, hit: 35, kill: [30, 30, 60], cut: [20, 20, 20, 20, 90],
    clash: [40, 30, 40], riposte: [60, 40, 60], peril: [80, 60, 80], victory: [30, 40, 30, 40, 120], heat: [25, 25, 25],
    dice: [6, 60, 6, 70, 6]
  };
  /** cue → list of voices [prim, t (s), gain, rate] (army-aware) + default haptic */
  const CUES = {
    tap: { v: function () { return [['tap', 0, 1, 1]]; } },
    pick: { v: function () { return [['pick', 0, 1, 1]]; }, h: 'select' },
    place: { v: function () { return [['place', 0, 1, 1]]; }, h: 'move' },
    dice: { v: function (o, r) {                                 // 6–9 clicks, 40–70 ms apart, settling
      const n = 6 + Math.floor(r() * 4), out = [];
      let t = 0;
      for (let k = 0; k < n; k++) { out.push(['click', t, 1 - 0.07 * k, 0.85 + 0.35 * r()]); t += 0.04 + 0.03 * r(); }
      return out;
    }, h: 'dice' },
    'dice-land': { v: function () { return [['diceLand', 0, 1, 1]]; }, h: 'dieLand' },
    hit: { v: function () { return [['taiko', 0, 1, 1]]; }, h: 'hit' },
    kill: { v: function () { return [['taiko', 0, 1, 1], ['shatter', 0.02, 0.9, 1]]; }, h: 'kill' },
    clash: { v: function () { return [['clangA', 0, 1, 1], ['clangA', 0.06, 0.85, 1.03]]; }, h: 'clash' },
    repel: { v: function () { return [['clangB', 0, 1, 1]]; } },
    riposte: { v: function () { return [['clangB', 0, 0.9, 0.78], ['taiko', 0.035, 0.55, 1.35]]; }, h: 'riposte' },
    cut: { v: function (o) { return [['taiko', 0, 1, 1], ['bell', 0.03, 1, o.army === 'maurya' ? NOTE.Ab5 / NOTE.Bb5 : 1], ['shatter', 0.05, 0.35, 1.2]]; }, h: 'cut' },
    armour: { v: function () { return [['gong', 0, 1, 1], ['shatter', 0.02, 0.3, 0.55]]; } },
    star: { v: function (o) { const p = o.army === 'maurya' ? 'pluckM' : 'pluckT'; return [[p, 0, 0.9, st(7)], [p, 0.14, 1, st(12)]]; } },
    turn: { v: function () { return [['bowl', 0, 1, 1]]; } },
    victory: { v: function (o) {                                 // taiko roll + pentatonic run
      const p = o.army === 'maurya' ? 'pluckM' : 'pluckT', sc = SCALES[o.army === 'maurya' ? 'maurya' : 'tokugawa'];
      const out = [['taiko', 0, 0.8, 1.1], ['taiko', 0.11, 0.7, 1.15], ['taiko', 0.2, 0.75, 1.1], ['taiko', 0.27, 0.8, 1.05], ['taiko', 0.33, 1, 1]];
      for (let k = 0; k < 6; k++) out.push([p, 0.4 + k * 0.085, 0.8 + 0.04 * k, st(sc[k + 2] || 12)]);
      out.push(['bell', 0.95, 0.45, o.army === 'maurya' ? NOTE.Ab5 / NOTE.Bb5 : 1]);
      return out;
    }, h: 'victory' },
    defeat: { v: function () { return [['breath', 0, 1, 1], ['taiko', 0.05, 0.45, 0.8]]; } },
    heat: { v: function () { return [['clapper', 0, 1, 1], ['clapper', 0.11, 0.9, 1.04]]; }, h: 'heat' },
    'check-ok': { v: function (o) { const p = o.army === 'maurya' ? 'pluckM' : 'pluckT'; return [[p, 0, 0.8, st(5)], [p, 0.09, 1, st(12)]]; } },
    'check-fail': { v: function (o) { const p = o.army === 'maurya' ? 'pluckM' : 'pluckT'; return [[p, 0, 0.9, st(7)], [p, 0.12, 0.85, st(1)]]; } },
    whoosh: { v: function () { return [['whoosh', 0, 1, 1]]; } },
    card: { v: function () { return [['card', 0, 1, 1]]; } },
    stamp: { v: function () { return [['stamp', 0, 1, 1]]; } },
    shards: { v: function () { return [['shatter', 0, 0.8, 1]]; } },
    promote: { v: function (o) {                                 // ascending arpeggio + a ring
      const p = o.army === 'maurya' ? 'pluckM' : 'pluckT', sc = SCALES[o.army === 'maurya' ? 'maurya' : 'tokugawa'];
      return [[p, 0, 0.8, st(sc[0])], [p, 0.07, 0.85, st(sc[3])], [p, 0.14, 0.9, st(sc[5])], [p, 0.21, 1, st(sc[7])], ['bell', 0.24, 0.35, 1]];
    } },
    undo: { v: function () { return [['card', 0, 0.9, 0.72], ['card', 0.07, 0.6, 0.8]]; } },
    illegal: { v: function () { return [['tap', 0, 0.9, 0.42], ['tap', 0.08, 0.8, 0.4]]; }, h: 'illegal' },
    peril: { v: function () { return [['taiko', 0, 0.5, 0.85], ['taiko', 0.17, 0.38, 0.85]]; }, h: 'peril' },
    heal: { v: function (o) {                                    // Rest / Rally: a soft rising pair over a faint bowl
      const p = o.army === 'maurya' ? 'pluckM' : 'pluckT', sc = SCALES[o.army === 'maurya' ? 'maurya' : 'tokugawa'];
      return [['bowl', 0, 0.28, 1.5], [p, 0.02, 0.55, st(sc[5])], [p, 0.11, 0.6, st(sc[7])]];
    } },
    coin: { v: function () { return [['clangB', 0, 0.35, 2.4], ['clangA', 0.045, 0.25, 2.8]]; } }
  };
  const ALIAS = { diceLand: 'dice-land', checkOk: 'check-ok', checkFail: 'check-fail', armourCrack: 'armour', repelled: 'repel',
    death: 'kill', select: 'pick', move: 'place', legend: 'star', levelUp: 'promote', victoryCue: 'victory' };

  // ------------------------------------------------------------------ runtime
  const S = {
    ctx: null, master: null, sfx: null, comp: null, buffers: {}, volume: 0.6, muted: false, haptics: true, army: 'tokugawa',
    voices: [], playCount: 0, bound: false, queue: null
  };
  function AC() { return G.AudioContext || G.webkitAudioContext || null; }
  function ready() { return !!(S.ctx && Object.keys(S.buffers).length === Object.keys(PRIMS).length); }
  function applyGain() {
    if (!S.master) return;
    const v = S.muted ? 0 : S.volume, t = S.ctx.currentTime;
    try { S.master.gain.cancelScheduledValues(t); S.master.gain.setTargetAtTime(v, t, 0.015); } catch (e) { S.master.gain.value = v; }
  }
  function ensureBuffer(name) {
    let b = S.buffers[name];
    if (b || !S.ctx) return b || null;
    const sr = S.ctx.sampleRate, data = renderPrim(name, sr);
    b = S.ctx.createBuffer(1, data.length, sr);
    if (b.copyToChannel) b.copyToChannel(data, 0); else b.getChannelData(0).set(data);
    S.buffers[name] = b;
    return b;
  }
  /** render the rest of the primitives a few per tick so the first gesture never janks */
  function prerender() {
    const order = ['tap', 'pick', 'place', 'click', 'diceLand', 'whoosh', 'stamp', 'taiko', 'clangA', 'clangB', 'shatter', 'card',
      'pluckT', 'pluckM', 'bell', 'clapper', 'bowl', 'breath', 'gong'];
    let k = 0;
    (function step() {
      const t0 = Date.now();
      while (k < order.length && Date.now() - t0 < 8) ensureBuffer(order[k++]);
      if (k < order.length) setTimeout(step, 0);
    })();
  }
  function unlock() {
    if (S.ctx) { if (S.ctx.state === 'suspended' && S.ctx.resume) S.ctx.resume().catch(function () {}); return true; }
    const A = AC();
    if (!A) return false;
    try { S.ctx = new A({ sampleRate: 48000, latencyHint: 'interactive' }); }
    catch (e) { try { S.ctx = new A(); } catch (e2) { S.ctx = null; return false; } }
    const c = S.ctx;
    S.comp = c.createDynamicsCompressor();
    S.comp.threshold.value = -18; S.comp.ratio.value = 3; S.comp.knee.value = 6; S.comp.attack.value = 0.004; S.comp.release.value = 0.15;
    S.master = c.createGain(); S.sfx = c.createGain();
    S.sfx.gain.value = 0.8;
    S.master.gain.value = S.muted ? 0 : S.volume;
    S.sfx.connect(S.master); S.master.connect(S.comp); S.comp.connect(c.destination);
    // iOS: start something inside the gesture
    try { const b = c.createBuffer(1, 1, c.sampleRate), src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(0); } catch (e) { /* ignore */ }
    if (c.state === 'suspended' && c.resume) c.resume().catch(function () {});
    prerender();
    return true;
  }
  function bindGesture() {
    if (S.bound || typeof G.addEventListener !== 'function') return;
    S.bound = true;
    const h = function () { unlock(); ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) { G.removeEventListener(t, h, true); }); };
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) { G.addEventListener(t, h, true); });
    if (G.document && G.document.addEventListener) G.document.addEventListener('visibilitychange', function () {
      if (!S.ctx) return;
      if (G.document.hidden) { if (S.ctx.suspend) S.ctx.suspend().catch(function () {}); }
      else if (S.ctx.resume) S.ctx.resume().catch(function () {});
    });
  }

  function haptic(name) {
    if (!S.haptics) return false;
    const nav = G.navigator;
    if (!nav || typeof nav.vibrate !== 'function') return false;
    const p = typeof name === 'string' ? HAPTIC[name] : name;
    if (p == null) return false;
    try { return nav.vibrate(p); } catch (e) { return false; }
  }

  /** play a cue. opts: {army, gain (×), rate (×), haptic:false, when (s from now)} → number of voices started */
  function play(cue, opts) {
    opts = opts || {};
    const id = CUES[cue] ? cue : ALIAS[cue];
    const def = CUES[id];
    if (!def) return 0;
    if (opts.haptic !== false && def.h) haptic(def.h);
    if (!S.ctx || S.muted) return 0;
    if (S.ctx.state === 'suspended' && S.ctx.resume) S.ctx.resume().catch(function () {});
    const o = { army: opts.army || S.army };
    const r0 = rng(0xC0DE + (S.playCount++) * 7919), r = function () { return (r0() + 1) / 2; };   // uniform [0, 1)
    const voices = def.v(o, r);
    const now = S.ctx.currentTime + 0.005 + (opts.when || 0), g0 = opts.gain == null ? 1 : opts.gain, rt = opts.rate || 1;
    // voice cap: drop the oldest when more than 24 are sounding
    const t = S.ctx.currentTime;
    S.voices = S.voices.filter(function (v) { return v.end > t; });
    let n = 0;
    voices.forEach(function (v) {
      const b = ensureBuffer(v[0]);
      if (!b) return;
      while (S.voices.length >= 24) { const old = S.voices.shift(); try { old.src.stop(); } catch (e) { /* ended */ } }
      const src = S.ctx.createBufferSource(), g = S.ctx.createGain();
      src.buffer = b;
      src.playbackRate.value = v[3] * rt;
      g.gain.value = v[2] * g0;
      src.connect(g); g.connect(S.sfx);
      const at = now + v[1];
      src.start(at);
      S.voices.push({ src, end: at + b.duration / (v[3] * rt) });
      n++;
    });
    return n;
  }

  function setVolume(v) { S.volume = Math.max(0, Math.min(1, +v || 0)); applyGain(); return S.volume; }
  function mute(on) { S.muted = on === undefined ? !S.muted : !!on; applyGain(); return S.muted; }

  bindGesture();

  return { audio: {
    play, unlock, init: unlock, haptic, setVolume, mute,
    setMuted: function (on) { return mute(!!on); },
    toggleMute: function () { return mute(); },
    getVolume: function () { return S.volume; },
    isMuted: function () { return S.muted; },
    setHaptics: function (on) { S.haptics = !!on; return S.haptics; },
    hapticsOn: function () { return S.haptics; },
    setArmy: function (army) { if (army === 'tokugawa' || army === 'maurya') S.army = army; return S.army; },
    ready, cues: function () { return Object.keys(CUES); },
    HAPTIC,
    synth: { PRIMS, render: renderPrim, totalSeconds, CUES, SCALES }   // pure renderers (Node tools / tests)
  } };
});
