// Campaign DSL (BUILD_SPEC §4) and Region 1 data integrity — test 26 plus the judge's data checks.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const BC = {};
for (const f of ['util', 'rng', 'data', 'data-campaign', 'engine', 'cards', 'ai', 'campaign']) {
  try { Object.assign(BC, require(path.join(__dirname, '..', 'js', f + '.js'))); }
  catch (e) { if (e.code !== 'MODULE_NOT_FOUND' || !String(e.message).includes(f + '.js')) throw e; }
}
const C = BC.campaign, D = BC.region1, M = C.mut;
const ASSETS = path.join(__dirname, '..', 'assets');
const NEVER = ['units/jp-kabuto-warlord.webp', 'units/jp-musashi-hideyoshi.webp', 'units/in-bhairav.webp', 'places/jp-castle-vector.webp', 'places/province-castle.webp'];
function fresh(hero) { return C.newCampaign(hero || 'okuni', 3, { noIntro:true }); }
function fx(s, list) { M.applyEffects(s, list, []); }

test('26 every effect and condition string in the Region 1 data parses', () => {
  const v = C.validateData();
  assert.deepEqual(v.errors, []);
  assert.ok(v.count > 400, 'walked ' + v.count + ' strings');
});

test('26 every §4 effect form parses; unknown effects throw', () => {
  const good = ['silver+3', 'silver-2', 'heat+1', 'heat-2', 'heat=3', 'east+1', 'west-1', 'matsuo+2', 'scale+2', 'scale-3', 'insp+1', 'insp-1',
    'wound-1', 'wound+1', 'wound=max', 'item:moxa', 'item-:sake', 'intel:terms', 'intel-:letterKuroda', 'crew:ashigaru@1', 'crew:oshima@2',
    'strat:peach', 'flag:k', 'unflag:k', 'district:F5', 'owner:B8=matsuo', 'mission:M1=done', 'job:J11=active', 'stat+1', 'move:C9', 'enterB8',
    'chest', 'chestOn6', 'itemRollBandit', 'itemRollChest', 'stratRoll', 'xp+2', 'relic', 'relicOrChest', 'rumour', 'rumoursUnlocked',
    'secondLetter', 'pass', 'stepAway', 'fightNow', 'hunterLeaves', 'hunterRemoved', 'hunterEncounter:east', 'nextMove1', 'fogbank', 'guide',
    'betWin', 'betLose', 'roadblock:D2', 'roadblock-:D2', 'endTurn', 'endMarch', '@m1reward'];
  good.forEach(e => assert.doesNotThrow(() => C.parseEffect(e), e));
  const bad = ['silver*2', 'heat+x', 'item:dragon', 'intel:gossip', 'crew:ninja@1', 'crew:ashigaru@9', 'strat:fireball', 'mission:M9=done',
    'job:J5=done', 'district:D4', 'move:Z9', 'teleport', 'hunterEncounter:bandit', 'silver', ''];
  bad.forEach(e => assert.throws(() => C.parseEffect(e), /DSL/, JSON.stringify(e)));
  // applying an unknown string throws too
  assert.throws(() => fx(fresh(), ['scale*2']), /DSL/);
  // a macro outside its mission throws
  assert.throws(() => fx(fresh(), ['@m1reward']), /macro/);
});

