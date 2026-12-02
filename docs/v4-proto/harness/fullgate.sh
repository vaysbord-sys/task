#!/bin/bash
# usage: fullgate.sh tag model 'overJSON' [noworth]  -> out/gate-<tag>.txt
cd "$(dirname "$0")"
tag=$1; m=$2; over=${3:-'{}'}
o=out/gate-$tag.txt; : > $o
pick='const r=JSON.parse(require("fs").readFileSync(0));console.log(JSON.stringify({caps:r.captures,capP10:r.capP10,capP90:r.capP90,capsTU:r.capturesTimeUp,battles:r.battles,koPB:r.koPerBattle,min50:r.realMinP50,min90:r.realMinP90,tu50:r.realMinTimeUpP50,tu90:r.realMinTimeUpP90,bsec:r.battleSecMean,wound:r.woundedAlive,noch:r.nochangePct,bf:r.backfirePct,wKO:r.woundedTargetKO,fKO:r.freshTargetKO,onW:r.shareOnWounded,spec:r.specials,regi:r.regicide,tu:r.timeUp,draw:r.draws,s0:r.bot0score,p1:r.p1win,p2:r.p2win,bands:r.bands,kinds:r.kinds}))'
run() { local name=$1 job=$2; echo "$name $(node par.js out/g-$tag-$name.jsonl "$job" | node -e "$pick")" >> $o; }
J() { echo "{\"model\":\"$m\",\"over\":$over,$1}"; }
run vv-normal "$(J '"bots":["veteran","veteran"],"n":400,"swap":true')"
run vv-cut    "$(J '"bots":["veteran","veteran"],"n":400,"swap":true,"tl":"cut"')"
run vv-fast   "$(J '"bots":["veteran","veteran"],"n":400,"swap":true,"tl":"fast"')"
run vv-spa3   "$(J '"bots":["veteran","veteran"],"n":400,"swap":true,"spa":3')"
run vv-spa5   "$(J '"bots":["veteran","veteran"],"n":400,"swap":true,"spa":5')"
run ww-normal "$(J '"bots":["warlord","warlord"],"n":300,"swap":true')"
run ww-cut    "$(J '"bots":["warlord","warlord"],"n":300,"swap":true,"tl":"cut"')"
run hard-easy "$(J '"bots":["warlord","rookie"],"n":300,"swap":true')"
run hard-norm "$(J '"bots":["warlord","veteran"],"n":300,"swap":true')"
run norm-rand "$(J '"bots":["veteran","random"],"n":200,"swap":true')"
run greedy-rand "$(J '"bots":["greedy","random"],"n":200,"swap":true')"
run easy-easy "$(J '"bots":["rookie","rookie"],"n":300,"swap":true')"
if [ "$4" != "noworth" ]; then ./worth.sh $tag $m "$over" warlord "P N R Q" 300 >> $o; fi
echo done >> $o
