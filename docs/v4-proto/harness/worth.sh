#!/bin/bash
# usage: worth.sh tag model overJSON bot classes n   -> handicapped side's score % per class (removed piece credited as captured)
cd "$(dirname "$0")"
tag=$1; m=$2; over=${3:-'{}'}; bot=${4:-warlord}; cls=${5:-"P N B R Q"}; n=${6:-300}
line="$tag"
for c in $cls; do
  r=$(node par.js out/wc-$tag-$c.jsonl "{\"model\":\"$m\",\"over\":$over,\"bots\":[\"$bot\",\"$bot\"],\"n\":$n,\"swap\":true,\"handicap\":{\"side\":\"p2\",\"cls\":\"$c\",\"credit\":true}}" | node -e 'const r=JSON.parse(require("fs").readFileSync(0));process.stdout.write(String((100-r.bot0score).toFixed(1)))')
  line="$line $c=$r"
done
echo "$line"
