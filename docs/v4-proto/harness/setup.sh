#!/bin/bash
# Rebuilds ./js from the V3 game files the harness was measured on (git a860d64) and patches the engine copy.
# The harness is pinned to the V3 engine on purpose: it plugs the V4 rules in through models.js, so it keeps
# working after BUILD-ENGINE rewrites js/engine.js. Run from anywhere inside the repo.
set -e
cd "$(dirname "$0")"
mkdir -p js out
for f in util rng data data-campaign engine cards ai; do git show a860d64:game/js/$f.js > js/$f.js; done
cp js/engine.js js/engine.orig.js
node patch.js
