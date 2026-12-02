'use strict';
/* TIMURAJI · Battle Chess — V4 combat REFERENCE (docs/V4-combat.md §1). Pure, no deps, Node.
 * This file is the golden source for BUILD-ENGINE (port the rules into js/engine.js + js/data.js) and for tests
 * (the exact /400 counts printed by `node v4-combat-ref.js` are the expected values in tests/combat4.test.js).
 *
 *   resolve(att, def, fA, fD, mo) -> { band, margin, totals:{att,def}, dmgDef, dmgAtt, defHp, attHp, defArmour, attArmour, ko, armourCrack }
 *     att/def = { cls, hp, maxHp, armour (King's Royal Armour still unused), stars }
 *     fA = attacker face (thrown FIRST), fD = defender face (thrown SECOND), both 1..20
 *     mo = { special, power, ranged, atkExtra, defExtra }   (atkExtra/defExtra: terrain/skill lines, default 0)
 *   enumerate(att, def, mo) -> exact counts over the 400 face pairs (+ aggregated outcome rows for the AI)
 *   attacksToKO(attCls, defCls, mo) -> exact expected attacks for an immortal attacker to K.O. a full-HP defender
 *
 *   node v4-combat-ref.js            -> prints every table quoted in V4-combat.md §1.6
 */
const CLS = {           // §1.2
  P: { hp: 2, atk: 0, def: 0, pow: 0 },
  N: { hp: 3, atk: 1, def: 1, pow: 1 },
  B: { hp: 3, atk: 1, def: 1, pow: 1 },
  R: { hp: 3, atk: 2, def: 2, pow: 1 },
  Q: { hp: 3, atk: 3, def: 3, pow: 1 },
  K: { hp: 4, atk: 1, def: 3, pow: 1 }
};
const BANDS = [         // §1.3: inclusive upper bound of the margin for each band; crit is everything above heavy
  ['backfire', -14], ['miss', -6], ['graze', 1], ['hit', 4], ['heavy', 7], ['crit', Infinity]
];
const BASE_DMG = { graze: 1, hit: 2, heavy: 3 };
const KING_CRIT = 4, BACKFIRE_DMG = 1, SPECIAL_AIM = 3, SPECIAL_DMG = 1, POWER_AIM = 1, STAR_CAP = 3;

