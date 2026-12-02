'use strict';
// Piece worth by regression: game result (p1 score 1/0.5/0) on piece-count differences (p1 − p2) at snapshots.
// node regress.js file.jsonl [file2 ...]
const agg = require('./agg');
const CL = ['P', 'N', 'B', 'R', 'Q'];
function solve(A, b) {           // Gaussian elimination
  const n = A.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j < n; j++) A[k][j] -= f * A[i][j]; b[k] -= f * b[i]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
  return x;
}
function fit(G) {
  const X = [], y = [];
  G.forEach(function (g) {
    const res = g.winner === 'p1' ? 1 : (g.winner === 'p2' ? 0 : 0.5);
    g.snaps.forEach(function (sn) {
      const row = [1].concat(CL.map(function (c) { return sn.cnt.p1[c] - sn.cnt.p2[c]; }));
      X.push(row); y.push(res);
    });
  });
  const k = CL.length + 1, XtX = [], Xty = new Array(k).fill(0);
  for (let i = 0; i < k; i++) XtX.push(new Array(k).fill(0));
  X.forEach(function (r, n) { for (let i = 0; i < k; i++) { Xty[i] += r[i] * y[n]; for (let j = 0; j < k; j++) XtX[i][j] += r[i] * r[j]; } });
  const beta = solve(XtX, Xty);
  // standard errors (homoscedastic) for a rough noise read
  let rss = 0; X.forEach(function (r, n) { let p = 0; for (let i = 0; i < k; i++) p += r[i] * beta[i]; rss += (y[n] - p) * (y[n] - p); });
  const coef = {}; CL.forEach(function (c, i) { coef[c] = beta[i + 1]; });
  // fitted scale: least squares worth = s·[1,3,3,5,9]
  const V = [1, 3, 3, 5, 9];
  const sc = CL.reduce(function (s, c, i) { return s + coef[c] * V[i]; }, 0) / V.reduce(function (s, v) { return s + v * v; }, 0);
  const norm = {}; CL.forEach(function (c) { norm[c] = +(coef[c] / sc).toFixed(2); });
  const mean = function (a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; };
  const nv = CL.map(function (c) { return norm[c]; }), mv = mean(nv), m0 = mean(V);
  const corr = nv.reduce(function (s, v, i) { return s + (v - mv) * (V[i] - m0); }, 0) /
    Math.sqrt(nv.reduce(function (s, v) { return s + (v - mv) * (v - mv); }, 0) * V.reduce(function (s, v) { return s + (v - m0) * (v - m0); }, 0));
  const perN = {}; CL.forEach(function (c) { perN[c] = +(3 * coef[c] / coef.N).toFixed(2); });
  return { samples: X.length, worthFitToChessScale: norm, perKnight3: perN, corr: +corr.toFixed(3), rawPerPiece: CL.map(function (c) { return +coef[c].toFixed(3); }) };
}
if (require.main === module) {
  let G = [];
  process.argv.slice(2).forEach(function (f) { G = G.concat(agg.load(f)); });
  console.log(JSON.stringify(fit(G)));
}
module.exports = { fit };
