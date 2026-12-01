// Campaign rules: BUILD_SPEC §12.1 tests 21–25 and 27–30 (26 lives in dsl.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BC = {};
for (const f of ['util', 'rng', 'data', 'data-campaign', 'engine', 'cards', 'ai', 'campaign']) {
  try { Object.assign(BC, require(path.join(__dirname, '..', 'js', f + '.js'))); }
  catch (e) { if (e.code !== 'MODULE_NOT_FOUND' || !String(e.message).includes(f + '.js')) throw e; }
}
const C = BC.campaign, D = BC.region1, MAP = D.REGION1, M = C.mut;
const ENGINE = !!(BC.engine && BC.engine.newMatch);

function fresh(hero, seed) { return C.newCampaign(hero || 'musashi', seed == null ? 7 : seed, { noIntro:true }); }
function fx(s, list) { const ev = []; M.applyEffects(s, list, ev); return ev; }
function opt(s, pred) { const o = C.options(s).find(pred); assert.ok(o, 'option not found'); return o; }
function key(s, label) { return opt(s, o => o.label === label).key; }
function openStep(s, tile, id, step) {
  s.hero.pos = tile; s.encounter = null; s.queue = [];
  M.act(s, 'open:' + id + '.' + step, {}, []);
  assert.equal(s.encounter && s.encounter.stepId, step, 'step ' + id + '.' + step + ' did not open at ' + tile);
}
function win(s) { M.applySkirmishResult(s, { won:true, capturedCrewUids:[], xpGains:{} }, []); }
function lose(s, captured) { M.applySkirmishResult(s, { won:false, capturedCrewUids:captured || [], xpGains:{} }, []); }

