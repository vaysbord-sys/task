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
 * V3 (docs/V3.md §6, Appendix E; contract §9.2):
 *   cues  move {cls, art, army, dur, first, reduced} (per-piece gaits) · cry {voice, army, tail?} · cryWin {voice} · hurt {voice}
 *         attack {cls:'B' → bow} · hit/crit {victim} · clash · miss {block} · shield · wound · charge {loop:true} → {stop()}
 *         perfect · dieTick {i} · dieClack {k} · dieTeeter · dieTip · dieSettle · winSting {army, mini, voice} · confetti
 *         clockTick {last} · timeUp {armies} · tallyTick {k} · duelStart {voices:[id1, id2]} · victory {voice} · defeat
 *   gait(o) → gait name · cryRender(voice|id, sr) → {data, lastAt} · prerender(voiceIds) · setCries(bool) · criesOn()
 *   A voice is the 5th element `offset` (seconds into the buffer: the army answers the King's last syllable). New armies need
 *   no code: unknown armies use the Tokugawa (wood / taiko / rin / koto) tints. Cries Off keeps every other sound.
 * V41 (N3): hit / clash / miss / crit (and ko / armour / victory / defeat, unchanged) use the v2 mix again: no impactBody /
 *   woundDrip / whoosh layers; voice grunts (hit, crit, winSting, hurt) only with Battle cries On, which now defaults Off.
 *   The dice and TAP cues are kept but quieter (≈ −4 dB) and less busy.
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
  let WT = 0;                                  // wheelTick's pitch walk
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
    // ---------------- battle wheel (V3 / V4): a swirling whoosh, a wooden pawl tick, a punchy impact, a crowd roar on K.O.
    wheelWhoosh: [0.34, function (sr) {                            // the wheel spins up: noise swept 400 → 2,400 Hz, swell
      const x = noiseBurst(sr, 0.34, 10, 61, [['bp', 400, 1.4, 2400], ['lp', 4000, 0.7]]);
      for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] *= Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 1.6); }
      return fadeOut(x, sr, 10);
    }],
    wheelTick: [0.03, function (sr) {                              // the pawl clicks over a sector peg: 1.9 kHz wood + a tick
      const x = buf(sr, 0.03);
      partial(x, sr, 1900, 1, 0.0045); partial(x, sr, 3100, 0.35, 0.003);
      mix(x, noiseBurst(sr, 0.015, 0.002, 62, [['hp', 2500, 0.7]]), 0.5, 0, sr);
      return fadeOut(fadeIn(x, sr, 0.5), sr, 6);
    }],
    impactPunch: [0.2, function (sr) {                             // a short body punch: sine 170 → 48 Hz + a cracked transient
      const x = drum(sr, 0.2, 170, 48, 0.025, 0.06, { lp: 900, tau: 0.012, g: 0.9 }, 63);
      mix(x, noiseBurst(sr, 0.03, 0.004, 64, [['bp', 1800, 0.9]]), 0.6, 0, sr);
      return fadeOut(fadeIn(x, sr, 0.4), sr, 20);
    }],
    crowdRoar: [0.75, function (sr) {                              // the crowd on a K.O.: five vowel-ish noise bands swelling
      const x = buf(sr, 0.75);
      [[420, 3], [700, 3.5], [1100, 4], [1600, 4.5], [2400, 5]].forEach(function (b, k) { mix(x, noiseBurst(sr, 0.75, 10, 70 + k, [['bp', b[0], b[1]], ['bp', b[0] * 1.05, b[1]]]), 1 / (1 + k * 0.35), 0, sr); });
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= Math.min(1, t / 0.12) * Math.exp(-Math.max(0, t - 0.2) / 0.28); }
      return fadeOut(fadeIn(x, sr, 2), sr, 40);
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
    ,
    // ================= V3 (docs/V3.md §6, Appendix E): gaits, archer, die, HOLD charge, impacts, rewards, clock =================
    stepSoft: [0.08, function (sr) {                               // heel + sandal grit (people, archer)
      const x = drum(sr, 0.08, 140, 80, 0.012, 0.018, { lp: 1200, tau: 0.008, g: 0.6 }, 81);
      mix(x, noiseBurst(sr, 0.05, 0.012, 82, [['bp', 2500, 1.2], ['hp', 800, 0.7]]), 0.35, 0.008, sr);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 8);
    }],
    stepLight: [0.045, function (sr) {                             // a quick light patter (pawns, the queen's run)
      const x = drum(sr, 0.045, 220, 150, 0.008, 0.010, { lp: 2000, tau: 0.005, g: 0.5 }, 83);
      mix(x, noiseBurst(sr, 0.03, 0.006, 84, [['bp', 3200, 1.5]]), 0.30, 0.004, sr);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 6);
    }],
    stomp: [0.28, function (sr) {                                  // a heavy rook stomp + sub + debris + armour clank
      const x = drum(sr, 0.28, 95, 48, 0.03, 0.09, { lp: 600, tau: 0.02, g: 1 }, 85);
      partial(x, sr, 42, 0.6, 0.12);
      mix(x, noiseBurst(sr, 0.18, 0.05, 86, [['bp', 900, 0.8], ['lp', 2500, 0.7]]), 0.25, 0.02, sr);
      partial(x, sr, 1180, 0.12, 0.05, 0.01); partial(x, sr, 1730, 0.08, 0.04, 0.01); partial(x, sr, 2610, 0.05, 0.03, 0.01);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 20);
    }],
    tread: [0.36, function (sr) {                                  // the king's powerful tread: scuff, strike, sub, lamellar rattle
      const x = buf(sr, 0.36), sc = noiseBurst(sr, 0.09, 10, 120, [['bp', 1500, 0.9]]);
      for (let i = 0; i < sc.length; i++) sc[i] *= Math.sin(Math.PI * (i / sr) / 0.09);
      mix(x, sc, 0.3, 0, sr);
      mix(x, drum(sr, 0.3, 110, 55, 0.025, 0.11, { lp: 700, tau: 0.015, g: 0.9 }, 87), 1, 0.04, sr);
      partial(x, sr, 50, 0.5, 0.15, 0.04);
      [0.06, 0.085, 0.105, 0.13, 0.16, 0.19].forEach(function (t, k) { mix(x, noiseBurst(sr, 0.008, 0.002, 88 + k, [['bp', 4200, 3]]), [0.25, 0.22, 0.18, 0.15, 0.11, 0.08][k], t, sr); });
      return fadeOut(fadeIn(x, sr, 1.5), sr, 25);
    }],
    hoof: [0.05, function (sr) {                                   // a hollow clop
      const x = buf(sr, 0.05);
      partial(x, sr, 420, 1, 0.012); partial(x, sr, 1150, 0.5, 0.008);
      mix(x, noiseBurst(sr, 0.03, 0.006, 89, [['bp', 1800, 2]]), 0.5, 0, sr);
      mix(x, drum(sr, 0.05, 120, 90, 0.01, 0.02), 0.4, 0, sr);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 6);
    }],
    snort: [0.2, function (sr) {                                   // a horse snort: noise band 700 → 400 Hz with a 25 Hz flutter
      const x = noiseBurst(sr, 0.2, 0.07, 90, [['bp', 700, 1.5, 400]]);
      for (let i = 0; i < x.length; i++) x[i] *= 0.7 + 0.3 * Math.sin(TAU * 25 * i / sr);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 20);
    }],
    eleStomp: [0.45, function (sr) {                               // an elephant stomp: deep drum, sub, ground rumble, dust
      const x = drum(sr, 0.45, 70, 34, 0.05, 0.16, { lp: 400, tau: 0.03, g: 1 }, 91);
      partial(x, sr, 30, 0.8, 0.2);
      mix(x, noiseBurst(sr, 0.35, 0.12, 92, [['lp', 220, 0.7], ['lp', 300, 0.7]]), 0.6, 0, sr);
      mix(x, noiseBurst(sr, 0.1, 0.04, 93, [['bp', 1200, 1]]), 0.15, 0.03, sr);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 30);
    }],
    bowTwang: [0.26, function (sr) {                               // the bowstring
      const x = ks(sr, 98, 0.26, { bright: 0.9, decay: 0.985, pos: 0.5, seed: 94 });
      partial(x, sr, 196, 0.3, 0.05);
      biquad(x, sr, 'hp', 80, 0.7);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 20);
    }],
    arrowWhizz: [0.32, function (sr) {                             // an arrow in flight: Doppler-falling band + a faint whistle
      const d = 0.32, x = buf(sr, d), r = rng(95);
      for (let i = 0; i < x.length; i++) x[i] = r();
      biquad(x, sr, 'bp', 2400, 4, 900);
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= t < 0.6 * d ? t / (0.6 * d) : (d - t) / (0.4 * d); }
      normalize(x, 0.6);
      partial(x, sr, 3200, 0.05, 0.3, 0, 2600, 0.1);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 10);
    }],
    arrowThunk: [0.1, function (sr) {                              // the arrow lands in wood / straw
      const x = drum(sr, 0.1, 260, 180, 0.01, 0.02, { lp: 3000, tau: 0.004, g: 0.7 }, 96);
      partial(x, sr, 900, 0.3, 0.015);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 10);
    }],
    silk: [0.5, function (sr) {                                    // a robe swish (the queen)
      const x = noiseBurst(sr, 0.5, 10, 97, [['bp', 3500, 1.2, 2000]]);
      for (let i = 0; i < x.length; i++) x[i] *= Math.pow(Math.sin(Math.PI * (i / sr) / 0.5), 1.5);
      return fadeOut(fadeIn(x, sr, 1.5), sr, 10);
    }],
    dieTick: [0.025, function (sr) {                               // the resin d20 flips one face
      const x = buf(sr, 0.025);
      partial(x, sr, 2400, 1, 0.004); partial(x, sr, 3700, 0.5, 0.003);
      mix(x, noiseBurst(sr, 0.02, 0.003, 101, [['hp', 3000, 0.7]]), 0.4, 0, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 6);
    }],
    dieClack: [0.07, function (sr) {                               // the die bounces on the table
      const x = buf(sr, 0.07);
      partial(x, sr, 1750, 1, 0.012); partial(x, sr, 2650, 0.5, 0.008); partial(x, sr, 4100, 0.25, 0.005);
      mix(x, drum(sr, 0.07, 300, 240, 0.005, 0.015), 0.35, 0, sr);
      mix(x, noiseBurst(sr, 0.02, 0.004, 102, [['hp', 2500, 0.7]]), 0.5, 0, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 8);
    }],
    dieTeeter: [0.45, function (sr) {                              // the held breath while the die rocks on an edge
      const d = 0.45;
      const env = function (t) { return Math.min(1, t / 0.08) * (0.25 + 0.75 * t / d) * (1 - 0.35 * (0.5 + 0.5 * Math.cos(TAU * 4.4 * t))); };
      const x = tone(sr, d, function (t) { return 196 * Math.pow(2, (t / d) * 3 / 12); }, [1, 0, 0.3], env);
      normalize(x, 0.8);
      mix(x, breath(sr, d, 1800, 3200, 103, 1.2, env), 0.15, 0, sr);
      return fadeOut(fadeIn(x, sr, 2), sr, 40);
    }],
    charge: [2.0, function (sr) {                                  // the HOLD hum: pitch follows the ring's triangle wave (loops)
      const fill = function (t) { const u = t % 2; return u < 1 ? u : 2 - u; };
      const x = tone(sr, 2.0, function (t) { return 330 * Math.pow(2, fill(t)); }, [1, 0.25], function () { return 1; });
      normalize(x, 0.8);
      mix(x, breath(sr, 2.0, 2000, 2000, 121, 2, function () { return 1; }), 0.05, 0, sr);
      return fadeOut(fadeIn(x, sr, 10), sr, 20);          // the short dip at the loop point sits where the ring turns
    }],
    impactBody: [0.2, function (sr) {                              // a body blow
      const x = drum(sr, 0.2, 92, 48, 0.02, 0.06, { lp: 1600, tau: 0.01, g: 0.9 }, 104);
      mix(x, noiseBurst(sr, 0.05, 0.012, 105, [['bp', 2600, 0.9]]), 0.55, 0, sr);
      partial(x, sr, 61, 0.5, 0.09);
      return fadeOut(fadeIn(x, sr, 1), sr, 15);
    }],
    shieldClang: [0.7, function (sr) {                             // 🛡 an iron plate takes the blow
      const x = buf(sr, 0.7);
      mix(x, noiseBurst(sr, 0.012, 0.003, 106, [['hp', 2500, 0.7]]), 0.7, 0, sr);
      bellPartials(x, sr, [[392, 1, 0.42], [1012, 0.55, 0.30], [1019, 0.30, 0.30], [1790, 0.42, 0.22], [2650, 0.28, 0.16], [3470, 0.18, 0.11]]);
      mix(x, drum(sr, 0.1, 160, 120, 0.01, 0.03), 0.35, 0, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 30);
    }],
    woundDrip: [0.26, function (sr) {                              // 🩸 two drops
      const x = buf(sr, 0.26);
      partial(x, sr, 820, 1, 0.035, 0, 1650, 0.012);
      mix(x, noiseBurst(sr, 0.02, 0.01, 107, [['lp', 600, 0.7]]), 0.3, 0, sr);
      partial(x, sr, 1000, 0.45, 0.03, 0.13, 1900, 0.012);
      return fadeOut(fadeIn(x, sr, 1), sr, 15);
    }],
    confettiPop: [0.6, function (sr) {                             // the winner's confetti: pop, paper clicks, whoosh
      const x = buf(sr, 0.6), r = rng(109);
      mix(x, drum(sr, 0.06, 200, 90, 0.008, 0.018), 0.7, 0, sr);
      mix(x, noiseBurst(sr, 0.03, 0.006, 108, [['hp', 1200, 0.7]]), 1, 0, sr);
      for (let k = 0; k < 12; k++) partial(x, sr, 5200 + 1500 * (r() + 1) / 2, 0.22 * (1 - k / 12) + 0.04, 0.003, 0.04 + 0.5 * Math.pow(k / 12, 1.4));
      mix(x, noiseBurst(sr, 0.4, 0.12, 110, [['bp', 2500, 0.8]]), 0.2, 0, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 40);
    }],
    clockTick: [0.03, function (sr) {                              // the last ten seconds
      const x = buf(sr, 0.03);
      partial(x, sr, 1000, 0.6, 0.006);
      mix(x, noiseBurst(sr, 0.015, 0.003, 111, [['hp', 2500, 0.7]]), 0.3, 0, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 6);
    }],
    // ===== V3 "Brawl" (docs/V3-mechanics.md §11): weather, phases, the telegraph ticks =====
    wxRain: [1.2, function (sr) {                                  // lp 2.5 kHz noise, 1.2 s, with a few drops
      const x = noiseBurst(sr, 1.2, 10, 131, [['lp', 2500, 0.7], ['hp', 300, 0.7]]), r = rng(132);
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= Math.min(1, t / 0.25) * Math.min(1, (1.2 - t) / 0.4); }
      normalize(x, 0.5);
      for (let k = 0; k < 9; k++) partial(x, sr, 1500 + 900 * (r() + 1) / 2, 0.18, 0.012, 0.1 + 0.11 * k);
      return fadeOut(fadeIn(x, sr, 5), sr, 60);
    }],
    wxThunder: [1.46, function (sr) {                              // hp 3 kHz crack (60 ms), then a 1.4 s lp 120 Hz rumble
      const x = buf(sr, 1.46);
      mix(x, noiseBurst(sr, 0.06, 0.02, 133, [['hp', 3000, 0.7]]), 1, 0, sr);
      const rb = noiseBurst(sr, 1.4, 0.45, 134, [['lp', 120, 0.9], ['lp', 160, 0.7]]);
      for (let i = 0; i < rb.length; i++) rb[i] *= Math.min(1, (i / sr) / 0.08);
      normalize(rb, 0.9); mix(x, rb, 1, 0.05, sr);
      return fadeOut(fadeIn(x, sr, 1), sr, 120);
    }],
    wxQuake: [0.7, function (sr) {                                 // 38–55 Hz sine wobble, 700 ms
      const env = function (t) { return Math.min(1, t / 0.06) * Math.min(1, (0.7 - t) / 0.25); };
      const x = tone(sr, 0.7, function (t) { return 46 + 8.5 * Math.sin(TAU * 7 * t); }, [1, 0.35, 0.12], env);
      mix(x, noiseBurst(sr, 0.5, 0.2, 135, [['lp', 200, 0.7]]), 0.5, 0, sr);
      return fadeOut(fadeIn(x, sr, 3), sr, 80);
    }],
    wxWind: [1.0, function (sr) {                                  // band-pass sweep 400 → 1200 Hz, 1 s
      const x = noiseBurst(sr, 1.0, 10, 136, [['bp', 400, 1.6, 1200]]);
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= Math.sin(Math.PI * t); }
      return fadeOut(fadeIn(x, sr, 5), sr, 40);
    }],
    wxWave: [0.9, function (sr) {                                  // lp swell, 900 ms
      const x = noiseBurst(sr, 0.9, 10, 137, [['lp', 700, 0.8, 1800], ['hp', 80, 0.7]]);
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= Math.pow(Math.sin(Math.PI * Math.min(1, t / 0.9)), 1.5); }
      return fadeOut(fadeIn(x, sr, 5), sr, 40);
    }],
    wxFog: [1.5, function (sr) {                                   // a soft pad, 1.5 s
      const env = function (t) { return Math.min(1, t / 0.5) * Math.min(1, (1.5 - t) / 0.6); };
      const x = tone(sr, 1.5, function () { return 220; }, [1, 0.3, 0.15], env, { rate: 4.2, depth: 0.006 });
      mix(x, tone(sr, 1.5, function () { return 329.6; }, [0.7, 0.2], env), 0.7, 0, sr);
      mix(x, breath(sr, 1.5, 900, 1200, 138, 1.5, env), 0.25, 0, sr);
      return fadeOut(fadeIn(x, sr, 8), sr, 80);
    }],
    taikoTrio: [0.9, function (sr) {                               // the Brawl: three taiko strokes
      const x = buf(sr, 0.9);
      [0, 0.18, 0.36].forEach(function (t0, k) { mix(x, drum(sr, 0.5, 120, 62, 0.02, 0.16, { lp: 900, tau: 0.012, g: 0.8 }, 140 + k), k === 2 ? 1 : 0.8, t0, sr); });
      return fadeOut(fadeIn(x, sr, 1), sr, 60);
    }],
    warnTick: [0.26, function (sr) {                               // the telegraph: two 880 Hz ticks
      const x = buf(sr, 0.26);
      partial(x, sr, 880, 0.8, 0.02); partial(x, sr, 1760, 0.2, 0.01);
      partial(x, sr, 880, 0.8, 0.02, 0.14); partial(x, sr, 1760, 0.2, 0.01, 0.14);
      return fadeOut(fadeIn(x, sr, 1), sr, 20);
    }]
    // ===== /V3 "Brawl" =====
  };
  const PRIM_LEVEL = {                       // loudness after peak normalisation (kept gentle: nothing shrill is loud)
    tap: 0.4, land: 0.7, cardLift: 0.45, spirit: 0.4, crown: 0.45, heartBreak: 0.45, whoosh: 0.45, stamp: 0.85,
    hyoshigi: 0.55, taikoDon: 0.85, taikoBig: 1, koto: 0.6, katana: 0.6, wood: 0.4, steel: 0.5, shaku: 0.45, shakuLong: 0.42, rin: 0.45, gong: 0.9,
    tablaNa: 0.6, tablaTin: 0.4, bayan: 0.8, tablaDha: 0.9, sitar: 0.6, ghungroo: 0.3, whooshUp: 0.45, trumpet: 0.6, manjira: 0.4,
    bansuri: 0.45, bansuriLong: 0.42, conch: 0.6, ghanta: 0.45,
    stepSoft: 0.8, stepLight: 0.6, stomp: 0.95, tread: 0.95, hoof: 0.8, snort: 0.5, eleStomp: 0.95, bowTwang: 0.8, arrowWhizz: 0.6,
    arrowThunk: 0.75, silk: 0.35, dieTick: 0.7, dieClack: 0.85, dieTeeter: 0.5, charge: 0.5, impactBody: 0.95, shieldClang: 0.9,
    woundDrip: 0.7, confettiPop: 0.8, clockTick: 0.6, wheelWhoosh: 0.5, wheelTick: 0.5, impactPunch: 0.95, crowdRoar: 0.55,
    wxRain: 0.45, wxThunder: 0.9, wxQuake: 0.9, wxWind: 0.45, wxWave: 0.55, wxFog: 0.4, taikoTrio: 0.9, warnTick: 0.45   // V3 "Brawl"
  };
  const CACHE = {};
  // ------------------------------------------------------------------ V3 battle cries: one formant synth, 45+ voices (V3 Appendix C.3)
  /** voice data lives in BC.data (ROSTER[army][slot].voice, CRIES[id].voice, CRY_CLASS); Node loads data.js on demand */
  function DATA() {
    if (BC.data) return BC.data;
    if (typeof module === 'object' && typeof require === 'function') { try { const m = require('./data.js'); if (m && m.data) return m.data; } catch (e) { /* no data */ } }
    return null;
  }
  function voiceOf(id) {
    if (!id) return null;
    if (typeof id === 'object') return id;
    const D = DATA();
    return D && D.voiceFor ? D.voiceFor(id) : null;
  }
  const VTYPE = {                    // formant scale, breath, vibrato rate / depth, jitter, base f0 of the grunt prims
    man:   { fs: 1.00, br: 0.08, vr: 5.5, vd: 0.030, jit: 0.020, base: 120 },
    old:   { fs: 0.97, br: 0.20, vr: 6.5, vd: 0.045, jit: 0.035, base: 104 },
    woman: { fs: 1.17, br: 0.10, vr: 5.5, vd: 0.025, jit: 0.015, base: 225 },
    boy:   { fs: 1.25, br: 0.10, vr: 6.0, vd: 0.020, jit: 0.015, base: 260 },
    giant: { fs: 0.92, br: 0.12, vr: 4.5, vd: 0.030, jit: 0.030, base: 88 }
  };
  const VOWEL = { a: [730, 1090, 2440], e: [530, 1840, 2480], i: [270, 2290, 3010], o: [570, 840, 2410], u: [300, 870, 2240] };
  const FQ = [8, 12, 14], FG = [1, 0.5, 0.25];
  function hash32s(str) { let h = 0x811C9DC5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  /** a syllable → { on (onset class), v0, v1 (vowels; a glide when they differ), tail ('n' hum) } */
  function parseSyl(syl) {
    const m = /^([^aeiou]*)([aeiou]+)([^aeiou]*)$/.exec(syl);
    if (!m) return { on: syl === 'n' || syl === 'ng' || syl === 'm' ? 'hum' : onsetClass(syl), v0: 'u', v1: 'u', hum: true, tail: false };
    const vs = m[2];
    return { on: onsetClass(m[1]), v0: vs[0], v1: vs[vs.length - 1], hum: false, tail: /^(n|ng|m)$/.test(m[3]) };
  }
  function onsetClass(c) {
    if (!c) return null;
    if (c === 'dh' || c === 'bh') return 'gdb';
    if (c === 'pt') return 'ktp';
    if (c === 'tr' || c === 'mr') return 'r';
    if (c === 'ch' || c === 'j' || c === 'ts' || c === 'q') return 'chj';
    if (c === 'sh' || c === 'x') return 'sh';
    if (c === 's' || c === 'z' || c === 'f') return 's';
    if (c === 'ng' || c === 'm' || c === 'n') return 'hum';
    const k = c[c.length - 1];
    if ('ktpc'.indexOf(k) >= 0) return 'ktp';
    if ('gdb'.indexOf(k) >= 0) return 'gdb';
    if (k === 'h') return 'h';
    if (k === 'r') return 'r';
    if ('lvwy'.indexOf(k) >= 0) return 'glide:' + k;
    return null;
  }
  const ONSET_SEC = { ktp: 0.025, gdb: 0.05, chj: 0.05, s: 0.12, sh: 0.11, h: 0.04, r: 0, hum: 0.06 };
  function onsetSec(on) { return !on ? 0 : (/^glide/.test(on) ? 0.04 : (ONSET_SEC[on] || 0)); }
  /** pure render: cryRender(voice | id, sr = 22050) → { data: Float32Array, lastAt } (deterministic, ≤ 1.4 s, peak .9) */
  function cryRender(voice, sr, seedId) {
    const id = typeof voice === 'string' ? voice : (seedId || null);   // V52:speed — seedId: the same render from a resolved voice (worker)
    const v = voiceOf(voice);
    if (!v) return null;
    sr = sr || 22050;
    const T = VTYPE[v.type] || VTYPE.man, syl = String(v.syl || 'a').split(/\s+/).filter(Boolean), N = syl.length;
    const P = syl.map(parseSyl);
    const rise = v.rise != null ? v.rise : 0.20, fall = v.fall != null ? v.fall : 0.25;
    const vd = v.vib != null ? v.vib : T.vd, br = v.breath != null ? v.breath : T.br, rough = v.rough || 0;
    let len = v.len || 1;
    const total = function (L) {
      let t = 0;
      for (let k = 0; k < N; k++) t += onsetSec(P[k].on) + (k < N - 1 ? 0.22 : 0.38) * L + (P[k].tail ? 0.06 : 0) + (k < N - 1 ? 0.09 * L : 0);
      return t + 0.08;
    };
    while (total(len) > 1.38 && len > 0.3) len *= 0.95;            // trim len so the cry fits 1.4 s
    const dur = Math.min(1.4, total(len));
    const x = buf(sr, dur), seed = hash32s(id || (v.type + v.f0 + v.syl)), nr = rng(seed), ar = rng(seed + 1), cr = rng(seed + 2);
    let jn = 0, ph = 0, ph2 = 0, t0 = 0, lastAt = 0;
    const jA = 1 - Math.exp(-TAU * 20 / sr), hp = { x1: 0, y1: 0 }, hpA = Math.exp(-TAU * 1500 / sr);
    for (let k = 0; k < N; k++) {
      const p = P[k], last = k === N - 1, hes = v.hes && k === 0;
      if (last) lastAt = t0;
      const on = onsetSec(p.on), d = (last ? 0.38 : 0.22) * len, f0 = v.f0 * ((v.steps && v.steps[k]) || 1) * (hes ? 0.9 : 1);
      const fl = hes ? 0.4 : fall, rs = last ? rise * 1.2 : rise, gk = (hes ? 0.5 : 1) * (last ? 1.41 : 1);
      const fsA = (VOWEL[p.v0] || VOWEL.a).map(function (f) { return f * T.fs; }), fsB = (VOWEL[p.v1] || VOWEL.a).map(function (f) { return f * T.fs; });
      const glideIn = /^glide:/.test(p.on) ? (/[ly]/.test(p.on) ? VOWEL.i : VOWEL.u).map(function (f) { return f * T.fs; }) : null;
      // 1) consonant onset (before the vowel)
      const s0 = Math.round(t0 * sr), onN = Math.round(on * sr);
      if (onN > 0 && p.on) {
        let c = null;
        if (p.on === 'ktp') c = noiseBurst(sr, on, 0.012, cr() * 1e6 >>> 0, [['bp', 3000, 1]]);
        else if (p.on === 'gdb') { c = noiseBurst(sr, 0.02, 0.008, cr() * 1e6 >>> 0, [['bp', 1500, 1]]); const bz = buf(sr, on); for (let i = 0; i < bz.length; i++) bz[i] = Math.sin(TAU * f0 * i / sr) * 0.5; biquad(bz, sr, 'lp', 400, 0.7); mix(bz, c, 1, 0, sr); c = bz; }
        else if (p.on === 'chj') c = noiseBurst(sr, on, 0.03, cr() * 1e6 >>> 0, [['bp', 3000, 2]]);
        else if (p.on === 's') c = noiseBurst(sr, on, 0.06, cr() * 1e6 >>> 0, [['hp', 4500, 0.7]]);
        else if (p.on === 'sh') c = noiseBurst(sr, on, 0.06, cr() * 1e6 >>> 0, [['bp', 2500, 1.5]]);
        else if (p.on === 'h') c = noiseBurst(sr, on, 10, cr() * 1e6 >>> 0, [['bp', fsA[1], 1]]);
        else if (p.on === 'hum') { c = buf(sr, on); for (let i = 0; i < c.length; i++) c[i] = Math.sin(TAU * f0 * i / sr) + 0.3 * Math.sin(TAU * 2 * f0 * i / sr); biquad(c, sr, 'lp', 300, 0.7); }
        if (c) { normalize(c, 0.35); for (let i = 0; i < c.length; i++) { const u = i / c.length; c[i] *= Math.min(1, u * 8) * Math.min(1, (1 - u) * 6); } mix(x, c, 1, t0, sr); }
      }
      // 2) the voiced vowel: source → 3 formant bandpasses → growl → envelope
      const vs = s0 + onN, n = Math.round(d * sr), src = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / sr, u = t / d;
        let f = f0 * (1 + rs * Math.min(1, u / 0.3)) * (u > 0.7 ? 1 - fl * (u - 0.7) / 0.3 : 1);
        f *= 1 + vd * Math.sin(TAU * T.vr * (t0 + t)) * Math.min(1, t / 0.08);
        jn += jA * (nr() - jn); f *= 1 + T.jit * jn * 4;
        const dt = f / sr; ph += dt; if (ph >= 1) ph -= 1;
        let saw = 2 * ph - 1;
        if (ph < dt) { const q = ph / dt; saw -= q + q - q * q - 1; } else if (ph > 1 - dt) { const q = (ph - 1) / dt; saw -= q * q + q + q + 1; }
        ph2 += dt / 2; if (ph2 >= 1) ph2 -= 1;
        const sub = (ph2 < 0.5 ? 1 : -1) * rough * 0.3;
        const a = ar(), hpY = hpA * (hp.y1 + a - hp.x1); hp.x1 = a; hp.y1 = hpY;
        src[i] = saw + sub + hpY * br * 2.2;
      }
      const vow = new Float32Array(n);
      for (let k2 = 0; k2 < 3; k2++) {
        const c = src.slice(), fA = glideIn ? glideIn[k2] : fsA[k2];
        biquad(c, sr, 'bp', fA, FQ[k2], glideIn ? fsA[k2] : fsB[k2]);
        for (let i = 0; i < n; i++) vow[i] += c[i] * FG[k2];
      }
      if (p.hum) biquad(vow, sr, 'lp', 600, 0.7);
      for (let i = 0; i < n; i++) {
        const t = i / sr, u = t / d;
        let e = Math.min(1, t / 0.015) * Math.min(1, (d - t) / 0.06) * (1 + 0.3 * Math.sin(Math.PI * u)) * gk;
        if (p.on === 'r' && t < 0.02) e *= 0.3;
        e *= 1 - rough * 0.35 * (0.5 + 0.5 * Math.sin(TAU * 28 * t));
        const j = vs + i;
        if (j < x.length) x[j] += vow[i] * e * 4;
      }
      let tEnd = on + d;
      // 3) a trailing n / ng: a 60 ms hum
      if (p.tail) {
        const h = buf(sr, 0.06);
        for (let i = 0; i < h.length; i++) h[i] = (Math.sin(TAU * f0 * i / sr) + 0.3 * Math.sin(TAU * 2 * f0 * i / sr)) * (1 - i / h.length);
        biquad(h, sr, 'lp', 300, 0.7); normalize(h, 0.3);
        mix(x, h, 1, t0 + tEnd, sr);
        tEnd += 0.06;
      }
      t0 += tEnd + (last ? 0 : 0.09 * len);
    }
    normalize(x, 0.9); fadeIn(x, sr, 3); fadeOut(x, sr, 20);
    return { data: x, lastAt };
  }
  const CRY_CACHE = {};
  /** cached render of a cry / grunt prim name ('cry:<id>', 'grunt:<type>:ha|uh') at sr */
  function dynPrim(name, sr) {
    const key = name + '@' + sr;
    if (CRY_CACHE[key]) return CRY_CACHE[key];
    let r = null;
    if (name.indexOf('cry:') === 0) r = cryRender(name.slice(4), sr);
    else if (name.indexOf('grunt:') === 0) {
      const q = name.split(':'), T = VTYPE[q[1]] || VTYPE.man, ha = q[2] === 'ha';
      r = cryRender({ type: q[1], f0: T.base, syl: ha ? 'ha' : 'u', rough: 0.2, len: (ha ? 0.16 : 0.14) / 0.38, rise: ha ? 0.3 : 0, fall: ha ? 0.1 : 0.5 }, sr);
    }
    if (r) CRY_CACHE[key] = r;
    return r;
  }
  function cryInfo(id) { const r = dynPrim('cry:' + id, 22050); return r ? { lastAt: r.lastAt, sec: r.data.length / 22050 } : null; }
  /** the army whose echo a voice uses: the id prefix (roster), else campaign enemy region */
  function voiceArmy(id, o) {
    if (o && (o.army === 'maurya' || o.army === 'tokugawa')) return o.army;
    const p = String(id || '').split('.')[0];
    return p === 'maurya' || p === 'nanda' || p === 'legend' || p === 'kalinga' ? 'maurya' : 'tokugawa';
  }
  /** grunt prim + rate for a voice (each character keeps their own pitch) */
  function grunt(id, kind) {
    const v = voiceOf(id) || { type: 'man', f0: 120 }, T = VTYPE[v.type] || VTYPE.man;
    return ['grunt:' + (VTYPE[v.type] ? v.type : 'man') + ':' + kind, Math.max(0.8, Math.min(1.25, v.f0 / T.base))];
  }

  function renderPrim(name, sr) {
    const key = name + '@' + sr;
    if (CACHE[key]) return CACHE[key];
    const p = PRIMS[name];
    if (!p) { const d = dynPrim(name, sr); return d ? d.data : null; }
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
    riposte: [60, 40, 60], outcome: 35,
    gaitPeople: 10, gaitPawn: 6, gaitQueen: [4, 20, 4, 20, 4], gaitRook: [25, 60, 25], gaitKing: [30, 80, 30], gaitHorse: [8, 30, 8, 30, 12],
    gaitElephant: [40, 50, 40], gaitArcher: 10, block: 30, wound: 20, confetti: [10, 30, 10]
  };
  // ------------------------------------------------------------------ V3 gaits (point 5): pure, testable
  /** gait(o) → 'elephant' | 'camel' | 'horse' | 'archer' | 'rook' | 'king' | 'queen' | 'pawn' | 'people' (o = {cls, art, army}) */
  function gait(o) {
    o = o || {};
    const art = o.art || (o.piece && (o.piece.art || (o.piece.persona && o.piece.persona.art) || o.piece.skin)) || '';
    const cls = o.cls || (o.piece && o.piece.cls);
    if (cls === 'N') return /elephant/.test(art) ? 'elephant' : /camel/.test(art) ? 'camel' : 'horse';
    if (cls === 'B') return 'archer';
    if (cls === 'R') return 'rook';
    if (cls === 'K') return 'king';
    if (cls === 'Q') return 'queen';
    if (cls === 'P') return 'pawn';
    return 'people';
  }
  const GAIT_HAPTIC = { people: 'gaitPeople', pawn: 'gaitPawn', queen: 'gaitQueen', rook: 'gaitRook', king: 'gaitKing', horse: 'gaitHorse',
    camel: 'gaitHorse', elephant: 'gaitElephant', archer: 'gaitArcher' };
  function clampN(x, a, b) { return Math.max(a, Math.min(b, x)); }
  /** the move cue's voices (Appendix E §3.1 + army tints §3.3); ≤ 12 voices; the landing lands at t = D */
  function moveVoices(o, r) {
    const g = gait(o), M = A(o) === 'maurya', ar = M ? 0.94 : 1;
    const D = o.dur != null ? Math.max(0.05, o.dur / 1000) : 0.46;
    const j = function () { return 0.96 + 0.08 * r(); };
    const notes = MOVE_NOTES[A(o)], pl = [pluck(o), D, 0.30, st(notes[Math.floor(r() * notes.length)])];
    const steps = [], extra = [];
    let land;
    if (g === 'people') {
      const n = clampN(Math.round(D / 0.11), 3, 5);
      for (let k = 0; k < n; k++) steps.push(['stepSoft', k * D / n, k % 2 ? 0.45 : 0.55, (k % 2 ? 1.06 : 1) * j() * ar]);
      land = ['stepSoft', D, 0.7, 0.92 * ar];
    } else if (g === 'pawn') {
      const n = clampN(Math.round(D / 0.07), 4, 6);
      for (let k = 0; k < n; k++) steps.push(['stepLight', k * D / n, k % 2 ? 0.65 : 0.5, (k % 2 ? 1.18 : 1.10) * ar]);
      land = ['stepLight', D, 0.7, 1.0 * ar];
      extra.push(M ? ['tablaTin', D, 0.30, 1] : ['wood', D, 0.25, 1]);
    } else if (g === 'queen') {
      const n = clampN(Math.round(D / 0.045), 6, 12);
      for (let k = 0; k < n; k++) steps.push(['stepLight', k * D / n, k % 2 ? 0.35 : 0.45, (k % 2 ? 1.32 : 1.25) * ar]);
      land = ['stepLight', D, 0.5, 1.15 * ar];
      extra.push(['silk', 0, 0.35, clampN(0.5 / D, 0.8, 1.25)]);
      if (M) extra.push(['ghungroo', 0, 0.35, 1], ['ghungroo', D * 0.5, 0.35, 1]); else extra.push(['shaku', D * 0.4, 0.15, 1.12]);
    } else if (g === 'rook') {
      const n = D <= 0.42 ? 2 : 3;
      for (let k = 0; k < n; k++) steps.push(['stomp', k * D / n, k === 1 ? 0.9 : 1, (0.96 + 0.08 * r()) * ar]);
      land = ['stomp', D, 1.0, 0.9 * ar];
      extra.push(M ? ['bayan', D, 0.35, 0.9] : ['taikoDon', D, 0.35, 0.8]);
    } else if (g === 'king') {
      steps.push(['tread', 0, 1, 1 * ar], ['tread', D * 0.5, 0.9, 0.97 * ar]);
      land = ['tread', D, 0.8, 0.9 * ar];
      extra.push([bell(o), D, 0.18, 1]);
    } else if (g === 'horse' || g === 'camel') {
      const cm = g === 'camel', gap = (cm ? 1.3 : 1) * D / 0.46;
      [0, 0.07, 0.14, 0.26, 0.33, 0.40].forEach(function (t, k) {
        if (t * gap < D) steps.push(['hoof', t * gap, [0.6, 0.7, 1][k % 3], [1.04, 0.97, 0.92][k % 3] * (cm ? 0.85 : 1) * ar]);
      });
      land = ['hoof', D, 0.8, 0.9 * (cm ? 0.85 : 1) * ar];
      if (r() < 0.25) extra.push(['snort', D, 0.35, 1]);
    } else if (g === 'elephant') {
      steps.push(['eleStomp', 0, 1, 0.95 * ar], ['eleStomp', D * 0.55, 0.9, 1.0 * ar]);
      land = ['eleStomp', D, 0.7, 0.9 * ar];
      if (o.first || r() < 0.34) extra.push(['trumpet', D * 0.25, 0.55, 0.94 + 0.12 * r()]);
      if (M) extra.push(['ghungroo', 0, 0.25, 1]);
      extra.push(M ? ['bayan', D, 0.35, 0.9] : ['taikoDon', D, 0.35, 0.8]);
    } else {   // archer: two soft steps + bow twang + arrow whizz; landing = the arrow's thunk
      steps.push(['stepSoft', 0, 0.45, j() * ar], ['stepSoft', D * 0.5, 0.45, j() * ar]);
      extra.push(['bowTwang', 0, 0.7, 1], ['arrowWhizz', 0.03, 0.5, clampN(0.32 / D, 0.8, 1.3)]);
      land = ['arrowThunk', D, 0.7, 1];
    }
    if (o.reduced || D < 0.25) {          // "short": the gait's signature voice + the landing (+ the tint pluck)
      const first = (g === 'archer' ? ['bowTwang', 0, 0.7, 1] : steps[0]) || land;
      return [[first[0], 0, first[2], first[3]], [land[0], 0.08, land[2], land[3]], [pl[0], 0.08, pl[2], pl[3]]];
    }
    const room = Math.max(2, 12 - 2 - extra.length);       // ≤ 12 voices: thin out the footsteps evenly (first and last kept)
    let sts = steps;
    if (sts.length > room) { const n = sts.length; sts = []; for (let i = 0; i < room; i++) sts.push(steps[Math.round(i * (n - 1) / (room - 1))]); }
    return sts.concat(extra.slice(0, 12 - 2 - sts.length), [land, pl]);
  }
  /** a battle cry: main voice + tail (echo, the army answering the last syllable, conch, trumpet) — Appendix C.3 "Cue cry" */
  function cryVoices(id, o, gain, at) {
    if (!id) return [];
    const info = cryInfo(id);
    if (!info) return [];
    const v = voiceOf(id) || {}, g = gain == null ? 0.55 : gain, t0 = at || 0;
    const tails = [].concat(o && o.tail ? o.tail : (v.tail || 'echo'));
    const out = [['cry:' + id, t0, g, 1]];
    const la = info.lastAt;
    if (tails.indexOf('army') >= 0) {
      [[0.02, 0.97], [0.035, 1.03], [0.05, 0.985], [0.06, 1.015]].forEach(function (q) { out.push(['cry:' + id, t0 + la + q[0], 0.3 * g / 0.55, q[1], la]); });
    } else if (tails.indexOf('echo') >= 0 || !tails.length) {
      if (voiceArmy(id, o) === 'maurya') out.push(['cry:' + id, t0 + 0.06, 0.11 * g / 0.55, 1]);
      else out.push(['cry:' + id, t0 + 0.09, 0.14 * g / 0.55, 1]);
    }
    if (tails.indexOf('conch') >= 0) out.push(['conch', t0 + la + 0.25, 0.45, 1]);
    if (tails.indexOf('trumpet') >= 0) out.push(['trumpet', t0 + la + 0.2, 0.5, 1]);
    return out;
  }
  function tintTick(o) { return A(o) === 'maurya' ? 'tablaTin' : 'wood'; }

  /** cue → { v(o, r) → [[prim, t (s), gain, rate, offset?]], h: default haptic (or h(o)) }. o = {army, cls, …}; r() uniform [0, 1) */
  /** V4 §3.7: the defender's die sounds 3 semitones lower */
  function dieRole(o) { return o && o.role === 'def' ? Math.pow(2, -3 / 12) : 1; }
  const CUES = {
    // ---- REDESIGN §8 cue names
    select: { v: function (o) { return A(o) === 'maurya' ? [['tablaNa', 0, 1, 1]] : [['hyoshigi', 0, 1, 1]]; }, h: 'select' },
    move: { v: moveVoices, h: function (o) { return GAIT_HAPTIC[gait(o)] || 'move'; } },
    attack: { v: function (o) {
      if (o.cls === 'B') return [['bowTwang', 0, 1, 1], ['arrowWhizz', 0.03, 0.8, 1], ['arrowThunk', 0.30, 0.8, 1]];
      if (A(o) === 'maurya') return o.cls === 'N' ? [['trumpet', 0, 1, 1], ['ghungroo', 0.02, 0.5, 1]] : [['ghungroo', 0, 0.8, 1], ['whooshUp', 0.02, 1, 1]];
      return [['katana', 0, 1, 1]];
    } },
    tick: { v: function (o, r) { return A(o) === 'maurya' ? [['tablaTin', 0, 0.9, 0.96 + 0.08 * r()]] : [['wood', 0, 0.9, 0.94 + 0.12 * r()]]; } },
    land: { v: function () { return [['land', 0, 1, 1]]; }, h: 'land' },
    // V41 (N3): the battle impact family is the v2 mix again — one clean army drum / steel / flute per outcome; the
    // synthetic voice layers (victim grunts) only when Battle cries are On (default Off).
    hit: { v: function (o) {
      const M = A(o) === 'maurya', d = M ? 'tablaDha' : 'taikoBig';
      const g0 = o.soft ? 0.6 : 1, r0 = o.soft ? 1.12 : 1;                          // V4: graze = soft (same v2 drum)
      const out = [[d, 0, g0, r0]];                                                // v2 hit
      if (o.heavy) out.push([M ? 'bayan' : 'taikoDon', 0.075, 0.55, 0.9]);         // heavy blow: a second, lower v2 drum
      if (o.victim && S.cries) { const g = grunt(o.victim, 'uh'); out.push([g[0], 0.02, 0.35 * g0, g[1]]); }
      return out;
    }, h: 'hit' },
    clash: { v: function (o) {                                                     // v2 clash
      return A(o) === 'maurya' ? [['manjira', 0, 1, 1], ['manjira', 0.05, 0.8, 1.04]] : [['steel', 0, 1, 1], ['steel', 0.06, 0.8, 1.03]];
    }, h: 'clash' },
    miss: { v: function (o) {                                                      // v2 miss (+ the plate when a block is asked for)
      const out = [A(o) === 'maurya' ? ['bansuri', 0, 1, 1] : ['shaku', 0, 1, 1]];
      if (o.block) out.push(['shieldClang', 0, 0.6, A(o) === 'maurya' ? 0.9 : 1]);
      return out;
    } },
    crit: { v: function (o) {                                                      // v2 crit
      let out;
      if (A(o) === 'maurya') {
        out = [['conch', 0, 1, 1]];
        [0, 4, 7, 12].forEach(function (n, k) { out.push(['sitar', 0.16 + k * 0.03, 0.6, st(n)]); });
      } else {
        out = [['taikoBig', 0, 1, 1]];
        [0, 1, 5, 7, 8, 12].forEach(function (n, k) { out.push(['koto', 0.04 + k * 0.045, 0.55 + 0.05 * k, st(n)]); });
        out.push(['rin', 0.34, 0.6, 1]);
      }
      if (o.victim && S.cries) { const g = grunt(o.victim, 'uh'); out.push([g[0], 0.02, 0.4, g[1]]); }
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
      out.push(['impactPunch', 0.03, 0.35, 1], ['crowdRoar', 0.12, 0.45, A(o) === 'maurya' ? 1.06 : 1]);   // the crowd roars
      return out;
    }, h: 'ko' },
    armour: { v: function (o) { return A(o) === 'maurya' ? [['ghanta', 0, 1, 1], ['gong', 0, 0.35, 1.12]] : [['gong', 0, 1, 1]]; }, h: 'armour' },
    turn: { v: function (o) { return A(o) === 'maurya' ? [['tablaNa', 0, 0.3, 1], ['tablaTin', 0.06, 0.3, 1]] : [['shaku', 0, 0.22, 1]]; } },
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
      if (o.voice && S.cries) cryVoices(o.voice, { army: o.army, tail: 'army' }, 0.5, 1.1).forEach(function (v) { out.push(v); });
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
    // battle wheel: spin-up swirl, a click per sector (pitch walks a little), the stop clunk, a whiff on a miss
    wheelSpin: { v: function () { return [['wheelWhoosh', 0, 1, 1], ['whooshUp', 0.04, 0.35, 1.2]]; } },
    wheelTick: { v: function () { WT = (WT + 1) % 5; return [['wheelTick', 0, 0.55, 0.92 + 0.05 * WT]]; } },
    wheelStop: { v: function (o) { return [['wheelTick', 0, 1, 0.7], ['impactPunch', 0.015, 0.45, 1.5], [A(o) === 'maurya' ? 'tablaTin' : 'hyoshigi', 0.03, 0.4, 1]]; } },
    punch: { v: function (o) { return [['impactPunch', 0, 1, A(o) === 'maurya' ? 1.08 : 1]]; } },
    whiff: { v: function () { return [['whoosh', 0, 0.8, 1.6], ['wheelTick', 0.05, 0.25, 0.6]]; } },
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
    'check-fail': { v: function (o) { const p = pluck(o); return [[p, 0, 0.8, st(7)], [p, 0.12, 0.75, st(1)]]; } },
    // ---- V3 battle screen (§3), cries (§6.2), clock and King's Duel (§3.7)
    cry: { v: function (o) { return cryVoices(o.voice, o, 0.55, 0); } },
    cryWin: { v: function (o) { const g = grunt(o.voice, 'ha'); return [[g[0], 0, 0.8, g[1]]]; } },
    hurt: { v: function (o) {                                                      // V41: Cries Off → a soft v2 drum instead of a voice
      if (!S.cries) return [[A(o) === 'maurya' ? 'bayan' : 'taikoDon', 0.04, 0.5, 0.85]];
      const g = grunt(o.voice, 'uh'); return [[g[0], 0, 0.7, g[1]]];
    } },
    shield: { v: function (o) { const out = [['shieldClang', 0, 1, A(o) === 'maurya' ? 0.9 : 1]]; if (A(o) === 'maurya') out.push(['manjira', 0, 0.15, 1]); return out; }, h: 'block' },
    wound: { v: function () { return [['woundDrip', 0, 0.6, 1]]; }, h: 'wound' },
    charge: { v: function () { return [['charge', 0, 0.22, 1]]; } },
    perfect: { v: function () { return [['spirit', 0, 1, 1.12], ['crown', 0, 0.6, 1]]; } },
    dieTick: { v: function (o) {
      const i = Math.max(0, Math.min(13, o.i == null ? 0 : o.i)), rate = (1.25 - 0.45 * i / 13) * dieRole(o);
      return [['dieTick', 0, 0.5 - 0.22 * i / 13, rate], [tintTick(o), 0, 0.15, rate]];          // V41: quieter
    }, h: 'tick' },
    dieClack: { v: function (o) { const k = Math.max(0, o.k || 0); return [['dieClack', 0, 0.55 * Math.max(0, 1 - k / 5) + 0.08, (1 + 0.03 * k) * dieRole(o)]]; } },
    dieTeeter: { v: function (o) { return [['dieTeeter', 0, 0.3, dieRole(o)]]; } },
    dieTip: { v: function (o) { return [['dieTick', 0, 0.4, 0.7 * dieRole(o)]]; } },
    dieSettle: { v: function (o) { const r = dieRole(o); return [['land', 0, 0.55, r], ['dieClack', 0, 0.6, 0.85 * r], ['dieClack', 0.07, 0.2, 0.95 * r], ['dieClack', 0.12, 0.08, r]]; }, h: 'dieLand' },
    // V4 §3.7: each die leaves the hand with a short whoosh; TAP TO CONTINUE arms with a soft two-note chime
    dieThrow: { v: function (o) { const r = dieRole(o); return [['whoosh', 0, 0.3, 1.7 * r], ['dieClack', 0.02, 0.15, 1.2 * r]]; } },
    tapReady: { v: function () { return [['koto', 0, 0.28, st(7)], ['koto', 0.1, 0.3, st(12)]]; } },
    winSting: { v: function (o) {
      const out = [], m = o.mini ? 0.6 : 1, M = A(o) === 'maurya', p = M ? 'sitar' : 'koto', notes = M ? [0, 4, 7, 12] : [0, 5, 7, 12];
      notes.forEach(function (n, k) { out.push([p, k * 0.07, (0.6 + 0.2 * k / 3) * m, st(n)]); });
      if (o.mini) return out;
      if (M) out.push(['tablaDha', 0, 1, 1], ['ghanta', 0.28, 0.3, 1], ['ghungroo', 0.30, 0.3, 1]);
      else out.push(['taikoBig', 0, 0.8, 1], ['rin', 0.28, 0.35, 1]);
      out.push(['confettiPop', 0, 0.8, 1]);
      if (o.voice && S.cries) { const g = grunt(o.voice, 'ha'); out.push([g[0], 0.05, 0.5, g[1]]); }
      return out;
    }, h: 'confetti' },
    confetti: { v: function () { return [['confettiPop', 0, 0.8, 1]]; }, h: 'confetti' },
    clockTick: { v: function (o) { return [['clockTick', 0, 0.35, o.last ? 1.15 : 1.0]]; }, h: 'tick' },
    timeUp: { v: function (o) {
      const ar = [].concat(o.armies || [], o.army || []), mr = ar.indexOf('maurya') >= 0;
      return [['taikoBig', 0, 1.0, 1], ['rin', 0.12, 0.5, 1], mr ? ['conch', 0.2, 0.35, 1] : ['shaku', 0.2, 0.3, 1]];
    }, h: 'peril' },
    tallyTick: { v: function (o) { const k = o.k || 0; return [['dieTick', 0, 0.5, 1.0 + 0.04 * k], [pluck(o), 0, 0.25, st(MOVE_NOTES[A(o)][k % MOVE_NOTES[A(o)].length])]]; }, h: 'tick' },
    duelStart: { v: function (o) {
      const vs = o.voices || [], out = [];
      if (S.cries) vs.slice(0, 2).forEach(function (id, k) { cryVoices(id, { tail: 'echo' }, 0.45, k * 0.5).forEach(function (v) { out.push(v); }); });
      out.push(['taikoDon', 1.1, 1, 1]);
      return out;
    } },
    // ===== V5:battle — supers in the battle window (docs/V5-supers.md §3.6) =====
    /** one elixir drop drains into the throw: a glassy blip that climbs with each drop (o.k = drop index) */
    elixir: { v: function (o) { const k = Math.max(0, Math.min(6, o.k || 0)); return [['spirit', 0, 0.22, 1.25 + 0.08 * k]]; }, h: 'tick' },
    /** a super is armed: the army's bell + a flourish by type family (strike / guard / tempo / mind) */
    superArm: { v: function (o) {
      const t = o.type || 'charge', M = A(o) === 'maurya', out = [[bell(o), 0, 0.45, 1]];
      if (/^(cleave|pierce|volley|dmg|hit|charge)/.test(t)) out.push(['whooshUp', 0.03, 0.6, 1], [M ? 'tablaDha' : 'taikoDon', 0.12, 0.5, 1]);
      else if (/^(ward|guard|heal|armour|shield)/.test(t)) out.push(['shieldClang', 0.04, 0.45, M ? 0.9 : 1]);
      else if (/^(reroll|fate|luck|swap)/.test(t)) out.push([pluck(o), 0.05, 0.5, st(7)], [pluck(o), 0.12, 0.5, st(12)]);
      else out.push(['spirit', 0.05, 0.5, 1], [pluck(o), 0.1, 0.4, st(5)]);
      return out;
    } },
    /** a super's VFX lands, by its VFX kind: proj (a flight), area (a ring/drum), slash (steel) */
    superFx: { v: function (o) {
      const k = o.kind || 'area', M = A(o) === 'maurya';
      if (k === 'proj') return [['arrowWhizz', 0, 0.6, 1], ['whoosh', 0.02, 0.5, 1.2]];
      if (k === 'slash') return [[M ? 'manjira' : 'steel', 0, 0.7, 1], ['whoosh', 0, 0.45, 0.9]];
      return [[M ? 'tablaDha' : 'taikoBig', 0, 0.6, 0.9], ['gong', 0.04, 0.3, 1.1]];
    }, h: 'hit' },
    // ===== /V5:battle =====
    // ===== V3 "Brawl" (docs/V3-mechanics.md §11): weather, phase banners, the telegraph, spells, gold =====
    wxRain: { v: function () { return [['wxRain', 0, 1, 1]]; } },
    wxThunder: { v: function () { return [['wxThunder', 0, 1, 1]]; }, h: 'hit' },
    wxQuake: { v: function () { return [['wxQuake', 0, 1, 1], ['wxQuake', 0.12, 0.5, 0.85]]; }, h: [40, 30, 60] },
    wxWind: { v: function () { return [['wxWind', 0, 1, 1]]; } },
    wxWave: { v: function () { return [['wxWave', 0, 1, 1]]; } },
    wxFog: { v: function () { return [['wxFog', 0, 1, 1]]; } },
    wxWarn: { v: function () { return [['warnTick', 0, 1, 1]]; }, h: [8, 60, 8] },
    phaseChess: { v: function () { return [['gong', 0, 0.55, 1.25]]; } },
    phaseBrawl: { v: function () { return [['taikoTrio', 0, 1, 1]]; }, h: [25, 60, 25, 60, 40] },
    phaseMayhem: { v: function () { return [['gong', 0, 0.8, 1], ['wxThunder', 0.25, 0.5, 1]]; }, h: [40, 40, 80] },
    spellCast: { v: function (o) { return [['spirit', 0, 1, 0.8], ['whoosh', 0.05, 0.7, 0.8], [A(o) === 'maurya' ? 'ghanta' : 'rin', 0.1, 0.6, 1]]; }, h: [20, 30, 20] },
    gold: { v: function () { return [['crown', 0, 1, 1], ['crown', 0.09, 0.6, 1.12]]; } },
    // ===== /V3 "Brawl" =====
    // ===== V5 on-board fights (js/ui-field.js): composed from existing prims, no new samples =====
    dust: { v: function () { return [['land', 0, 0.9, 0.85], ['whoosh', 0.02, 0.35, 0.7]]; }, h: 'land' },
    banner: { v: function () { return [['stamp', 0, 0.9, 1], ['taikoDon', 0.03, 0.45, 1]]; } },
    // ===== /V5 on-board fights =====
    // ===== V8 Treasure (js/ui-treasure.js): cannon shot, a miss in the grass, the shop till — existing prims only =====
    cannon: { v: function () { return [['taikoBig', 0, 1, 0.7], ['whoosh', 0.02, 0.5, 0.6], ['impactPunch', 0.12, 0.6, 0.8]]; }, h: [30, 40, 60] },
    cannonMiss: { v: function () { return [['taikoBig', 0, 0.8, 0.7], ['whoosh', 0.02, 0.4, 0.5], ['land', 0.16, 0.9, 0.8]]; }, h: [20, 40, 20] },
    buy: { v: function () { return [['crown', 0, 0.8, 1.2], ['wood', 0.05, 0.5, 1]]; } }
    // ===== /V8 Treasure =====
  };
  /* V5 on-board fights: one throttle for a busy board (several fights at once). ok(cue, now) → true when the cue may play:
     the same cue ≥ 60 ms apart · ≤ 6 cues per 250 ms · dice cues ≤ 1 per 300 ms · a result cue below one that just played
     (King > K.O. > wound > miss, within 120 ms) is dropped. Pure: the caller passes the clock. */
  const GATE_DICE = { dieThrow: 1, dieSettle: 1, dice: 1, dieClack: 1 };
  const GATE_RES = { peril: 4, heartBreak: 4, ko: 3, punch: 3, riposte: 2, hit: 2, wound: 2, whiff: 1, miss: 1 };
  function gate() {
    let lastBy = {}, recent = [], lastRes = { pri: 0, at: -1e9 }, lastDice = -1e9;
    return {
      ok: function (cue, now) {
        now = now == null ? Date.now() : now;
        const prev = lastBy[cue];
        if (prev != null && now - prev < 60) return false;
        if (GATE_DICE[cue] && now - lastDice < 300) return false;          // all the dice cues together: ≤ 1 per 300 ms
        recent = recent.filter(function (t) { return now - t < 250; });
        if (recent.length >= 6) return false;
        const rp = GATE_RES[cue] || 0;
        if (rp && now - lastRes.at < 120 && rp < lastRes.pri) return false;
        lastBy[cue] = now; recent.push(now);
        if (GATE_DICE[cue]) lastDice = now;
        if (rp) lastRes = { pri: rp, at: now };
        return true;
      },
      reset: function () { lastBy = {}; recent = []; lastRes = { pri: 0, at: -1e9 }; lastDice = -1e9; }
    };
  }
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
    const o = Object.assign({}, opts);
    o.army = opts.army === 'maurya' || opts.army === 'tokugawa' ? opts.army : (p ? armyOf(p) : (opts.army || S.army));
    o.cls = opts.cls || (p && p.cls) || null;
    if (!o.art && p) o.art = p.art || (p.persona && p.persona.art) || (p.skin ? String(p.skin).replace(/^.*\/|\.webp$/g, '') : '');
    if (o.reduced == null) o.reduced = S.reduced;
    return o;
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
    vs.forEach(function (v) { const b = renderPrim(v[0], sr); if (b) len = Math.max(len, Math.ceil(v[1] * sr + (b.length - Math.round((v[4] || 0) * sr)) / v[3])); });
    const out = new Float32Array(len);
    vs.forEach(function (v) {
      const b = renderPrim(v[0], sr);
      if (!b) return;
      const o = Math.round(v[1] * sr), rate = v[3], off = Math.round((v[4] || 0) * sr), n = Math.floor((b.length - off) / rate);
      for (let i = 0; i < n && o + i < len; i++) {
        const x = off + i * rate, k = Math.floor(x), f = x - k;
        out[o + i] += v[2] * (b[k] * (1 - f) + (k + 1 < b.length ? b[k + 1] : 0) * f);
      }
    });
    return out;
  }

  // ------------------------------------------------------------------ runtime
  const S = {
    ctx: null, master: null, sfx: null, comp: null, buffers: {}, volume: 0.6, muted: false, haptics: true, army: 'tokugawa',
    voices: [], playCount: 0, bound: false, cries: false, reduced: false
  };
  (function readSettings() {       // bc1.settings.cries (V41: default Off) — the shell writes it; setCries() keeps us in sync
    try {
      const ls = typeof localStorage !== 'undefined' ? localStorage : null, raw = ls && ls.getItem('bc1.settings');
      const s = raw ? JSON.parse(raw) : null;
      if (s && s.cries === true && s.criesV41) S.cries = true;   // V41: a v3-era stored cries:true (no criesV41 mark) is reset to Off
      if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) S.reduced = true;
    } catch (e) { /* storage blocked */ }
  })();
  function AC() { return G.AudioContext || G.webkitAudioContext || null; }
  function ready() { return !!(S.ctx && Object.keys(S.buffers).length === Object.keys(PRIMS).length); }
  function applyGain() {
    if (!S.master) return;
    const v = S.muted ? 0 : S.volume, t = S.ctx.currentTime;
    try { S.master.gain.cancelScheduledValues(t); S.master.gain.setTargetAtTime(v, t, 0.015); } catch (e) { S.master.gain.value = v; }
  }
  function ensureBuffer(name, lazyOnly) {
    let b = S.buffers[name];
    if (b || !S.ctx) return b || null;
    const dyn = !PRIMS[name];
    if (dyn && !/^(cry|grunt):/.test(name)) return null;
    if (dyn && lazyOnly && /^cry:/.test(name) && !CRY_CACHE[name + '@22050']) return null;   // a cry not rendered yet: the bubble only (grunts are tiny: render now)
    const sr = dyn ? 22050 : S.ctx.sampleRate, data = renderPrim(name, sr);
    if (!data) return null;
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
    const sr = S.ctx ? S.ctx.sampleRate : 48000;
    order.forEach(function (name) { if (!awRender(name, sr)) idleQ(function () { ensureBuffer(name); }); });   // V52:speed — the worker first
  }
  // ===== V52:speed — the synth worker =====
  /* The static primitives (≈ 60 of them, 3–120 ms of sample-by-sample DSP each on a 4× phone) render in a Worker that
     importScripts this very file (dev: js/audio.js; the built page: audio-core.js next to late.js) — over http(s) only; on
     file://, an error or no Worker they render in the idle queue as before. The main thread only wraps the returned samples
     in AudioBuffers (≈ 1 ms). Cries / grunts (roster-dependent, Off by default) stay in the idle queue. */
  const SELF_SRC = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';
  const AW = { w: null, dead: false, ok: false, pend: {} };
  function awUrl() {
    const L = G.BC && G.BC.late;
    const u = L && L.base ? L.base + 'audio-core.js' + (L.v ? '?v=' + L.v : '') : (/\/js\/audio\.js(\?.*)?$/.test(SELF_SRC) ? SELF_SRC : '');
    return /^https?:/.test(u) ? u : null;
  }
  const AW_SHIM = 'self.onmessage=function(e){var d=e.data,x=null,la=0;try{if(d.voice){var r=self.BC.audio.synth.cryRender(d.voice,d.sr,d.cry);x=r?r.data:null;la=r?r.lastAt:0}' +
    'else x=self.BC.audio.synth.render(d.name,d.sr);x=x?new Float32Array(x):null}catch(err){x=null}' +
    'self.postMessage({name:d.name,sr:d.sr,data:x,lastAt:la,cry:!!d.voice},x?[x.buffer]:[])};self.postMessage({ready:1});';
  function awStart() {
    if (AW.w || AW.dead) return AW.w;
    const url = awUrl();
    if (!url || typeof G.Worker === 'undefined' || typeof G.Blob === 'undefined' || !G.URL || !G.URL.createObjectURL) { AW.dead = true; return null; }
    try { AW.w = new G.Worker(G.URL.createObjectURL(new G.Blob(['importScripts(' + JSON.stringify(url) + ');' + AW_SHIM], { type: 'text/javascript' }))); }
    catch (e) { AW.dead = true; AW.w = null; return null; }
    AW.w.onmessage = function (e) {
      const d = e.data || {};
      if (d.ready) { AW.ok = true; return; }
      const key = d.name + '@' + d.sr;
      delete AW.pend[key];
      if (d.cry) { if (d.data && !CRY_CACHE[key]) CRY_CACHE[key] = { data: d.data, lastAt: d.lastAt }; if (S.ctx && CRY_CACHE[key]) ensureBuffer(d.name); return; }
      if (d.data && !CACHE[key]) CACHE[key] = d.data;
      if (S.ctx && d.sr === S.ctx.sampleRate && PRIMS[d.name]) ensureBuffer(d.name);
    };
    AW.w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); awFail(); };
    return AW.w;
  }
  /** the worker is gone: whatever it still owed goes back to the idle queue */
  function awFail() {
    AW.dead = true;
    try { if (AW.w) AW.w.terminate(); } catch (e) { /* gone */ }
    AW.w = null;
    const owed = Object.keys(AW.pend); AW.pend = {};
    owed.forEach(function (k) { const name = k.split('@')[0]; idleQ(function () { ensureBuffer(name); }); });
  }
  /** render a static primitive off the main thread; false = do it here */
  function awRender(name, sr) {
    if (!PRIMS[name] || !awStart()) return false;
    const key = name + '@' + sr;
    if (CACHE[key] || AW.pend[key]) return true;
    AW.pend[key] = 1;
    try { AW.w.postMessage({ name: name, sr: sr }); } catch (e) { delete AW.pend[key]; return false; }
    return true;
  }
  /** a voice's cry off the main thread too (the voice is resolved here: the worker has no roster); false = do it here */
  function awCry(id) {
    const name = 'cry:' + id, key = name + '@22050';
    if (CRY_CACHE[key] || AW.pend[key]) return true;
    const v = voiceOf(id);
    if (!v || !awStart()) return false;
    AW.pend[key] = 1;
    try { AW.w.postMessage({ name: name, sr: 22050, voice: JSON.parse(JSON.stringify(v)), cry: id }); } catch (e) { delete AW.pend[key]; return false; }
    return true;
  }
  // ===== /V52:speed =====
  // ===== V51:debug — the idle queue =====
  /* Each primitive / cry render is one synchronous 3–30 ms block (×4–6 on a slow phone): run under setTimeout(0) they landed
     inside the first battles as 50–120 ms frames. Now one job runs per idle period (requestIdleCallback, a 40 ms timer
     where there is none), never while a battle screen is up (html.cine-on) or the tab is hidden. A cue whose buffer is
     still missing renders it on demand, as before. */
  const IQ = { jobs: [], on: false };
  function idleBusy() {
    const d = G.document;
    // V52:speed — nor while a ply plays or the AI thinks (BC.match busy / playing): a 30–120 ms render there was a long frame
    const m = G.BC && G.BC.match;
    if (m && (m._playing || m.busy)) return true;
    return !!(d && (d.hidden || (d.documentElement && d.documentElement.classList && d.documentElement.classList.contains('cine-on') && (!d.querySelector || d.querySelector('.cine')))));
  }
  function idlePump(dl) {
    IQ.on = false;
    if (!IQ.jobs.length) return;
    if (idleBusy()) { IQ.on = true; setTimeout(idlePump, 400); return; }
    // a short idle slice between frames (a move / the AI's preview animating) is no place for a 3–30 ms render: wait for a long
    // one (nothing scheduled — the player is thinking); after ~6 s of busy slices it runs anyway so the queue cannot starve
    if (dl && typeof dl.timeRemaining === 'function' && !dl.didTimeout && dl.timeRemaining() < 25 && (IQ.skips = (IQ.skips || 0) + 1) < 60) { IQ.on = true; G.requestIdleCallback(idlePump, { timeout: 6000 }); return; }
    IQ.skips = 0;
    const job = IQ.jobs.shift();
    try { job(); } catch (e) { /* a bad prim never stops the queue */ }
    idleNext();
  }
  function idleNext() {
    if (IQ.on || !IQ.jobs.length) return;
    IQ.on = true;
    if (typeof G.requestIdleCallback === 'function') G.requestIdleCallback(idlePump, { timeout: 6000 });
    else setTimeout(idlePump, 40);
  }
  function idleQ(fn) { IQ.jobs.push(fn); idleNext(); }
  // ===== /V51:debug =====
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
    if ((id === 'cry' || id === 'cryWin') && !S.cries) return 0;   // Battle cries: Off keeps the bubble (UI) and drops only the voice
    const def = CUES[id];
    if (opts.haptic !== false && def.h) haptic(typeof def.h === 'function' ? def.h(cueOpts(opts)) : def.h);
    if (!S.ctx || S.muted) return 0;
    if (S.ctx.state === 'suspended' && S.ctx.resume) S.ctx.resume().catch(function () {});
    if ((id === 'cry' || id === 'victory') && opts.voice && !CRY_CACHE['cry:' + opts.voice + '@22050']) prerenderVoices([opts.voice]);   // ready next time
    const vs = voices(id, opts, ++S.playCount);
    const now = S.ctx.currentTime + 0.005 + (opts.when || 0), g0 = opts.gain == null ? 1 : opts.gain, rt = opts.rate || 1;
    const t = S.ctx.currentTime;
    S.voices = S.voices.filter(function (v) { return v.end > t; });
    let n = 0;
    const started = [];
    vs.forEach(function (v) {
      const b = ensureBuffer(v[0], true);
      if (!b) return;
      while (S.voices.length >= 28) { const old = S.voices.shift(); try { old.src.stop(); } catch (e) { /* ended */ } }
      const src = S.ctx.createBufferSource(), g = S.ctx.createGain();
      src.buffer = b;
      src.playbackRate.value = v[3] * rt;
      g.gain.value = v[2] * g0;
      src.connect(g); g.connect(S.sfx);
      const at = now + v[1], off = v[4] || 0;
      if (opts.loop) src.loop = true;
      src.start(at, off);
      const rec = { src, g, end: opts.loop ? Infinity : at + (b.duration - off) / (v[3] * rt) };
      S.voices.push(rec); started.push(rec);
      n++;
    });
    if (opts.loop) {                                   // the HOLD hum: a handle that fades out in 20 ms
      return { n, stop: function () {
        started.forEach(function (r) {
          try { const t = S.ctx.currentTime; r.g.gain.setTargetAtTime(0, t, 0.007); r.src.stop(t + 0.03); } catch (e) { try { r.src.stop(); } catch (e2) { /* ended */ } }
          r.end = 0;
        });
      } };
    }
    return n;
  }
  /** render the cry prims of these voices one per tick (≈ 15–30 ms each) so a match start never janks */
  function prerenderVoices(ids) {
    const list = (ids || []).filter(Boolean).slice();
    list.forEach(function (id) { if (!awCry(id)) idleQ(function () { dynPrim('cry:' + id, 22050); if (S.ctx) ensureBuffer('cry:' + id); }); });   // V51:debug — idle queue · V52:speed — the worker first
    return list.length;
  }

  function setVolume(v) { S.volume = Math.max(0, Math.min(1, +v || 0)); applyGain(); return S.volume; }
  function mute(on) { S.muted = on === undefined ? !S.muted : !!on; applyGain(); return S.muted; }

  bindGesture();

  return { audio: {
    play, unlock, init: unlock, haptic, setVolume, mute, armyOf,
    gait, cryRender, prerender: prerenderVoices, voiceOf,
    setCries: function (on) { S.cries = !!on; return S.cries; }, criesOn: function () { return S.cries; },
    setReduced: function (on) { S.reduced = !!on; return S.reduced; },
    setMuted: function (on) { return mute(!!on); },
    toggleMute: function () { return mute(); },
    getVolume: function () { return S.volume; },
    isMuted: function () { return S.muted; },
    setHaptics: function (on) { S.haptics = !!on; return S.haptics; },
    hapticsOn: function () { return S.haptics; },
    setArmy: function (army) { if (army === 'tokugawa' || army === 'maurya') S.army = army; return S.army; },
    ready, idlePending: function () { return IQ.jobs.length; },   // V51:debug — test hook: jobs waiting in the idle queue
    cues: function () { return Object.keys(CUES); }, aliases: function () { return Object.keys(ALIAS); }, gate: gate,
    HAPTIC,
    synth: { PRIMS, render: renderPrim, renderCue, voices, totalSeconds, CUES, SCALES, cryRender, cryInfo, gait, VTYPE }
  } };
});
