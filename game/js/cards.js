/* TIMURAJI · Battle Chess — cards.js (BC.cards)
 * Behaviour of the 30 cards, 2 Commander Powers, campaign skills and stratagems (BUILD_SPEC §6).
 * Each CARD_FX[id] implements a subset of:
 *   targets(state, side) → [targetSet]          legal target sets (arrays of squares); [] = unplayable; [[]] = no target needed
 *   aiTargets(state, side, sets) → [targetSet]  optional narrowing used by engine.legalActions (e.g. Arrow Storm blocks with an enemy)
 *   modify(ctx)            strike: adds to the MOD breakdown / sets flags before the roll (ctx.add(label, v, kind))
 *   outcome(o, ctx)        strike: may change the band result {band, dmgAtt, dmgDef, destroy, bonus}
 *   after(x)               strike: post-combat hook (pushes, splash, reposition, self-wound …)
 *   choices(state, a, d)   strike: {max, squares} the player may pick as action.strikeTargets (Tsunami, Stampede, Samsara)
 *   play(state, side, targets, env) → env.ev     non-strike: mutates the engine's working copy, pushes events
 *   aiScore(state, side) → {value, targets}      non-strike only: expected hearts swung × piece value − cost × 0.75
 * Mutations happen only on the copy that engine.apply() made; nothing here is called on a caller's state except
 * targets/choices/aiScore, which are read-only. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {           // Node only: pull earlier files into one namespace
    var bc = {};
    ['./util.js','./rng.js','./data.js','./data-campaign.js','./engine.js'].forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* missing file */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  const D = BC.data, U = BC.util;
  function E() { return BC.engine._; }

  // ---------------------------------------------------------------- helpers
  function idxs(s, pred) { const out = []; for (let i = 0; i < s.board.length; i++) { const p = s.board[i]; if (p && pred(p, i)) out.push(i); } return out; }
  function own(s, side, pred) { return idxs(s, function (p, i) { return p.side === side && (!pred || pred(p, i)); }); }
  function foes(s, side, pred) { return idxs(s, function (p, i) { return p.side !== side && (!pred || pred(p, i)); }); }
  function sq(s, i) { return E().S(s, i); }
  function ix(s, q) { return E().I(s, q); }
  function one(list, s) { return list.map(function (i) { return [sq(s, i)]; }); }
  function adjFoes(s, side, i) { return E().NB(s, i).filter(function (n) { const q = s.board[n]; return q && q.side !== side; }); }
  function touchesOwn(s, side, i) { return E().NB(s, i).some(function (n) { const q = s.board[n]; return q && q.side === side; }); }
  function cardName(id) { const c = D.card(id); return c ? c.name : id; }

  // AI valuation (BUILD_SPEC §8.1 shapes)
  function val(p) {
    if (p.cls === 'K') return 10;
    if (p.cls === 'N' && p.maxHp >= 3 && D.ARMIES[p.army] && D.ARMIES[p.army].trait === 'gajasena') return D.ELEPHANT_VALUE;
    return D.BASE_VALUE[p.cls];
  }
  function fullVal(p) { return val(p) * (0.5 + 0.5 * p.hp / p.maxHp) + 0.4 * p.stars; }
  /** value of dealing n damage to p (armour and Last Stand respected) */
  function dmgValue(p, n) {
    if (n <= 0) return 0;
    if (p.cls === 'K') {
      const left = p.armour ? Math.max(1, p.hp - n) : p.hp - n;
      if (left <= 0) return 100;
      return 4 * (p.hp - left) + (p.armour ? 1.5 : 0);
    }
    if (n >= p.hp && !p.lastStand) return fullVal(p) + (D.WP[p.cls] + p.stars) * 1.2;
    return Math.min(n, p.hp - 1) * 0.5 * val(p) / p.maxHp;
  }
  function healValue(p, n) {
    const h = Math.min(n, p.maxHp - p.hp);
    return h * (p.cls === 'K' ? 4 : 0.5 * val(p) / p.maxHp);
  }
  /** enemy attacks on own pieces: [{a, d, odds}] (current statuses honoured) */
  function threats(s, side, pred) {
    const out = [], e = E();
    for (let j = 0; j < s.board.length; j++) {
      const q = s.board[j];
      if (!q || q.side === side) continue;
      const ms = e.moveGen(s, j, false);
      for (let k = 0; k < ms.length; k++) {
        const m = ms[k];
        if (m.type !== 'attack' || (pred && !pred(s.board[m.to], m.to, q))) continue;
        out.push({ a: j, d: m.to, o: e.oddsIdx(s, j, m.to, {}) });
      }
    }
    return out;
  }
  /** expected damage of an attack given odds (hearts) and the kill chance */
  function attackLoss(s, t) {
    const def = s.board[t.d], str = D.CLASSES[s.board[t.a].cls].str;
    return t.o.kill * fullVal(def) + (t.o.hit - t.o.kill) * 0.5 * val(def) / def.maxHp * str + t.o.p.clash * 0.5 * val(def) / def.maxHp;
  }
  /** value of a MOD penalty `delta` (negative) applied to attacks matching pred */
  function shieldValue(s, side, delta, pred) {
    const list = threats(s, side, pred);
    if (!list.length) return 0;
    let best = 0, sum = 0;
    list.forEach(function (t) {
      const def = s.board[t.d], att = s.board[t.a];
      const room = Math.max(0, Math.min(-delta, t.o.mod + 5));     // clamp eats part of the penalty
      const dp = 0.05 * room;
      const str = D.CLASSES[att.cls].str;
      const v = dp * (def.cls === 'K' ? 4 * str * (def.armour ? 0.5 : 1.5) : (str >= def.hp ? fullVal(def) : 0.5 * val(def) / def.maxHp * str));
      sum += v; best = Math.max(best, v);
    });
    return best + 0.3 * (sum - best);
  }
  function costOf(id) { const c = D.card(id); if (c) return c.cost; const k = D.COMMANDERS[id]; return k ? k.cost : 0; }
  function score(value, targets, id) { return { value: value - costOf(id) * 0.75, targets }; }
  function bestOf(sets, fn, id) {
    let best = null;
    sets.forEach(function (t) { const v = fn(t); if (!best || v > best.value) best = { value: v, targets: t }; });
    return best ? score(best.value, best.targets, id) : { value: -Infinity, targets: null };
  }
  function pickBest(s, cands, n, chosen) {
    let picks = [];
    if (chosen && chosen.length) {
      chosen.forEach(function (q) { const i = ix(s, q); if (cands.indexOf(i) >= 0 && picks.indexOf(i) < 0 && picks.length < n) picks.push(i); });
      return picks;
    }
    picks = cands.slice().sort(function (x, y) { return (val(s.board[y]) - val(s.board[x])) || (x - y); });
    return picks.slice(0, n);
  }
  function subsets(list, min, max) {
    const out = [];
    (function rec(start, cur) {
      if (cur.length >= min) out.push(cur.slice());
      if (cur.length === max) return;
      for (let k = start; k < list.length; k++) { cur.push(list[k]); rec(k + 1, cur); cur.pop(); }
    })(0, []);
    return out;
  }
  function rollFx(s, env, info) {
    const f = E().roll(s, env, null);
    const total = f + (info.bonus || 0);
    env.ev.push(Object.assign({ t: 'roll', face: f, total, need: 11, ok: total >= 11 }, info));
    return total >= 11;
  }
  function pushAway(s, origin, i, steps, src, env, by) {
    const N = s.size;
    const dc = U.sign((i % N) - (origin % N)), dr = U.sign(Math.floor(i / N) - Math.floor(origin / N));
    return E().push(s, i, dc, dr, steps, src, env, by);
  }
  function wounded(s, side) { return own(s, side, function (p) { return p.hp < p.maxHp; }); }
  function guardPlay(s, side, env, card, healN) {
    const e = E(), k = e.kingIdx(s, side);
    if (k < 0) return env.ev;
    e.addEffect(s, { kind: 'guard', owner: side, expires: 'ownerNextTurn', card, data: { pieceId: s.board[k].id, v: 2 } }, env);
    if (healN) e.heal(s, k, healN, card, env);
    return env.ev;
  }
  function kingTargets(s, side) { return E().kingIdx(s, side) >= 0 ? [[]] : []; }
  function kingShieldScore(s, side, id, healN) {
    const k = E().kingIdx(s, side);
    if (k < 0) return { value: -Infinity, targets: null };
    const v = shieldValue(s, side, -2, function (p, i) { return i === k; }) + (healN ? healValue(s.board[k], healN) * 0.8 : 0);
    return score(v, [], id);
  }
  function spellEffect(kind, data) {
    return {
      targets: function () { return [[]]; },
      play: function (s, side, t, env) {
        E().addEffect(s, { kind, owner: side, expires: 'ownerNextTurn', card: this.id, spell: true, data: Object.assign({}, data) }, env);
        return env.ev;
      }
    };
  }

  // ---------------------------------------------------------------- the 30 cards
  const CARD_FX = {
    // ===== Tokugawa =====
    katanaStrike: { modify: function (ctx) { ctx.add(cardName('katanaStrike'), 2); } },
    kachidoki: { after: function (x) { if (x.defDead) E().spiritAdd(x.state, x.side, 2, 'kachidoki', x.env); } },
    naginataSlice: {
      modify: function (ctx) { ctx.add(cardName('naginataSlice'), 1); },
      outcome: function (o) { if (o.band === 'clash') o.dmgAtt = 0; }
    },
    samuraiHit: { outcome: function (o) { if (o.band === 'hit' || o.band === 'cut') o.bonus += 1; } },
    teppoVolley: {
      targets: function (s, side) {
        return one(foes(s, side, function (p, i) { return E().NB(s, i).some(function (n) { const q = s.board[n]; return q && q.side === side && q.cls === 'P'; }); }), s);
      },
      pawnsTouching: function (s, side, i) { return E().NB(s, i).filter(function (n) { const q = s.board[n]; return q && q.side === side && q.cls === 'P'; }).length; },
      play: function (s, side, t, env) {
        const i = ix(s, t[0]), n = this.pawnsTouching(s, side, i);
        if (rollFx(s, env, { source: 'teppoVolley', sq: t[0], bonus: n })) E().hurt(s, i, 1, 'teppoVolley', env, cardName('teppoVolley'));
        return env.ev;
      },
      aiScore: function (s, side) {
        const self = this;
        return bestOf(this.targets(s, side), function (t) {
          const i = ix(s, t[0]), n = self.pawnsTouching(s, side, i), p = Math.min(1, (10 + n) / 20);
          return p * dmgValue(s.board[i], 1);
        }, 'teppoVolley');
      }
    },
    sekigaharaFog: Object.assign(spellEffect('modVsOwner', { v: -2 }), {
      id: 'sekigaharaFog',
      aiScore: function (s, side) { return score(shieldValue(s, side, -2), [], 'sekigaharaFog'); }
    }),
    nagashinoStakes: Object.assign(spellEffect('modVsOwner', { v: -4, attackerCls: ['N'] }), {
      id: 'nagashinoStakes',
      aiScore: function (s, side) { return score(shieldValue(s, side, -4, function (p, i, att) { return att.cls === 'N'; }), [], 'nagashinoStakes'); }
    }),
    fushimiLastStand: {
      targets: function (s, side) { return one(own(s, side, function (p) { return p.cls !== 'K'; }), s); },
      play: function (s, side, t, env) {
        const i = ix(s, t[0]);
        E().addEffect(s, { kind: 'lastStand', owner: side, expires: 'ownerNextTurn', card: 'fushimiLastStand', data: { pieceId: s.board[i].id } }, env);
        return env.ev;
      },
      aiScore: function (s, side) {
        const list = threats(s, side, function (p) { return p.cls !== 'K'; });
        let best = null;
        list.forEach(function (t) { const v = t.o.kill * fullVal(s.board[t.d]) * 0.8; if (!best || v > best.v) best = { v, d: t.d }; });
        return best ? score(best.v, [sq(s, best.d)], 'fushimiLastStand') : { value: -Infinity, targets: null };
      }
    },
    hatamotoGuard: {
      targets: kingTargets,
      play: function (s, side, t, env) { return guardPlay(s, side, env, 'hatamotoGuard', 0); },
      aiScore: function (s, side) { return kingShieldScore(s, side, 'hatamotoGuard', 0); }
    },
    teaCeremony: {
      targets: function (s, side) { return subsets(wounded(s, side), 1, 2).map(function (l) { return l.map(function (i) { return sq(s, i); }); }); },
      play: function (s, side, t, env) { t.forEach(function (q) { E().heal(s, ix(s, q), 1, 'teaCeremony', env); }); return env.ev; },
      aiScore: function (s, side) {
        return bestOf(this.targets(s, side), function (t) { return t.reduce(function (a, q) { return a + healValue(s.board[ix(s, q)], 1) * 0.8; }, 0); }, 'teaCeremony');
      }
    },
    minamotoStrike: { modify: function (ctx) { ctx.flags.ignoreGrd = true; } },
    tsunamiBlow: {
      choices: function (s, a, d) { return { max: 3, squares: adjFoes(s, s.board[a].side, d).map(function (i) { return sq(s, i); }) }; },
      after: function (x) {
        if (x.band !== 'hit' && x.band !== 'cut') return;
        const s = x.state, cands = adjFoes(s, x.side, x.d).filter(function (i) { return s.board[i].id !== x.def.id; });
        pickBest(s, cands, 3, x.strikeTargets).forEach(function (i) {
          if (s.board[i]) pushAway(s, x.d, i, 1, 'tsunamiBlow', x.env, cardName('tsunamiBlow'));
        });
      }
    },
    koanGale: {
      targets: function (s, side) {
        const mine = own(s, side), e = E();
        return one(foes(s, side, function (p, i) { return p.cls !== 'K' && mine.some(function (m) { return e.cheb(s, m, i) <= 2; }); }), s);
      },
      play: function (s, side, t, env) {
        const i = ix(s, t[0]), p = s.board[i];
        E().push(s, i, 0, p.side === 'p1' ? -1 : 1, 2, 'koanGale', env, cardName('koanGale'));
        return env.ev;
      },
      aiScore: function (s, side) {
        return bestOf(this.targets(s, side), function (t) {
          const i = ix(s, t[0]), p = s.board[i], N = s.size, dr = p.side === 'p1' ? -1 : 1;
          let r = Math.floor(i / N), c = i % N, blocked = false;
          for (let k = 0; k < 2; k++) { r += dr; if (r < 0 || r >= N || s.board[r * N + c]) { blocked = true; break; } }
          return blocked ? dmgValue(p, 1) : 0.15 * val(p);
        }, 'koanGale');
      }
    },
    igaShinobi: {
      targets: function (s, side) {
        const list = own(s, side, function (p) { return p.cls !== 'K'; }), out = [], N = s.size, e = E();
        function okLand(p, i) { const r = Math.floor(i / N); return p.cls !== 'P' || (r !== 0 && r !== N - 1); }
        for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
          const a = list[x], b = list[y], pa = s.board[a], pb = s.board[b];
          if (e.cheb(s, a, b) > 3) continue;
          if (okLand(pa, b) && okLand(pb, a)) out.push([sq(s, a), sq(s, b)]);
        }
        return out;
      },
      play: function (s, side, t, env) {
        const a = ix(s, t[0]), b = ix(s, t[1]), pa = s.board[a], pb = s.board[b];
        s.board[a] = pb; s.board[b] = pa;
        if (pa.cls === 'P') pa.moved = true;
        if (pb.cls === 'P') pb.moved = true;
        env.ev.push({ t: 'swap', a: t[0], b: t[1], ids: [pa.id, pb.id], source: 'igaShinobi' });
        return env.ev;
      },
      aiScore: function (s, side) {
        // value: move a threatened valuable piece out of an attack while a sturdier piece takes its square
        const th = threats(s, side);
        if (!th.length) return { value: -Infinity, targets: null };
        let worst = null;
        th.forEach(function (t) { const v = attackLoss(s, t); if (!worst || v > worst.v) worst = { v, d: t.d }; });
        const sets = this.targets(s, side).filter(function (t) { return ix(s, t[0]) === worst.d || ix(s, t[1]) === worst.d; });
        return bestOf(sets, function (t) {
          const a = ix(s, t[0]), b = ix(s, t[1]), mover = a === worst.d ? s.board[a] : s.board[b], stand = a === worst.d ? s.board[b] : s.board[a];
          return Math.max(0, worst.v * (1 - fullVal(stand) / Math.max(0.1, fullVal(mover))));
        }, 'igaShinobi');
      }
    },
    arrowStorm: {
      targets: function (s, side) {
        const N = s.size, e = E(), bows = own(s, side, function (p) { return p.cls === 'B'; }), out = [];
        if (!bows.length) return out;
        for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) {
          const block = [r * N + c, r * N + c + 1, (r + 1) * N + c, (r + 1) * N + c + 1];
          if (block.some(function (q) { return bows.some(function (b) { return e.cheb(s, b, q) <= 2; }); })) out.push([sq(s, r * N + c)]);
        }
        return out;
      },
      block: function (s, anchor) { const N = s.size, i = ix(s, anchor); return [i, i + 1, i + N, i + N + 1]; },
      aiTargets: function (s, side, sets) {
        const self = this;
        return sets.filter(function (t) { return self.block(s, t[0]).some(function (q) { const p = s.board[q]; return p && p.side !== side; }); });
      },
      play: function (s, side, t, env) {
        this.block(s, t[0]).forEach(function (q) {
          const p = s.board[q];
          if (p && p.side !== side && rollFx(s, env, { source: 'arrowStorm', sq: sq(s, q) })) E().hurt(s, q, 1, 'arrowStorm', env, cardName('arrowStorm'));
        });
        return env.ev;
      },
      aiScore: function (s, side) {
        const self = this;
        return bestOf(this.aiTargets(s, side, this.targets(s, side)), function (t) {
          return self.block(s, t[0]).reduce(function (a, q) { const p = s.board[q]; return a + (p && p.side !== side ? 0.5 * dmgValue(p, 1) : 0); }, 0);
        }, 'arrowStorm');
      }
    },

    // ===== Maurya =====
    chandashokaRage: {
      selfWound: true,
      modify: function (ctx) { ctx.add(cardName('chandashokaRage'), 3); },
      after: function (x) {
        if (x.defDead) return;
        const i = E().findId(x.state, x.att.id);
        if (i >= 0) E().hurt(x.state, i, 1, 'chandashokaRage', x.env, cardName('chandashokaRage'));
      }
    },
    royalRoad: {
      targets: function (s, side) {
        const N = s.size, far = side === 'p1' ? N - 1 : 0, dir = side === 'p1' ? 1 : -1, T = E().terrain(s);
        return one(own(s, side, function (p, i) {
          if (p.cls !== 'P' || p.status.stun || p.exhausted) return false;
          const r = Math.floor(i / N) + dir;
          if (r < 0 || r >= N || r === far) return false;
          const f = r * N + (i % N);
          return !s.board[f] && !T.water[f];
        }), s);
      },
      play: function (s, side, t, env) {
        const i = ix(s, t[0]), f = i + (side === 'p1' ? s.size : -s.size), p = s.board[i];
        E().relocate(s, i, f); p.moved = true;
        env.ev.push({ t: 'move', from: t[0], to: sq(s, f), id: p.id, side, source: 'royalRoad' });
        return env.ev;
      },
      aiScore: function (s, side) {
        const N = s.size;
        return bestOf(this.targets(s, side), function (t) {
          const r = U.sqToCR(t[0]).r, adv = side === 'p1' ? r + 1 : N - 2 - r;   // ranks advanced after the step
          return 0.25 + (adv >= N - 3 ? 0.6 : 0.1 * adv);
        }, 'royalRoad');
      }
    },
    kautilyaSpies: {
      targets: function () { return [[]]; },
      play: function (s, side, t, env) {
        const opp = E().other(side);
        const n = E().removeEffects(s, function (e) { return e.owner === opp && e.spell; }, env);
        if (!n) E().spiritAdd(s, side, 1, 'spies', env);
        return env.ev;
      },
      aiScore: function (s, side) {
        const opp = E().other(side), n = s.effects.filter(function (e) { return e.owner === opp && e.spell; }).length;
        return score(n ? 1.6 * n : 0.3, [], 'kautilyaSpies');
      }
    },
    arjunaSpirit: { modify: function (ctx) { ctx.flags.advantage = true; } },
    garudaKick: {
      modify: function (ctx) { ctx.add(cardName('garudaKick'), 1); },
      outcome: function (o, ctx) { if (ctx.att.cls === 'N' && (o.band === 'hit' || o.band === 'cut')) o.bonus += 1; }
    },
    lotusBash: {
      after: function (x) {
        if ((x.band !== 'hit' && x.band !== 'cut') || x.defDead) return;
        const s = x.state, i = E().findId(s, x.def.id);
        if (i < 0) return;
        const r = pushAway(s, x.a, i, 1, 'lotusBash', x.env, cardName('lotusBash'));
        const j = E().findId(s, x.def.id);
        if (j >= 0 && r) {
          s.board[j].status.stun = true;
          x.env.ev.push({ t: 'status', sq: sq(s, j), id: x.def.id, status: 'stun', on: true });
        }
      }
    },
    tigerRage: { modify: function (ctx) { ctx.add(cardName('tigerRage'), Math.min(4, 2 * (ctx.att.maxHp - ctx.att.hp))); } },
    samsaraSpin: {
      choices: function (s, a) {
        const T = E().terrain(s);
        return { max: 1, squares: E().NB(s, a).filter(function (n) { return !s.board[n] && !T.water[n]; }).map(function (i) { return sq(s, i); }) };
      },
      after: function (x) {
        const s = x.state, i = E().findId(s, x.att.id);
        if (i < 0 || x.movedIn) return;
        const T = E().terrain(s);
        const free = E().NB(s, i).filter(function (n) { return !s.board[n] && !T.water[n]; });
        if (!free.length) return;
        let dest = x.strikeTargets && x.strikeTargets.length ? ix(s, x.strikeTargets[0]) : -1;
        if (free.indexOf(dest) < 0) {   // auto: the free square touched by the fewest enemies (ties: lowest index)
          dest = free.slice().sort(function (p, q) { return (adjFoes(s, x.side, p).length - adjFoes(s, x.side, q).length) || (p - q); })[0];
        }
        E().relocate(s, i, dest);
        x.env.ev.push({ t: 'move', from: sq(s, i), to: sq(s, dest), id: x.att.id, side: x.side, source: 'samsaraSpin' });
      }
    },
    lionCapital: { modify: function (ctx) { ctx.add(cardName('lionCapital'), 1); ctx.flags.starBonus = 1; } },
    striBodyguard: {
      targets: kingTargets,
      play: function (s, side, t, env) { return guardPlay(s, side, env, 'striBodyguard', 1); },
      aiScore: function (s, side) { return kingShieldScore(s, side, 'striBodyguard', 1); }
    },
    dhammaShield: {
      targets: function (s, side) { return one(own(s, side), s); },
      play: function (s, side, t, env) {
        const i = ix(s, t[0]);
        E().addEffect(s, { kind: 'modVsPiece', owner: side, expires: 'ownerNextTurn', card: 'dhammaShield', spell: true, data: { pieceId: s.board[i].id, v: -3 } }, env);
        return env.ev;
      },
      aiScore: function (s, side) {
        let best = null;
        own(s, side).forEach(function (i) {
          const v = shieldValue(s, side, -3, function (p, d) { return d === i; });
          if (!best || v > best.v) best = { v, i };
        });
        return best ? score(best.v, [sq(s, best.i)], 'dhammaShield') : { value: -Infinity, targets: null };
      }
    },
    gurusBlessing: {
      targets: function (s, side) { return one(wounded(s, side), s); },
      play: function (s, side, t, env) { E().heal(s, ix(s, t[0]), 2, 'gurusBlessing', env); return env.ev; },
      aiScore: function (s, side) { return bestOf(this.targets(s, side), function (t) { return healValue(s.board[ix(s, t[0])], 2) * 0.8; }, 'gurusBlessing'); }
    },
    elephantStampede: {
      choices: function (s, a, d) { return { max: 2, squares: adjFoes(s, s.board[a].side, d).map(function (i) { return sq(s, i); }) }; },
      after: function (x) {
        if (x.band !== 'hit' && x.band !== 'cut') return;
        const s = x.state, cands = adjFoes(s, x.side, x.d).filter(function (i) { return s.board[i].id !== x.def.id; });
        pickBest(s, cands, 2, x.strikeTargets).forEach(function (i) {
          if (s.board[i]) E().hurt(s, i, 1, 'elephantStampede', x.env, cardName('elephantStampede'));
        });
      }
    },
    monsoonKalinga: Object.assign(spellEffect('slideLimit', { v: 2, cls: ['B', 'R', 'Q'] }), {
      id: 'monsoonKalinga',
      aiScore: function (s, side) {
        const e = E(), list = threats(s, side, function (p, d, att) { return att.cls === 'B' || att.cls === 'R' || att.cls === 'Q'; });
        let v = 0;
        list.forEach(function (t) { if (e.cheb(s, t.a, t.d) > 2) v += 0.6 * attackLoss(s, t); });
        return score(v, [], 'monsoonKalinga');
      }
    }),
    kaliKill: {
      outcome: function (o, ctx) {
        const K = ctx.def.cls === 'K';
        if (o.band === 'hit') { if (K) o.bonus += 1; else o.destroy = true; }
        else if (o.band === 'cut' && K) o.bonus += 1;
      }
    }
  };
  Object.keys(CARD_FX).forEach(function (id) { CARD_FX[id].id = id; });

  // ---------------------------------------------------------------- Commander Powers
  const COMMANDER_FX = {
    kobayakawaDefects: {
      id: 'kobayakawaDefects',
      targets: function (s, side) {
        return one(foes(s, side, function (p, i) {
          return (p.cls === 'P' || ((p.cls === 'N' || p.cls === 'B') && p.hp === 1)) && touchesOwn(s, side, i);
        }), s);
      },
      play: function (s, side, t, env) { E().flipSide(s, ix(s, t[0]), side, env); return env.ev; },
      aiScore: function (s, side) {
        return bestOf(this.targets(s, side), function (t) { const p = s.board[ix(s, t[0])]; return 2 * fullVal(p) + 0.6; }, 'kobayakawaDefects');
      }
    },
    dhammaVijaya: {
      id: 'dhammaVijaya',
      targets: function (s, side) {
        return subsets(wounded(s, side), 0, 3).map(function (l) { return l.map(function (i) { return sq(s, i); }); });
      },
      aiTargets: function (s, side) {
        const w = wounded(s, side).sort(function (a, b) { return (s.board[a].hp / s.board[a].maxHp - s.board[b].hp / s.board[b].maxHp) || (a - b); });
        return [w.slice(0, 3).map(function (i) { return sq(s, i); })];
      },
      play: function (s, side, t, env) {
        const e = E();
        t.forEach(function (q) { e.heal(s, ix(s, q), 1, 'dhammaVijaya', env); });
        const k = e.kingIdx(s, side);
        if (k >= 0) adjFoes(s, side, k).forEach(function (i) {
          s.board[i].status.pacified = true;
          env.ev.push({ t: 'status', sq: sq(s, i), id: s.board[i].id, status: 'pacified', on: true });
        });
        return env.ev;
      },
      aiScore: function (s, side) {
        const t = this.aiTargets(s, side)[0], k = E().kingIdx(s, side);
        let v = t.reduce(function (a, q) { return a + healValue(s.board[ix(s, q)], 1); }, 0);
        if (k >= 0) adjFoes(s, side, k).forEach(function (i) { v += 0.5 + 0.1 * val(s.board[i]); });
        return score(v, t, 'dhammaVijaya');
      }
    }
  };

  // ---------------------------------------------------------------- campaign skills (uses = per skirmish; mirrors region1.SKILLS)
  const SKILL_FX = {
    sutemi: {
      uses: 1, l5: 'uses2',
      modify: function (ctx) { ctx.add('Sutemi', 3, 'skill'); },
      after: function (x) {
        if (x.defDead) return;
        const i = E().findId(x.state, x.att.id);
        if (i >= 0) E().kill(x.state, i, 'sutemi', x.env);
      }
    },
    longShaft: { uses: null, l5: 'range3' },        // engine.moveGen: orthogonal distance-2 attack over an empty square, ranged
    yabusame: {
      uses: null, l5: 'move2',
      after: function (x) {
        const s = x.state, i = E().findId(s, x.att.id);
        if (i < 0 || x.movedIn || !x.skillTarget) return;
        const dest = ix(s, x.skillTarget), T = E().terrain(s), e = E();
        if (dest < 0 || s.board[dest] || T.water[dest]) return;
        const reach = x.att.lvl >= 5 ? 2 : 1, d = e.cheb(s, i, dest);
        if (d < 1 || d > reach) return;
        if (d === 2 && !e.NB(s, i).some(function (n) { return !s.board[n] && !T.water[n] && e.cheb(s, n, dest) === 1; })) return;
        e.relocate(s, i, dest);
        x.env.ev.push({ t: 'move', from: sq(s, i), to: x.skillTarget, id: x.att.id, side: x.side, source: 'yabusame' });
      }
    },
    ninetyWinters: { uses: 1, l5: 'uses2' },        // engine.outcomeOf: first Hit/Clash against him → Repelled
    kabukiSwap: { uses: 1, l5: 'uses2' },           // engine action {type:'skill', id:'kabukiSwap', from, to}
    niten: {
      uses: 1, l5: 'uses2',
      after: function (x) {
        const s = x.state, e = E(), i = e.findId(s, x.att.id);
        if (!x.defDead || i < 0 || !e.skillReady(s, s.board[i], 'niten')) return;
        if (!e.moveGen(s, i, false).some(function (m) { return m.type === 'attack'; })) return;
        s.pending = { kind: 'niten', side: x.side, sq: sq(s, i), id: x.att.id };
        x.env.ev.push({ t: 'pending', kind: 'niten', sq: sq(s, i), id: x.att.id, side: x.side });
      }
    },
    palanquin: { uses: null },                      // engine.moveGen: no quiet moves; never moves in
    ironClub: {
      uses: null,
      after: function (x) {
        const s = x.state, e = E(), i = e.findId(s, x.att.id);
        if (!x.defDead || i < 0) return;
        adjFoes(s, x.side, i).forEach(function (n) {
          if (s.board[n] && rollFx(s, x.env, { source: 'ironClub', sq: sq(s, n) })) e.hurt(s, n, 1, 'ironClub', x.env, 'Iron Club');
        });
      }
    },
    arquebus: { uses: null },                       // engine action {type:'skill', id:'arquebus'}; shots = cfg.skirmish.shots
    courier: { uses: null }                         // engine.moveGen: never attacks; still moves and can be attacked (campaign heists)
  };

  // ---------------------------------------------------------------- stratagems (skirmish card slot, cost 0, single use)
  function hero(s, side) {
    const b = s.board;
    for (let i = 0; i < b.length; i++) if (b[i] && b[i].side === side && b[i].crewUid === 'hero') return i;
    return E().kingIdx(s, side);
  }
  const STRAT_FX = {
    ibukiFog: {
      targets: function () { return [[]]; },
      play: function (s, side, t, env) {
        E().addEffect(s, { kind: 'adjacentOnly', owner: side, expires: 'twoOpponentTurns', strat: 'ibukiFog', data: { left: 2 } }, env);
        return env.ev;
      },
      aiScore: function (s, side) { return { value: shieldValue(s, side, -10, function (p, d, att) { return true; }) * 0.5 + 0.5, targets: [] }; }
    },
    nanguBlessing: {
      targets: function (s, side) { return wounded(s, side).length ? [[]] : []; },
      play: function (s, side, t, env) { wounded(s, side).forEach(function (i) { E().heal(s, i, s.board[i].maxHp, 'nanguBlessing', env); }); return env.ev; },
      aiScore: function (s, side) { return { value: wounded(s, side).reduce(function (a, i) { return a + healValue(s.board[i], 9); }, 0), targets: [] }; }
    },
    signalSmoke: {
      targets: function () { return [[]]; },
      play: function (s, side, t, env) {
        s.turnFlags.smoke = true;
        env.ev.push({ t: 'effect', effect: { id: 'smoke', kind: 'signalSmoke', owner: side, expires: 'thisTurn', data: {} } });
        return env.ev;
      },
      aiScore: function () { return { value: 0.8, targets: [] }; }
    },
    kunitomoVolley: {
      // target = any square on the chosen row (the UI sends file a: "a4" = row 4)
      targets: function (s) { const out = []; for (let r = 0; r < s.size; r++) out.push([U.crToSq(0, r)]); return out; },
      aiTargets: function (s, side, sets) { return sets.filter(function (t) { return foes(s, side).some(function (i) { return Math.floor(i / s.size) === U.sqToCR(t[0]).r; }); }); },
      victims: function (s, side, row) {
        const h = hero(s, side), e = E();
        return foes(s, side, function (p, i) { return Math.floor(i / s.size) === row; })
          .sort(function (a, b) { return h < 0 ? a - b : ((e.cheb(s, h, a) - e.cheb(s, h, b)) || (a - b)); }).slice(0, 4);
      },
      play: function (s, side, t, env) {
        this.victims(s, side, U.sqToCR(t[0]).r).forEach(function (i) {
          if (s.board[i] && rollFx(s, env, { source: 'kunitomoVolley', sq: sq(s, i) })) E().hurt(s, i, 1, 'kunitomoVolley', env, 'Kunitomo Volley');
        });
        return env.ev;
      },
      aiScore: function (s, side) {
        const self = this;
        let best = null;
        this.aiTargets(s, side, this.targets(s)).forEach(function (t) {
          const v = self.victims(s, side, U.sqToCR(t[0]).r).reduce(function (a, i) { return a + 0.5 * dmgValue(s.board[i], 1); }, 0);
          if (!best || v > best.value) best = { value: v, targets: t };
        });
        return best || { value: -Infinity, targets: null };
      }
    },
    turncoat: {
      targets: function (s, side) { return one(foes(s, side, function (p, i) { return p.cls === 'P' && touchesOwn(s, side, i); }), s); },
      play: function (s, side, t, env) {
        const i = ix(s, t[0]), tongue = (s.cfg.skirmish && s.cfg.skirmish.tongue) || 0;
        const f = E().roll(s, env, null), ok = f + tongue >= 14;
        env.ev.push({ t: 'roll', face: f, total: f + tongue, need: 14, ok, sq: t[0], bonus: tongue, source: 'turncoat' });
        if (ok) E().flipSide(s, i, side, env);
        return env.ev;
      },
      aiScore: function (s, side) {
        const tongue = (s.cfg.skirmish && s.cfg.skirmish.tongue) || 0, p = U.clamp((7 + tongue) / 20, 0, 1);
        return bestOf(this.targets(s, side), function (t) { return p * 2 * fullVal(s.board[ix(s, t[0])]); }, null);
      }
    },
    peach: {
      targets: function () { return [[]]; },
      play: function (s, side, t, env) {
        E().addEffect(s, { kind: 'advantageNext', owner: side, expires: 'endOfAttack', strat: 'peach', data: {} }, env);
        return env.ev;
      },
      aiScore: function () { return { value: 0.6, targets: [] }; }
    }
  };

  return { cards: { CARD_FX, COMMANDER_FX, SKILL_FX, STRAT_FX, val, fullVal, dmgValue, healValue } };
});
