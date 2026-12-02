'use strict';
// node par.js out.jsonl '<job json>'  -> runs 4 shards in parallel, concatenates, prints the aggregate
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const out = process.argv[2], job = process.argv[3], N = 4;
let done = 0; const bufs = [];
for (let k = 0; k < N; k++) {
  const p = spawn(process.execPath, [path.join(__dirname, 'run.js'), job, String(k), String(N)]);
  bufs[k] = '';
  p.stdout.on('data', function (d) { bufs[k] += d; });
  p.stderr.on('data', function (d) { process.stderr.write(d); });
  p.on('close', function () {
    if (++done < N) return;
    fs.writeFileSync(out, bufs.join(''));
    const agg = require('./agg');
    console.log(JSON.stringify(agg.summarize(agg.load(out))));
  });
}
