'use strict';
// Patches the COPY of engine.js in ./js so that, when globalThis.__PACE_MODEL is set, attacks are resolved by a
// pluggable two-dice combat model (combat-A / combat-B / tuned). Move generation, turn flow, elixir, stars,
// promotion, material, clock end + King's Duel, regicide all stay the real engine's.
const fs = require('fs'), path = require('path');
const f = path.join(__dirname, 'js', 'engine.js');
let src = fs.readFileSync(path.join(__dirname, 'js', 'engine.orig.js'), 'utf8');
function rep(a, b) { if (src.indexOf(a) < 0) throw new Error('patch anchor not found: ' + a.slice(0, 60)); src = src.replace(a, b); }

// 1 HP per class from the model
rep("function baseHp(cls, army, tier) {", "function baseHp(cls, army, tier) {\n    if (globalThis.__PACE_MODEL) return globalThis.__PACE_MODEL.hp(cls);");
// 2 remember power / defPower on the ctx
rep("if (opts.power) ctx.add('Perfect', D.POWER_MOD, 'power');", "if (opts.power) ctx.add('Perfect', D.POWER_MOD, 'power');\n    ctx.power = !!opts.power; ctx.defPower = !!opts.defPower;");
// 3 odds from the model
rep("function oddsFromCtx(ctx) {", "function oddsFromCtx(ctx) {\n    if (globalThis.__PACE_MODEL) return globalThis.__PACE_ODDS(ctx);");
// 4 attack resolution from the model
rep("    const od = oddsFromCtx(ctx);\n    env.shield = {};", "    const od = oddsFromCtx(ctx);\n    if (globalThis.__PACE_MODEL) return modelAttack(s, act, env, ctx, att, def, a, d, side, shot);\n    env.shield = {};");
rep("  function doRest(s, act, env) {", `  function modelAttack(s, act, env, ctx, att, def, a, d, side, shot) {
    const M = globalThis.__PACE_MODEL;
    const mo = { special: !!act.special, power: !!act.power, defPower: !!act.defPower, ranged: !!ctx.ranged };
    let fa, fd;
    if (act.face != null && act.face >= 100) { const pr = globalThis.__PACE_REP(att, def, mo, act.face - 100); fa = pr[0]; fd = pr[1]; }
    else { fa = RNG.d20(s.cfg.seed, s.ply, s.dieK); s.dieK++; fd = RNG.d20(s.cfg.seed, s.ply, s.dieK); s.dieK++; }
    s.lastRollPly = s.ply;
    const hp0d = def.hp, hp0a = att.hp, defHpBefore = def.hp, defMax = def.maxHp, attHpBefore = att.hp;
    const r = M.resolve(att, def, fa, fd, mo);
    def.hp = Math.max(0, r.defHp); def.armour = r.defArmour; att.hp = Math.max(0, r.attHp); att.armour = r.attArmour;
    const dmgDef = hp0d - def.hp, dmgAtt = hp0a - att.hp, defDead = def.hp <= 0, attDead = att.hp <= 0;
    if (dmgDef >= 1) def.wounds = (def.wounds || 0) + 1; else if (!defDead) def.blocks = (def.blocks || 0) + 1;
    if (dmgAtt >= 1) att.wounds = (att.wounds || 0) + 1;
    env.ev.push({ t: 'combat', side, from: act.from, to: act.to, attId: att.id, defId: def.id, attCls: att.cls, defCls: def.cls,
      faces: [fa, fd], band: r.band, dmgDef, dmgAtt, killedDef: defDead, killedAtt: attDead, special: !!act.special, power: !!act.power,
      defHpBefore, defMax, attHpBefore, attStars: att.stars, defWounded: defHpBefore < defMax });
    if (defDead) kill(s, d, 'combat', env);
    if (attDead) kill(s, a, 'combat', env);
    let at = attDead ? -1 : a;
    const attWasPawn = att.cls === 'P', defWasPawn = def.cls === 'P';
    if (defDead && !attDead && !shot && !ctx.ranged) {
      relocate(s, a, d); at = d; att.moved = true;
      env.ev.push({ t: 'move', from: act.from, to: act.to, id: att.id, side, capture: true });
      const far = side === 'p1' ? s.size - 1 : 0;
      if (att.cls === 'P' && Math.floor(d / s.size) === far && !att.turncoat) promote(s, d, promoClass(s, act.promo), env);
    }
    if (defDead && !attDead) { att.kos = (att.kos || 0) + 1; addStars(s, at, 1, attWasPawn, env); }
    if (attDead && !defDead) { def.kos = (def.kos || 0) + 1; addStars(s, d, 1, defWasPawn, env); }
    s.pending = null;
    return { at: findId(s, att.id), killed: defDead };
  }
  function doRest(s, act, env) {`);
fs.writeFileSync(f, src);
console.log('patched', f);
