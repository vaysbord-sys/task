'use strict';
// Both rival combat models re-implemented behind ONE interface, from the designers' model.js files and docs.
//   model.hp(cls) -> max HP                  model.str(cls) -> "typical hit" damage (AI move-ordering heuristic only)
//   model.resolve(att, def, fa, fd, mo) -> { band, defHp, defArmour, attHp, attArmour }
//     att/def = engine pieces {cls, hp, maxHp, armour, stars}; fa = attacker face, fd = defender face (attacker thrown first)
//     mo = { special, power, defPower, ranged }
// Every model takes an override object so the tuner can vary parameters.

const STAR_CAP = 3;
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function merge(base, over) {
  const out = clone(base);
  Object.keys(over || {}).forEach(function (k) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && out[k] && typeof out[k] === 'object') out[k] = merge(out[k], over[k]);
    else out[k] = over[k];
  });
  return out;
}

// ------------------------------------------------------------------ combat-A "opposed roll" (margin bands)
const A_BASE = {
  HP:  { P: 2, N: 2, B: 2, R: 3, Q: 3, K: 4 },
  ATK: { P: 0, N: 1, B: 1, R: 2, Q: 3, K: 1 },
  DEF: { P: 0, N: 1, B: 1, R: 2, Q: 3, K: 3 },
  POW: { P: 0, N: 0, B: 0, R: 1, Q: 1, K: 1 },
  CUT: { backfire: -14, miss: -6, graze: 1, hit: 4, heavy: 7 },   // inclusive upper bounds; crit above heavy
  BASE: { graze: 1, hit: 2, heavy: 3 },
  KING_CRIT: 4, BACKFIRE_DMG: 1, SPECIAL_AIM: 3, SPECIAL_DMG: 1, POWER_AIM: 1,
  ARMOUR: 'lethal'      // Royal Armour: the first blow that would K.O. the King leaves him on 1 (once)
};
function makeA(over) {
  const C = merge(A_BASE, over);
  function band(m) {
    const k = C.CUT;
    if (m <= k.backfire) return 'backfire';
    if (m <= k.miss) return 'miss';
    if (m <= k.graze) return 'graze';
    if (m <= k.hit) return 'hit';
    if (m <= k.heavy) return 'heavy';
    return 'crit';
  }
  function applyHp(p, dmg, ko) {
    if (!ko && dmg <= 0) return { hp: p.hp, armour: p.armour };
    let hp = ko ? 0 : p.hp - dmg, armour = p.armour;
    if (armour && hp <= 0) { hp = 1; armour = false; }
    else if (armour && C.ARMOUR === 'any') { hp = Math.max(1, hp); armour = false; }
    return { hp: Math.max(0, hp), armour };
  }
  return {
    name: 'A', C,
    hp: function (cls) { return C.HP[cls]; },
    str: function (cls) { return C.BASE.hit + C.POW[cls]; },
    resolve: function (att, def, fa, fd, mo) {
      const atk = C.ATK[att.cls] + Math.min(att.stars || 0, STAR_CAP) + (mo.power ? C.POWER_AIM : 0) + (mo.special ? C.SPECIAL_AIM : 0);
      const dfn = C.DEF[def.cls] + (mo.defPower ? 1 : 0);
      const b = band(fa + atk - (fd + dfn));
      const r = { band: b, defHp: def.hp, defArmour: def.armour, attHp: att.hp, attArmour: att.armour };
      const bonus = mo.special ? C.SPECIAL_DMG : 0;
      if (b === 'backfire') {
        if (mo.ranged || mo.special) { r.band = 'miss'; return r; }
        const h = applyHp(att, C.BACKFIRE_DMG, false); r.attHp = h.hp; r.attArmour = h.armour; return r;
      }
      if (b === 'miss') return r;
      let dmg = 0, ko = false;
      if (b === 'crit') { if (def.cls === 'K') dmg = C.KING_CRIT + bonus; else ko = true; }
      else dmg = C.BASE[b] + C.POW[att.cls] + bonus;
      const h = applyHp(def, dmg, ko); r.defHp = h.hp; r.defArmour = h.armour;
      return r;
    }
  };
}

