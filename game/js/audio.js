/* TIMURAJI · Battle Chess — audio.js (BC.audio)
 * REDESIGN §8. Two sound worlds, both synthesised in plain JS (no audio files):
 *   Tokugawa (samurai): hyōshigi clappers, taiko, koto (Karplus–Strong), katana swish + "shing", shakuhachi, rin bell, gong
 *     — melodies in the Japanese in scale D–E♭–G–A–B♭.
 *   Maurya (Indian): tabla (na / tin / ge / dha), sitar (Karplus–Strong with a buzzing jawari bridge and a sympathetic
 *     octave string), ghungroo bells, bansuri, shankh conch, war-elephant trumpet, manjira, temple ghanta
 *     — melodies in C–D♭–E–G–A♭.
 * Every primitive is rendered once (sample by sample) into a mono AudioBuffer on the first gesture, a few per tick so it
 * never janks; cues layer primitives at play time (pitch via playbackRate). Graph: voice → gain → SFX bus (0.8) →
 * master (volume) → DynamicsCompressor → out. In Node (no AudioContext) play() is a silent no-op.
 *
 *   BC.audio.play(cue, {army?, piece?, cls?, gain?, rate?, haptic?, when?})  → voices started
 *       cues: select move attack tick land hit clash miss crit ko armour turn victory defeat
 *             tap cardLift spirit crown star heartBreak whoosh  (+ v1 names: pick place dice kill cut repel riposte card …)
 *       army: 'tokugawa'|'maurya' — the acting troop's army (ko: the victim's). piece: derives army (armyOf) and class
 *       (a Maurya Knight attacks with the elephant trumpet).
 *   BC.audio.armyOf(piece) → 'tokugawa'|'maurya'   (piece.skin render prefix jp-/in- first, then piece.army)
 *   BC.audio.setVolume(0..1) · getVolume() · mute(bool?) · isMuted() · setHaptics(bool) · haptic(name|pattern)
 *   BC.audio.setArmy(army) (default army) · unlock() · ready() · cues()
 *   BC.audio.synth = { PRIMS, render(prim, sr), renderCue(cue, opts, sr) → Float32Array, voices(cue, opts), CUES, SCALES }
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
  function rng(seed) {                       // deterministic noise (xorshift32), values in [-1, 1)
    let x = (seed >>> 0) || 0x9E3779B9;
    return function () { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2147483648 - 1; };
  }
  function buf(sr, sec) { return new Float32Array(Math.max(1, Math.round(sr * sec))); }
  /** RBJ biquad in place: type 'lp' | 'hp' | 'bp' (0 dB peak); optional exponential sweep f0 → fEnd */
  function biquad(x, sr, type, f0, q, fEnd) {
    let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    function coef(f) {
      const w = TAU * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
      let n0, n1, n2;
      if (type === 'lp') { n0 = (1 - c) / 2; n1 = 1 - c; n2 = (1 - c) / 2; }
      else if (type === 'hp') { n0 = (1 + c) / 2; n1 = -(1 + c); n2 = (1 + c) / 2; }
      else { n0 = al; n1 = 0; n2 = -al; }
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
  function fadeOut(x, sr, ms) { const n = Math.min(x.length, Math.round(sr * ms / 1000)); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n; return x; }
  function fadeIn(x, sr, ms) { const n = Math.min(x.length, Math.max(1, Math.round(sr * ms / 1000))); for (let i = 0; i < n; i++) x[i] *= i / n; return x; }
  /** add a decaying sine: f (Hz) gliding to f1 with time constant glide (s), amp, decay tau (s), start (s) */
  function partial(x, sr, f, amp, tau, start, f1, glide) {
    const s0 = Math.round((start || 0) * sr), n = x.length - s0, gl = glide || 0.06;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, fr = f1 ? f + (f1 - f) * (1 - Math.exp(-t / gl)) : f;
      ph += TAU * fr / sr;
      x[s0 + i] += amp * Math.exp(-t / tau) * Math.sin(ph);
    }
    return x;
  }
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
  /** a sustained tone: freq(t) Hz, harmonic amplitudes, env(t) 0..1, vibrato {rate, depth (fraction)} */
  function tone(sr, sec, freq, harm, env, vib) {
    const x = buf(sr, sec);
    const ph = new Float64Array(harm.length);
    for (let i = 0; i < x.length; i++) {
      const t = i / sr, v = vib ? 1 + vib.depth * Math.sin(TAU * vib.rate * t) * Math.min(1, t / (vib.delay || 0.08)) : 1;
      const f = freq(t) * v;
      let y = 0;
      for (let k = 0; k < harm.length; k++) {
        if (!harm[k] || f * (k + 1) > sr * 0.45) continue;
        ph[k] += TAU * f * (k + 1) / sr;
        y += harm[k] * Math.sin(ph[k]);
      }
      x[i] = y * env(t);
    }
    return x;
  }
  /** breath noise that follows a pitch (band-passed around f(t)), for flutes */
  function breath(sr, sec, f0, f1, seed, q, env) {
    const x = buf(sr, sec), r = rng(seed);
    for (let i = 0; i < x.length; i++) x[i] = r();
    biquad(x, sr, 'bp', f0, q || 6, f1);
    biquad(x, sr, 'lp', 3200, 0.7);
    for (let i = 0; i < x.length; i++) x[i] *= env(i / sr);
    return x;
  }
  /** Karplus–Strong string: f0, seconds; opts {bright, decay, pos, seed, buzz} (buzz = sitar jawari soft clip) */
  function ks(sr, f0, sec, opts) {
    const x = buf(sr, sec), N = Math.max(2, Math.floor(sr / f0)), line = new Float32Array(N), r = rng(opts.seed || 7);
    let lp = 0;
    const pos = Math.max(1, Math.round(N * (opts.pos || 0.18))), ex = new Float32Array(N);
    for (let i = 0; i < N; i++) { lp += (opts.bright || 0.6) * (r() - lp); ex[i] = lp; }
    for (let i = 0; i < N; i++) line[i] = ex[i] - (i >= pos ? ex[i - pos] : 0);
    const decay = opts.decay || 0.996, frac = (sr / f0) - N, ap = (1 - frac) / (1 + frac);
    let k = 0, prev = 0, apX = 0, apY = 0;
    for (let i = 0; i < x.length; i++) {
      const cur = line[k];
      let y = decay * 0.5 * (cur + prev);
      prev = cur;
      const z = ap * y + apX - ap * apY; apX = y; apY = z;
      y = z;
      if (opts.buzz) { const th = opts.buzz; if (y > th) y = th + (y - th) * 0.22; }
      line[k] = y;
      x[i] = cur;
      k++; if (k >= N) k = 0;
    }
    return x;
  }
  /** a pitched drum stroke: sine f0 → f1 (glide tau), body decay tau, plus filtered noise skin */
  function drum(sr, sec, f0, f1, glideTau, tau, skin, seed) {
    const x = buf(sr, sec);
    let ph = 0, ph2 = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t / glideTau);
      ph += TAU * f / sr; ph2 += TAU * f * 1.59 / sr;
      x[i] = Math.sin(ph) * Math.exp(-t / tau) + 0.2 * Math.sin(ph2) * Math.exp(-t / (tau * 0.4));
    }
    if (skin) mix(x, noiseBurst(sr, Math.min(sec, 0.08), skin.tau || 0.012, seed || 15, [['lp', skin.lp || 900, 0.7], ['lp', (skin.lp || 900) * 1.5, 0.7]]), skin.g || 0.8, 0, sr);
    return x;
  }
  function bellPartials(x, sr, list, tauScale) {
    list.forEach(function (p) { partial(x, sr, p[0], p[1], p[2] * (tauScale || 1)); });
    return x;
  }

  // ------------------------------------------------------------------ primitives: [seconds, render(sr)]
  const NOTE = { D4: 293.66, C4: 261.63 };
  const PRIMS = {
    // ---------------- shared
    tap: [0.04, function (sr) { const x = buf(sr, 0.04); partial(x, sr, 880, 1, 0.012); partial(x, sr, 1760, 0.15, 0.006); return fadeOut(fadeIn(x, sr, 1.5), sr, 6); }],
    land: [0.11, function (sr) {                                   // die lands: sine 120 → 70 Hz, 90 ms + a click
      const x = drum(sr, 0.11, 120, 70, 0.03, 0.035);
      mix(x, noiseBurst(sr, 0.02, 0.003, 14, [['hp', 2000, 0.7]]), 0.45, 0, sr);
      partial(x, sr, 2900, 0.1, 0.006);
      return fadeOut(fadeIn(x, sr, 0.5), sr, 12);
    }],
    cardLift: [0.12, function (sr) {                               // paper whoosh (2 kHz) + a soft pop (660 Hz)
      const x = noiseBurst(sr, 0.12, 10, 41, [['bp', 2000, 1.6]]);
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= t < 0.08 ? Math.sin(Math.PI * t / 0.08) : 0; }
      normalize(x, 0.6);
      partial(x, sr, 660, 0.7, 0.02, 0.06, 760, 0.02);
      return fadeOut(x, sr, 12);
    }],
    spirit: [0.45, function (sr) {                                 // a glassy 1,175 Hz + a three-note sparkle
      const x = buf(sr, 0.45);
      partial(x, sr, 1175, 0.7, 0.14); partial(x, sr, 2350, 0.12, 0.08);
      partial(x, sr, 2300, 0.25, 0.06, 0.05); partial(x, sr, 3100, 0.2, 0.05, 0.1); partial(x, sr, 4200, 0.14, 0.045, 0.15);
      return fadeOut(fadeIn(x, sr, 2), sr, 40);
    }],
    crown: [0.6, function (sr) {                                   // coin ding 1,568 + 2,349 Hz
      const x = buf(sr, 0.6);
      partial(x, sr, 1568, 0.8, 0.2); partial(x, sr, 2349, 0.5, 0.14); partial(x, sr, 1572, 0.25, 0.18); partial(x, sr, 4703, 0.08, 0.03);
      mix(x, noiseBurst(sr, 0.01, 0.0015, 42, [['hp', 3000, 0.7]]), 0.3, 0, sr);
      return fadeOut(x, sr, 60);
    }],
    heartBreak: [0.12, function (sr) {                             // a glassy crack: highpassed noise 5 kHz + sine 1,900 Hz
      const x = noiseBurst(sr, 0.12, 0.015, 43, [['hp', 5000, 0.7]]);
      normalize(x, 0.5);
      partial(x, sr, 1900, 0.6, 0.025); partial(x, sr, 2870, 0.2, 0.012, 0.01);
      return fadeOut(x, sr, 20);
    }],
    whoosh: [0.24, function (sr) {                                 // air: band-passed noise at 1.2 kHz, 220 ms
      const x = noiseBurst(sr, 0.24, 10, 25, [['bp', 700, 1.2, 1600], ['lp', 3000, 0.7]]);
      for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] *= Math.pow(Math.sin(Math.PI * t), 1.5); }
      return x;
    }],
    stamp: [0.11, function (sr) {                                  // a heavy wood stamp (results)
      const x = drum(sr, 0.11, 140, 62, 0.018, 0.03, { lp: 1200, tau: 0.01, g: 0.8 }, 28);
      return fadeOut(fadeIn(x, sr, 0.5), sr, 15);
    }],
    // ---------------- Tokugawa (samurai)
    hyoshigi: [0.07, function (sr) {                               // two hardwood blocks: bandpassed click 2.2 kHz + 1,240 Hz
      const x = noiseBurst(sr, 0.07, 0.006, 51, [['bp', 2200, 6]]);
      normalize(x, 0.6);
      partial(x, sr, 1240, 0.8, 0.013); partial(x, sr, 2380, 0.3, 0.008);
      return fadeOut(x, sr, 10);
    }],
    taikoDon: [0.22, function (sr) {                               // soft taiko "don": 110 → 60 Hz, 160 ms
      const x = drum(sr, 0.22, 110, 60, 0.05, 0.07, { lp: 800, tau: 0.012, g: 0.7 }, 52);
      mix(x, noiseBurst(sr, 0.008, 0.0015, 53, [['bp', 2600, 1.2]]), 0.15, 0, sr);
      return fadeOut(fadeIn(x, sr, 0.4), sr, 30);
    }],
    taikoBig: [0.34, function (sr) {                               // big taiko: 80 → 45 Hz, 260 ms + thump
      const x = drum(sr, 0.34, 80, 45, 0.06, 0.11, { lp: 700, tau: 0.02, g: 1.0 }, 54);
      mix(x, noiseBurst(sr, 0.01, 0.002, 55, [['bp', 2200, 1.0]]), 0.2, 0, sr);
      return fadeOut(fadeIn(x, sr, 0.5), sr, 40);
    }],
    koto: [0.36, function (sr) {                                   // koto at D4: bright KS plucked near the bridge + nail
      const x = ks(sr, NOTE.D4, 0.36, { bright: 0.72, decay: 0.9965, pos: 0.12, seed: 31 });
      mix(x, noiseBurst(sr, 0.01, 0.0015, 32, [['hp', 2500, 0.7]]), 0.12, 0, sr);
      biquad(x, sr, 'lp', 4200, 0.7);
      return fadeOut(x, sr, 40);
    }],
    katana: [0.6, function (sr) {                                  // swish 800 → 6,000 Hz over 180 ms, then a steel "shing"
      const x = noiseBurst(sr, 0.6, 10, 56, [['bp', 800, 2.2, 6000]]);
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= t < 0.18 ? Math.pow(Math.sin(Math.PI * t / 0.18), 1.4) : 0; }
      normalize(x, 0.55);
      [[2637, 0.3, 0.16], [3951, 0.18, 0.11], [5274, 0.09, 0.08], [2641, 0.12, 0.14]].forEach(function (p) { partial(x, sr, p[0], p[1], p[2], 0.15); });
      return fadeOut(x, sr, 60);
    }],
    wood: [0.03, function (sr) {                                   // roll tick: a small wood click at 3 kHz
      const x = noiseBurst(sr, 0.03, 0.004, 57, [['bp', 3000, 3]]);
      normalize(x, 0.7); partial(x, sr, 1700, 0.25, 0.006);
      return fadeOut(x, sr, 6);
    }],
    steel: [0.4, function (sr) {                                   // a steel clang 523 / 1,307 / 2,093 Hz
      const x = buf(sr, 0.4);
      bellPartials(x, sr, [[523, 0.8, 0.13], [527.5, 0.3, 0.11], [1307, 0.55, 0.08], [2093, 0.35, 0.05], [3311, 0.12, 0.02]]);
      mix(x, noiseBurst(sr, 0.015, 0.002, 19, [['hp', 3000, 0.7]]), 0.35, 0, sr);
      return fadeOut(x, sr, 40);
    }],
    shaku: [0.42, function (sr) {                                  // shakuhachi fall 587 → 523 Hz, 5 Hz vibrato, breath
      const f = function (t) { return 523 + 64 * Math.exp(-t / 0.12); };
      const env = function (t) { return Math.min(1, t / 0.05) * Math.exp(-Math.max(0, t - 0.22) / 0.08); };
      const x = tone(sr, 0.42, f, [1, 0.22, 0.06], env, { rate: 5, depth: 0.012, delay: 0.1 });
      mix(x, breath(sr, 0.42, 587, 523, 58, 5, function (t) { return (t < 0.06 ? 1.6 : 0.6) * env(t); }), 0.7, 0, sr);
      return fadeOut(x, sr, 40);
    }],
    shakuLong: [0.95, function (sr) {                              // shakuhachi long fall 440 → 330 Hz (defeat)
      const f = function (t) { return 440 - 110 * Math.min(1, t / 0.85); };
      const env = function (t) { return Math.min(1, t / 0.08) * (t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.25) : 1); };
      const x = tone(sr, 0.95, f, [1, 0.25, 0.07], env, { rate: 5, depth: 0.014, delay: 0.25 });
      mix(x, breath(sr, 0.95, 440, 330, 59, 5, function (t) { return 0.55 * env(t); }), 0.7, 0, sr);
      return fadeOut(fadeIn(x, sr, 10), sr, 60);
    }],
    rin: [1.25, function (sr) {                                    // rin bowl-bell 1,320 + 3,170 Hz, 1.2 s
      const x = buf(sr, 1.25);
      bellPartials(x, sr, [[1320, 0.7, 0.45], [1323.5, 0.35, 0.42], [3170, 0.3, 0.22], [3177, 0.12, 0.2], [5390, 0.05, 0.08]]);
      mix(x, noiseBurst(sr, 0.01, 0.0015, 60, [['bp', 3000, 1.0]]), 0.12, 0, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 120);
    }],
    gong: [1.4, function (sr) {                                    // gong 98 + 147 + 311 Hz, beating pairs, felt mallet
      const x = buf(sr, 1.4);
      bellPartials(x, sr, [[98, 0.9, 0.5], [98.6, 0.5, 0.45], [147, 0.7, 0.42], [146.3, 0.35, 0.4], [311, 0.5, 0.32], [312.2, 0.25, 0.3], [467, 0.16, 0.18], [622, 0.1, 0.12]]);
      mix(x, noiseBurst(sr, 0.08, 0.02, 21, [['lp', 700, 0.7]]), 0.8, 0, sr);
      return fadeOut(fadeIn(x, sr, 2), sr, 140);
    }],
    // ---------------- Maurya (Indian)
    tablaNa: [0.16, function (sr) {                                // tabla "na": 700 → 640 Hz ring + a 4 kHz finger click
      const x = buf(sr, 0.16);
      partial(x, sr, 700, 0.9, 0.05, 0, 640, 0.03); partial(x, sr, 1400, 0.18, 0.02, 0, 1290, 0.03); partial(x, sr, 1960, 0.1, 0.015);
      mix(x, noiseBurst(sr, 0.01, 0.0015, 61, [['bp', 4000, 2]]), 0.35, 0, sr);
      return fadeOut(fadeIn(x, sr, 0.3), sr, 25);
    }],
    tablaTin: [0.06, function (sr) {                               // tabla "tin": a dry 1,050 Hz tap
      const x = buf(sr, 0.06);
      partial(x, sr, 1050, 0.8, 0.012); partial(x, sr, 2210, 0.15, 0.006);
      mix(x, noiseBurst(sr, 0.006, 0.001, 62, [['bp', 3500, 2]]), 0.25, 0, sr);
      return fadeOut(fadeIn(x, sr, 0.3), sr, 10);
    }],
    bayan: [0.3, function (sr) {                                   // bayan "ge": the bass drum's rising glide 90 → 120 Hz
      const x = buf(sr, 0.3);
      partial(x, sr, 90, 1, 0.11, 0, 122, 0.08); partial(x, sr, 180, 0.15, 0.05, 0, 240, 0.08);
      mix(x, noiseBurst(sr, 0.03, 0.006, 63, [['lp', 600, 0.7]]), 0.5, 0, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 40);
    }],
    tablaDha: [0.26, function (sr) {                               // "dha": bayan 85 Hz (200 ms) + dayan 640 Hz ring (150 ms)
      const x = buf(sr, 0.26);
      partial(x, sr, 85, 1, 0.09, 0, 100, 0.06); partial(x, sr, 640, 0.6, 0.05); partial(x, sr, 1280, 0.12, 0.02); partial(x, sr, 1790, 0.08, 0.015);
      mix(x, noiseBurst(sr, 0.02, 0.004, 64, [['lp', 900, 0.7]]), 0.55, 0, sr);
      mix(x, noiseBurst(sr, 0.008, 0.0015, 65, [['bp', 4000, 2]]), 0.2, 0, sr);
      return fadeOut(fadeIn(x, sr, 0.4), sr, 35);
    }],
    sitar: [0.48, function (sr) {                                  // sitar at C4: buzzing jawari KS + octave sympathetic string (−18 dB)
      const x = ks(sr, NOTE.C4, 0.48, { bright: 0.62, decay: 0.9978, pos: 0.2, seed: 33, buzz: 0.1 });
      biquad(x, sr, 'hp', 140, 0.7);
      normalize(x, 0.9);
      const sym = ks(sr, NOTE.C4 * 2, 0.48, { bright: 0.5, decay: 0.9985, pos: 0.3, seed: 34 });
      normalize(sym, 0.9);
      mix(x, sym, 0.125, 0.012, sr);
      biquad(x, sr, 'lp', 5000, 0.7);
      return fadeOut(x, sr, 50);
    }],
    ghungroo: [0.2, function (sr) {                                // ankle bells: 6 tiny bells 4–6 kHz, 15 ms apart
      const x = buf(sr, 0.2), f = [4100, 5230, 4560, 5870, 4320, 5480];
      f.forEach(function (fr, k) { partial(x, sr, fr, 0.35 - 0.03 * k, 0.03, k * 0.015); partial(x, sr, fr * 1.48, 0.08, 0.015, k * 0.015); });
      mix(x, noiseBurst(sr, 0.1, 0.03, 66, [['hp', 6000, 0.7]]), 0.12, 0, sr);
      return fadeOut(x, sr, 30);
    }],
    whooshUp: [0.22, function (sr) {                               // a rising whoosh 500 → 3,000 Hz
      const x = noiseBurst(sr, 0.22, 10, 67, [['bp', 500, 1.8, 3000], ['lp', 3500, 0.7]]);
      for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] *= Math.pow(Math.sin(Math.PI * t), 1.3); }
      return x;
    }],
    trumpet: [0.42, function (sr) {                                // war-elephant trumpet: saw 380 → 520 Hz, 7 Hz vibrato, bp 900
      const f = function (t) { return 380 + 140 * Math.min(1, t / 0.25); };
      const env = function (t) { return Math.min(1, t / 0.04) * (t > 0.3 ? Math.max(0, 1 - (t - 0.3) / 0.1) : 1); };
      const harm = []; for (let k = 1; k <= 12; k++) harm.push(1 / k);
      const x = tone(sr, 0.42, f, harm, env, { rate: 7, depth: 0.025, delay: 0.05 });
      biquad(x, sr, 'bp', 900, 1.1); biquad(x, sr, 'lp', 2600, 0.7);
      mix(x, breath(sr, 0.42, 900, 1200, 68, 2, function (t) { return 0.25 * env(t); }), 0.5, 0, sr);
      return fadeOut(x, sr, 30);
    }],
    manjira: [0.52, function (sr) {                                // small cymbals 1,800 / 2,950 / 4,700 Hz, 500 ms
      const x = buf(sr, 0.52);
      bellPartials(x, sr, [[1800, 0.6, 0.16], [1806, 0.25, 0.15], [2950, 0.45, 0.12], [4700, 0.25, 0.08], [6230, 0.06, 0.04]]);
      mix(x, noiseBurst(sr, 0.02, 0.003, 69, [['hp', 4000, 0.7]]), 0.25, 0, sr);
      return fadeOut(x, sr, 50);
    }],
    bansuri: [0.42, function (sr) {                                // bansuri fall 784 → 659 Hz + breath
      const f = function (t) { return 659 + 125 * Math.exp(-t / 0.11); };
      const env = function (t) { return Math.min(1, t / 0.04) * Math.exp(-Math.max(0, t - 0.22) / 0.08); };
      const x = tone(sr, 0.42, f, [1, 0.12, 0.04], env, { rate: 5.5, depth: 0.01, delay: 0.1 });
      mix(x, breath(sr, 0.42, 784, 659, 70, 6, function (t) { return (t < 0.05 ? 1.4 : 0.5) * env(t); }), 0.6, 0, sr);
      return fadeOut(x, sr, 40);
    }],
    bansuriLong: [0.95, function (sr) {                            // bansuri long fall 523 → 392 Hz (defeat)
      const f = function (t) { return 523 - 131 * Math.min(1, t / 0.85); };
      const env = function (t) { return Math.min(1, t / 0.07) * (t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.25) : 1); };
      const x = tone(sr, 0.95, f, [1, 0.14, 0.04], env, { rate: 5.5, depth: 0.012, delay: 0.25 });
      mix(x, breath(sr, 0.95, 523, 392, 71, 6, function (t) { return 0.45 * env(t); }), 0.6, 0, sr);
      return fadeOut(fadeIn(x, sr, 10), sr, 60);
    }],
    conch: [0.85, function (sr) {                                  // shankh: saw 233 (+466) lowpassed 1.2 kHz, slow swell, 233 → 247
      const f = function (t) { return 233 + 14 * Math.min(1, t / 0.5); };
      const env = function (t) { return Math.min(1, t / 0.12) * (t > 0.62 ? Math.max(0, 1 - (t - 0.62) / 0.22) : 1); };
      const harm = []; for (let k = 1; k <= 14; k++) harm.push((k === 2 ? 1.4 : 1) / k);
      const x = tone(sr, 0.85, f, harm, env, { rate: 4.5, depth: 0.006, delay: 0.2 });
      biquad(x, sr, 'lp', 1200, 0.8); biquad(x, sr, 'lp', 1500, 0.7);
      mix(x, breath(sr, 0.85, 700, 800, 72, 1.5, function (t) { return 0.2 * env(t); }), 0.6, 0, sr);
      return fadeOut(x, sr, 40);
    }],
    ghanta: [1.4, function (sr) {                                  // temple ghanta 980 + 2,460 Hz with a 110 Hz body
      const x = buf(sr, 1.4);
      bellPartials(x, sr, [[980, 0.7, 0.45], [984, 0.35, 0.42], [2460, 0.35, 0.24], [2468, 0.12, 0.22], [110, 0.35, 0.5], [3720, 0.06, 0.08]]);
      mix(x, noiseBurst(sr, 0.012, 0.002, 73, [['bp', 2500, 1.0]]), 0.15, 0, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 140);
    }]
  };
  const PRIM_LEVEL = {                       // loudness after peak normalisation (kept gentle: nothing shrill is loud)
    tap: 0.4, land: 0.7, cardLift: 0.45, spirit: 0.4, crown: 0.45, heartBreak: 0.45, whoosh: 0.45, stamp: 0.85,
    hyoshigi: 0.55, taikoDon: 0.85, taikoBig: 1, koto: 0.6, katana: 0.6, wood: 0.4, steel: 0.5, shaku: 0.45, shakuLong: 0.42, rin: 0.45, gong: 0.9,
    tablaNa: 0.6, tablaTin: 0.4, bayan: 0.8, tablaDha: 0.9, sitar: 0.6, ghungroo: 0.3, whooshUp: 0.45, trumpet: 0.6, manjira: 0.4,
    bansuri: 0.45, bansuriLong: 0.42, conch: 0.6, ghanta: 0.45
  };
  const CACHE = {};
  function renderPrim(name, sr) {
    const key = name + '@' + sr;
    if (CACHE[key]) return CACHE[key];
    const p = PRIMS[name];
    return (CACHE[key] = normalize(p[1](sr), 0.95 * (PRIM_LEVEL[name] || 0.6)));
  }
  function totalSeconds() { return Object.keys(PRIMS).reduce(function (a, k) { return a + PRIMS[k][0]; }, 0); }

  // ------------------------------------------------------------------ cues
  /** semitones above each army's root (Tokugawa D4: D E♭ G A B♭ · Maurya C4: C D♭ E G A♭), two octaves */
  const SCALES = { tokugawa: [0, 1, 5, 7, 8, 12, 13, 17, 19, 20, 24], maurya: [0, 1, 4, 7, 8, 12, 13, 16, 19, 20, 24] };
  const MOVE_NOTES = { tokugawa: [0, 1, 5, 7], maurya: [0, 1, 4, 7, 8] };     // D4 E♭4 G4 A4 · C4 D♭4 E4 G4 A♭4
  function st(n) { return Math.pow(2, n / 12); }
  function A(o) { return o.army === 'maurya' ? 'maurya' : 'tokugawa'; }
  function pluck(o) { return A(o) === 'maurya' ? 'sitar' : 'koto'; }
  function bell(o) { return A(o) === 'maurya' ? 'ghanta' : 'rin'; }
  const HAPTIC = {
    select: 8, move: 12, attack: 12, land: 25, dieLand: 25, hit: 35, crit: [20, 20, 20, 20, 90], clash: [40, 30, 40], miss: 10,
    ko: [30, 30, 60], kill: [30, 30, 60], armour: 35, illegal: [20, 40, 20], victory: [30, 40, 30, 40, 120], defeat: 40,
    peril: [80, 60, 80], heat: [25, 25, 25], tick: 4, die: [6, 60, 6, 70, 6], dice: [6, 60, 6, 70, 6], cut: [20, 20, 20, 20, 90],
    riposte: [60, 40, 60], outcome: 35
  };
  /** cue → { v(o, r) → [[prim, t (s), gain, rate]], h: default haptic }. o = {army, cls}; r() uniform [0, 1) */
  const CUES = {
    // ---- REDESIGN §8 cue names
    select: { v: function (o) { return A(o) === 'maurya' ? [['tablaNa', 0, 1, 1]] : [['hyoshigi', 0, 1, 1]]; }, h: 'select' },
    move: { v: function (o, r) {
      const notes = MOVE_NOTES[A(o)], n = notes[Math.floor(r() * notes.length)];
      return A(o) === 'maurya' ? [['bayan', 0, 0.9, 1], ['sitar', 0.015, 0.75, st(n)]] : [['taikoDon', 0, 0.85, 1], ['koto', 0.015, 0.75, st(n)]];
    }, h: 'move' },
    attack: { v: function (o) {
      if (A(o) === 'maurya') return o.cls === 'N' ? [['trumpet', 0, 1, 1], ['ghungroo', 0.02, 0.5, 1]] : [['ghungroo', 0, 0.8, 1], ['whooshUp', 0.02, 1, 1]];
      return [['katana', 0, 1, 1]];
    } },
    tick: { v: function (o, r) { return A(o) === 'maurya' ? [['tablaTin', 0, 0.9, 0.96 + 0.08 * r()]] : [['wood', 0, 0.9, 0.94 + 0.12 * r()]]; } },
    land: { v: function () { return [['land', 0, 1, 1]]; }, h: 'land' },
    hit: { v: function (o) { return A(o) === 'maurya' ? [['tablaDha', 0, 1, 1]] : [['taikoBig', 0, 1, 1]]; }, h: 'hit' },
    clash: { v: function (o) {
      return A(o) === 'maurya' ? [['manjira', 0, 1, 1], ['manjira', 0.05, 0.8, 1.04]] : [['steel', 0, 1, 1], ['steel', 0.06, 0.8, 1.03]];
    }, h: 'clash' },
    miss: { v: function (o) { return A(o) === 'maurya' ? [['bansuri', 0, 1, 1]] : [['shaku', 0, 1, 1]]; } },
    crit: { v: function (o) {
      if (A(o) === 'maurya') {
        const out = [['conch', 0, 1, 1]];
        [0, 4, 7, 12].forEach(function (n, k) { out.push(['sitar', 0.16 + k * 0.03, 0.6, st(n)]); });
        return out;
      }
      const out = [['taikoBig', 0, 1, 1]];
      [0, 1, 5, 7, 8, 12].forEach(function (n, k) { out.push(['koto', 0.04 + k * 0.045, 0.55 + 0.05 * k, st(n)]); });
      out.push(['rin', 0.34, 0.6, 1]);
      return out;
    }, h: 'crit' },
    ko: { v: function (o) {
      const out = [];
      if (A(o) === 'maurya') {
        [640, 580, 520, 450, 380].forEach(function (f, k) { out.push(['tablaNa', k * 0.07, 1 - 0.12 * k, f / 700]); });
        [8, 7, 4].forEach(function (n, k) { out.push(['sitar', 0.36 + k * 0.14, 0.7, st(n)]); });
      } else {
        [0, 1, 2, 3].forEach(function (k) { out.push(['taikoDon', k * 0.09, 1 - 0.18 * k, 0.64]); });
        [7, 5, 0].forEach(function (n, k) { out.push(['koto', 0.36 + k * 0.14, 0.7, st(n)]); });
      }
      return out;
    }, h: 'ko' },
    armour: { v: function (o) { return A(o) === 'maurya' ? [['ghanta', 0, 1, 1], ['gong', 0, 0.35, 1.12]] : [['gong', 0, 1, 1]]; }, h: 'armour' },
    turn: { v: function (o) { return [[bell(o), 0, 0.32, 1]]; } },
    victory: { v: function (o) {
      const out = [], sc = SCALES[A(o)];
      if (A(o) === 'maurya') {
        out.push(['conch', 0, 0.9, 1]);
        [0, 1, 2].forEach(function (g) { [0, 1, 2].forEach(function (k) { out.push([k === 2 ? 'tablaDha' : 'tablaNa', 0.62 + g * 0.27 + k * 0.08, 0.8, 1]); }); });
        for (let k = 0; k < sc.length; k++) out.push(['sitar', 1.45 + k * 0.07, 0.55 + 0.02 * k, st(sc[k])]);
      } else {
        [0, 0.13, 0.26].forEach(function (t) { out.push(['taikoBig', t, 0.9, 1]); });
        for (let k = 0; k < sc.length; k++) out.push(['koto', 0.42 + k * 0.07, 0.55 + 0.02 * k, st(sc[k])]);
        out.push(['rin', 1.2, 0.4, 1]);
      }
      return out;
    }, h: 'victory' },
    defeat: { v: function (o) { return A(o) === 'maurya' ? [['bansuriLong', 0, 1, 1], ['bayan', 0.05, 0.35, 0.8]] : [['shakuLong', 0, 1, 1], ['taikoDon', 0.05, 0.35, 0.8]]; }, h: 'defeat' },
    // ---- shared UI
    tap: { v: function () { return [['tap', 0, 1, 1]]; } },
    cardLift: { v: function () { return [['cardLift', 0, 1, 1]]; } },
    spirit: { v: function () { return [['spirit', 0, 1, 1]]; } },
    crown: { v: function () { return [['crown', 0, 1, 1]]; } },
    star: { v: function (o) { const p = pluck(o); return [[p, 0, 0.8, st(7)], [p, 0.13, 0.9, st(12)]]; } },
    heartBreak: { v: function (o, r) { return [['heartBreak', 0, 1, 0.95 + 0.1 * r()]]; } },
    whoosh: { v: function () { return [['whoosh', 0, 1, 1]]; } },
    // ---- v1 cue names kept for older callers
    dice: { v: function (o, r) {
      const n = 6 + Math.floor(r() * 4), out = [], p = A(o) === 'maurya' ? 'tablaTin' : 'wood';
      let t = 0;
      for (let k = 0; k < n; k++) { out.push([p, t, 1 - 0.07 * k, 0.9 + 0.2 * r()]); t += 0.04 + 0.03 * r(); }
      return out;
    }, h: 'dice' },
    riposte: { v: function (o) { return A(o) === 'maurya' ? [['manjira', 0, 0.8, 0.8], ['tablaDha', 0.03, 0.6, 1]] : [['steel', 0, 0.8, 0.78], ['taikoDon', 0.035, 0.6, 1]]; }, h: 'riposte' },
    stamp: { v: function () { return [['stamp', 0, 1, 1]]; } },
    promote: { v: function (o) {
      const p = pluck(o), sc = SCALES[A(o)];
      return [[p, 0, 0.7, st(sc[0])], [p, 0.07, 0.75, st(sc[3])], [p, 0.14, 0.8, st(sc[5])], [p, 0.21, 0.9, st(sc[7])], [bell(o), 0.26, 0.35, 1]];
    } },
    undo: { v: function () { return [['cardLift', 0, 0.8, 0.72]]; } },
    illegal: { v: function () { return [['tap', 0, 0.8, 0.42], ['tap', 0.08, 0.7, 0.4]]; }, h: 'illegal' },
    peril: { v: function (o) { const d = A(o) === 'maurya' ? 'bayan' : 'taikoDon'; return [[d, 0, 0.5, 0.85], [d, 0.17, 0.38, 0.85]]; }, h: 'peril' },
    heal: { v: function (o) { const p = pluck(o), sc = SCALES[A(o)]; return [[bell(o), 0, 0.2, 1.2], [p, 0.02, 0.5, st(sc[5])], [p, 0.11, 0.55, st(sc[7])]]; } },
    heat: { v: function () { return [['hyoshigi', 0, 1, 1], ['hyoshigi', 0.11, 0.9, 1.04]]; }, h: 'heat' },
    'check-ok': { v: function (o) { const p = pluck(o); return [[p, 0, 0.7, st(5)], [p, 0.09, 0.9, st(12)]]; } },
    'check-fail': { v: function (o) { const p = pluck(o); return [[p, 0, 0.8, st(7)], [p, 0.12, 0.75, st(1)]]; } }
  };
  const ALIAS = {
    pick: 'select', place: 'move', 'dice-land': 'land', diceLand: 'land', dieLand: 'land', roll: 'tick',
    kill: 'ko', death: 'ko', cut: 'crit', repel: 'miss', repelled: 'miss', armourCrack: 'armour', card: 'cardLift',
    shards: 'heartBreak', coin: 'crown', legend: 'star', levelUp: 'promote', victoryCue: 'victory', checkOk: 'check-ok', checkFail: 'check-fail'
  };
  function cueId(cue) { return CUES[cue] ? cue : (ALIAS[cue] && CUES[ALIAS[cue]] ? ALIAS[cue] : null); }

  /** the army whose sound world a piece uses: its render prefix (jp- / in-) first, then its army (REDESIGN §8) */
  function armyOf(piece) {
    if (!piece) return S.army;
    if (typeof piece === 'string') return piece === 'maurya' || piece === 'tokugawa' ? piece : S.army;
    const skin = piece.skin || '';
    if (/(^|\/)in-/.test(skin)) return 'maurya';
    if (/(^|\/)jp-/.test(skin)) return 'tokugawa';
    if (piece.persona && piece.persona.art) return /^in-/.test(piece.persona.art) ? 'maurya' : 'tokugawa';
    if (piece.army === 'maurya' || piece.army === 'tokugawa') return piece.army;
    return S.army;
  }
  function cueOpts(opts) {
    opts = opts || {};
    const p = opts.piece || null;
    return { army: opts.army === 'maurya' || opts.army === 'tokugawa' ? opts.army : (p ? armyOf(p) : S.army), cls: opts.cls || (p && p.cls) || null };
  }
  /** the voice list of a cue (pure; r is seeded) */
  function voices(cue, opts, seed) {
    const id = cueId(cue);
    if (!id) return [];
    const r0 = rng(0xC0DE + (seed || 1) * 7919), r = function () { return (r0() + 1) / 2; };
    return CUES[id].v(cueOpts(opts), r);
  }
  /** offline render of a whole cue at sample rate sr (Node tools / tests): linear-interpolated resampling per voice */
  function renderCue(cue, opts, sr) {
    sr = sr || 22050;
    const vs = voices(cue, opts, (opts && opts.seed) || 1);
    let len = 1;
    vs.forEach(function (v) { const b = renderPrim(v[0], sr); len = Math.max(len, Math.ceil(v[1] * sr + b.length / v[3])); });
    const out = new Float32Array(len);
    vs.forEach(function (v) {
      const b = renderPrim(v[0], sr), o = Math.round(v[1] * sr), rate = v[3], n = Math.floor(b.length / rate);
      for (let i = 0; i < n && o + i < len; i++) {
        const x = i * rate, k = Math.floor(x), f = x - k;
        out[o + i] += v[2] * (b[k] * (1 - f) + (k + 1 < b.length ? b[k + 1] : 0) * f);
      }
    });
    return out;
  }

  // ------------------------------------------------------------------ runtime
  const S = {
    ctx: null, master: null, sfx: null, comp: null, buffers: {}, volume: 0.6, muted: false, haptics: true, army: 'tokugawa',
    voices: [], playCount: 0, bound: false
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
    if (b || !S.ctx || !PRIMS[name]) return b || null;
    const sr = S.ctx.sampleRate, data = renderPrim(name, sr);
    b = S.ctx.createBuffer(1, data.length, sr);
    if (b.copyToChannel) b.copyToChannel(data, 0); else b.getChannelData(0).set(data);
    S.buffers[name] = b;
    return b;
  }
  /** render the primitives a few per tick (≤ 8 ms of work per tick), most-used first, so the first gesture never janks */
  function prerender() {
    const first = ['tap', 'hyoshigi', 'tablaNa', 'taikoDon', 'koto', 'bayan', 'sitar', 'wood', 'tablaTin', 'land', 'katana', 'ghungroo',
      'whooshUp', 'whoosh', 'taikoBig', 'tablaDha', 'shaku', 'bansuri', 'steel', 'manjira', 'heartBreak', 'cardLift', 'spirit', 'crown'];
    const order = first.concat(Object.keys(PRIMS).filter(function (k) { return first.indexOf(k) < 0; }));
    let k = 0;
    (function step() {
      const t0 = Date.now();
      while (k < order.length && Date.now() - t0 < 8) ensureBuffer(order[k++]);
      if (k < order.length) setTimeout(step, 0);
    })();
  }
  function unlock() {
    if (S.ctx) { if (S.ctx.state === 'suspended' && S.ctx.resume) S.ctx.resume().catch(function () {}); return true; }
    const Ctor = AC();
    if (!Ctor) return false;
    try { S.ctx = new Ctor({ sampleRate: 48000, latencyHint: 'interactive' }); }
    catch (e) { try { S.ctx = new Ctor(); } catch (e2) { S.ctx = null; return false; } }
    const c = S.ctx;
    S.comp = c.createDynamicsCompressor();
    S.comp.threshold.value = -18; S.comp.ratio.value = 3; S.comp.knee.value = 6; S.comp.attack.value = 0.004; S.comp.release.value = 0.15;
    S.master = c.createGain(); S.sfx = c.createGain();
    S.sfx.gain.value = 0.8;
    S.master.gain.value = S.muted ? 0 : S.volume;
    S.sfx.connect(S.master); S.master.connect(S.comp); S.comp.connect(c.destination);
    try { const b = c.createBuffer(1, 1, c.sampleRate), src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(0); } catch (e) { /* iOS unlock */ }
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

  /** play a cue → number of voices started (0 in Node, muted, or before the first gesture) */
  function play(cue, opts) {
    opts = opts || {};
    const id = cueId(cue);
    if (!id) return 0;
    const def = CUES[id];
    if (opts.haptic !== false && def.h) haptic(def.h);
    if (!S.ctx || S.muted) return 0;
    if (S.ctx.state === 'suspended' && S.ctx.resume) S.ctx.resume().catch(function () {});
    const vs = voices(id, opts, ++S.playCount);
    const now = S.ctx.currentTime + 0.005 + (opts.when || 0), g0 = opts.gain == null ? 1 : opts.gain, rt = opts.rate || 1;
    const t = S.ctx.currentTime;
    S.voices = S.voices.filter(function (v) { return v.end > t; });
    let n = 0;
    vs.forEach(function (v) {
      const b = ensureBuffer(v[0]);
      if (!b) return;
      while (S.voices.length >= 28) { const old = S.voices.shift(); try { old.src.stop(); } catch (e) { /* ended */ } }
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
    play, unlock, init: unlock, haptic, setVolume, mute, armyOf,
    setMuted: function (on) { return mute(!!on); },
    toggleMute: function () { return mute(); },
    getVolume: function () { return S.volume; },
    isMuted: function () { return S.muted; },
    setHaptics: function (on) { S.haptics = !!on; return S.haptics; },
    hapticsOn: function () { return S.haptics; },
    setArmy: function (army) { if (army === 'tokugawa' || army === 'maurya') S.army = army; return S.army; },
    ready, cues: function () { return Object.keys(CUES); }, aliases: function () { return Object.keys(ALIAS); },
    HAPTIC,
    synth: { PRIMS, render: renderPrim, renderCue, voices, totalSeconds, CUES, SCALES }
  } };
});