function bandOf(margin) { for (let i = 0; i < BANDS.length; i++) if (margin <= BANDS[i][1]) return BANDS[i][0]; return 'crit'; }
function atkMod(att, mo) {
  return CLS[att.cls].atk + Math.min(att.stars || 0, STAR_CAP) + (mo.power ? POWER_AIM : 0) + (mo.special ? SPECIAL_AIM : 0) + (mo.atkExtra || 0);
}
function defMod(def, mo) { return CLS[def.cls].def + (mo.defExtra || 0); }
/** Royal Armour (§1.8): a blow that would leave an armoured King at 0 leaves him at 1 and spends the armour */
function hurt(p, dmg, ko) {
  if (!ko && dmg <= 0) return { hp: p.hp, armour: !!p.armour, crack: false };
  let hp = ko ? 0 : p.hp - dmg;
  if (p.armour && hp <= 0) return { hp: 1, armour: false, crack: true };
  return { hp: Math.max(0, hp), armour: !!p.armour, crack: false };
}
function resolve(att, def, fA, fD, mo) {
  mo = mo || {};
  const tA = fA + atkMod(att, mo), tD = fD + defMod(def, mo), margin = tA - tD;
  let band = bandOf(margin);
  const r = { band, margin, totals: { att: tA, def: tD }, dmgDef: 0, dmgAtt: 0, defHp: def.hp, attHp: att.hp,
    defArmour: !!def.armour, attArmour: !!att.armour, ko: false, attKo: false, armourCrack: null };
  if (band === 'backfire' && (mo.ranged || mo.special)) band = r.band = 'miss';     // §1.4 / §1.9
  if (band === 'miss') return r;
  if (band === 'backfire') {
    const h = hurt(att, BACKFIRE_DMG, false);
    r.dmgAtt = att.hp - h.hp; r.attHp = h.hp; r.attArmour = h.armour; r.attKo = h.hp <= 0; if (h.crack) r.armourCrack = 'att';
    return r;
  }
  const bonus = mo.special ? SPECIAL_DMG : 0;
  let dmg = 0, ko = false;
  if (band === 'crit') { if (def.cls === 'K') dmg = KING_CRIT + bonus; else ko = true; }
  else dmg = BASE_DMG[band] + CLS[att.cls].pow + bonus;
  const h = hurt(def, dmg, ko);
  r.dmgDef = def.hp - h.hp; r.defHp = h.hp; r.defArmour = h.armour; r.ko = h.hp <= 0; if (h.crack) r.armourCrack = 'def';
  return r;
}
function piece(cls, hp, extra) { const mx = CLS[cls].hp; return Object.assign({ cls, hp: hp == null ? mx : hp, maxHp: mx, armour: cls === 'K', stars: 0 }, extra || {}); }
/** exact counts over 400 pairs; rows = outcomes merged by RESULT (what the AI's expectimax needs) */
function enumerate(att, def, mo) {
  const c = { backfire: 0, miss: 0, graze: 0, hit: 0, heavy: 0, crit: 0 }, rows = {};
  let ko = 0, nochange = 0, attDeath = 0, wound = 0, eDmg = 0, eDmgAtt = 0;
  for (let a = 1; a <= 20; a++) for (let d = 1; d <= 20; d++) {
    const r = resolve(att, def, a, d, mo);
    c[r.band]++;
    if (r.ko) ko++; else if (r.dmgDef > 0) wound++;
    if (r.attKo) attDeath++;
    if (!r.dmgDef && !r.dmgAtt && !r.armourCrack) nochange++;
    eDmg += r.dmgDef; eDmgAtt += r.dmgAtt;
    const k = r.defHp + '|' + (r.defArmour ? 1 : 0) + '|' + r.attHp + '|' + (r.attArmour ? 1 : 0);
    const row = rows[k] || (rows[k] = { n: 0, defHp: r.defHp, defArmour: r.defArmour, attHp: r.attHp, attArmour: r.attArmour, bands: {} });
    row.n++; row.bands[r.band] = (row.bands[r.band] || 0) + 1;
  }
  return { counts: c, ko, wound, nochange, attDeath, eDmg: eDmg / 400, eDmgAtt: eDmgAtt / 400,
    rows: Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (x, y) { return y.n - x.n; }) };
}
function attacksToKO(ac, dc, mo) {
  const memo = {};
  function E(hp, arm) {
    const k = hp + ':' + arm;
    if (memo[k] != null) return memo[k];
    const att = piece(ac, 99, { maxHp: 99, armour: false }), def = piece(dc, hp, { armour: arm });
    let stay = 0, acc = 1;
    for (let a = 1; a <= 20; a++) for (let d = 1; d <= 20; d++) {
      const r = resolve(att, def, a, d, mo);
      if (r.ko) continue;
      if (r.defHp === hp && r.defArmour === arm) stay += 1 / 400; else acc += E(r.defHp, r.defArmour) / 400;
    }
    return (memo[k] = acc / (1 - stay));
  }
  return E(CLS[dc].hp, dc === 'K');
}
/** King's Duel (§1.11): P(p1 wins) over 400 pairs, ties re-thrown */
function duelOdds(b1, b2) { let w1 = 0, w2 = 0; for (let a = 1; a <= 20; a++) for (let d = 1; d <= 20; d++) { if (a + b1 > d + b2) w1++; else if (a + b1 < d + b2) w2++; } return w1 / (w1 + w2); }

module.exports = { CLS, BANDS, BASE_DMG, KING_CRIT, BACKFIRE_DMG, SPECIAL_AIM, SPECIAL_DMG, POWER_AIM, bandOf, resolve, enumerate, attacksToKO, piece, duelOdds, atkMod, defMod };