// ------------------------------------------------------------------ combat-B "attack die + guard die" (ladder + guard shift)
const B_BASE = {
  CLS: {
    P: { pow: 0, hp: 2, dmg: [1, 1, 2] },
    N: { pow: 1, hp: 3, dmg: [1, 2, 3] },
    B: { pow: 1, hp: 3, dmg: [1, 2, 3] },
    R: { pow: 2, hp: 3, dmg: [2, 2, 3] },
    Q: { pow: 3, hp: 3, dmg: [2, 2, 3] },
    K: { pow: 1, hp: 3, dmg: [1, 2, 3] }
  },
  EDGE_PER_POW: 1, EDGE_CLAMP: 6,
  LADDER: { missMax: 3, grazeMax: 8, hitMax: 12, heavyMax: 15 },
  NAT20_CRIT: true, NAT1_FUMBLE: true,
  DEF: { openMax: 5, blockMin: 16, parry: 20 },
  WOUNDED_NO_BLOCK: true, BACKFIRE_DMG: 1, SPECIAL_AIM: 3, CRIT_PERK_FACE: 15,
  PERK: { K: 'safe', Q: 'pierce', N: 'crit', B: 'pierce', R: 'pierce', P: 'pierce' },
  KING_CRIT_EXTRA: 1
};
const TIERS = ['miss', 'graze', 'hit', 'heavy', 'crit'];
function makeB(over) {
  const C = merge(B_BASE, over);
  return {
    name: 'B', C,
    hp: function (cls) { return C.CLS[cls].hp; },
    str: function (cls) { return C.CLS[cls].dmg[1]; },
    resolve: function (att, def, A, Dd, mo) {
      const perk = mo.special ? C.PERK[att.cls] : null;
      let mod = (C.CLS[att.cls].pow - C.CLS[def.cls].pow) * C.EDGE_PER_POW + Math.min(att.stars || 0, STAR_CAP) +
        (mo.power ? 1 : 0) + (mo.special ? C.SPECIAL_AIM : 0);
      mod = Math.max(-C.EDGE_CLAMP, Math.min(C.EDGE_CLAMP, mod));
      const r = { band: 'miss', defHp: def.hp, defArmour: def.armour, attHp: att.hp, attArmour: att.armour };
      // attack tier
      let at;
      const L = C.LADDER, a = A + mod;
      if (A === 1 && C.NAT1_FUMBLE) at = -1;
      else if (A === 20 && C.NAT20_CRIT) at = 4;
      else if (perk === 'crit' && A >= C.CRIT_PERK_FACE) at = 4;
      else if (a <= L.missMax) at = 0;
      else if (a <= L.grazeMax) at = 1;
      else if (a <= L.hitMax) at = 2;
      else if (a <= L.heavyMax) at = 3;
      else at = 4;
      if (at === -1) {
        if (mo.ranged || perk === 'safe') { r.band = 'miss'; return r; }
        r.band = 'backfire';
        let hp = att.hp - C.BACKFIRE_DMG, arm = att.armour;
        if (arm && att.hp === att.maxHp) { hp = Math.max(1, hp); arm = false; } else if (arm) arm = false;
        r.attHp = Math.max(0, hp); r.attArmour = arm; return r;
      }
      // guard
      const G = C.DEF, dd = Dd + (mo.defPower ? 1 : 0);
      let g = Dd === G.parry ? 'parry' : (dd <= G.openMax ? 1 : (dd >= G.blockMin ? -1 : 0));
      if (perk === 'safe' && g === 'parry') g = -1;
      if (perk === 'pierce' && g === -1) g = 0;
      if (C.WOUNDED_NO_BLOCK && def.hp < def.maxHp && g === -1) g = 0;
      let t = at;
      if (g === 'parry') t = 0;
      else if (t > 0) t = Math.max(0, Math.min(4, t + g));
      if (t === 0) { r.band = at > 0 ? (g === 'parry' ? 'parry' : 'block') : 'miss'; return r; }
      r.band = TIERS[t];
      const dmgArr = C.CLS[att.cls].dmg;
      let dmg, ko = false;
      if (t === 4) { if (def.cls === 'K') dmg = dmgArr[2] + C.KING_CRIT_EXTRA; else ko = true; }
      else dmg = dmgArr[t - 1] + (perk === 'pierce' && def.cls === 'K' ? 1 : 0);
      let hp = ko ? 0 : def.hp - dmg, arm = def.armour;
      if (arm && def.hp === def.maxHp) hp = Math.max(1, hp);
      if (arm) arm = false;            // any landed blow cracks the armour
      r.defHp = Math.max(0, hp); r.defArmour = arm;
      return r;
    }
  };
}

// ------------------------------------------------------------------ control: pure chess (every attack captures)
function makeChess() {
  return {
    name: 'chess', C: {},
    hp: function () { return 1; }, str: function () { return 1; },
    resolve: function (att, def) { return { band: 'crit', defHp: 0, defArmour: false, attHp: att.hp, attArmour: att.armour }; }
  };
}

function make(name, over) {
  if (name === 'A') return makeA(over);
  if (name === 'B') return makeB(over);
  if (name === 'chess') return makeChess();
  throw new Error('unknown model ' + name);
}
module.exports = { make, makeA, makeB, makeChess, A_BASE, B_BASE, merge };
