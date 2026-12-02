'use strict';
// Common harness core: the REAL engine (patched copy, ./js) + the REAL ai.js (copy) with a pluggable combat model.
const path = require('path');
const JS = path.join(__dirname, 'js');
const BC = {};
['util.js', 'rng.js', 'data.js', 'data-campaign.js', 'engine.js', 'cards.js', 'ai.js'].forEach(function (f) { Object.assign(BC, require(path.join(JS, f))); });
const E = BC.engine, AI = BC.ai, D = BC.data, RNG = BC.rng;
const STR0 = {}; Object.keys(D.CLASSES).forEach(function (k) { STR0[k] = D.CLASSES[k].str; });

// legacy band keys the AI iterates; we map model outcomes onto them BY RESULT so ai.js's chance nodes are exact-ish:
//   riposte = attacker loses HP · repelled = nothing changes · clash = defender loses exactly 1 · hit = defender loses >= 2 (alive) · cut = defender K.O.
const GROUPS = ['riposte', 'repelled', 'clash', 'hit', 'cut'];
let MODEL = null, MEMO = {};
function groupOf(att, def, r) {
  if (r.attHp < att.hp) return 0;
  if (r.defHp <= 0) return 4;
  const lost = def.hp - r.defHp;
  if (lost <= 0) return 1;
  return lost === 1 ? 2 : 3;
}
function keyOf(att, def, mo) {
  return att.cls + att.hp + '/' + att.maxHp + (att.armour ? 'a' : '') + (att.stars || 0) + '|' + def.cls + def.hp + '/' + def.maxHp +
    (def.armour ? 'a' : '') + (mo.special ? 's' : '') + (mo.power ? 'p' : '') + (mo.defPower ? 'd' : '') + (mo.ranged ? 'r' : '');
}
/** exact distribution over the 400 die pairs for this exact piece state */
function dist(att, def, mo) {
  const k = keyOf(att, def, mo);
  let m = MEMO[k];
  if (m) return m;
  m = { g: [0, 0, 0, 0, 0], rep: [null, null, null, null, null], bands: {}, kill: 0, hit: 0, bleed: 0, attDeath: 0, nochange: 0 };
  for (let fa = 1; fa <= 20; fa++) for (let fd = 1; fd <= 20; fd++) {
    const r = MODEL.resolve(att, def, fa, fd, mo);
    const g = groupOf(att, def, r);
    m.g[g] += 1 / 400;
    if (!m.rep[g]) m.rep[g] = [fa, fd];
    m.bands[r.band] = (m.bands[r.band] || 0) + 1 / 400;
    if (r.defHp <= 0) m.kill += 1 / 400;
    if (r.defHp < def.hp) m.hit += 1 / 400;
    if (r.attHp < att.hp) m.bleed += 1 / 400;
    if (r.attHp <= 0) m.attDeath += 1 / 400;
    if (r.defHp === def.hp && r.attHp === att.hp && r.defArmour === def.armour) m.nochange += 1 / 400;
  }
  return (MEMO[k] = m);
}
function oddsFromCtx(ctx) {
  const mo = { special: !!ctx.special, power: !!ctx.power, defPower: !!ctx.defPower, ranged: !!ctx.ranged };
  const m = dist(ctx.att, ctx.def, mo);
  const p = {}, faces = {};
  GROUPS.forEach(function (b, i) { p[b] = m.g[i]; faces[b] = m.g[i] > 0 ? [100 + i] : []; });
  p.miss = p.riposte + p.repelled;
  return {
    dmgDef: MODEL.str(ctx.att.cls), dmgAtt: 0, critFrom: 20, special: ctx.special ? ctx.special.id : null,
    mod: 0, rawMod: 0, capped: false, breakdown: ctx.breakdown.map(function (x) { return { label: x.label, value: x.value, kind: x.kind }; }),
    faces, p, hit: m.hit, kill: m.kill, bleed: m.bleed, attDeath: m.attDeath, need: 11,
    headline: m.kill > 0 ? { kind: 'kill', value: Math.round(m.kill * 100) } : { kind: 'hit', value: Math.round(m.hit * 100) },
    ranged: !!ctx.ranged, advantage: false, ichigeki: false, bands: m.bands
  };
}
globalThis.__PACE_ODDS = oddsFromCtx;
globalThis.__PACE_REP = function (att, def, mo, g) { const m = dist(att, def, mo); return m.rep[g] || [10, 10]; };

function setModel(model) {
  MODEL = model; MEMO = {};
  globalThis.__PACE_MODEL = model;
  Object.keys(D.CLASSES).forEach(function (k) { D.CLASSES[k].str = model ? model.str(k) : STR0[k]; });
}
module.exports = { BC, E, AI, D, RNG, setModel, dist, GROUPS, getModel: function () { return MODEL; } };
