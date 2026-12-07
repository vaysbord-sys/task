/* d20.js — BC.d20: a real-looking 3D d20 (20 lit triangles, drawn in perspective on one canvas — V51:fix), docs/V3.md §3.3.
 * Purely visual: the engine decides the face before the roll; this only animates towards it.
 *   var die = BC.d20.create({ size: 64, team: 'tk' });   host.appendChild(die.el)
 *   die.show(face)                 snap a face to the viewer (reduced motion / skip)
 *   die.roll({ face, seed, travel, zones, k, reduced, onFace(f, t), onStep(i), onBounce(n), onPhase(p) }) → Promise
 *        fast → slower → slower (face change i at T·(i/14)²) → teeter on an edge → slow cubic tip onto `face` → settle
 *   die.snap()                     finish the running roll now (skip): lands on its face, resolves its promise
 *   die.frontFace()                the face currently looking at the viewer
 *   BC.d20.neighbours(face) → [a,b,c]   faces sharing an edge
 *   BC.d20.plan(face, seed, opts) → [{t, face, phase}]   the face walk and its timing (pure; tested in node)
 *   BC.d20.teeterFor(face, zones, seed)   the neighbour whose zone differs most from the result's zone
 * V4 (docs/V4-combat.md §3.2, two dice): a roll is a PURE pose of time, so skip = seek(total) and tests can read any ms.
 *   BC.d20.timing2(role, k, rm, extra?) → {fly, tumble, teeter, tip, settle, n, bounces, squash, roll, land, total}   role 'att'|'def'
 *   BC.d20.plan2({face, seed, role, k, rm, size, x0, x1, y0, zones?, teeter?, extra?}) → P    (pure)
 *   BC.d20.poseAt(P, t) → {q, tx, ty, sx, sy, shadow:{s,o}, phase, step, contact}         (pure, any t)
 *   die.setPose(pose) · die.idle(t) · die.roll2(o) → Promise · die.seek(t) · die.snap() · die.front
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var PHI = (1 + Math.sqrt(5)) / 2;
  // ---- geometry (pure)
  var V = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
    [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]];
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.sqrt(dot(a, a)) || 1; return mul(a, 1 / l); }
  var F = [];
  (function () {
    for (var i = 0; i < 12; i++) for (var j = i + 1; j < 12; j++) for (var k = j + 1; k < 12; k++) {
      var e = function (a, b) { return Math.abs(Math.sqrt(dot(sub(V[a], V[b]), sub(V[a], V[b]))) - 2) < 1e-6; };
      if (e(i, j) && e(j, k) && e(i, k)) F.push([i, j, k]);
    }
  })();
  var FACES = F.map(function (f) {
    var c = mul(add(add(V[f[0]], V[f[1]]), V[f[2]]), 1 / 3), n = norm(c);
    var up = norm(sub(V[f[0]], c)), right = cross(n, up);
    return { v: f, c: c, n: n, up: up, right: right };
  });
  // numbers: opposite faces sum to 21
  (function () {
    var used = {}, k = 1;
    FACES.forEach(function (f, i) {
      if (used[i]) return;
      var opp = FACES.findIndex(function (g) { return dot(g.n, f.n) < -0.999; });
      f.num = k; FACES[opp].num = 21 - k; used[i] = used[opp] = true; k++;
    });
  })();
  var BYNUM = {}; FACES.forEach(function (f, i) { BYNUM[f.num] = i; });
  function shares(a, b) { var n = 0; a.v.forEach(function (x) { if (b.v.indexOf(x) >= 0) n++; }); return n === 2; }
  function neighbours(num) { var f = FACES[BYNUM[num]]; return FACES.filter(function (g) { return g !== f && shares(f, g); }).map(function (g) { return g.num; }); }

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var ZRANK = { miss: 0, clash: 1, hit: 2, crit: 3, plain: 0, ko: 3, wound: 2, none: 0, backfire: -1 };
  /** the teeter face: of the result's 3 neighbours, the one whose zone differs most from the result's (max suspense) */
  function teeterFor(face, zones, seed) {
    var nb = neighbours(face), R = mulberry32(((seed >>> 0) ^ 0x7EE7) || 1);
    if (!zones || zones.length < 20) return nb[Math.floor(R() * 3)];
    var zr = ZRANK[zones[face - 1]] || 0, best = -1, pick = [];
    nb.forEach(function (n) { var d = Math.abs((ZRANK[zones[n - 1]] || 0) - zr); if (d > best) { best = d; pick = [n]; } else if (d === best) pick.push(n); });
    return pick[Math.floor(R() * pick.length)];
  }
  /** the roll's timing (ms from the throw) at speed factor k (Normal 1, Fast 0.6) */
  function timing(k) {
    k = k == null ? 1 : k;
    var T = Math.round(2200 * k), te = Math.round(450 * k), tip = Math.round(260 * k), st = Math.round(160 * k);
    return { tumble: T, teeter: te, tip: tip, settle: st, land: T + te + tip, total: T + te + tip + st };
  }
  /** face walk: N=14 tumbles (a random walk over neighbouring faces) on t_i = T·(i/N)^2, then teeter face, then the final face */
  function plan(face, seed, opts) {
    opts = opts || {};
    var R = mulberry32((seed >>> 0) || 1), N = opts.n || 14, tm = timing(opts.k), T = opts.tumbleMs || tm.tumble;
    var teeter = opts.teeter || teeterFor(face, opts.zones, seed);
    // walk backwards from the teeter face so the last tumble lands next to it
    var path = [teeter], cur = teeter;
    for (var i = 0; i < N; i++) { var nb = neighbours(cur).filter(function (x) { return x !== path[1] && x !== face; }); cur = nb[Math.floor(R() * nb.length)]; path.unshift(cur); }
    var out = [];
    for (var j = 0; j <= N; j++) out.push({ t: Math.round(T * Math.pow(j / N, 2)), face: path[j], phase: 'tumble' });
    out[out.length - 1].phase = 'teeter';
    out.push({ t: T + (opts.teeterMs || tm.teeter) + (opts.tipMs || tm.tip), face: face, phase: 'land' });
    return out;
  }

  // ---- quaternion helpers (rotation that brings face i to the viewer, apex up)
  function matFor(f) {           // rows = where the face frame must go: right→+x, up→−y (screen up), n→+z
    // R * right = x, R * up = -y, R * n = z  → R = [x -y z] * [right up n]^T
    var r = f.right, u = f.up, n = f.n;
    return [[r[0], r[1], r[2]], [-u[0], -u[1], -u[2]], [n[0], n[1], n[2]]];
  }
  function quatFromMat(m) {
    var tr = m[0][0] + m[1][1] + m[2][2], q;
    if (tr > 0) { var s = Math.sqrt(tr + 1) * 2; q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; }
    else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { var s1 = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; q = [s1 / 4, (m[0][1] + m[1][0]) / s1, (m[0][2] + m[2][0]) / s1, (m[2][1] - m[1][2]) / s1]; }
    else if (m[1][1] > m[2][2]) { var s2 = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; q = [(m[0][1] + m[1][0]) / s2, s2 / 4, (m[1][2] + m[2][1]) / s2, (m[0][2] - m[2][0]) / s2]; }
    else { var s3 = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; q = [(m[0][2] + m[2][0]) / s3, (m[1][2] + m[2][1]) / s3, s3 / 4, (m[1][0] - m[0][1]) / s3]; }
    return q;
  }
  function slerp(a, b, t) {
    var d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map(function (x) { return -x; }); d = -d; }
    if (d > 0.9995) { var r = a.map(function (x, i) { return x + (b[i] - x) * t; }); var l = Math.sqrt(r.reduce(function (s, x) { return s + x * x; }, 0)); return r.map(function (x) { return x / l; }); }
    var th = Math.acos(d), s = Math.sin(th);
    var wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return a.map(function (x, i) { return x * wa + b[i] * wb; });
  }
  function quatAxis(axis, ang) { var s = Math.sin(ang / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(ang / 2)]; }
  function qmul(a, b) {
    return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  }
  function rotv(q, v) {
    var x = q[0], y = q[1], z = q[2], w = q[3];
    var ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
  }
  var QF = FACES.map(function (f) { return quatFromMat(matFor(f)); });


  // ================================================================== V4: pure pose rolls (§3.2)
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function easeOut(p, e) { return 1 - Math.pow(1 - clamp(p, 0, 1), e || 2.2); }
  /** Normal-speed presets (ms) — V52:speed: read from THE timing table (js/timing.js, BC.timing.NORMAL.dice). The attacker
   *  die lands at 660 after the throw; the defender's, thrown at 300 while the attacker die still tumbles, lands 660 after
   *  its own throw (D 960). History: V41 (owner N4) ~2 s quicker; V5 +250 ms each; V52 (owner: «в меню боя долго всё
   *  крутится») both dice ≈ 40 % shorter AND overlapped — the same arc, tumble, teeter on an edge, tip and thunk. */
  function TT() {
    var g = typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : null);
    if (g && g.BC && g.BC.timing) return g.BC.timing;
    if (typeof module === 'object' && typeof require === 'function') { try { return require('./timing.js').timing; } catch (e) { /* standalone */ } }
    return null;
  }
  var DICE = (TT() && TT().NORMAL.dice) || {
    att: { fly: 90, tumble: 420, teeter: 90, tip: 60, settle: 80, n: 6, bounces: [0.5, 0.2], squash: [0.18, 0.08, 0.04] },
    def: { fly: 80, tumble: 420, teeter: 110, tip: 50, settle: 80, n: 6, bounces: [0.45, 0.18], squash: [0.16, 0.07, 0.035] },
    minTumble: 120, rm: 400
  };
  var PRESET = { att: DICE.att, def: DICE.def };
  /** timing at speed k (Normal 1, Fast .5, turbo .1); rm = reduced motion (cross-fade through 4 faces, 100 ms each).
   *  extra (Normal ms, scaled by k): added to the tumble — V5 reroll: the first throw drops some spin (rerollCut) and the
   *  second throw is a short joint tumble (rerollExtra), so a rerolled battle keeps the same TAP time. Never below
   *  DICE.minTumble ms of tumble. */
  function timing2(role, k, rm, extra) {
    var p = PRESET[role] || PRESET.att; k = k == null ? 1 : k;
    var o = { n: p.n, bounces: p.bounces, squash: p.squash };
    if (rm) { o.fly = 0; o.tumble = DICE.rm || 400; o.teeter = 0; o.tip = 0; o.settle = 0; o.n = 3; o.bounces = [0, 0]; o.squash = [0, 0, 0]; }
    else ['fly', 'tumble', 'teeter', 'tip', 'settle'].forEach(function (x) { o[x] = Math.round(p[x] * k); });
    if (extra && !rm) { o.tumble = Math.max(Math.round((DICE.minTumble || 120) * k), o.tumble + Math.round(extra * k)); if (extra < 0) o.n = Math.max(3, o.n - Math.round(-extra / 120)); }
    o.roll = o.fly + o.tumble; o.land = o.roll + o.teeter + o.tip; o.total = o.land + o.settle; o.rm = !!rm;
    return o;
  }
  function randAxis(R) { var z = 2 * R() - 1, a = 2 * Math.PI * R(), r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; }
  /** pure plan: the face walk (adjacent faces, ends on the teeter face), face-change times and ground contacts */
  function plan2(o) {
    o = o || {};
    var tm = timing2(o.role, o.k, o.rm, o.extra), R = mulberry32((o.seed >>> 0) || 1), N = tm.n;
    var teeter = o.teeter || teeterFor(o.face, o.zones, o.seed || 1);
    var path = [teeter], cur = teeter;
    for (var i = 0; i < N; i++) { var nb = neighbours(cur).filter(function (x) { return x !== path[1] && x !== o.face; }); cur = nb[Math.floor(R() * nb.length)]; path.unshift(cur); }
    var times = [];
    for (var j = 0; j <= N; j++) times.push(tm.rm ? j * 100 : Math.round(tm.fly + tm.tumble * Math.pow(j / N, 1.7)));   // fast → slower → slower
    var T = tm.tumble, size = o.size || 64;
    var contacts = tm.rm ? [] : [tm.fly, tm.fly + Math.round(0.42 * T), tm.fly + Math.round(0.72 * T)];   // throw lands, hop 1, hop 2
    return { face: o.face, teeter: teeter, path: path, times: times, tm: tm, contacts: contacts, size: size, role: o.role || 'att',
      x0: o.x0 || 0, x1: o.x1 || 0, y0: o.y0 == null ? size * 1.5 : o.y0, arc: o.arc == null ? size * 0.9 : o.arc, k: o.k == null ? 1 : o.k,
      spin: (R() < 0.5 ? -1 : 1) * (0.9 + 0.5 * R()),
      // V41 (owner N4): a free tumble about a random 3D axis (different every throw), ~3–4.5 turns decaying to rest on the
      // teeter face, plus a smaller wobble about a second random axis — no face is readable mid-air
      axis: randAxis(R), axis2: randAxis(R), turns: (3 + 1.5 * R()) * 2 * Math.PI * (R() < 0.5 ? -1 : 1), wob: (0.6 + 0.6 * R()) * (R() < 0.5 ? -1 : 1) };
  }
  /** pure pose at t ms after the throw */
  function poseAt(P, t) {
    var tm = P.tm, size = P.size, q, ty = 0, sx = 1, sy = 1, phase, step = 0, contact = -1, blur = 0;
    if (tm.rm) {                                   // reduced motion: in place, the walk's last faces, then the result
      if (t >= tm.land) return { q: QF[BYNUM[P.face]], tx: P.x1, ty: 0, sx: 1, sy: 1, shadow: { s: 1, o: 0.5 }, phase: 'settled', step: P.path.length, contact: -1 };
      var ri = clamp(Math.floor(t / 100), 0, P.path.length - 1);
      return { q: QF[BYNUM[P.path[ri]]], tx: P.x1, ty: 0, sx: 1, sy: 1, shadow: { s: 1, o: 0.5 }, phase: 'tumble', step: ri, contact: -1 };
    }
    var x = t >= tm.roll ? P.x1 : P.x0 + (P.x1 - P.x0) * easeOut(t / tm.roll, 2.4);
    var C = P.contacts;
    for (var c = 0; c < C.length; c++) if (t >= C[c]) contact = c;
    if (t < tm.roll) {
      phase = t < tm.fly ? 'fly' : 'tumble';
      var i = 0; while (i < P.times.length - 2 && P.times[i + 1] <= t) i++;
      step = t < P.times[0] ? 0 : i + 1;
      var rest = 1 - clamp(t / tm.roll, 0, 1), dec = Math.pow(rest, 2.4);   // angular "distance to rest": fast → slow
      q = qmul(quatAxis(P.axis, P.turns * dec), QF[BYNUM[P.teeter]]);
      q = qmul(quatAxis(P.axis2, P.wob * Math.sin(t / 55) * Math.pow(rest, 1.5)), q);
      blur = +(2.4 * Math.pow(rest, 1.3)).toFixed(2);                         // motion blur while it spins fast
      if (t < C[0]) { var w = t / Math.max(1, C[0]); ty = P.y0 * (1 - w) + P.arc * 4 * w * (1 - w); }   // the throw: an arc from the hand
      else for (var hI = 0; hI < 2; hI++) if (t >= C[hI] && t < C[hI + 1]) { var w2 = (t - C[hI]) / (C[hI + 1] - C[hI]); ty = 4 * w2 * (1 - w2) * tm.bounces[hI] * size; }
      for (var g = 0; g < C.length; g++) {                                  // squash at each contact: 60 ms down, 60 ms rebound
        var d = t - C[g], L = Math.max(40, 120 * P.k);
        if (d >= 0 && d < L) { var s2 = Math.sin(Math.PI * d / (L / 2)); var aa = d < L / 2 ? tm.squash[g] * s2 : -tm.squash[g] * 0.35 * Math.abs(s2); sy = 1 - aa; sx = 1 + aa * 0.6; }
      }
    } else if (t < tm.roll + tm.teeter) {
      phase = 'teeter'; step = P.path.length;
      var w3 = (t - tm.roll) / Math.max(1, tm.teeter), f;
      if (w3 < 0.25) f = 0.45 * easeOut(w3 / 0.25, 2);                       // rolls up onto the edge
      else f = 0.45 + 0.13 * Math.sin((w3 - 0.25) / 0.75 * Math.PI * 3) * (1 - (w3 - 0.25) / 0.75);   // damped rocks
      q = slerp(QF[BYNUM[P.teeter]], QF[BYNUM[P.face]], f);
      ty = size * 0.07 * Math.sin(Math.PI / 2 * clamp(f / 0.45, 0, 1));
    } else if (t < tm.land) {
      phase = 'tip'; step = P.path.length;
      var w4 = (t - tm.roll - tm.teeter) / Math.max(1, tm.tip);
      q = slerp(QF[BYNUM[P.teeter]], QF[BYNUM[P.face]], 0.45 + 0.55 * w4 * w4 * w4);
      ty = size * 0.07 * (1 - w4);
    } else {
      var w5 = clamp((t - tm.land) / Math.max(1, tm.settle), 0, 1);
      phase = w5 < 1 ? 'settle' : 'settled'; step = P.path.length;
      q = qmul(quatAxis([1, 0, 0], 0.12 * Math.sin(w5 * Math.PI * 2) * (1 - w5)), QF[BYNUM[P.face]]);   // the "thunk"
      var th = Math.sin(w5 * Math.PI); sy = 1 - 0.08 * th * (w5 < 0.5 ? 1 : -0.4); sx = 1 + 0.05 * th;
      if (w5 >= 1) { q = QF[BYNUM[P.face]]; sx = sy = 1; }
    }
    var hn = clamp(ty / (size * 0.9), 0, 1);
    return { q: q, tx: x, ty: -ty, sx: sx, sy: sy, shadow: { s: 1 - 0.55 * hn, o: 0.5 - 0.32 * hn }, phase: phase, step: step, contact: contact, blur: blur };
  }

  // ---- DOM
  /* V51:fix — the die is drawn on ONE 2D canvas (it used to be 20 CSS-3D triangles under a preserve-3d body). Measured at
     CPU ×4, 1280×720: the two dice's 40 composited 3D face layers (+ the 3D sorting context, + the render surfaces a dimmed /
     faded slot puts over them) cost about half of every battle frame — even a landed, motionless die (hiding both dice took
     the dropped frames per battle from ~31 to ~15). The canvas is a single layer that is only redrawn when the pose changes.
     Same geometry (the icosahedron, edge = 0.62·size), same 600 px perspective from the box centre, same light, colours,
     number font / stroke / offset, landed pop (1.28×, #FFF6C8, .16 s back-ease) and landed dimming of the other faces. */
  var CSS = '.d20{position:relative;}' +
    '.d20-cv{position:absolute;pointer-events:none;}' +
    '.d20-shadow{position:absolute;left:12%;right:12%;bottom:-14%;height:18%;border-radius:50%;background:rgba(21,6,48,.45);filter:blur(4px);}' +
    '.d20-sq{position:absolute;inset:0;transform-origin:50% 92%;}';
  var injected = false;
  function inject() { if (injected || typeof document === 'undefined') return; injected = true; var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  var TEAM = { tk: [124, 58, 237], mr: [255, 159, 28], cn: [31, 164, 99] };
  function hexRgb(h) { var m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return null; var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  /** the die's base colour for a team id: the army's glyphGrad mid stop (so a new army needs no code), else the table */
  function teamRgb(team) {
    try {
      var A = typeof BC !== 'undefined' && BC.data && BC.data.ARMIES;
      if (A) for (var id in A) if (A[id] && A[id].team === team && A[id].glyphGrad) { var c = hexRgb(A[id].glyphGrad[1]); if (c) return c; }
    } catch (e) { /* no data */ }
    return TEAM[team] || TEAM.tk;
  }
  function raf(f) { return typeof requestAnimationFrame === 'function' ? requestAnimationFrame(f) : setTimeout(function () { f(Date.now()); }, 16); }
  function now() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
  function easeBack(p) { var c1 = 1.70158, c3 = c1 + 1, x = clamp(p, 0, 1) - 1; return 1 + c3 * x * x * x + c1 * x * x; }   // = cubic-bezier(.34,1.56,.64,1)
  var PERSP = 600;
  /* V51:fix (round 3) — shared by every die of every battle: the display font family (read once: getComputedStyle on a dirty page
     forced a full style recalc inside the battle screen's mount task) and the rendered face numbers (each battle made two new
     dice, which re-rendered ~40 stroked number sprites — 12 of them in the landing frame, the dimmed / popped variants). */
  var FAM = '', SPRITES = {};
  function famStr() {
    if (FAM) return FAM;
    try { FAM = getComputedStyle(document.documentElement).getPropertyValue('--f-display').trim(); } catch (e) { FAM = ''; }
    return FAM;
  }

  function create(opts) {
    inject();
    opts = opts || {};
    var size = opts.size || 84, edge = size * 0.62, h = edge * Math.sqrt(3) / 2;
    var rgb = hexRgb(opts.color) || teamRgb(opts.team);   // opts.color (#rrggbb) overrides the team colour (V8 duel: blue / red by side)
    var el = document.createElement('div'); el.className = 'd20'; el.style.width = el.style.height = size + 'px';
    el.setAttribute('data-testid', opts.testid || 'd20');
    var fs = Math.round(size * 0.2), st = Math.max(2, Math.round(size / 28));
    var sh = document.createElement('div'); sh.className = 'd20-shadow'; el.appendChild(sh);
    var sqw = document.createElement('div'); sqw.className = 'd20-sq'; el.appendChild(sqw);   // 2D squash wrapper (squash / hop / motion blur)
    // the canvas covers the die (circumradius 0.59·size, ×perspective) around the box centre; it grows with the die (grow / thunk).
    // Small on purpose: a rolling die re-uploads its canvas every frame (the commit cost is per pixel).
    var DPR0 = Math.min(3, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1)), DPR = DPR0, HALF = 0;
    var cv = document.createElement('canvas'); cv.className = 'd20-cv';
    sqw.appendChild(cv);
    var ctx = cv.getContext ? cv.getContext('2d') : null;
    function fit(sc) {
      var need = Math.ceil(size * 0.66 * Math.max(1, sc || 1)) + 2;
      if (need <= HALF) return;
      HALF = need;
      cv.style.width = cv.style.height = (2 * HALF) + 'px'; cv.style.left = cv.style.top = 'calc(50% - ' + HALF + 'px)';
      cv.width = cv.height = Math.round(2 * HALF * DPR);
    }
    /* V52:speed (round 2) — while the die flies and tumbles (motion-blurred, no face readable) its canvas is drawn at 1× the CSS
       size, not the device's 2–3×: the rolling canvas is re-uploaded every frame and that commit cost is per pixel (CPU ×4,
       phone DPR 2: commit ≈ 600 → 330 ms per battle). It is back at full resolution from the teeter on, where the number is read. */
    function res(lo) {
      var d = lo ? Math.min(DPR0, 1) : DPR0;
      if (d === DPR) return;
      DPR = d;
      if (HALF) cv.width = cv.height = Math.round(2 * HALF * DPR);
    }
    var font = null, asc = 0, desc = 0;
    function fontStr() {
      if (font) return font;
      font = '900 ' + fs + 'px ' + (famStr() || '"Rubik","Arial Black",sans-serif');
      return font;
    }
    function metrics() {
      var f = fontStr();
      try {
        if (document.fonts && !document.fonts.check(f, '0123456789') && !metrics.wait) {          // draw again once the display font is in
          metrics.wait = true; document.fonts.load(f, '0123456789').then(function () { font = null; asc = 0; SPRITES = {}; render(); }, function () {});
        }
      } catch (e) { /* no FontFaceSet */ }
      ctx.font = f;
      var m = ctx.measureText('0123456789');
      asc = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent || fs * 0.8; desc = m.fontBoundingBoxDescent || m.actualBoundingBoxDescent || fs * 0.2;
    }
    /** a face number with its stroke (and the 6/9 underline), rendered once at 2× the device scale: stroking text every frame
        was most of the draw cost. fill = the glyph colour, dim = the landed dimming. Its centre is the number box centre. */
    var SS = 2 * DPR;
    function sprite(num, fill, dim) {
      var key = fontStr() + '|' + st + '|' + SS + '|' + (asc - desc) + '|' + num + '|' + fill + '|' + dim, spr = SPRITES;
      if (spr[key]) return spr[key];
      var txt = String(num), c = document.createElement('canvas'), g = c.getContext('2d');
      g.font = fontStr();
      var w = Math.ceil(g.measureText(txt).width + st + 4), hh = Math.ceil(fs + st + 4);
      c.width = Math.ceil(w * SS); c.height = Math.ceil(hh * SS);
      g = c.getContext('2d'); g.scale(SS, SS); g.translate(w / 2, hh / 2);
      g.font = fontStr(); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
      var by = (asc - desc) / 2;
      g.lineWidth = st; g.strokeStyle = shade([21, 6, 48], dim); g.fillStyle = fill;
      g.strokeText(txt, 0, by); g.fillText(txt, 0, by);
      if (num === 6 || num === 9) {                                // 6 and 9 are underlined
        var tw = g.measureText(txt).width, ut = Math.max(1, fs * 0.075), uy = by + fs * 0.09;
        g.strokeRect(-tw / 2, uy, tw, ut); g.fillRect(-tw / 2, uy, tw, ut);
      }
      spr[key] = { c: c, w: w, h: hh };
      return spr[key];
    }
    var q = QF[BYNUM[20]], S = 1, TX = 0, TY = 0, fi = -1, landed = false, popT0 = -1e9, popRaf = 0, cvT = '';
    var light = norm([-0.45, -0.7, 0.75]);   // upper-left, towards the viewer
    var E2 = edge / 2, YC = h / 3 - 0.22 * edge - fs / 2;     // the number's box centre in face space (flex-end + 22% margin)
    function proj(p) { var k = PERSP / (PERSP - p[2]); return [(HALF + p[0] * k) * DPR, (HALF + p[1] * k) * DPR]; }
    function shade(c, k) { return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')'; }
    /* V52:speed — a die built (or snapped to a face) inside the battle screen's mount task draws on the next frame: the 2×10
       face blits sat in the tap→popup long task. Animation poses still draw at once (they run inside rAF already). */
    var lazyRaf = 0, dirty = false;
    /* (a task of its own per die, not rAF: rAF callbacks share the frame's task with style / layout / paint) */
    function renderSoon() { dirty = true; if (!lazyRaf) lazyRaf = setTimeout(function () { lazyRaf = 0; if (dirty) render(); }, 0); }
    /* V52:speed (round 2) — a pose set from outside the die's own animation frame (a skip's snap, the read beat's grow, a
       re-show) draws once, in the next frame: a skipped battle snapped, re-showed and grew both dice in ONE task — 4–6 full
       canvas draws (~20–40 ms at CPU ×4) of which the screen only ever showed the last. Inside roll2's frame (tick) it draws at once. */
    var tick = false, drawRaf = 0;
    function drawSoon() {
      dirty = true;
      if (tick || typeof requestAnimationFrame !== 'function') { render(); return; }
      if (!drawRaf) drawRaf = requestAnimationFrame(function () { drawRaf = 0; if (dirty) render(); });
    }
    function render() {
      dirty = false;
      if (!ctx) return;
      fit(S);
      if (!asc) metrics();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      var sc = S || 1, RV = V.map(function (v) { return mul(rotv(q, v), E2 * sc); });
      var vis = [];
      FACES.forEach(function (f, i) {
        var c = mul(rotv(q, f.c), E2 * sc), n = rotv(q, f.n);
        if (n[0] * -c[0] + n[1] * -c[1] + n[2] * (PERSP - c[2]) > 0) vis.push({ i: i, f: f, c: c, n: n });   // backface-visibility: hidden
      });
      vis.sort(function (a, b) { return a.c[2] - b.c[2]; });
      var pop = landed ? easeBack((now() - popT0) / 160) : 0;
      ctx.lineJoin = 'round'; ctx.imageSmoothingEnabled = true;
      vis.forEach(function (o) {
        var f = o.f, c = o.c, L = Math.max(0, dot(o.n, light)), k = 0.48 + 0.62 * L;
        var col = rgb.map(function (v) { return Math.min(255, Math.round(v * k + (L > 0.92 ? 40 : 0))); });
        var dim = landed && o.i !== fi ? 0.78 : 1;                 // the landed die dims every face but the result
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        f.v.forEach(function (j, z) { var p = proj(RV[j]); if (z) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
        ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = shade(col, dim); ctx.fill();
        ctx.lineWidth = 0.7 * DPR; ctx.stroke();                   // a hairline in the face's own colour closes the anti-aliasing seam
        // the number: the face plane mapped onto the screen at the number's centre (affine — the 600 px perspective barely bends a 13 px glyph)
        var r = rotv(q, f.right), u = rotv(q, f.up), s1 = 1.02 * sc;
        var A = add(c, mul(u, -YC * s1)), P0 = proj(A), Px = proj(add(A, mul(r, s1))), Py = proj(add(A, mul(u, -s1)));
        var front = o.i === fi && landed, g = front ? 1 + 0.28 * pop : 1;
        var pc = Math.round(Math.min(1, pop) * 4) / 4, fill = front ? shade([255, 255 - 9 * pc, 255 - 55 * pc], 1) : shade([255, 255, 255], dim);   // white → #FFF6C8 in 4 steps
        var sp = sprite(f.num, fill, dim);
        ctx.setTransform((Px[0] - P0[0]) * g, (Px[1] - P0[1]) * g, (Py[0] - P0[0]) * g, (Py[1] - P0[1]) * g, P0[0], P0[1]);
        ctx.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
      });
      if (landed && now() - popT0 < 170 && !popRaf) popRaf = raf(function () { popRaf = 0; render(); });
    }
    function setQ(nq, tx, ty, s, lazy) {
      q = nq; S = s || 1;
      var lift = s > 1 ? (s - 1) * size * 0.5 : 0;     // a grown die grows upward: its bottom stays clear of the label under it
      TX = tx || 0; TY = (ty || 0) - lift;
      var t = TX || TY ? 'translate(' + TX.toFixed(1) + 'px,' + TY.toFixed(1) + 'px)' : '';
      if (t !== cvT) { cvT = t; cv.style.transform = t; }
      sh.style.transform = 'translateX(' + (tx || 0) + 'px) scale(' + (1 - Math.min(0.5, Math.max(0, -(ty || 0)) / size)) + ')';
      if (lazy === 2) return;                          // V52:speed — the caller draws (setPose: once per pose)
      if (lazy) renderSoon(); else drawSoon();
    }
    function frontFace() { var best = 0, bv = -2; FACES.forEach(function (f, i) { var z = rotv(q, f.n)[2]; if (z > bv) { bv = z; best = i; } }); return FACES[best].num; }
    setQ(q, 0, 0, 1, true);
    var api = { el: el, frontFace: frontFace, size: size }, cur = null;
    var G = 1, lastPose = null;          // V5: grow factor (the read beat enlarges both dice) — applied inside the 3D body's own transform
    api.show = function (face, tx) { sqw.style.transform = ''; lastPose = null; res(false); setQ(QF[BYNUM[face]], tx || 0, 0, G, true); el.dataset.face = String(face); };
    /** V5: enlarge the die in place by s (1 = normal). Scales the 3D body + shadow, not the box, so the layout and the parent's
        opacity / filter stay untouched (a transform or zoom on the box can drop a faded slot from the frame in Chromium). */
    api.grow = function (sc) { G = sc > 0 ? sc : 1; if (lastPose) api.setPose(lastPose); else setQ(q, 0, 0, G); el.dataset.grow = String(G); };
    api.snap = function () { if (cur) cur.snap(); };
    api.spin = function (on) { el.classList.toggle('d20-idle', !!on); };
    /** fast → slower → slower → teeter on an edge → slowly tip onto `face` */
    api.roll = function (o) {
      o = o || {};
      var k = o.k == null ? 1 : o.k, tm = timing(k);
      var P = plan(o.face, o.seed || 1, { k: k, zones: o.zones, teeter: o.teeter }), T = tm.tumble, teeterMs = tm.teeter, tipMs = tm.tip, total = tm.total;
      var travel = o.travel || 0;   // px of horizontal travel (the die rolls across the scale)
      var t0 = null, lastFace = null, step = 0, hops = 0, phase = '', done = false, resolveFn = null;
      var tF = P[P.length - 2].face;
      function setPhase(p) { if (p !== phase) { phase = p; el.dataset.phase = p; if (o.onPhase) o.onPhase(p); } }
      function finish() {
        if (done) return; done = true; cur = null;
        setQ(QF[BYNUM[o.face]], travel / 2, 0, 1); setPhase('settled');
        if (resolveFn) resolveFn();
      }
      var ctl = { snap: function () { if (!done) { if (o.onSnap) o.onSnap(); finish(); } } };
      cur = ctl;
      return new Promise(function (resolve) {
        resolveFn = resolve;
        if (o.reduced) {           // cross-fade through 6 faces in place over 900 ms, then the result
          var nb = P.slice(-7, -1).map(function (x) { return x.face; }), i0 = 0;
          setPhase('tumble');
          (function fade() {
            if (done) return;
            if (i0 < nb.length) { setQ(QF[BYNUM[nb[i0]]], travel / 2, 0, 1); if (o.onStep) o.onStep(i0); i0++; setTimeout(fade, 150); }
            else finish();
          })();
          return;
        }
        function frame() {
          if (done) return;
          var t = now() - t0, nq, tx = 0, ty = 0, sc = 1;
          while (step < P.length - 1 && P[step].t <= t && P[step].t <= T) { if (o.onStep && step > 0) o.onStep(step - 1); step++; }
          if (t < T) {
            setPhase('tumble');
            var i = 0; while (i < P.length - 2 && P[i + 1].t <= t) i++;
            var a = P[i], b = P[Math.min(i + 1, P.length - 2)], u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
            nq = slerp(QF[BYNUM[a.face]], QF[BYNUM[b.face]], u);
            var p = t / T;
            var hop = Math.abs(Math.sin(p * Math.PI * 4.5)) * (1 - p) * size * 0.55;
            var nh = Math.floor(p * 4.5); if (nh > hops) { hops = nh; if (o.onBounce) o.onBounce(hops); }
            ty = -hop; tx = travel * (1 - Math.pow(1 - p, 2.2)) - travel / 2;
            sc = 1 + 0.05 * (1 - p);
          } else if (t < T + teeterMs) {
            setPhase('teeter');
            var w = (t - T) / teeterMs, rock = 0.42 + 0.16 * Math.sin(w * Math.PI * 3) * (1 - w);
            nq = slerp(QF[BYNUM[tF]], QF[BYNUM[o.face]], rock);
            tx = travel / 2;
          } else if (t < T + teeterMs + tipMs) {
            setPhase('tip');
            var w2 = (t - T - teeterMs) / tipMs, e = w2 * w2 * w2;
            nq = slerp(QF[BYNUM[tF]], QF[BYNUM[o.face]], 0.42 + 0.58 * e);
            tx = travel / 2;
          } else {
            setPhase('settle');
            var w3 = Math.min(1, (t - T - teeterMs - tipMs) / Math.max(1, tm.settle));
            nq = QF[BYNUM[o.face]]; tx = travel / 2; sc = 1 + 0.12 * Math.sin(w3 * Math.PI);
          }
          tick = true; setQ(nq, tx, ty, sc); tick = false;
          var ff = frontFace(); if (ff !== lastFace) { lastFace = ff; if (o.onFace) o.onFace(ff, t); }
          if (t < total) raf(frame); else finish();
        }
        raf(function () { t0 = now(); frame(); setTimeout(function () { if (!done) finish(); }, total + 10); });   // lands on time even when frames are slow
      });
    };
    // ---- V4 pose API
    function frontIdx() { var best = 0, bv = -2; FACES.forEach(function (f, i) { var z = rotv(q, f.n)[2]; if (z > bv) { bv = z; best = i; } }); return best; }
    api.setPose = function (p) {
      lastPose = p;
      res(p.phase === 'fly' || p.phase === 'tumble');
      setQ(p.q, 0, 0, G !== 1 ? G : 0, 2);
      sqw.style.transform = 'translate(' + p.tx.toFixed(1) + 'px,' + p.ty.toFixed(1) + 'px) scale(' + p.sx.toFixed(3) + ',' + p.sy.toFixed(3) + ')';
      sh.style.transform = 'translateX(' + p.tx.toFixed(1) + 'px) scale(' + (p.shadow.s * G).toFixed(3) + ')';
      sh.style.opacity = p.shadow.o.toFixed(2);
      var bl = p.blur > 0.15 ? Math.round(p.blur * 4) / 4 : 0;      // V51:fix — the motion blur in 0.25 px steps: a new filter value is a new render surface
      if (bl !== sqw._bl) { sqw._bl = bl; sqw.style.filter = bl ? 'blur(' + bl + 'px)' : ''; }
      var nfi = frontIdx(), nl = p.phase === 'settled';
      api.front = FACES[nfi].num;
      /* V52:speed (round 3) — attributes written only when they change: a data-* write (even of the same value) re-matched the
         die's attribute selectors and restyled its subtree in every frame of the roll */
      if (el.dataset.phase !== p.phase) el.dataset.phase = p.phase;
      var fs0 = String(api.front); if (el.dataset.face !== fs0) el.dataset.face = fs0;
      if (el.classList.contains('landed') !== nl) el.classList.toggle('landed', nl);
      if (nfi !== fi || nl !== landed) { fi = nfi; if (nl && !landed) popT0 = now(); landed = nl; }   // V51:fix — front / landed are canvas state
      drawSoon();
    };
    api.idle = function (t) {
      api.setPose({ q: qmul(quatAxis(norm([0.3, 1, 0.2]), t / 900), QF[BYNUM[20]]), tx: 0, ty: -4 - 3 * Math.sin(t / 300), sx: 1, sy: 1, shadow: { s: 0.9, o: 0.35 }, phase: 'idle' });
    };
    /** V4 live roll: rAF over poseAt(P, t). o = plan2 opts + {onStep(i), onBounce(n), onPhase(p)}. seek(t)/snap() jump (skip). */
    api.roll2 = function (o) {
      var P = plan2(Object.assign({ size: size }, o)), t0 = null, done = false, res = null, lastStep = -1, lastC = -1, lastPh = '';
      api.plan = P;
      function show(t) {
        var p = poseAt(P, t); api.setPose(p);
        if (p.step !== lastStep) { if (p.step > 0 && p.step <= P.path.length - 1 && o.onStep) o.onStep(p.step - 1); lastStep = p.step; }
        if (p.contact !== lastC) { if (p.contact >= 0 && o.onBounce) o.onBounce(p.contact); lastC = p.contact; }
        if (p.phase !== lastPh) { lastPh = p.phase; if (o.onPhase) o.onPhase(p.phase); }
      }
      function end() { if (done) return; done = true; cur = null; lastStep = 1e9; lastC = 1e9; show(P.tm.total); if (res) res(); }
      cur = { snap: end };
      api.seek = function (t) { if (t >= P.tm.total) end(); else show(t); };
      return new Promise(function (r) {
        res = r;
        function fr() { if (done) return; tick = true; try { var t = now() - t0; if (t >= P.tm.total) { end(); return; } show(t); } finally { tick = false; } raf(fr); }
        raf(function () { t0 = now(); fr(); });
        setTimeout(function () { if (!done) end(); }, P.tm.total + 60);       // lands on time even when frames are slow
      });
    };
    return api;
  }
  return { d20: { plan2: plan2, poseAt: poseAt, timing2: timing2, PRESET: PRESET, create: create, neighbours: neighbours, plan: plan, teeterFor: teeterFor, timing: timing, FACES: FACES.map(function (f) { return f.num; }), OPP: function (n) { return 21 - n; } } };
});