test('26 every §4 condition form parses and evaluates; unknown conditions throw', () => {
  const s = fresh('okuni');
  s.day = 4; s.hour = 5; s.heat = 2; s.silver = 6; s.standing.east = 1; s.flags.peach = true; s.hero.items.push('moxa', 'moxa', 'moxa');
  s.intel.push('rota'); s.districts.F2 = 'player'; s.missions.M4 = 'active'; s.jobs.J3 = 'done';
  const T = ['day>=4', 'day=4', 'day<=4', 'hour<6', 'hour>=5', 'flag:peach', '!flag:timuraji', 'east>=1', 'west<=0', 'matsuo>=0', 'heat>=2',
    'heat<=2', 'has:moxa', '!has:horse', 'itemCount:moxa>=3', 'intel:rota', '!intel:terms', 'hero:okuni', 'silver>=6', 'owned:F2',
    '!owned:D5', 'mission:M4=active', 'job:J3=done', 'crewCount<7', 'beforeDayHour:4,6', 'any:flag:nope|east>=1', '!movedThisTurn'];
  T.forEach(c => assert.equal(C.holds(s, [c]), true, c));
  const F = ['day>=5', 'day=3', 'hour<5', 'phase=march', 'flag:timuraji', 'east>=2', 'has:horse', 'itemCount:moxa>=4', 'hero:musashi',
    'silver>=7', 'owned:D5', 'beforeDayHour:4,5', 'any:flag:nope|west>=1', 'fog'];
  F.forEach(c => assert.equal(C.holds(s, [c]), false, c));
  s.day = 5; s.hour = 1; assert.equal(C.holds(s, ['fog']), true);
  s.hour = 2; assert.equal(C.holds(s, ['fog']), false);
  s.turn.moved = true; assert.equal(C.holds(s, ['!movedThisTurn']), false);
  ['moon=full', 'has:dragon', 'day>>3', 'intel:gossip', 'job:J99=done', 'mission:M1=lost', 'owned:Q1', 'crewCount>7', ''].forEach(c =>
    assert.throws(() => C.parseCond(c), /DSL/, JSON.stringify(c)));
});

test('26 effect semantics and clamps', () => {
  const s = fresh('okuni');
  fx(s, ['silver-99']); assert.equal(s.silver, 0);
  fx(s, ['heat+9']); assert.equal(s.heat, 5);
  fx(s, ['heat-9']); assert.equal(s.heat, 0);
  fx(s, ['east+5']); assert.equal(s.standing.east, 3); assert.equal(s.standingSeen.east, true);
  fx(s, ['west-5']); assert.equal(s.standing.west, -3);
  assert.equal(s.heat, 2);                                  // a −3 bounty puts a floor of 2 under Heat
  fx(s, ['scale+9']); assert.equal(s.scale, 5);
  fx(s, ['scale-12']); assert.equal(s.scale, -5);
  fx(s, ['insp+9']); assert.equal(s.hero.insp, 3);
  fx(s, ['insp-9']); assert.equal(s.hero.insp, 0);
  fx(s, ['wound+9']); assert.equal(s.hero.wounds, s.hero.maxWounds);
  fx(s, ['item:moxa', 'item:moxa', 'item-:moxa']); assert.deepEqual(s.hero.items, ['moxa']);
  fx(s, ['item:arquebus', 'item:shot']); assert.equal(s.hero.shots, 2);
  fx(s, ['intel:terms', 'intel:terms']); assert.deepEqual(s.intel, ['terms']);
  fx(s, ['intel-:terms']); assert.deepEqual(s.intel, []);
  fx(s, ['crew:kanbei@2']); assert.deepEqual([s.crew[0].card, s.crew[0].lvl, s.crew[0].xp], ['kanbei', 2, 2]);
  fx(s, ['strat:peach']); assert.deepEqual(s.stratagems, ['peach']);
  fx(s, ['flag:x']); assert.ok(s.flags.x); fx(s, ['unflag:x']); assert.ok(!s.flags.x);
  fx(s, ['district:C6']); assert.equal(s.districts.C6, 'player'); assert.deepEqual(s.takenToday, ['C6']);
  assert.equal(C.ownerOf(s, 'C6'), 'player');
  fx(s, ['owner:G7=east']); assert.equal(C.ownerOf(s, 'G7'), 'east');
  fx(s, ['mission:M2=active', 'job:J4=failed']); assert.equal(s.missions.M2, 'active'); assert.equal(s.jobs.J4, 'failed');
  fx(s, ['stat+1']); assert.equal(s.hero.statPoints, 1);
  M.spendStat(s, 'eye', []); assert.equal(s.hero.stats.eye, 1);
  fx(s, ['intel:letterSakon', 'secondLetter']); assert.ok(s.intel.includes('letterKuroda'));
  fx(s, ['relic']); assert.ok(s.flags.timuraji); assert.equal(s.hero.insp, 1);
  const known = Object.keys(s.knownJobs).length; fx(s, ['rumour']); assert.equal(Object.keys(s.knownJobs).length, known + 1);
  fx(s, ['roadblock:D2']); assert.deepEqual(s.roadblocks, ['D2']); fx(s, ['roadblock-:D2']); assert.deepEqual(s.roadblocks, []);
  fx(s, ['nextMove1', 'fogbank', 'guide']); assert.deepEqual([s.hero.nextMove1, s.hero.fogbank, s.hero.guide], [2, 2, 2]);
  // macros expand inside their mission's encounter
  const t = fresh('okuni');
  t.encounter = { kind:'step', id:'M1', stepId:'kanbei', tile:'D2', triedOptions:[], dcPlus:0 };
  t.hero.pos = 'D2'; t.missions.M1 = 'active';
  M.act(t, C.options(t).find(o => o.verb === 'talk' && !o.insp).key, { face:19 }, []);
  assert.equal(t.missions.M1, 'done');
  assert.equal(t.districts.D5, 'player');
  assert.ok(t.flags.rumoursUnlocked);
});

