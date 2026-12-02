'use strict';
// node run.js '<job json>' shard nShards  -> JSONL per game on stdout
// job = { model:'A'|'B'|'chess'|'v3', over:{...}, bots:['veteran','veteran'], n, seed0, clockMs, spa, tl, handicap, swap }
const M = require('./models'), { runMatch } = require('./sim');
const job = JSON.parse(process.argv[2]), shard = +(process.argv[3] || 0), nSh = +(process.argv[4] || 1);
const model = job.model === 'v3' ? null : M.make(job.model, job.over || {});
for (let g = shard; g < job.n; g += nSh) {
  const seed = (job.seed0 || 1000) + g;
  // swap: alternate which side each bot plays, so first-move advantage cancels
  const sw = job.swap && (g % 2 === 1);
  const bots = sw ? { p1: job.bots[1], p2: job.bots[0] } : { p1: job.bots[0], p2: job.bots[1] };
  let handicap = job.handicap ? Object.assign({}, job.handicap) : null;
  if (handicap && sw) handicap.side = handicap.side === 'p1' ? 'p2' : 'p1';
  const r = runMatch({ model, seed, bots, clockMs: job.clockMs === undefined ? 300000 : job.clockMs, secPerAction: job.spa || 4,
    tl: job.tl || 'normal', humanSide: 'p1', handicap, nodes: job.nodes, snaps: job.snaps });
  // winner expressed as bot index 0/1 (null draw)
  let w = null;
  if (r.winner) w = (r.winner === 'p1') !== sw ? 0 : 1;
  r.winBot = w; r.swapped = sw; r.seed = seed;
  process.stdout.write(JSON.stringify(r) + '\n');
}