if (require.main === module) {
  const L = ['P', 'N', 'B', 'R', 'Q', 'K'], out = [];
  const pc = function (x) { return (x / 4).toFixed(2).padStart(6); };
  const ev = enumerate(piece('N'), piece('N'), {});
  out.push('EVEN N vs N (counts /400): ' + JSON.stringify(ev.counts) + ' ko ' + ev.ko + ' wound ' + ev.wound + ' nochange ' + ev.nochange + ' E[dmg] ' + ev.eDmg.toFixed(3));
  ['P', 'R', 'Q'].forEach(function (c) { const e = enumerate(piece(c), piece(c), {}); out.push('EVEN ' + c + ' vs ' + c + ': ' + JSON.stringify(e.counts) + ' ko ' + e.ko); });
  function grid(title, f) { out.push(title + ' (rows attacker, cols ' + L.join(' ') + ')'); L.forEach(function (a) { out.push('  ' + a + ':' + L.map(function (d) { return f(a, d); }).join('')); }); }
  grid('ONE-SHOT K.O. % plain', function (a, d) { return pc(enumerate(piece(a), piece(d), {}).ko); });
  grid('ONE-SHOT K.O. count/400 plain', function (a, d) { return String(enumerate(piece(a), piece(d), {}).ko).padStart(6); });
  grid('E[ATTACKS TO K.O.] plain', function (a, d) { return attacksToKO(a, d, {}).toFixed(2).padStart(6); });
  grid('E[DAMAGE] per attack (hp) plain', function (a, d) { return enumerate(piece(a), piece(d), {}).eDmg.toFixed(2).padStart(6); });
  grid('NO CHANGE % plain', function (a, d) { return pc(enumerate(piece(a), piece(d), {}).nochange); });
  grid('BACKFIRE % plain', function (a, d) { return pc(enumerate(piece(a), piece(d), {}).counts.backfire); });
  grid('K.O. % on a target 1 HP below max (no armour), plain', function (a, d) { const m = CLS[d].hp; return pc(enumerate(piece(a), piece(d, m - 1, { armour: false }), {}).ko); });
  grid('ONE-SHOT K.O. % with PERFECT', function (a, d) { return pc(enumerate(piece(a), piece(d), { power: true }).ko); });
  grid('ONE-SHOT K.O. % with SPECIAL', function (a, d) { return pc(enumerate(piece(a), piece(d), { special: true }).ko); });
  grid('ONE-SHOT K.O. % with SPECIAL+PERFECT', function (a, d) { return pc(enumerate(piece(a), piece(d), { special: true, power: true }).ko); });
  grid('ONE-SHOT K.O. % ranged (no backfire)', function (a, d) { return pc(enumerate(piece(a), piece(d), { ranged: true }).ko); });
  const s3 = enumerate(piece('N', null, { stars: 3 }), piece('N'), {});
  out.push('N(3 stars) vs N: ' + JSON.stringify(s3.counts) + ' ko ' + s3.ko);
  out.push('Q vs P outcome mix: ' + JSON.stringify(enumerate(piece('Q'), piece('P'), {}).counts));
  out.push('P vs Q outcome mix: ' + JSON.stringify(enumerate(piece('P'), piece('Q'), {}).counts));
  out.push('N vs N aggregated AI rows: ' + JSON.stringify(ev.rows.map(function (r) { return [r.n, r.defHp, r.attHp]; })));
  out.push('King full (armour) vs Q rows: ' + JSON.stringify(enumerate(piece('Q'), piece('K'), {}).rows.map(function (r) { return [r.n, r.defHp, r.defArmour ? 'A' : '-']; })));
  out.push('KING DUEL P(p1) for bonus diff 0..4: ' + [0, 1, 2, 3, 4].map(function (k) { return (100 * duelOdds(k, 0)).toFixed(1); }).join(' / '));
  console.log(out.join('\n'));
}