test('26 price forms and generated options', () => {
  assert.equal(C.parsePrice('1+heat', 2), 3);
  assert.equal(C.parsePrice('2*heat|6@5', 3), 6);
  assert.equal(C.parsePrice('2*heat|6@5', 2), 4);
  assert.equal(C.parsePrice('2*heat|6@5', 5), 6);
  assert.equal(C.parsePrice('2|3@2', 1), 2);
  assert.equal(C.parsePrice('2|3@2', 2), 3);
  assert.equal(C.parsePrice(4, 5), 4);
  assert.throws(() => C.parsePrice('cheap', 0), /DSL/);
  // Lie low on forest/mountain tiles, only if the hero has not moved
  let s = fresh(); s.hero.pos = 'E2';
  const lie = C.options(s).find(o => o.label === 'Lie low');
  assert.ok(lie);
  assert.equal(lie.text, 'Sneak · DC 10 · SHADOW +2 · Forest +2 · need 6+ · 75%');    // every modifier printed (GDD §4.8)
  s.turn.moved = true;
  assert.ok(!C.options(s).some(o => o.label === 'Lie low'));
  // half-price bribe twin: Talk DC 12 with the location's army Standing
  s = fresh(); s.hero.pos = 'C9'; s.standing.matsuo = 1;
  const half = C.options(s).find(o => o.half);
  assert.equal(half.label, 'Half: Grease Hiraoka\'s abacus');
  assert.equal(half.price, 2);
  assert.equal(half.need, 12 - 3 - 1);
  // checkpoint card always has a way back
  s = fresh(); s.encounter = { kind:'enc', id:'checkpoint', tile:'B5', triedOptions:[], dcPlus:0, faction:'west' };
  assert.ok(C.options(s).some(o => o.label === 'Turn back'));
  // Heat 2: army shops +1; Heat 4: army services closed, the inn doubles
  s = fresh(); s.hero.pos = 'D3'; s.hero.items.push('arquebus'); s.heat = 2;
  assert.equal(C.options(s).find(o => o.label === 'Arquebus shot').price, 2);
  s.heat = 4;
  assert.match(C.options(s).find(o => o.label === 'Arquebus shot').reason, /closed/);
  s.hero.pos = 'D5';
  assert.equal(C.options(s).find(o => o.label === 'Rest at the Fuwa-ya (heal all)').price, 4);
});

