#!/usr/bin/env node
/* TIMURAJI · Battle Chess — campaign economy Monte Carlo (BUILD_SPEC §12.2, GDD §8.4 E1–E2).
 *
 *   node tools/econ.js [--runs 20000] [--seed 1] [--quiet]
 *
 * Plays whole Region 1 campaigns through the real rules (js/campaign.js, in place via BC.campaign.mut) with three
 * scripted player archetypes. Every map check, price, Night, raid, upkeep and reward is the real code; only the
 * skirmishes are resolved by a strength model (a full Veteran-vs-bot match per fight would cost ~1000× more), so the
 * Fight odds are an estimate:
 *   p(win) = logistic((our strength − their strength) / 3), strength = Σ class value × (1 + 0.2·(level − 1)).
 * Archetypes:
 *   typical       — main missions on one chosen side, the jobs on the way, a modest shopping list
 *   completionist — every built job, extra districts, the Den boss once the crew is 4+
 *   outlaw        — West side, the knife in M5, steals and intimidates, fights patrols, shops for disguises
 * Prints the E-table: E1 (wishlist affordability, typical player: 60–80%) and E2 (silver earned per region 50–65;
 * median silver after any Night ≤ 12; desertion in ≤ 5% of runs). Exit code 1 if the typical player is outside a band.
 */
'use strict';
const path = require('path');
const BC = {};
for (const f of ['util', 'rng', 'data', 'data-campaign', 'engine', 'cards', 'ai', 'campaign']) {
  try { Object.assign(BC, require(path.join(__dirname, '..', 'js', f + '.js'))); }
  catch (e) { if (e.code !== 'MODULE_NOT_FOUND' || !String(e.message).includes(f + '.js')) throw e; }
}
const C = BC.campaign, D = BC.region1, M = C.mut;

// ------------------------------------------------------------------ args
const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; }
const RUNS = +arg('runs', 20000), SEED0 = +arg('seed', 1), QUIET = argv.includes('--quiet');

