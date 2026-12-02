'use strict';
// Monte-Carlo for the v3 elixir/special design. node mc.js <games> <scenario>
const path = require('path');
const BC = require(path.join(__dirname, 'proto', 'tests', 'load.js'));
const E = BC.engine, D = BC.data, AI = BC.ai, RNG = BC.rng;
const V = { P: 1, N: 3, B: 3, R: 5, Q: 8, K: 12 };
function mul(seed) { return RNG.mulberry32(seed >>> 0); }
function wantSpecial(s, a, side, st) {
  const P = s.players[side];
  if (P.elixir < D.ELIXIR.cost) return false;
  const o0 = E.odds(s, a.from, a.to, {}), o1 = E.odds(s, a.from, a.to, { special: true });
  const def = s.board[E._.I(s, a.to)];
  const gain = (o1.kill - o0.kill) * V[def.cls] + (o1.hit - o0.hit) * 0.5 * V[def.cls];
  return gain >= 0.25 || ['K', 'Q', 'R'].includes(def.cls) || st.fullFor[side] >= 2;
}
function bestSpecialAttack(s, side) {
  // a pre-pass when the bar is full: a special attack with kill >= 60% on a valuable target
  const acts = E.legalActions(s, { cards: false, strikes: false, fate: false, skills: false }).filter(a => a.type === 'attack');
  let best = null, bv = 0;
  for (const a of acts) {
    const def = s.board[E._.I(s, a.to)];
    const o1 = E.odds(s, a.from, a.to, { special: true });
    const att = s.board[E._.I(s, a.from)];
    const v = o1.kill * V[def.cls] - 0.15 * V[att.cls];
    if ((def.cls === 'K' || V[def.cls] >= 3) && o1.kill >= 0.6 && v > bv) { bv = v; best = a; }
  }
  return best;
}
function play(g, sc) {
  const armies = g % 2 === 0 ? { p1: 'tokugawa', p2: 'maurya' } : { p1: 'maurya', p2: 'tokugawa' };
  // policy per seat: alternate which seat gets policy A
  const seatA = (g >> 1) % 2 === 0 ? 'p1' : 'p2', seatB = seatA === 'p1' ? 'p2' : 'p1';
  const pol = { [seatA]: sc.A, [seatB]: sc.B };
  const seed = (RNG.hash32(sc.seed || 11, g, 0x77) >>> 0) || 1;
  const cfg = { board: 'sekigahara8', tier: sc.tier || 'v3', mode: 'ai', armies, ai: { p1: sc.level, p2: sc.level }, human: [], seed };
  let s = E.newMatch(cfg);
  const R = mul(seed ^ 0xBEEF);
  const st = { fullFor: { p1: 0, p2: 0 }, specials: { p1: 0, p2: 0 }, specialPly: { p1: [], p2: [] }, spKills: 0, spAtt: 0, att: 0, kills: 0, power: { p1: 0, p2: 0 }, perSp: {} };
  let guard = 0;
  while (!s.over && guard++ < 1500) {
    const side = s.turn, P = s.players[side], p = pol[side];
    if (P.elixir >= D.ELIXIR.cost) st.fullFor[side]++;
    let a = null;
    if (p.special && P.elixir >= D.ELIXIR.cost) { const b = bestSpecialAttack(s, side); if (b) a = Object.assign({}, b, { special: true }); }
    if (!a) {
      a = AI.choose(s, sc.level, null, { seed, casual: sc.casual, slack: sc.casual ? 0.55 : undefined, kingSafePly: sc.casual ? 8 : undefined });
      if (a.type === 'attack' && p.special && wantSpecial(s, a, side, st)) a = Object.assign({}, a, { special: true });
    }
    if (a.type === 'attack' && p.power && R() < p.power) a = Object.assign({}, a, { power: true });
    const r = E.apply(s, a);
    if (a.type === 'attack') {
      st.att++;
      const ce = r.events.find(e => e.t === 'combat');
      if (ce && ce.killedDef) st.kills++;
      if (a.special) {
        st.specials[side]++; st.specialPly[side].push(s.ply); st.spAtt++; st.fullFor[side] = 0;
        if (ce.killedDef) st.spKills++;
        const id = ce.special; const q = st.perSp[id] || (st.perSp[id] = { n: 0, hit0: 0, hit1: 0, kill0: 0, kill1: 0, realKill: 0 });
        const o0 = E.odds(s, a.from, a.to, {}), o1 = E.odds(s, a.from, a.to, { special: true });
        q.n++; q.hit0 += o0.hit; q.hit1 += o1.hit; q.kill0 += o0.kill; q.kill1 += o1.kill; if (ce.killedDef) q.realKill++;
      }
    }
    s = r.state;
  }
  return { winner: s.over ? s.over.winner : null, reason: s.over ? s.over.reason : 'guard', A: seatA, rounds: s.round, armies, st };
}
const games = +process.argv[2] || 100, name = process.argv[3] || 'base';
const SC = {
  // A vs B policies
  none:      { A: {}, B: {}, level: 'veteran' },
  sp_vs_none:{ A: { special: true }, B: {}, level: 'veteran' },
  sp_vs_sp:  { A: { special: true }, B: { special: true }, level: 'veteran' },
  pow90_vs55:{ A: { special: true, power: 0.9 }, B: { special: true, power: 0.55 }, level: 'veteran' },
  pow55_vs0: { A: { special: true, power: 0.55 }, B: { special: true, power: 0 }, level: 'veteran' },
  pow90_vs0: { A: { special: true, power: 0.9 }, B: { special: true, power: 0 }, level: 'veteran' },
  casual_sp: { A: { special: true }, B: { special: true }, level: 'veteran', casual: true },
  noLoss:    { A: { special: true }, B: { special: true }, level: 'veteran', noLoss: true }
}[name];
if (SC.noLoss) D.ELIXIR.onLoss = 0;
if (process.env.START) D.ELIXIR.start = JSON.parse(process.env.START);
if (process.env.SP) { const o = JSON.parse(process.env.SP); for (const a in o) for (const c in o[a]) D.SPECIALS[a][c] = o[a][c]; }
let aW = 0, bW = 0, draws = 0, tokW = 0, mauW = 0, p1W = 0, rounds = 0, spec = 0, gaps = [], reasons = {}, att = 0, kills = 0, spAtt = 0, spKills = 0, perSp = {};
const t0 = Date.now();
for (let g = 0; g < games; g++) {
  const r = play(g, SC);
  if (!r.winner) draws++; else { if (r.winner === r.A) aW++; else bW++; if (r.armies[r.winner] === 'tokugawa') tokW++; else mauW++; if (r.winner === 'p1') p1W++; }
  reasons[r.reason] = (reasons[r.reason] || 0) + 1; rounds += r.rounds;
  ['p1', 'p2'].forEach(sd => { spec += r.st.specials[sd]; const pl = r.st.specialPly[sd]; for (let i = 1; i < pl.length; i++) gaps.push((pl[i] - pl[i - 1]) / 2); });
  att += r.st.att; kills += r.st.kills; spAtt += r.st.spAtt; spKills += r.st.spKills;
  for (const k in r.st.perSp) { const q = r.st.perSp[k], t = perSp[k] || (perSp[k] = { n: 0, hit0: 0, hit1: 0, kill0: 0, kill1: 0, realKill: 0 }); for (const f in q) t[f] += q[f]; }
}
const pct = x => (100 * x / games).toFixed(1) + '%';
const gm = gaps.length ? (gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1) : '-';
console.log(JSON.stringify({ scenario: name, games, A_win: pct(aW), B_win: pct(bW), draws, tokugawa: pct(tokW), maurya: pct(mauW), p1: pct(p1W),
  avgRounds: (rounds / games).toFixed(1), specialsPerPlayerPerMatch: (spec / games / 2).toFixed(2), turnsBetweenSpecials: gm,
  killPerAttack: (kills / att).toFixed(3), killPerSpecial: spAtt ? (spKills / spAtt).toFixed(3) : '-', reasons, sec: ((Date.now() - t0) / 1000).toFixed(0) }));
if (name === 'sp_vs_sp') for (const k in perSp) { const q = perSp[k]; console.log(k.padEnd(16), 'n=' + q.n, 'hit ' + (100 * q.hit0 / q.n).toFixed(0) + '→' + (100 * q.hit1 / q.n).toFixed(0) + '%', 'kill ' + (100 * q.kill0 / q.n).toFixed(0) + '→' + (100 * q.kill1 / q.n).toFixed(0) + '%', 'real kill ' + (100 * q.realKill / q.n).toFixed(0) + '%'); }
