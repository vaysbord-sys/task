/* PROTOTYPE for V3 battle screen — BC.d20: a real-looking 3D d20 in plain CSS 3D (20 clip-path triangles).
 * Purely visual: the face is decided by the engine before the roll; this only animates towards it.
 *   var die = BC.d20.create({ size: 84, team: 'tk' });   host.appendChild(die.el)
 *   die.show(face)                       snap a face to the viewer (reduced motion / skip)
 *   die.roll({ face, teeter, seed, onFace(f), ms }) → Promise   fast → slower → slower → teeter → tip onto `face`
 *   BC.d20.neighbours(face) → [a,b,c]    faces sharing an edge (for the teeter)
 *   BC.d20.plan(face, seed, ms) → [{t, face}]   the face walk and its timing (pure; testable in node)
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
  /** face walk: N=14 tumbles (a random walk over neighbouring faces) on t_i = T·(i/N)^2, then teeter face, then the final face */
  function plan(face, seed, opts) {
    opts = opts || {};
    var R = mulberry32((seed >>> 0) || 1), N = opts.n || 14, T = opts.tumbleMs || 2200;
    var teeter = opts.teeter || neighbours(face)[Math.floor(R() * 3)];
    // walk backwards from the teeter face so the last tumble lands next to it
    var path = [teeter], cur = teeter;
    for (var i = 0; i < N; i++) { var nb = neighbours(cur).filter(function (x) { return x !== path[1] && x !== face; }); cur = nb[Math.floor(R() * nb.length)]; path.unshift(cur); }
    var out = [];
    for (var j = 0; j <= N; j++) out.push({ t: Math.round(T * Math.pow(j / N, 2)), face: path[j], phase: 'tumble' });
    out[out.length - 1].phase = 'teeter';
    out.push({ t: T + (opts.teeterMs || 450) + (opts.tipMs || 260), face: face, phase: 'land' });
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

  // ---- DOM
  var CSS = '.d20{position:relative;perspective:600px;}' +
    '.d20-body{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d;}' +
    '.d20-f{position:absolute;clip-path:polygon(50% 0,100% 100%,0 100%);display:flex;align-items:flex-end;justify-content:center;' +
    'background:var(--d20-c,#7C3AED);font:900 var(--d20-fs,20px)/1 var(--f-display,"Arial Black",sans-serif);color:#fff;' +
    '-webkit-text-stroke:var(--d20-st,3px) #150630;paint-order:stroke fill;}' +
    '.d20-f b{display:block;margin-bottom:22%;}' +
    '.d20-shadow{position:absolute;left:12%;right:12%;bottom:-14%;height:18%;border-radius:50%;background:rgba(21,6,48,.45);filter:blur(4px);}';
  var injected = false;
  function inject() { if (injected || typeof document === 'undefined') return; injected = true; var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  var TEAM = { tk: [124, 58, 237], mr: [255, 159, 28] };

  function create(opts) {
    inject();
    opts = opts || {};
    var size = opts.size || 84, edge = size * 0.62, h = edge * Math.sqrt(3) / 2, R = edge * 0.7558;
    var rgb = TEAM[opts.team] || TEAM.tk;
    var el = document.createElement('div'); el.className = 'd20'; el.style.width = el.style.height = size + 'px';
    el.style.setProperty('--d20-fs', Math.round(size * 0.22) + 'px'); el.style.setProperty('--d20-st', Math.max(2, Math.round(size / 28)) + 'px');
    var sh = document.createElement('div'); sh.className = 'd20-shadow'; el.appendChild(sh);
    var body = document.createElement('div'); body.className = 'd20-body'; el.appendChild(body);
    var faces = FACES.map(function (f) {
      var d = document.createElement('div'); d.className = 'd20-f';
      d.style.width = edge + 'px'; d.style.height = h + 'px'; d.style.left = (-edge / 2) + 'px'; d.style.top = (-2 * h / 3) + 'px';
      d.style.transformOrigin = (edge / 2) + 'px ' + (2 * h / 3) + 'px';
      // face frame: CSS x = right, CSS y = −up (towards the base), z = n; pushed out to the face centre
      var r = f.right, u = f.up, n = f.n, c = mul(f.c, R / Math.sqrt(dot(f.c, f.c)));
      d.style.transform = 'matrix3d(' + [r[0], r[1], r[2], 0, -u[0], -u[1], -u[2], 0, n[0], n[1], n[2], 0, c[0], c[1], c[2], 1].map(function (v) { return +v.toFixed(5); }).join(',') + ')';
      var b = document.createElement('b'); b.textContent = String(f.num); if (f.num === 6 || f.num === 9) b.style.textDecoration = 'underline';
      d.appendChild(b); body.appendChild(d);
      return d;
    });
    var q = QF[BYNUM[20]];
    var light = norm([-0.45, -0.7, 0.75]);   // upper-left, towards the viewer
    function setQ(nq, tx, ty, s) {
      q = nq;
      body.style.transform = 'translate3d(' + (tx || 0) + 'px,' + (ty || 0) + 'px,0) ' + cssMatrix(q) + (s ? ' scale3d(' + s + ',' + s + ',' + s + ')' : '');
      sh.style.transform = 'translateX(' + (tx || 0) + 'px) scale(' + (1 - Math.min(0.5, Math.max(0, -(ty || 0)) / size)) + ')';
      FACES.forEach(function (f, i) {
        var nn = rotv(q, f.n), L = Math.max(0, dot(nn, light));
        var k = 0.48 + 0.62 * L;
        faces[i].style.setProperty('--d20-c', 'rgb(' + rgb.map(function (v) { return Math.min(255, Math.round(v * k + (L > 0.92 ? 40 : 0))); }).join(',') + ')');
      });
    }
    function frontFace() { var best = 0, bv = -2; FACES.forEach(function (f, i) { var z = rotv(q, f.n)[2]; if (z > bv) { bv = z; best = i; } }); return FACES[best].num; }
    setQ(q);
    var api = { el: el, frontFace: frontFace };
    api.show = function (face) { setQ(QF[BYNUM[face]]); };
    /** fast → slower → slower → teeter on an edge → slowly tip onto `face` */
    api.roll = function (o) {
      var P = plan(o.face, o.seed || 1, o), T = P[P.length - 2].t, teeterMs = o.teeterMs || 450, tipMs = o.tipMs || 260, total = P[P.length - 1].t + 160;
      var travel = o.travel || 0;   // px of horizontal travel (the die rolls across the scale)
      var raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : function (f) { return setTimeout(function () { f(Date.now()); }, 16); };
      var t0 = null, lastFace = null, spinAxis = norm([0.3, 1, 0.2]);
      return new Promise(function (resolve) {
        function frame(now) {
          if (t0 == null) t0 = now;
          var t = now - t0, nq, tx = 0, ty = 0, sc = 1;
          if (t < T) {
            // between face i and i+1 of the walk: slerp plus a spin that fades out (motion blur feel at the start)
            var i = 0; while (i < P.length - 2 && P[i + 1].t <= t) i++;
            var a = P[i], b = P[Math.min(i + 1, P.length - 2)], u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
            nq = slerp(QF[BYNUM[a.face]], QF[BYNUM[b.face]], u);
            var p = t / T;
            // hops: 4 bounces with decaying height, travel decelerates (ease-out)
            var hop = Math.abs(Math.sin(p * Math.PI * 4.5)) * (1 - p) * size * 0.55;
            ty = -hop; tx = travel * (1 - Math.pow(1 - p, 2.2)) - travel / 2;
            sc = 1 + 0.05 * (1 - p);
          } else if (t < T + teeterMs) {
            // balancing on the edge between the teeter face and the final face: two damped rocks
            var w = (t - T) / teeterMs, rock = 0.42 + 0.16 * Math.sin(w * Math.PI * 3) * (1 - w);
            nq = slerp(QF[BYNUM[P[P.length - 2].face]], QF[BYNUM[o.face]], rock);
            tx = travel / 2;
          } else if (t < T + teeterMs + tipMs) {
            var w2 = (t - T - teeterMs) / tipMs, e = w2 * w2 * w2;           // ease-in: slow start, then falls
            nq = slerp(QF[BYNUM[P[P.length - 2].face]], QF[BYNUM[o.face]], 0.42 + 0.58 * e);
            tx = travel / 2;
          } else {
            var w3 = Math.min(1, (t - T - teeterMs - tipMs) / 160);
            nq = QF[BYNUM[o.face]]; tx = travel / 2; sc = 1 + 0.12 * Math.sin(w3 * Math.PI);  // settle thump
          }
          setQ(nq, tx, ty, sc);
          var ff = frontFace(); if (ff !== lastFace) { lastFace = ff; if (o.onFace) o.onFace(ff, t); }
          if (t < total) raf(frame); else { setQ(QF[BYNUM[o.face]], travel / 2, 0, 1); resolve(); }
        }
        raf(frame);
      });
    };
    return api;
  }
  return { d20: { create: create, neighbours: neighbours, plan: plan, FACES: FACES.map(function (f) { return f.num; }) } };
});