test('data: lineups legal, assets exist, characters known, voices complete', () => {
  const files = new Set();
  const add = p => { if (p) files.add(p); };
  Object.values(D.LOCATIONS).forEach(L => add(L.art));
  Object.values(D.CREW).forEach(c => add(c.skin));
  for (const [id, L] of Object.entries(D.LINEUPS)) {
    const enemy = typeof L.enemy === 'string' ? D.LINEUPS[L.enemy.slice(1)].enemy : L.enemy;
    const seen = new Set();
    let leaders = 0;
    for (const e of enemy) {
      assert.match(e.sq, /^[a-f][1-6]$/, id + ' ' + e.sq);
      const rank = +e.sq[1];
      assert.ok(rank >= (L.ambush ? 4 : 4) && rank <= 6, id + ' enemy on rank ' + rank);
      assert.ok(!seen.has(e.sq), id + ' duplicate ' + e.sq); seen.add(e.sq);
      assert.ok(['P', 'N', 'B', 'R', 'Q', 'K'].includes(e.cls));
      if (e.leader) leaders++;
      add(e.skin);
      if (e.char && BC.data) assert.ok(BC.data.CHARACTERS[e.char], id + ' char ' + e.char);
    }
    assert.equal(leaders, 1, id + ' has one leader');
    for (const k of Object.keys(L.terrain || {})) L.terrain[k].forEach(q => { assert.match(q, /^[a-f][1-6]$/); assert.ok(!seen.has(q) || k !== 'water', id + ' water under a piece'); });
  }
  for (const p of files) {
    assert.ok(fs.existsSync(path.join(ASSETS, p)), 'missing ' + p);
    assert.ok(!NEVER.includes(p), 'NEVER file ' + p);
  }
  if (BC.data) {
    const chars = new Set();
    Object.values(D.NPCS).forEach(n => n.char && chars.add(n.char));
    Object.values(D.HEROES).forEach(h => chars.add(h.char));
    Object.values(D.CREW).forEach(c => c.char && chars.add(c.char));
    Object.values(D.ENCOUNTERS).forEach(e => e.char && chars.add(e.char));
    for (const c of chars) assert.ok(BC.data.CHARACTERS[c], 'unknown character ' + c);
  }
  // every LINES key named in BUILD_SPEC §3.6 exists and every lineKey resolves
  ['otsuru.greet', 'otsuru.rumour', 'kuroda.letter', 'kuroda.afterSakon', 'sakon.letter', 'sakon.kuise', 'otani.greet', 'otani.why', 'hideaki.greet',
   'hideaki.tent', 'hiraoka.greet', 'ii.greet', 'ieyasu.greet', 'ieyasu.westLean', 'ishida.greet', 'genba.greet', 'okiku.greet', 'yohei.greet',
   'oshima.greet', 'sukezo.greet', 'musashi.hero', 'musashi.recruit', 'okuni.hero', 'okuni.recruit'].forEach(k => assert.ok(D.LINES[k] && D.LINES[k].length > 30, k));
  const walk = Q => (Q.steps || []).forEach(st => { if (st.lineKey) assert.ok(D.LINES[st.lineKey], st.lineKey); assert.ok(st.line || st.lineKey || st.menu, 'step without a line ' + st.id); });
  Object.values(D.MISSIONS).forEach(walk); Object.values(D.JOBS).forEach(walk);
  // built events: 12, each with a title, a line and options
  const built = Object.keys(D.EVENTS).filter(k => D.EVENTS[k].built);
  assert.equal(built.length, 12);
  built.forEach(k => { assert.ok(D.EVENTS[k].title && D.EVENTS[k].line && D.EVENTS[k].options.length, 'event ' + k); });
  assert.equal(Object.keys(D.EVENTS).length, 20);
  // districts: 8, d8 order, all on location tiles
  assert.equal(D.DISTRICTS.length, 8);
  D.DISTRICTS.forEach(d => assert.equal(C.terrainAt(d.tile), 'L'));
});
