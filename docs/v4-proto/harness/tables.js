'use strict';
// Exact P1/O1 tables for a model (no simulation): node tables.js A|B ['{over json}']
const M = require('./models');
const CLS = ['P', 'N', 'B', 'R', 'Q', 'K'];
function piece(m, cls, hp, extra) {
  const mx = m.hp(cls);
  return Object.assign({ cls, hp: hp == null ? mx : hp, maxHp: mx, armour: cls === 'K', stars: 0 }, extra || {});
}
function enumerate(m, att, def, mo) {
  const r = { bands: {}, ko: 0, nochange: 0, backfire: 0, trans: {} };
  for (let a = 1; a <= 20; a++) for (let d = 1; d <= 20; d++) {
    const o = m.resolve(att, def, a, d, mo || {});
    r.bands[o.band] = (r.bands[o.band] || 0) + 1 / 400;
    if (o.defHp <= 0) r.ko += 1 / 400;
    if (o.attHp < att.hp) r.backfire += 1 / 400;
    if (o.defHp === def.hp && o.attHp === att.hp && o.defArmour === def.armour) r.nochange += 1 / 400;
    const k = o.defHp <= 0 ? 'KO' : o.defHp + ':' + (o.defArmour ? 1 : 0);
    r.trans[k] = (r.trans[k] || 0) + 1 / 400;
  }
  return r;
}
/** expected attacks for a fresh, immortal attacker to K.O. a full-HP defender (backfire = wasted attack) */
function attacksToKO(m, ac, dc, mo) {
  const memo = {};
  function E(hp, arm) {
    const k = hp + ':' + arm;
    if (memo[k] != null) return memo[k];
    const att = piece(m, ac, 99, { maxHp: 99, armour: false }), def = piece(m, dc, hp, { armour: arm });
    const t = enumerate(m, att, def, mo).trans;
    let stay = 0, acc = 1;
    Object.keys(t).forEach(function (kk) {
      if (kk === 'KO') return;
      const [h, a] = kk.split(':').map(Number);
      if (h === hp && !!a === arm) stay += t[kk]; else acc += t[kk] * E(h, !!a);
    });
    return (memo[k] = acc / (1 - stay));
  }
  return E(m.hp(dc), dc === 'K');
}
function pct(x) { return (100 * x).toFixed(1); }
function report(m) {
  const out = [];
  const ev = enumerate(m, piece(m, 'N'), piece(m, 'N'));
  out.push('EVEN (N vs N, full HP, no modifiers) bands %: ' + Object.keys(ev.bands).map(function (b) { return b + ' ' + pct(ev.bands[b]); }).join(' · ') +
    ' | one-shot K.O. ' + pct(ev.ko) + ' | no change ' + pct(ev.nochange) + ' | backfire ' + pct(ev.backfire));
  out.push('HP: ' + CLS.map(function (c) { return c + m.hp(c); }).join(' '));
  out.push('ONE-SHOT K.O. % (rows attacker, cols defender ' + CLS.join(' ') + ')');
  CLS.forEach(function (a) { out.push('  ' + a + ': ' + CLS.map(function (d) { return pct(enumerate(m, piece(m, a), piece(m, d)).ko).padStart(5); }).join(' ')); });
  out.push('E[ATTACKS TO K.O.] (exact)');
  CLS.forEach(function (a) { out.push('  ' + a + ': ' + CLS.map(function (d) { return attacksToKO(m, a, d).toFixed(2).padStart(5); }).join(' ')); });
  out.push('WOUNDED AT 1 HP: P(K.O.) per attack | P(K.O. | defender lost HP or died) — the "wound is short-lived" check');
  CLS.forEach(function (a) {
    out.push('  ' + a + ': ' + CLS.map(function (d) {
      const def = piece(m, d, 1, { armour: false }), e = enumerate(m, piece(m, a), def);
      return pct(e.ko).padStart(5);
    }).join(' '));
  });
  out.push('WOUNDED (1 HP below max): P(K.O.) per attack');
  CLS.forEach(function (a) {
    out.push('  ' + a + ': ' + CLS.map(function (d) {
      const mx = m.hp(d), def = piece(m, d, mx - 1, { armour: false }), e = enumerate(m, piece(m, a), def);
      return pct(e.ko).padStart(5);
    }).join(' '));
  });
  // modifiers
  const sp = enumerate(m, piece(m, 'N'), piece(m, 'N'), { special: true }), pw = enumerate(m, piece(m, 'N'), piece(m, 'N'), { power: true });
  out.push('EVEN with PERFECT: K.O. ' + pct(pw.ko) + ' · with SPECIAL: K.O. ' + pct(sp.ko) + ' (P vs Q special ' +
    pct(enumerate(m, piece(m, 'P'), piece(m, 'Q'), { special: true }).ko) + ')');
  const s3 = enumerate(m, piece(m, 'N', null, { stars: 3 }), piece(m, 'N'));
  out.push('EVEN with 3 stars: K.O. ' + pct(s3.ko));
  return out.join('\n');
}
module.exports = { enumerate, attacksToKO, piece, report };
if (require.main === module) {
  const m = M.make(process.argv[2], process.argv[3] ? JSON.parse(process.argv[3]) : {});
  console.log('MODEL ' + process.argv[2] + (process.argv[3] ? ' ' + process.argv[3] : ''));
  console.log(report(m));
}