// ------------------------------------------------------------------ deterministic bot dice (not campaign dice)
function botRng(seed) { const f = BC.rng.mulberry32 ? BC.rng.mulberry32(seed >>> 0) : null; if (f) return f;
  let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ archetypes
// wishlist entries: { id, label (service label), tiles, cost, n (how many), when(s) }
const W = {
  horse:   { label:'Horse', tiles:['D5'], cost:6 },
  ashigaru:{ label:'Hire an Ashigaru', tiles:['D5', 'F5'], cost:2 },
  rider:   { label:'Hire a rider', tiles:['F5'], cost:5 },
  archer:  { label:'Hire an archer', tiles:['F5'], cost:5 },
  moxaC2:  { label:'Moxa', tiles:['C2', 'D5'], cost:2 },
  fog:     { label:'Ibuki Fog charm', tiles:['C2'], cost:4 },
  bless:   { label:'Nangū Blessing', tiles:['F6'], cost:3 },
  hat:     { label:'Straw hat & haori', tiles:['D5'], cost:2 },
  clothes: { label:'Change clothes', tiles:['D5'], cost:2, when:s => s.heat >= 2 },
  pass:    { label:'Forged travel pass', tiles:['D5'], cost:3 },
  smoke:   { label:'Smoke ball', tiles:['D5'], cost:2 },
  arquebus:{ label:'Arquebus', tiles:['E3'], cost:8 },
  kozeki:  { label:'Pay Yohei\'s rice debt', tiles:['C6'], cost:4, district:'C6' },
  charcoal:{ label:'Buy the kilns', tiles:['F2'], cost:4, district:'F2' },
  tarui:   { label:'Bribe Gonbei for the station', tiles:['F5'], cost:6, district:'F5' },
  level2:  { level:2, cost:2 },
  level3:  { level:3, cost:3 }
};
const ARCH = {
  typical: {
    wish:{ horse:1, ashigaru:2, moxaC2:1, fog:1, bless:1, hat:1, pass:1, rider:1, kozeki:1, level2:2, clothes:1 },
    jobs:['J1', 'J3', 'J2', 'J11', 'J4'], rumours:true, den:true, fightCost:2.5, steal:false, side:null, knife:false, maxDetour:2
  },
  completionist: {
    wish:{ horse:1, ashigaru:3, moxaC2:2, fog:1, bless:1, hat:1, pass:1, rider:1, archer:1, arquebus:1, kozeki:1, charcoal:1, tarui:1, level2:3, level3:2 },
    jobs:['J1', 'J2', 'J3', 'J4', 'J7', 'J11'], rumours:true, den:true, fightCost:2.5, steal:false, side:null, knife:false, maxDetour:4
  },
  outlaw: {
    wish:{ horse:1, ashigaru:3, smoke:2, hat:2, clothes:2, arquebus:1, rider:1, level2:2 },
    jobs:['J4', 'J7'], rumours:false, den:true, fightCost:1, steal:true, side:'west', knife:true, maxDetour:2
  }
};
const SIDE_LABELS = {
  east:{ prefer:['Take Kuroda\'s letter', 'Deliver Kuroda\'s letter', 'Help Hiraoka open the postern', '"Sakon is waiting at the ford."',
                 'East: bring Okudaira Sadaharu to the boy\'s side', 'Present Okudaira Sadaharu', 'Turn him in at Tarui'],
         avoid:['Take Sakon\'s letter', 'Deliver Sakon\'s letter', 'Help Itō hold the fort', 'Ride with Sakon', 'West: carry Ōtani\'s warning', '✦ West: the knife for Hiraoka',
                '✦ Deliver both, and let him choose', 'Take the second letter'] },
  west:{ prefer:['Take Sakon\'s letter', 'Deliver Sakon\'s letter', 'Help Itō hold the fort', 'Ride with Sakon', 'West: carry Ōtani\'s warning',
                 '"If you turn, his men are already facing you."', 'Hand him over'],
         avoid:['Take Kuroda\'s letter', 'Deliver Kuroda\'s letter', 'Help Hiraoka open the postern', '"Sakon is waiting at the ford."',
                'East: bring Okudaira Sadaharu to the boy\'s side', '✦ Deliver both, and let him choose', 'Take the second letter'] }
};

// ------------------------------------------------------------------ skirmish model
const CV = { P:1, N:2.5, B:2.5, R:3.5, Q:4.5, K:3 };
function strength(list) { let v = 0; list.forEach(u => { v += CV[u.cls] * (1 + 0.2 * ((u.lvl || 1) - 1)); }); return v; }
function winP(s, lineup) {
  const ours = strength(C.skirmishUnits(s, lineup, { violet: s.skirmish ? s.skirmish.violet : 0 }));
  const theirs = strength(C.lineupPieces(s, lineup));
  return Math.min(0.97, Math.max(0.05, 1 / (1 + Math.exp(-(ours - theirs) / 3))));
}
function resolveFight(s, R, stats) {
  const lineup = s.skirmish.lineup, p = winP(s, lineup), won = R() < p;
  const deployed = s.crew.slice(0, D.CREW_MAX).map(c => c.uid);
  const captured = deployed.filter(() => R() < (won ? 0.2 : 0.45));
  const xp = {};
  deployed.forEach(u => { xp[u] = (won ? 1 : 0) + (R() < 0.35 ? 1 : 0); });
  if (!D.LINEUPS[lineup].finale) { stats.fights++; if (won) stats.fightWins++; } else stats.finaleTries++;
  M.applySkirmishResult(s, { won, capturedCrewUids:captured, xpGains:xp, stratagemsUsed: won && s.stratagems.length && R() < 0.5 ? [s.stratagems[0]] : [] }, []);
}

// ------------------------------------------------------------------ helpers
function eligibleSteps(s) {
  const out = [];
  const each = (id, Q) => (Q.steps || []).forEach(st => {
    if (st.menu || st.at === '*') return;
    if (!C.holds(s, st.when)) return;
    if (!st.options.some(o => C.holds(s, o.when))) return;
    (Array.isArray(st.at) ? st.at : [st.at]).forEach(t => out.push({ id, step:st.id, tile:t }));
  });
  Object.keys(D.MISSIONS).forEach(id => each(id, D.MISSIONS[id]));
  Object.keys(D.JOBS).forEach(id => each(id, D.JOBS[id]));
  return out;
}
function turnsTo(s, dist, t) { return dist[t] == null ? 99 : dist[t]; }
function turnDist(s) {   // turns from the hero to every tile (turn-level BFS over the real movement rule)
  const out = {}; out[s.hero.pos] = 0;
  let frontier = [s.hero.pos], d = 0;
  const flags0 = { horse:s.hero.items.includes('horse'), ford:s.districts.G8 === 'player', guide:false, fog:false, cap1:false,
                   b8open:s.intel.includes('audience'), passed:s.usedToday };
  while (frontier.length && d < 12) {
    d++;
    const next = [];
    for (const t of frontier) {
      if (d > 1 && (t === 'B8' && !flags0.b8open)) continue;
      const R = C.reachableFrom(s, t, flags0);
      for (const n of R._sorted) if (out[n] == null) { out[n] = d; next.push(n); }
    }
    frontier = next;
  }
  return out;
}
function hasWish(st, k) { return st.wishLeft[k] > 0; }

// ------------------------------------------------------------------ one campaign
function play(arch, seed) {
  const A = ARCH[arch], R = botRng(seed * 7919 + 13);
  const hero = R() < 0.5 ? 'musashi' : 'okuni';
  const side = A.side || (R() < 0.5 ? 'east' : 'west');
  const s = C.newCampaign(hero, seed);
  const st = { wishLeft:Object.assign({}, A.wish), bought:0, wishTotal:0, fights:0, fightWins:0, finaleTries:0, silverAfterNight:[] };
  Object.keys(A.wish).forEach(k => { st.wishTotal += W[k].cost * A.wish[k]; });
  const labels = SIDE_LABELS[side];
  let guard = 0;

  function reserve() { return Math.max(0, Math.floor(s.crew.length / 2) - (s.districts.C6 === 'player' ? 1 : 0)); }
  function afford(price) { return !price || price <= s.silver - reserve(); }
  function score(v) {
    if (v.disabled) return -1e9;
    let sc = scoreRaw(v);
    if (!afford((v.price || 0) + (v.cost || 0))) sc -= 8;   // a typical player keeps tonight's upkeep
    return sc;
  }
  function scoreRaw(v) {
    let sc;
    const sheetTitle = s.encounter && s.encounter.kind === 'step' ? s.encounter.id : null;
    if (labels.prefer.includes(v.label)) return 100 - (v.p != null ? (1 - v.p) * 10 : 0);
    if (labels.avoid.includes(v.label)) return -50;
    if (v.label === '✦ West: the knife for Hiraoka') return A.knife ? 120 : -50;
    if (v.label === 'Neither: sleep at the Fuwa-ya') return 1;
    if (v.kind === 'leave') sc = sheetTitle ? -5 : 0.5;
    else if (v.kind === 'sure') sc = 6 - (v.price || 0) * 0.6;
    else if (v.kind === 'roll' || v.kind === 'contest' || v.kind === 'opposed') sc = (v.p || 0) * 8 - (v.price || 0) * 0.6 - (v.verb === 'intimidate' && !A.steal ? 1 : 0);
    else if (v.kind === 'fight') { const p = winP(s, v.lineup); sc = p * 9 - A.fightCost; }
    else if (v.kind === 'bet') sc = arch === 'outlaw' ? 2 : 0.2;
    else sc = 0;
    if (v.verb === 'flee') sc += 1;
    return sc;
  }
  function chooseInEncounter() {
    const opts = C.options(s);
    let best = null, bs = -1e9;
    opts.forEach(v => { const sc = score(v); if (sc > bs) { bs = sc; best = v; } });
    if (!best || best.disabled) { s.encounter = null; return; }
    const o = { autoAccept:false, stake:1 };
    if (best.sakeAvailable) o.sake = true;
    if (best.skillAdvantage) o.skill = true;
    M.act(s, best.key, o, []);
  }
  function decide() {
    for (const d of C.decisions(s)) {
      if (d.kind === 'stat') M.spendStat(s, hero === 'musashi' ? (s.hero.stats.steel < 5 ? 'steel' : 'eye') : (s.hero.stats.tongue < 5 ? 'tongue' : 'shadow'), []);
      else if (d.kind === 'releaseCrew') { const lo = s.crew.slice().sort((a, b) => a.lvl - b.lvl)[0]; M.releaseCrew(s, lo.uid, []); }
      else if (d.kind === 'dropItem') { const order = ['sake', 'hat', 'smoke', 'pass', 'moxa']; const id = order.find(i => s.hero.items.includes(i)) || s.hero.items[0]; M.dropItem(s, id, []); }
      else if (d.kind === 'discardStrat') M.discardStratagem(s, s.stratagems[0], []);
      else if (d.kind === 'xp') { const hi = s.crew.slice().sort((a, b) => b.lvl - a.lvl)[0]; M.assignXp(s, hi.uid, []); }
    }
  }
  function shop() {   // free buys/recruits from the wishlist at this tile
    for (let pass = 0; pass < 4; pass++) {
      const opts = C.options(s);
      let did = false;
      for (const k of Object.keys(st.wishLeft)) {
        const w = W[k];
        if (!st.wishLeft[k] || w.level || w.district) continue;
        if (!w.tiles.includes(s.hero.pos)) continue;
        if (w.when && !w.when(s)) continue;
        if (k === 'moxaC2' && s.hero.wounds === s.hero.maxWounds && s.hero.items.filter(i => i === 'moxa').length >= 1 && !(s.jobs.J1 === 'active')) continue;
        const v = opts.find(o => o.label === w.label && !o.disabled && !o.half);
        if (!v) continue;
        const reserve = Math.floor((s.crew.length + (k === 'ashigaru' || k === 'rider' || k === 'archer' ? 1 : 0)) / 2) - (s.districts.C6 === 'player' ? 1 : 0);
        if (v.price > s.silver - Math.max(0, reserve)) continue;   // keep tonight's upkeep in the purse
        const before = s.silver;
        M.act(s, v.key, { autoAccept:true }, []);
        if (s.silver < before) { st.wishLeft[k]--; st.bought += w.cost; did = true; }
        break;
      }
      if (!did) break;
    }
    // J1: moxa for the priests
    if (s.jobs.J1 === 'active' && (s.hero.pos === 'C2' || s.hero.pos === 'D5')) {
      for (let i = 0; i < 3 && s.hero.items.filter(x => x === 'moxa').length < 3; i++) {
        const v = C.options(s).find(o => o.label === 'Moxa' && !o.disabled);
        if (!v || !afford(v.price)) break;
        M.act(s, v.key, { autoAccept:true }, []);
      }
    }
    // level-ups count against the level wishes
    for (const c of s.crew) {
      for (const k of ['level2', 'level3']) {
        if (!st.wishLeft[k] || c.lvl + 1 !== W[k].level) continue;
        if (C.levelUpBlocked(s, c.uid) || !afford(W[k].cost)) continue;
        M.levelUp(s, c.uid, []); st.wishLeft[k]--; st.bought += W[k].cost;
      }
    }
    decide();
  }
  function act() {   // the one action at this location
    if (s.turn.acted || s.encounter || s.phase === 'skirmish') return;
    const opts = C.options(s).filter(o => !o.disabled && !o.free && o.kind !== 'open');
    let pick = null;
    const want = k => hasWish(st, k) && W[k].tiles.includes(s.hero.pos);
    for (const k of ['kozeki', 'charcoal', 'tarui']) if (want(k) && s.districts[W[k].tiles[0]] !== 'player') {
      const v = opts.find(o => o.label === W[k].label && afford(o.price));
      if (v) { pick = v; st.wishLeft[k]--; st.bought += W[k].cost; break; }
    }
    if (!pick && s.hero.wounds <= s.hero.maxWounds - 2) pick = opts.find(o => o.verb === 'rest' && (afford(o.price) || s.hero.wounds === 1) && o.price <= s.silver);
    if (!pick && s.missions.M2 === 'active' && !s.intel.includes('audience') && s.hero.pos === 'C9') {
      const talk = opts.find(o => o.label === 'Ask Hiraoka for an audience'), bribe = opts.find(o => o.label === 'Grease Hiraoka\'s abacus' && o.price <= s.silver);
      pick = (talk && (talk.p >= 0.5 || !bribe)) ? talk : bribe;
    }
    if (!pick && A.rumours && s.hero.pos === 'D5') pick = opts.find(o => o.label === 'Rumours');
    if (!pick) pick = opts.filter(o => (o.kind === 'roll' && (o.p || 0) >= 0.45 && o.verb !== 'steal' && !(o.ok || []).length && o.price === 0) ||
      (o.verb === 'investigate' && (o.p || 0) >= 0.4 && !o.price) || (A.steal && o.verb === 'steal')).sort((a, b) => (b.p || 0) - (a.p || 0))[0] || null;
    if (!pick && s.districts[s.hero.pos] === 'bandit') pick = opts.find(o => o.label.startsWith('Bribe O-Kiku') && o.price <= s.silver);
    if (pick) M.act(s, pick.key, { autoAccept:false }, []);
  }
  function wantsStep(idStep) {
    const [id, step] = idStep.split('.');
    if (/^M/.test(id)) return true;
    return A.jobs.includes(id);
  }
  function goal() {
    const dist = turnDist(s);
    const cands = [];
    const add = (t, v) => { if (t && t !== s.hero.pos || v >= 0) cands.push({ t, v, d:turnsTo(s, dist, t) }); };
    // endgame: be on C9/B8 when the Horse strikes
    if (s.day === 5 || s.phase === 'march') {
      const fin = s.phase === 'march' ? null : 'C9';
      const steps = eligibleSteps(s).filter(x => x.id === 'M5');
      if (steps.length) return steps.sort((a, b) => turnsTo(s, dist, a.tile) - turnsTo(s, dist, b.tile))[0].tile;
      if (fin) return fin;
      return 'C9';
    }
    for (const x of eligibleSteps(s)) {
      const isMission = /^M/.test(x.id);
      if (x.tile === s.hero.pos && s.turn.closed[x.id + '.' + x.step]) continue;
      if (!isMission && !A.jobs.includes(x.id)) continue;
      if (!isMission && !s.knownJobs[x.id] && x.step !== 'give' && x.step !== 'contest' && x.step !== 'protect') continue;
      if (x.id === 'M4' && x.step === 'loot') { add(x.tile, 3); continue; }
      const st0 = D.MISSIONS[x.id] || D.JOBS[x.id];
      const stepDef = st0.steps.find(q => q.id === x.step);
      const anyPrefer = stepDef.options.some(o => labels.prefer.includes(o.label));
      const allAvoid = stepDef.options.every(o => labels.avoid.includes(o.label) || o.verb === 'leave');
      if (allAvoid) continue;
      if (x.id === 'M2' && x.step === 'tent' && !s.intel.includes('audience')) { add('C9', 9); continue; }
      if (x.id === 'M4' && x.step !== 'loot' && !anyPrefer) continue;
      if (x.id === 'J1' && x.step === 'deliver' && s.hero.items.filter(i => i === 'moxa').length < 3) continue;
      if (!isMission && !s.knownJobs[x.id] && (dist[x.tile] || 9) > A.maxDetour) continue;
      add(x.tile, isMission ? 12 : 6);
    }
    if (s.jobs.J1 === 'active' && s.hero.items.filter(i => i === 'moxa').length < 3) add('C2', 5);
    if (s.missions.M2 === 'active' && !s.intel.includes('audience')) add('C9', 9);
    if (A.rumours && s.flags.rumoursUnlocked && !s.usedToday['D5:s1'] && Object.keys(s.knownJobs).length < 6) add('D5', 2.5);
    for (const k of Object.keys(st.wishLeft)) {
      const w = W[k];
      if (!st.wishLeft[k] || w.level || !w.tiles) continue;
      if (w.cost > s.silver) continue;
      if (w.district && s.districts[w.tiles[0]] === 'player') continue;
      w.tiles.forEach(t => add(t, w.district ? 4 : 3));
    }
    if (s.crew.some(c => !C.levelUpBlocked(s, c.uid) || C.levelUpBlocked(s, c.uid).startsWith('Train'))) {
      const can = s.crew.some(c => { const L = D.LEVELS[c.lvl + 1]; return L && c.xp >= L.xp && s.silver >= L.silver && (hasWish(st, 'level2') || hasWish(st, 'level3')); });
      if (can) add('D5', 3);
    }
    if (A.den && !s.flags.denBeaten && s.crew.length >= 4 && s.day >= 2 && winP(s, 'denBoss') >= 0.45) add('B1', 8);
    if (s.hero.wounds <= s.hero.maxWounds - 2) { add('D5', 5); add('F6', 5); }
    for (const t of Object.keys(s.districts)) if (s.districts[t] === 'bandit' && s.silver >= 3) add(t, 3);
    if (!cands.length) return s.hero.pos;
    cands.sort((a, b) => (b.v / (1 + b.d)) - (a.v / (1 + a.d)) || (a.t < b.t ? -1 : 1));
    return cands[0].t;
  }

  while (s.phase !== 'ended' && guard++ < 4000) {
    decide();
    if (s.pending) { M.resolvePending(s, s.pending.canSkill ? 'skill' : (s.pending.canReroll && (s.hero.insp >= 2 || (s.encounter && s.encounter.kind === 'step')) ? 'reroll' : 'accept'), {}, []); continue; }
    if (s.phase === 'skirmish') { resolveFight(s, R, st); continue; }
    if (s.phase === 'tent') {
      const e = C.tentTerms(s, side === 'east' ? 'east' : 'west', 'talk'), i = C.tentTerms(s, side === 'east' ? 'east' : 'west', 'intimidate');
      M.tentCheck(s, side === 'east' ? 'east' : 'west', i.p > e.p ? 'intimidate' : 'talk', {}, []);
      continue;
    }
    if (s.encounter) { chooseInEncounter(); continue; }
    if (s.phase !== 'day' && s.phase !== 'march') break;
    shop();
    if (s.encounter || s.phase === 'skirmish' || s.pending) continue;
    if (!s.turn.moved) {
      const g = goal();
      if (g === s.hero.pos) M.stay(s, []);
      else {
        const plan = C.planPath(s, g);
        if (!plan || !plan.legs.length) M.stay(s, []);
        else M.move(s, plan.legs[0][plan.legs[0].length - 1], []);
      }
      continue;
    }
    const opener = C.options(s).find(o => o.kind === 'open' && !s.turn.closed[o.key.slice(5)] && wantsStep(o.key.slice(5)));
    if (opener) { M.act(s, opener.key, {}, []); continue; }
    act();
    if (s.encounter || s.phase === 'skirmish' || s.pending) continue;
    if (s.phase === 'day' || s.phase === 'march') {
      shop();
      if (s.encounter || s.phase === 'skirmish' || s.pending) continue;
      const nights = s.ledger.nights.length;
      M.endTurn(s, []);
      if (s.ledger.nights.length > nights) st.silverAfterNight.push(s.ledger.nights[s.ledger.nights.length - 1]);
    }
  }
  return {
    hero, side, ending: s.ending ? s.ending.id : 'stuck', earned: s.ledger.earned, spent: s.ledger.spent, deserted: s.ledger.deserted > 0,
    wish: st.wishTotal ? st.bought / st.wishTotal : 1, nights: st.silverAfterNight, fallen: s.ledger.fallen, fights: st.fights, fightWins: st.fightWins,
    state: s, scale: s.scale, timuraji: !!s.flags.timuraji, jobsDone: Object.keys(s.jobs).filter(j => s.jobs[j] === 'done').length, finalSilver: s.silver
  };
}

if (process.env.ECON_ONE) {   // debugging aid: print one campaign's log
  const r = play(process.env.ECON_ONE, +(process.env.ECON_SEED || 1));
  console.log(r.state.log.join('\n'));
  console.log(JSON.stringify({ ending:r.ending, earned:r.earned, spent:r.spent, wish:r.wish, missions:r.state.missions, jobs:r.state.jobs, districts:r.state.districts, crew:r.state.crew.length, nights:r.nights, fights:r.fights, wins:r.fightWins }));
  process.exit(0);
}
// ------------------------------------------------------------------ main
function median(a) { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
function pct(a, q) { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; }
const t0 = Date.now();
const per = Math.max(1, Math.round(RUNS / 3));
const results = {};
for (const arch of Object.keys(ARCH)) {
  const rs = [];
  for (let i = 0; i < per; i++) rs.push(play(arch, SEED0 + i * 3 + Object.keys(ARCH).indexOf(arch)));
  results[arch] = rs;
}
const rows = [];
let ok = true;
for (const arch of Object.keys(results)) {
  const rs = results[arch];
  const earned = rs.map(r => r.earned), wish = rs.map(r => r.wish), nights = [].concat.apply([], rs.map(r => r.nights));
  const desert = rs.filter(r => r.deserted).length / rs.length;
  const endings = {}; rs.forEach(r => { endings[r.ending] = (endings[r.ending] || 0) + 1; });
  const row = { arch, n:rs.length, e1:median(wish), e2:median(earned), e2p10:pct(earned, 0.1), e2p90:pct(earned, 0.9), night:median(nights), nightP90:pct(nights, 0.9),
    desert, fallen:rs.reduce((a, r) => a + r.fallen, 0) / rs.length, fights:rs.reduce((a, r) => a + r.fights, 0) / rs.length,
    winRate:rs.reduce((a, r) => a + r.fightWins, 0) / Math.max(1, rs.reduce((a, r) => a + r.fights, 0)), jobs:rs.reduce((a, r) => a + r.jobsDone, 0) / rs.length, endings };
  rows.push(row);
  if (arch === 'typical') {
    row.pass = { E1: row.e1 >= 0.60 && row.e1 <= 0.80, E2: row.e2 >= 50 && row.e2 <= 65 && row.night <= 12 && row.desert <= 0.05 };
    ok = row.pass.E1 && row.pass.E2;
  }
}
if (!QUIET) {
  const f = (x, d) => (typeof x === 'number' ? x.toFixed(d == null ? 1 : d) : String(x));
  console.log('Region 1 Lite economy — ' + per + ' campaigns per archetype (' + (per * 3) + ' total), ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  console.log('');
  console.log('archetype      E1 wishlist  E2 earned (p10–p90)   silver after Night (median / p90)  desertion  Fallen/run  fights/run (win%)  jobs  endings');
  for (const r of rows) {
    const end = Object.keys(r.endings).sort().map(k => k + ' ' + Math.round(100 * r.endings[k] / r.n) + '%').join(', ');
    console.log(r.arch.padEnd(14) + ' ' + (f(100 * r.e1, 0) + '%').padStart(10) + '  ' + (f(r.e2, 0) + ' (' + r.e2p10 + '–' + r.e2p90 + ')').padStart(18) + '   ' +
      (f(r.night, 0) + ' / ' + r.nightP90).padStart(20) + '              ' + (f(100 * r.desert, 1) + '%').padStart(8) + '  ' + f(r.fallen, 2).padStart(9) + '  ' +
      (f(r.fights, 1) + ' (' + f(100 * r.winRate, 0) + '%)').padStart(16) + '  ' + f(r.jobs, 1).padStart(4) + '  ' + end);
  }
  const t = rows.find(r => r.arch === 'typical');
  console.log('');
  console.log('E1 typical wishlist affordability ' + Math.round(100 * t.e1) + '% (band 60–80%): ' + (t.pass.E1 ? 'PASS' : 'OUT OF BAND'));
  console.log('E2 typical silver earned ' + t.e2 + ' (band 50–65), median after a Night ' + t.night + ' (≤ 12), desertion ' + (100 * t.desert).toFixed(1) + '% (≤ 5%): ' + (t.pass.E2 ? 'PASS' : 'OUT OF BAND'));
}
process.exitCode = ok ? 0 : 1;