// ---------------------------------------------------------------- 21
test('21 map: 25 locations = L tiles; H9 only via G8; patrol loops adjacent and passable', () => {
  const L = C.tiles().filter(t => C.terrainAt(t) === 'L');
  assert.equal(L.length, 25);
  assert.deepEqual(L.slice().sort(), Object.keys(D.LOCATIONS).sort());
  assert.equal(MAP.terrain.length, MAP.rows);
  MAP.terrain.forEach(r => assert.equal(r.split(' ').length, MAP.cols));
  assert.deepEqual(C.neighbours('H9').filter(C.passable), ['G8']);
  for (const id of Object.keys(MAP.patrols)) {
    const loop = MAP.patrols[id].loop;
    loop.forEach((t, i) => {
      assert.ok(C.passable(t), id + ' ' + t);
      assert.equal(C.cheb(t, loop[(i + 1) % loop.length]), 1, id + ' step ' + i);
    });
  }
  // every location has art paths that exist when given
  const fs = require('fs');
  for (const t of L) { const a = D.LOCATIONS[t].art; if (a) assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', a)), a); }
});

// ---------------------------------------------------------------- 22
test('22 movement: 2 steps, road +1, forest 2, horse +1, cap 4 / 5 via owned G8, W impassable, travel turns', () => {
  let s = fresh('okuni');
  let R = C.reachable(s);
  for (const t of Object.keys(R)) {
    assert.ok(R[t].cost <= 3);
    if (R[t].cost === 3) assert.ok(R[t].path.slice(1).every(C.roadLike), 'a 3-step move must be all road: ' + R[t].path);
    assert.ok(C.passable(t));
  }
  assert.equal(R.G5.cost, 3);              // D5 → E5 → F5 → G5, all road
  assert.equal(R.E7.cost, 2);              // two paddy steps
  assert.equal(R.G4, undefined);           // three steps, not all road
  assert.equal(R.H5, undefined);
  // forest costs 2; a guide makes it 1
  s.hero.pos = 'C3';
  R = C.reachable(s);
  assert.equal(R.B2.cost, 2);
  assert.equal(R.A1, undefined);
  s.hero.guide = 1;
  R = C.reachable(s);
  assert.equal(R.B2.cost, 1);
  assert.equal(R.A1.cost, 2);
  s.hero.guide = 0;
  // horse +1, cap 4 even with fog bank
  s.hero.pos = 'D5'; s.hero.items.push('horse');
  R = C.reachable(s);
  assert.equal(R.H5.cost, 4);
  s.hero.fogbank = 1;
  R = C.reachable(s);
  assert.ok(Object.values(R).every(r => r.cost <= 4));
  s.hero.fogbank = 0;
  // 5 only through an owned Kuise Ford
  assert.equal(R.H9, undefined);
  s.districts.G8 = 'player';
  R = C.reachable(s);
  assert.equal(R.H9.cost, 5);
  assert.ok(R.H9.path.includes('G8'));
  assert.ok(Object.keys(R).every(t => R[t].cost <= 4 || R[t].path.includes('G8')));
  // nextMove1 caps at one step
  s.hero.nextMove1 = 1;
  assert.ok(Object.values(C.reachable(s)).every(r => r.cost === 1));
  // W never reachable
  s = fresh('musashi'); s.hero.pos = 'G8';
  R = C.reachable(s);
  for (const t of Object.keys(R)) assert.notEqual(C.terrainAt(t), 'W');
  assert.equal(R.H9.cost, 1);
  // auto-travel: planned turns = legs walked, each leg a legal single-turn move
  s = fresh('okuni'); s.markers = [];
  const plan = C.planPath(s, 'H9');
  assert.ok(plan && plan.turns === plan.legs.length && plan.turns >= 2);
  let turns = 0;
  for (const leg of plan.legs) {
    const dest = leg[leg.length - 1];
    assert.ok(C.reachable(s)[dest], 'leg ' + dest);
    M.move(s, dest, []); turns++;
    if (s.hero.pos !== 'H9') M.endTurn(s, []);
  }
  assert.equal(s.hero.pos, 'H9');
  assert.equal(turns, plan.turns);
  // travelStep walks the same plan and stops on arrival
  s = fresh('okuni'); s.markers = [];
  M.travel(s, 'H4', []);
  const want = s.travel.legs.length;
  let n = 0;
  while (s.travel && n < 20) { M.travelStep(s, []); n++; }
  assert.equal(s.hero.pos, 'H4');
  assert.equal(n, want);
});

// ---------------------------------------------------------------- 23
test('23 heat responses: hunter spawns, tie-breaks, sanctuaries, beaten-slot rule', () => {
  let s = fresh('okuni');                                  // standing tie → West
  fx(s, ['heat+3']);
  assert.equal(s.hunters.length, 1);
  assert.deepEqual([s.hunters[0].id, s.hunters[0].faction, s.hunters[0].pos, s.hunters[0].mounted], ['h1', 'west', 'H9', false]);
  fx(s, ['heat+1']);
  const h2 = s.hunters.find(h => h.id === 'h2');
  assert.deepEqual([h2.faction, h2.pos, h2.mounted], ['east', 'H4', true]);
  fx(s, ['heat-2']);
  assert.equal(s.hunters.length, 0);
  // Musashi starts West +1, so East is lower
  s = fresh('musashi'); fx(s, ['heat=3']);
  assert.deepEqual([s.hunters[0].faction, s.hunters[0].pos], ['east', 'H4']);
  // Day 5: West HQ is B3
  s = fresh('okuni'); s.day = 5; fx(s, ['heat=3']);
  assert.equal(s.hunters[0].pos, 'B3');
  // deterministic tie-break; never W or a sanctuary
  s = fresh('okuni'); fx(s, ['heat=3']);
  const p1 = C.hunterPlans(s), p2 = C.hunterPlans(s);
  assert.deepEqual(p1, p2);
  assert.equal(p1[0].path[0], 'G8');                       // Ōgaki's only way out
  for (const hero of C.tiles().filter(C.passable)) for (const from of ['H9', 'H4', 'B3', 'E7', 'G6', 'C8']) {
    s.hero.pos = hero; s.hunters[0].pos = from;
    for (const t of C.hunterPlans(s)[0].path) { assert.ok(C.passable(t)); assert.ok(!C.isSanctuary(t), from + '→' + hero + ' via ' + t); }
  }
  // a hunter adjacent after WORLD opens a Hunter encounter at turn start
  s = fresh('okuni'); s.hero.pos = 'H5'; s.markers = []; fx(s, ['heat=3']);
  s.hunters[0].pos = 'H6';
  M.stay(s, []); M.endTurn(s, []);
  assert.equal(s.encounter && s.encounter.id, 'hunter');
  // beaten at Heat 3 (spoils → Heat 4): no respawn until Heat < 3 and back to 3
  s = fresh('okuni'); fx(s, ['heat=3']);
  M.startFight(s, 'hunter', { initiator:'enemy', hunterId:'h1', faction:'west', win:['hunterRemoved'] }, []);
  win(s);
  assert.equal(s.heat, 4);
  assert.ok(!s.hunters.some(h => h.id === 'h1'));
  assert.ok(s.hunters.some(h => h.id === 'h2'));
  fx(s, ['heat-1']);                                       // 3
  assert.equal(s.hunters.length, 0);
  fx(s, ['heat-1']);                                       // 2: the beaten mark clears
  assert.equal(s.hunters.length, 0);
  fx(s, ['heat+1']);                                       // 3 again
  assert.deepEqual(s.hunters.map(h => h.id), ['h1']);
  // hunterLeaves keeps it away until Heat rises again
  s = fresh('okuni'); fx(s, ['heat=3']);
  s.encounter = { kind:'enc', id:'hunter', tile:s.hero.pos, triedOptions:[], dcPlus:0, hunterId:'h1', faction:'west' };
  fx(s, ['hunterLeaves']);
  assert.equal(s.hunters.length, 0);
  fx(s, ['heat+1']);
  assert.ok(s.hunters.some(h => h.id === 'h1'));
});

// ---------------------------------------------------------------- 24
test('24 night: raid → income → upkeep → heal → heat → drift → deadlines → markers', () => {
  const all = D.DISTRICTS.map(d => d.tile), total = D.DISTRICTS.reduce((a, d) => a + d.income, 0);
  // raid before income: a raided district pays nothing
  let s = fresh('okuni'); s.missions.M1 = 'done';
  all.forEach(t => { s.districts[t] = 'player'; });
  s.silver = 0;
  let ev = []; M.night(s, ev);
  let led = ev.find(e => e.t === 'night').ledger;
  assert.equal(led.raid.result, 'raided');
  assert.equal(s.districts[led.raid.tile], 'bandit');
  const lost = D.DISTRICTS.find(d => d.tile === led.raid.tile).income;
  assert.equal(led.income, total - lost);
  assert.equal(s.silver, total - lost);
  // raid skips districts taken today; never after the Den falls
  s = fresh('okuni'); s.missions.M1 = 'done'; all.forEach(t => { s.districts[t] = 'player'; }); s.takenToday = all.slice();
  ev = []; M.night(s, ev);
  assert.equal(ev.find(e => e.t === 'night').ledger.raid.result, 'wait');
  assert.ok(all.every(t => s.districts[t] === 'player'));
  s = fresh('okuni'); s.missions.M1 = 'done'; all.forEach(t => { s.districts[t] = 'player'; }); s.flags.denBeaten = true;
  ev = []; M.night(s, ev);
  assert.equal(ev.find(e => e.t === 'night').ledger.raid.result, 'none');
  assert.equal(ev.find(e => e.t === 'night').ledger.income, total);
  // upkeep floor(crew/2), Kozeki −1
  s = fresh('okuni'); s.missions.M1 = 'done'; s.flags.denBeaten = true;
  for (let i = 0; i < 5; i++) fx(s, ['crew:ashigaru@1']);
  s.silver = 10;
  ev = []; M.night(s, ev);
  assert.equal(ev.find(e => e.t === 'night').ledger.upkeep, 2);
  assert.equal(s.silver, 8);
  s.districts.C6 = 'player'; s.silver = 10;
  ev = []; M.night(s, ev);
  led = ev.find(e => e.t === 'night').ledger;
  assert.equal(led.upkeep, 1);
  assert.equal(s.silver, 10 + 1 - 1);
  // desertion when broke: the lowest level leaves first
  s = fresh('okuni'); s.missions.M1 = 'done'; s.flags.denBeaten = true;
  fx(s, ['crew:ashigaru@3', 'crew:ashigaru@1', 'crew:hiredRider@2']);
  s.silver = 0;
  ev = []; M.night(s, ev);
  led = ev.find(e => e.t === 'night').ledger;
  assert.deepEqual(led.deserted, ['c2']);                  // one card walks; the rest take what there is
  assert.equal(s.crew.length, 2);
  assert.equal(led.upkeep, 0);
  assert.equal(s.silver, 0);
  // Matsuo drift, both directions
  for (const [scale, east, west, want] of [[2, 0, 0, 1], [2, 2, 0, 2], [-2, 0, 0, -1], [-2, 0, 2, -2], [0, 0, 0, 0]]) {
    s = fresh('okuni'); s.missions.M1 = 'done'; s.scale = scale; s.standing.east = east; s.standing.west = west;
    M.night(s, []);
    assert.equal(s.scale, want, 'drift ' + [scale, east, west]);
  }
  // M1–M3 not started by their Day's Night fail
  s = fresh('okuni');
  M.night(s, []); assert.equal(s.missions.M1, 'failed'); assert.equal(s.day, 2);
  M.night(s, []); assert.equal(s.missions.M2, 'failed');
  s.missions.M3 = 'active';
  M.night(s, []); assert.equal(s.missions.M3, 'active');
  // Heat floor 2 under a −3 bounty
  s = fresh('okuni'); s.missions.M1 = 'done'; s.standing.east = -3; s.heat = 2;
  M.night(s, []); assert.equal(s.heat, 2);
  s = fresh('okuni'); s.missions.M1 = 'done'; s.heat = 2;
  M.night(s, []); assert.equal(s.heat, 1);
  // two new markers on valid tiles
  s = fresh('okuni'); s.markers = [];
  M.night(s, []);
  assert.equal(s.markers.length, 2);
  s.markers.forEach(t => assert.ok(!['L', 'W'].includes(C.terrainAt(t)), t));
  // heal on a sanctuary; Night 4 → the march
  s = fresh('okuni'); s.missions.M1 = 'done'; s.hero.pos = 'F6'; s.hero.wounds = 1;
  M.night(s, []); assert.equal(s.hero.wounds, 2);
  s.day = 4; s.missions.M4 = 'done';
  M.night(s, []);
  assert.equal(s.phase, 'march'); assert.equal(s.marchLeft, 3);
  assert.equal(s.encounter && s.encounter.stepId, 'choose');
});

// ---------------------------------------------------------------- 25
test('25 checks: odds, naturals, advantage; options once per encounter; failure keeps it open', () => {
  let c = C.check(3, 12, 0, 9);
  assert.deepEqual([c.need, c.ok, c.p], [9, true, 0.6]);
  assert.equal(C.check(3, 12, 0, 8).ok, false);
  for (let need = 2; need <= 20; need++) assert.equal(C.check(0, need, 0, 10).p, Math.max(0.05, Math.min(0.95, (21 - need) / 20)));
  assert.equal(C.check(0, 40, 0, 20).ok, true);            // natural 20 always succeeds
  assert.equal(C.check(9, 2, 0, 1).ok, false);             // natural 1 always fails
  assert.equal(C.check(9, 2, 0, 1).need, 2);
  assert.equal(C.check(0, 30, 0, 5).need, 20);
  assert.equal(C.check(0, 12, 0, [4, 15]).ok, true);       // advantage keeps the higher face
  assert.equal(C.check(0, 12, [{ v:1 }, 2], 9).ok, true);
  // printed option line
  let s = fresh('okuni'); s.heat = 1;
  s.encounter = { kind:'enc', id:'patrolWest', tile:s.hero.pos, triedOptions:[], dcPlus:0 };
  const talk = opt(s, o => o.verb === 'talk');
  assert.equal(talk.text, 'Talk · DC 11 · TONGUE +3 · need 8+ · 65%');
  // a failed Sneak keeps the card open, spots you (+2 DC) and burns only that option
  const sneak = opt(s, o => o.verb === 'sneak');
  M.act(s, sneak.key, { face:2, autoAccept:true }, []);
  assert.ok(s.encounter);
  assert.equal(s.encounter.dcPlus, 2);
  assert.equal(opt(s, o => o.key === sneak.key).reason, 'Already tried');
  assert.equal(opt(s, o => o.verb === 'talk').need, 10);
  // Inspiration reroll is offered and waits for the player
  M.act(s, talk.key, { face:2 }, []);
  assert.ok(s.pending && s.pending.canReroll);
  const insp = s.hero.insp;
  M.resolvePending(s, 'reroll', { face:18 }, []);
  assert.equal(s.hero.insp, insp - 1);
  assert.equal(s.encounter, null);                          // success (pass) closes the card
  // a closing failure (Intimidate → fightNow) ends the card and starts the fight
  s = fresh('okuni'); s.heat = 1; s.hero.insp = 0;
  s.encounter = { kind:'enc', id:'patrolEast', tile:s.hero.pos, triedOptions:[], dcPlus:0 };
  M.act(s, opt(s, o => o.verb === 'intimidate').key, { face:3 }, []);
  assert.equal(s.encounter, null);
  assert.equal(s.phase, 'skirmish');
  assert.equal(s.skirmish.lineup, 'aoiPatrol');
  assert.equal(s.heat, 4);                                  // failed Intimidate +1, then the patrol fight +2
  // starting a patrol fight costs Heat +2 (GDD §4.10)
  s = fresh('okuni'); s.heat = 1;
  s.encounter = { kind:'enc', id:'patrolEast', tile:s.hero.pos, triedOptions:[], dcPlus:0 };
  M.act(s, opt(s, o => o.verb === 'fight').key, {}, []);
  assert.equal(s.heat, 3);
  // generated half-price bribe: pay half, roll Talk DC 12, the half is lost on a failure
  s = fresh('okuni'); s.heat = 2; s.hero.insp = 0;
  s.encounter = { kind:'enc', id:'patrolWest', tile:s.hero.pos, triedOptions:[], dcPlus:0 };
  const half = opt(s, o => o.half);
  assert.equal(half.price, 2);                              // ceil((1+2)/2)
  const before = s.silver;
  M.act(s, half.key, { face:2 }, []);
  assert.equal(s.silver, before - 2);
  assert.ok(s.encounter);
  assert.equal(opt(s, o => o.verb === 'bribe' && !o.half).reason, 'Already tried');
});

// ---------------------------------------------------------------- 27
function day1(s) {
  openStep(s, 'D5', 'M1', 'give');
  M.act(s, C.options(s)[0].key, {}, []);
  openStep(s, 'D2', 'M1', 'kanbei');
  M.act(s, key(s, '"Two bales back and nobody bleeds."'), { face:19 }, []);
  assert.equal(s.missions.M1, 'done');
  M.night(s, []);
}
function m2(s, who) {
  if (who === 'kuroda') { openStep(s, 'D3', 'M2', 'kuroda'); M.act(s, key(s, 'Take Kuroda\'s letter'), {}, []); }
  else { openStep(s, 'B3', 'M2', 'sakon'); M.act(s, key(s, 'Take Sakon\'s letter'), {}, []); }
  const inv = C.inventoryOptions(s)[0];
  M.inventoryAct(s, inv.key, { face:19 }, []);
  assert.ok(s.intel.includes('terms'));
  s.hero.pos = 'C9'; s.encounter = null;
  M.act(s, key(s, 'Grease Hiraoka\'s abacus'), {}, []);
  assert.ok(s.intel.includes('audience'));
  openStep(s, 'B8', 'M2', 'tent');
  M.act(s, key(s, who === 'kuroda' ? 'Deliver Kuroda\'s letter' : 'Deliver Sakon\'s letter'), {}, []);
  assert.equal(s.missions.M2, 'done');
  M.spendStat(s, 'tongue', []);
}
function m3(s, side) {
  openStep(s, 'C9', 'M3', 'choose');
  M.act(s, key(s, side === 'hiraoka' ? 'Help Hiraoka open the postern' : 'Help Itō hold the fort'), {}, []);
  assert.equal(s.phase, 'skirmish');
  win(s);
  assert.equal(s.missions.M3, 'done');
}
function m4(s, side) {
  if (side === 'west') { openStep(s, 'G8', 'M4', 'sakon'); M.act(s, key(s, 'Ride with Sakon'), {}, []); }
  else { openStep(s, 'H4', 'M4', 'warn'); M.act(s, key(s, '"Sakon is waiting at the ford."'), { face:19 }, []); }
  assert.equal(s.phase, 'skirmish');
  win(s);
  assert.equal(s.missions.M4, 'done');
  M.spendStat(s, 'tongue', []);
  s.hour = 7; s.encounter = null; s.queue = [];
}
function toTent(s, tile) {
  assert.equal(s.day, 5);
  s.hero.pos = tile; s.hour = 2; s.encounter = null; s.queue = [];
  M.endTurn(s, []);
}
test('27 Matsuo Scale: Musashi West ≤ −4, Okuni East (+ one East job) ≥ +4, mixed → Tent Check', () => {
  // Musashi, West main path
  let s = fresh('musashi', 11);
  day1(s); s.hero.insp = 3;
  m2(s, 'sakon'); M.night(s, []);
  m3(s, 'ito'); M.night(s, []);
  m4(s, 'west'); M.night(s, []);
  assert.equal(s.phase, 'march');
  assert.equal(C.hqClosed(s, 'B8'), 'matsuo');              // helping Itō closed Kobayakawa's tent to him (Matsuo −3)
  M.act(s, key(s, '✦ West: the knife for Hiraoka'), {}, []);
  openStep(s, 'C9', 'M5', 'knife1');
  M.act(s, key(s, 'Under the tent wall'), { face:19 }, []);
  assert.equal(s.encounter && s.encounter.stepId, 'knife2');  // the next step opens on the same tile
  M.act(s, key(s, 'Strike'), { face:19 }, []);
  assert.equal(s.phase, 'day');
  assert.ok(s.scale <= -4, 'scale ' + s.scale);
  toTent(s, 'B8');
  assert.equal(s.phase, 'skirmish');
  assert.equal(s.skirmish.lineup, 'finaleB');
  assert.equal(s.skirmish.violet, 2);
  win(s);
  assert.equal(s.ending.id, 'B');
  assert.equal(s.phase, 'ended');

  // Okuni, East main path with J11 (Dry Pine for Maruyama)
  s = fresh('okuni', 12);
  day1(s);
  m2(s, 'kuroda');
  openStep(s, 'D3', 'J11', 'give'); M.act(s, key(s, '"Before the rain."'), {}, []);
  openStep(s, 'F2', 'J11', 'pick'); M.act(s, key(s, 'Take a bundle'), {}, []);
  openStep(s, 'D3', 'J11', 'deliver'); M.act(s, key(s, 'Hand over the pine'), {}, []);
  assert.equal(s.jobs.J11, 'done');
  M.night(s, []);
  m3(s, 'hiraoka'); M.night(s, []);
  m4(s, 'east'); M.night(s, []);
  M.act(s, key(s, 'East: bring Okudaira Sadaharu to the boy\'s side'), {}, []);
  openStep(s, 'B8', 'M5', 'eastArrive');
  M.act(s, key(s, 'Present Okudaira Sadaharu'), {}, []);
  assert.ok(s.scale >= 4, 'scale ' + s.scale);
  toTent(s, 'C9');
  assert.equal(s.skirmish.lineup, 'finaleA');
  win(s);
  assert.equal(s.ending.id, 'A');
  assert.equal(s.ending.renown.ending, 150);

  // mixed: Kuroda's letter, then help Itō and ride with Sakon, then sleep through the march
  s = fresh('okuni', 13);
  day1(s);
  m2(s, 'kuroda'); M.night(s, []);
  m3(s, 'ito'); M.night(s, []);
  m4(s, 'west'); M.night(s, []);
  M.act(s, key(s, 'Neither: sleep at the Fuwa-ya'), {}, []);
  assert.ok(s.scale >= -3 && s.scale <= 3, 'scale ' + s.scale);
  toTent(s, 'B8');
  assert.equal(s.phase, 'tent');
  assert.equal(s.tent.mode, 'check');
  const T = C.tentTerms(s, 'east', 'talk');
  assert.ok(T.bonuses.some(b => b.label === 'You held the fort for Itō'));
  assert.ok(T.bonuses.some(b => b.label === 'Terms on the table'));
  M.tentCheck(s, 'west', 'talk', { face:2, autoAccept:true }, []);
  assert.equal(s.skirmish.lineup, 'finaleA');                // history decides
  assert.equal(s.skirmish.violet, 0);
  lose(s);                                                  // finale lost → replay with full Wounds
  assert.equal(s.phase, 'skirmish');
  assert.equal(s.hero.wounds, s.hero.maxWounds);
  // anywhere else when the Horse strikes → Bystander
  s = fresh('okuni'); s.day = 5; toTent(s, 'D5');
  assert.equal(s.ending.id, 'bystander');
  assert.equal(s.ending.renown.ending, 75);
});

// ---------------------------------------------------------------- 28
test('28 Fallen: nearest respawn, half silver, Heat 0, horse lost, hour +1, no rollback', () => {
  let s = fresh('musashi');
  s.hero.pos = 'E5'; s.hero.wounds = 1; s.silver = 7; s.heat = 3; s.hero.items.push('horse', 'moxa'); s.missions.M1 = 'active'; s.hour = 2;
  fx(s, ['heat=3']);
  fx(s, ['wound-1']);
  assert.equal(s.hero.pos, 'F6');
  assert.equal(s.hero.wounds, s.hero.maxWounds);
  assert.equal(s.silver, 3);
  assert.equal(s.heat, 0);
  assert.equal(s.hunters.length, 0);
  assert.ok(!s.hero.items.includes('horse'));
  assert.ok(s.hero.items.includes('moxa'));
  assert.equal(s.hour, 3);
  assert.equal(s.day, 1);
  assert.equal(s.missions.M1, 'active');
  // ties go to F6; an owned D5 counts
  s = fresh('musashi'); s.hero.pos = 'E7'; fx(s, ['wound=max']); s.hero.wounds = 1; fx(s, ['wound-1']);
  assert.equal(s.hero.pos, 'F6');
  s = fresh('musashi'); s.hero.pos = 'C5'; s.districts.D5 = 'player'; s.hero.wounds = 1; fx(s, ['wound-1']);
  assert.equal(s.hero.pos, 'D5');
  // falling on the Dog turn runs the Night
  s = fresh('musashi'); s.missions.M1 = 'done'; s.hour = 7; s.hero.wounds = 1; fx(s, ['wound-1']);
  assert.equal(s.day, 2); assert.equal(s.hour, 0);
  // a lost skirmish costs a Wound (retreat does not)
  s = fresh('musashi'); fx(s, ['crew:ashigaru@1', 'crew:ashigaru@1']);
  M.startFight(s, 'banditToll', {}, []);
  lose(s, ['c1']);
  assert.equal(s.hero.wounds, s.hero.maxWounds - 1);
  assert.deepEqual(s.crew.map(c => c.uid), ['c2']);
  M.startFight(s, 'banditToll', {}, []);
  M.applySkirmishResult(s, { won:false, retreat:true, capturedCrewUids:[], xpGains:{} }, []);
  assert.equal(s.hero.wounds, s.hero.maxWounds - 1);
});

// ---------------------------------------------------------------- 29
test('29 skirmish bridge: campaign side — crew lost only on a loss, XP, spoils', () => {
  let s = fresh('musashi'); fx(s, ['crew:ashigaru@1', 'crew:hiredArcher@1']);
  M.startFight(s, 'banditGang', { win:['flag:j7fought'] }, []);
  M.applySkirmishResult(s, { won:true, capturedCrewUids:['c1'], xpGains:{ c1:1, c2:2 } }, []);
  assert.equal(s.crew.length, 2);                           // walking wounded return
  assert.deepEqual(s.crew.map(c => c.xp), [1, 2]);
  assert.ok(s.flags.j7fought);
  assert.ok(s.silver >= D.HEROES.musashi.silver + 2);       // spoils silver+2 and an item roll
  M.startFight(s, 'banditGang', {}, []);
  M.applySkirmishResult(s, { won:false, capturedCrewUids:['c1'], xpGains:{} }, []);
  assert.deepEqual(s.crew.map(c => c.uid), ['c2']);
  // lineup scaling: +1 on Days 4–5 when scale:true; hunter level = max(1, Heat − 1)
  s = fresh('musashi');
  assert.deepEqual(C.lineupPieces(s, 'aoiPatrol').map(e => e.lvl), [2, 1, 1, 1]);
  s.day = 4;
  assert.deepEqual(C.lineupPieces(s, 'aoiPatrol').map(e => e.lvl), [3, 2, 2, 2]);
  assert.deepEqual(C.lineupPieces(s, 'battleLineWest').map(e => e.lvl), [3, 2, 2, 2]);
  s.heat = 4;
  assert.deepEqual(C.lineupPieces(s, 'hunter').map(e => e.lvl), [3, 3, 3, 3]);
  // the player's side: hero King with level 1 + floor(STEEL/2); auto-deploy rows
  const units = C.skirmishUnits(s, 'm4East', { violet:2 });
  const hero = units[0];
  assert.deepEqual([hero.cls, hero.lvl, hero.sq, hero.skills[0]], ['K', 2, 'c1', 'niten']);
  assert.equal(C.skirmishUnits(fresh('okuni'), 'aoiPatrol')[0].lvl, 1);
  assert.equal(units.filter(u => u.extra).length, 4);       // 2 loaned pawns + 2 violet pawns on row 2
  assert.ok(units.filter(u => u.extra).every(u => /2$/.test(u.sq)));
});

test('29 skirmish bridge: engine — King stats, level edge, Musashi +2 vs an L1 pawn, cap tie → non-initiator', { skip: !ENGINE && 'engine.js not present yet' }, () => {
  const E = BC.engine;
  let s = fresh('musashi');
  let m = C.buildSkirmish(s, 'm1Kanbei', { initiator:'p1' });
  const heroPc = m.board.find(p => p && p.crewUid === 'hero');
  assert.equal(heroPc.cls, 'K');
  assert.equal(heroPc.hp, 3);
  assert.equal(heroPc.lvl, 2);
  assert.equal(heroPc.armour, true);
  const sqOf = pc => { const i = m.board.indexOf(pc); return 'abcdef'[i % m.size] + (Math.floor(i / m.size) + 1); };
  // put an L1 enemy pawn diagonally in front of the hero and read odds()
  const pawn = m.board.find(p => p && p.side === 'p2' && p.cls === 'P' && p.lvl === 1);
  const from = sqOf(heroPc);
  const target = 'd2';
  m.board[m.board.indexOf(pawn)] = null;
  m.board[1 * m.size + 3] = pawn;
  const o = E.odds(m, from, target);
  assert.equal(o.mod, 2, 'Musashi L2 vs L1 pawn: ATK 1 + edge 1');
  // level edge clamps at ±2
  const crewL5 = Object.assign({}, heroPc, { lvl:5 });
  m.board[m.board.indexOf(heroPc)] = crewL5;
  assert.equal(E.odds(m, from, target).mod, 3, 'edge clamps to +2');
  // cap tie → the side that did not initiate
  s = fresh('musashi');
  for (const initiator of ['p1', 'p2']) {
    m = C.buildSkirmish(s, 'banditToll', { initiator });
    let guard = 0;
    while (!m.over && guard++ < 400) {
      const acts = E.legalActions(m).filter(a => a.type === 'move' || a.type === 'pass' || a.type === 'rest');
      const a = acts.find(x => x.type === 'rest') || acts.find(x => x.type === 'pass') || acts.find(x => x.type === 'move' && !/[56]$/.test(x.to) && !/[12]$/.test(x.to)) || acts[0];
      m = E.apply(m, a).state;
    }
    assert.ok(m.over, 'skirmish ended by cap');
    assert.equal(m.over.reason, 'cap');
    assert.equal(m.over.winner, initiator === 'p1' ? 'p2' : 'p1');
  }
});

// ---------------------------------------------------------------- 30
test('30 finale lineups honour sakon_wounded and kuise_west_win', () => {
  const s = fresh('musashi');
  let A = C.lineupPieces(s, 'finaleA');
  const e5 = A.find(e => e.sq === 'e5');
  assert.deepEqual([e5.cls, e5.lvl, e5.char], ['R', 3, 'shimaSakon']);
  s.flags.sakon_wounded = true;
  A = C.lineupPieces(s, 'finaleA');
  assert.deepEqual([A.find(e => e.sq === 'e5').cls, A.find(e => e.sq === 'e5').lvl], ['P', 2]);
  assert.ok(!A.some(e => e.char === 'shimaSakon'));
  assert.equal(A.length, 8);
  let B = C.lineupPieces(s, 'finaleB');
  assert.equal(B.length, 8);
  assert.ok(B.some(e => e.sq === 'e5'));
  s.flags.kuise_west_win = true;
  B = C.lineupPieces(s, 'finaleB');
  assert.equal(B.length, 7);
  assert.ok(!B.some(e => e.sq === 'e5'));
  assert.equal(B.find(e => e.leader).char, 'iiNaomasa');
  if (ENGINE) {
    const m = C.buildSkirmish(s, 'finaleB', { initiator:'p1', violet:2 });
    assert.equal(m.board.filter(p => p && p.side === 'p2').length, 7);
    s.flags.kuise_west_win = false;
    assert.equal(C.buildSkirmish(s, 'finaleB', { initiator:'p1' }).board.filter(p => p && p.side === 'p2').length, 8);
  }
});

// ---------------------------------------------------------------- flow checks beyond the numbered list
test('campaign flow: sentry at B8, checkpoint, event markers, hour clock, purity', () => {
  let s = C.newCampaign('okuni', 5);
  assert.equal(s.encounter && s.encounter.id, 'M1');        // O-Tsuru's card opens first
  const r = C.act(s, C.options(s)[0].key);
  assert.notEqual(r.state, s);
  assert.equal(s.missions.M1, 'none');                      // pure wrapper leaves the input alone
  s = r.state;
  assert.equal(s.missions.M1, 'active');
  assert.equal(s.crew.length, 2);
  assert.deepEqual(s.roadblocks, ['D2']);
  // the hour advances per End
  M.endTurn(s, []);
  assert.equal(s.hour, 1);
  // entering B8 without a pass meets the sentries; the Yamanaka path skips them
  s = fresh('okuni'); s.hero.pos = 'B7'; s.markers = [];
  M.move(s, 'B8', []);
  assert.equal(s.encounter.id, 'sentry');
  s = fresh('okuni'); s.hero.pos = 'A7'; s.districts.A7 = 'player'; s.markers = [];
  M.move(s, 'B8', []);
  assert.ok(!s.encounter || s.encounter.id !== 'sentry');
  // a ❓ marker rolls a built road event and is removed
  s = fresh('okuni'); s.markers = ['E4'];
  M.move(s, 'E4', []);
  assert.deepEqual(s.markers, []);
  // the B5 checkpoint stops you until passed
  s = fresh('okuni'); s.hero.pos = 'C5'; s.markers = [];
  M.move(s, 'B5', []);
  assert.equal(s.encounter.id, 'checkpoint');
  // Day 5 Battle Line
  s = fresh('okuni'); s.day = 5; s.hour = 2; s.markers = [];
  M.move(s, 'D4', []);
  assert.equal(s.encounter.kind, 'battleLine');
  // losing to the sentries throws you off the mountain; beating a patrol stands it down until the Night
  s = fresh('okuni'); s.hero.pos = 'B7'; s.markers = []; s.hero.insp = 0;
  M.move(s, 'B8', []);
  M.act(s, opt(s, o => o.verb === 'fight').key, {}, []);
  lose(s);
  assert.notEqual(s.hero.pos, 'B8');
  assert.equal(s.encounter, null);
  s = fresh('okuni'); s.heat = 1; s.markers = []; s.hero.pos = 'E5';
  s.patrols.aoi1 = 2;                                       // Aoi-1 on F5
  M.move(s, 'F5', []);
  assert.equal(s.encounter.id, 'patrolEast');
  M.act(s, opt(s, o => o.verb === 'fight').key, {}, []);
  win(s);
  assert.ok(!C.patrolPositions(s).some(p => p.id === 'aoi1'));
  M.night(s, []);
  assert.ok(C.patrolPositions(s).some(p => p.id === 'aoi1'));
  // shops: a buy is free, a Talk uses the action
  s = fresh('okuni'); s.encounter = null;
  M.act(s, key(s, 'Sake'), {}, []);
  assert.ok(s.hero.items.includes('sake'));
  assert.equal(s.turn.acted, false);
});

test('Chronicle lines never leak internal ids (lineups, missions)', () => {
  const s = fresh();
  const names = Object.keys(D.LINEUPS);
  names.forEach(k => assert.ok(D.LINEUPS[k].name && !/^[a-z]+[A-Z]/.test(D.LINEUPS[k].name), k + ' has a display name'));
  // every log template that mentions a lineup uses its display name
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'js', 'campaign.js'), 'utf8');
  assert.ok(!/'Victory: ' \+ sk\.lineup/.test(src));
  s.log.forEach(l => assert.ok(!/\b(m\d|lineup)[A-Z]/.test(l), l));
});
