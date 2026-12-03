/* d20.js — BC.d20: a real-looking 3D d20 in plain CSS 3D (20 gradient-painted triangles), docs/V3.md §3.3.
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
  function cssMatrix(q) {
    var x = q[0], y = q[1], z = q[2], w = q[3];
    var m = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
      2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
      2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1];
    return 'matrix3d(' + m.map(function (v) { return +v.toFixed(5); }).join(',') + ')';
  }


  // ================================================================== V4: pure pose rolls (§3.2)
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function easeOut(p, e) { return 1 - Math.pow(1 - clamp(p, 0, 1), e || 2.2); }
  /** Normal-speed presets (ms). 'att' lands at 1050 after the throw; 'def' takes 900 (thrown at 1100 → lands 2000). */
  // V41 (owner N4) made both dice ~2 s quicker; V5 (owner): "after both dice are thrown, spin them half a second longer" —
  // each die tumbles +250 ms (attacker lands 1050, defender 2000), so the pair reads as one longer, clearer throw.
  var PRESET = {
    att: { fly: 110, tumble: 740, teeter: 120, tip: 80, settle: 100, n: 8, bounces: [0.5, 0.2], squash: [0.18, 0.08, 0.04] },
    def: { fly: 100, tumble: 590, teeter: 150, tip: 60, settle: 100, n: 7, bounces: [0.45, 0.18], squash: [0.16, 0.07, 0.035] }
  };
  /** timing at speed k (Normal 1, Fast .5, turbo .1); rm = reduced motion (cross-fade through 4 faces, 100 ms each).
   *  extra (Normal ms, scaled by k): added to the tumble — V5 reroll: the first throw drops the extra spin (−250) and the
   *  second throw is a short joint tumble, so a rerolled battle keeps the same TAP time. Never below 120 ms of tumble. */
  function timing2(role, k, rm, extra) {
    var p = PRESET[role] || PRESET.att; k = k == null ? 1 : k;
    var o = { n: p.n, bounces: p.bounces, squash: p.squash };
    if (rm) { o.fly = 0; o.tumble = 400; o.teeter = 0; o.tip = 0; o.settle = 0; o.n = 3; o.bounces = [0, 0]; o.squash = [0, 0, 0]; }
    else ['fly', 'tumble', 'teeter', 'tip', 'settle'].forEach(function (x) { o[x] = Math.round(p[x] * k); });
    if (extra && !rm) { o.tumble = Math.max(Math.round(120 * k), o.tumble + Math.round(extra * k)); if (extra < 0) o.n = Math.max(4, o.n - Math.round(-extra / 120)); }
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
  var CSS = '.d20{position:relative;perspective:600px;}' +
    '.d20-body{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d;}' +
    // each face is a triangle painted by two corner gradients (no clip-path masks — 40 clipped 3D layers re-masked every frame
    // dropped the battle screen to 2-14 fps on software GL; the gradients cost nothing and look the same)
    '.d20-f{position:absolute;display:flex;align-items:flex-end;justify-content:center;' +
    'background:linear-gradient(to bottom right,transparent calc(50% - .6px),var(--d20-c,#7C3AED) 50%) left/50.4% 100% no-repeat,' +
    'linear-gradient(to bottom left,transparent calc(50% - .6px),var(--d20-c,#7C3AED) 50%) right/50.4% 100% no-repeat;font:900 var(--d20-fs,20px)/1 var(--f-display,"Arial Black",sans-serif);color:#fff;' +
    '-webkit-text-stroke:var(--d20-st,3px) #150630;paint-order:stroke fill;-webkit-backface-visibility:hidden;backface-visibility:hidden;}' +
    '.d20-f b{display:block;margin-bottom:22%;}' +
    '.d20-shadow{position:absolute;left:12%;right:12%;bottom:-14%;height:18%;border-radius:50%;background:rgba(21,6,48,.45);filter:blur(4px);}' +
    '.d20-sq{position:absolute;inset:0;transform-origin:50% 92%;perspective:600px;}' +
    '.d20-f b{transition:transform .16s cubic-bezier(.34,1.56,.64,1),color .16s;}' +
    '.d20.landed .d20-f.front b{transform:scale(1.28);color:#FFF6C8;}' +
    '.d20.landed .d20-f:not(.front){filter:brightness(.78);}';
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

  function create(opts) {
    inject();
    opts = opts || {};
    var size = opts.size || 84, edge = size * 0.62, h = edge * Math.sqrt(3) / 2, R = edge * 0.7558;
    var rgb = teamRgb(opts.team);
    var el = document.createElement('div'); el.className = 'd20'; el.style.width = el.style.height = size + 'px';
    el.setAttribute('data-testid', opts.testid || 'd20');
    el.style.setProperty('--d20-fs', Math.round(size * 0.2) + 'px'); el.style.setProperty('--d20-st', Math.max(2, Math.round(size / 28)) + 'px');
    var sh = document.createElement('div'); sh.className = 'd20-shadow'; el.appendChild(sh);
    var sqw = document.createElement('div'); sqw.className = 'd20-sq'; el.appendChild(sqw);   // 2D squash wrapper (keeps the 3D body unskewed)
    var body = document.createElement('div'); body.className = 'd20-body'; sqw.appendChild(body);
    var faces = FACES.map(function (f) {
      var d = document.createElement('div'); d.className = 'd20-f';
      d.style.width = edge + 'px'; d.style.height = h + 'px'; d.style.left = (-edge / 2) + 'px'; d.style.top = (-2 * h / 3) + 'px';
      d.style.transformOrigin = (edge / 2) + 'px ' + (2 * h / 3) + 'px';
      var r = f.right, u = f.up, n = f.n, c = mul(f.c, R / Math.sqrt(dot(f.c, f.c)));
      d.style.transform = 'matrix3d(' + [r[0], r[1], r[2], 0, -u[0], -u[1], -u[2], 0, n[0], n[1], n[2], 0, c[0], c[1], c[2], 1].map(function (v) { return +v.toFixed(5); }).join(',') + ') scale(1.02)';
      var b = document.createElement('b'); b.textContent = String(f.num); if (f.num === 6 || f.num === 9) b.style.textDecoration = 'underline';
      d.appendChild(b); body.appendChild(d);
      return d;
    });
    var q = QF[BYNUM[20]];
    var light = norm([-0.45, -0.7, 0.75]);   // upper-left, towards the viewer
    function setQ(nq, tx, ty, s) {
      q = nq;
      var lift = s > 1 ? (s - 1) * size * 0.5 : 0;     // a grown die grows upward: its bottom stays clear of the label under it
      body.style.transform = 'translate3d(' + (tx || 0) + 'px,' + ((ty || 0) - lift) + 'px,0) ' + cssMatrix(q) + (s ? ' scale3d(' + s + ',' + s + ',' + s + ')' : '');
      sh.style.transform = 'translateX(' + (tx || 0) + 'px) scale(' + (1 - Math.min(0.5, Math.max(0, -(ty || 0)) / size)) + ')';
      FACES.forEach(function (f, i) {
        var nn = rotv(q, f.n);
        // V51:fix — a face turned away is backface-hidden: its colour waits until it turns back (it is set in that frame).
        // The light is stepped (1/48): a tumbling die restyled + repainted ~10 face layers every frame; now only those that changed a step
        if (nn[2] < -0.25 && faces[i]._c) return;
        var L = Math.round(Math.max(0, dot(nn, light)) * 48) / 48;
        var k = 0.48 + 0.62 * L;
        var c = 'rgb(' + rgb.map(function (v) { return Math.min(255, Math.round(v * k + (L > 0.92 ? 40 : 0))); }).join(',') + ')';
        if (faces[i]._c !== c) { faces[i]._c = c; faces[i].style.setProperty('--d20-c', c); }   // V51:debug — unlit faces keep their colour: no restyle / repaint
      });
    }
    function frontFace() { var best = 0, bv = -2; FACES.forEach(function (f, i) { var z = rotv(q, f.n)[2]; if (z > bv) { bv = z; best = i; } }); return FACES[best].num; }
    setQ(q);
    var api = { el: el, frontFace: frontFace, size: size }, cur = null;
    var G = 1, lastPose = null;          // V5: grow factor (the read beat enlarges both dice) — applied inside the 3D body's own transform
    api.show = function (face, tx) { sqw.style.transform = ''; lastPose = null; setQ(QF[BYNUM[face]], tx || 0, 0, G); el.dataset.face = String(face); };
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
          setQ(nq, tx, ty, sc);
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
      setQ(p.q, 0, 0, G !== 1 ? G : 0);
      sqw.style.transform = 'translate(' + p.tx.toFixed(1) + 'px,' + p.ty.toFixed(1) + 'px) scale(' + p.sx.toFixed(3) + ',' + p.sy.toFixed(3) + ')';
      sh.style.transform = 'translateX(' + p.tx.toFixed(1) + 'px) scale(' + (p.shadow.s * G).toFixed(3) + ')';
      sh.style.opacity = p.shadow.o.toFixed(2);
      var bl = p.blur > 0.15 ? Math.round(p.blur * 4) / 4 : 0;      // V51:fix — the motion blur in 0.25 px steps: a new filter value is a new render surface
      if (bl !== sqw._bl) { sqw._bl = bl; sqw.style.filter = bl ? 'blur(' + bl + 'px)' : ''; }
      var fi = frontIdx();
      faces.forEach(function (d, i) { d.classList.toggle('front', i === fi); });
      api.front = FACES[fi].num;
      el.dataset.phase = p.phase; el.dataset.face = String(api.front);
      el.classList.toggle('landed', p.phase === 'settled');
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
        function fr() { if (done) return; var t = now() - t0; if (t >= P.tm.total) { end(); return; } show(t); raf(fr); }
        raf(function () { t0 = now(); fr(); });
        setTimeout(function () { if (!done) end(); }, P.tm.total + 60);       // lands on time even when frames are slow
      });
    };
    return api;
  }
  return { d20: { plan2: plan2, poseAt: poseAt, timing2: timing2, PRESET: PRESET, create: create, neighbours: neighbours, plan: plan, teeterFor: teeterFor, timing: timing, FACES: FACES.map(function (f) { return f.num; }), OPP: function (n) { return 21 - n; } } };
});
