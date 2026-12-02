'use strict';
// Exact P1/O1 gate check for a model variant: node gates1.js A '{over}'
const M = require('./models'), T = require('./tables');
const CLS = ['P', 'N', 'B', 'R', 'Q', 'K'];
function gates(m) {
  const pc = function (c, hp, x) { return T.piece(m, c, hp, x); };
  const ev = T.enumerate(m, pc('N'), pc('N'));
  const evP = T.enumerate(m, pc('P'), pc('P'));
  const ko = {}, ea = {};
  CLS.forEach(function (a) { ko[a] = {}; ea[a] = {}; CLS.forEach(function (d) { ko[a][d] = T.enumerate(m, pc(a), pc(d)).ko; ea[a][d] = T.attacksToKO(m, a, d); }); });
  const g = {
    evenBands: Object.fromEntries(Object.entries(ev.bands).map(function (e) { return [e[0], +(100 * e[1]).toFixed(1)]; })),
    evenKO_NN: +(100 * ev.ko).toFixed(1), evenKO_PP: +(100 * evP.ko).toFixed(1), evenKO_RR: +(100 * ko.R.R).toFixed(1), evenKO_QQ: +(100 * ko.Q.Q).toFixed(1),
    evenAttacksMax: +Math.max(ea.P.P, ea.N.N, ea.R.R, ea.Q.Q, ea.N.B).toFixed(2),
    strongWeak: { QP: +ea.Q.P.toFixed(2), RP: +ea.R.P.toFixed(2), QN: +ea.Q.N.toFixed(2), RN: +ea.R.N.toFixed(2) },
    weakStrong: { PQ: +ea.P.Q.toFixed(2), PR: +ea.P.R.toFixed(2), NQ: +ea.N.Q.toFixed(2), PK: +ea.P.K.toFixed(2), NK: +ea.N.K.toFixed(2), RK: +ea.R.K.toFixed(2), QK: +ea.Q.K.toFixed(2) },
    oneShot: { NP: +(100 * ko.N.P).toFixed(1), PN: +(100 * ko.P.N).toFixed(1), RN: +(100 * ko.R.N).toFixed(1), NR: +(100 * ko.N.R).toFixed(1), QP: +(100 * ko.Q.P).toFixed(1), PQ: +(100 * ko.P.Q).toFixed(1), QR: +(100 * ko.Q.R).toFixed(1) },
    nochangeEven: +(100 * ev.nochange).toFixed(1), backfireEven: +(100 * ev.backfire).toFixed(1)
  };
  // wounded follow-up between equal pieces: target at 1 HP below max (after one ordinary graze)
  const wf = {};
  ['P', 'N', 'R', 'Q'].forEach(function (c) { const mx = m.hp(c); wf[c] = +(100 * T.enumerate(m, pc(c), pc(c, mx - 1, { armour: false })).ko).toFixed(1); });
  g.woundedNextKO_equal = wf;
  const P1 = g.evenKO_NN >= 30 && g.evenKO_NN <= 45 && g.evenAttacksMax <= 2.0 && g.strongWeak.QP <= 1.3 && g.strongWeak.RP <= 1.3 &&
    g.weakStrong.PQ <= 3.5 && g.weakStrong.PR <= 3.5;
  g.P1pass = P1; g.P1passInclKing = P1 && g.weakStrong.PK <= 3.5;
  return g;
}
module.exports = { gates };
if (require.main === module) {
  const m = M.make(process.argv[2], process.argv[3] ? JSON.parse(process.argv[3]) : {});
  console.log(JSON.stringify(gates(m)));
}
