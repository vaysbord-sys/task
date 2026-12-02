# V4 combat prototypes (durable copies)

Binding contract: `docs/V4-combat.md`. Everything here is evidence and reference, not game code.

| Path | What it is |
|---|---|
| `v4-combat-ref.js` | **Reference implementation of the V4 rules** (§1 of the contract): `resolve`, `enumerate` (exact /400), `attacksToKO`, `duelOdds`. `node v4-combat-ref.js` prints every table in the contract; the output is saved as `ref-tables.txt`. Tests port its numbers. |
| `ref-tables.txt` | Output of the line above (exact counts and %). |
| `harness/` | The pace & balance harness that measured the winning model (combat-A tuned = "A-T3"): the real V3 engine + real `ai.js`, with the combat plugged in from `models.js`. |
| `harness/out/` | Raw gate results: `gate-JAT3.txt` (judge re-run of the final config), `judge-worth.txt`, `judge-regress.txt`, the analyst's `gate-A/B/AT3.txt`, `tables-AT3.txt`, worth files. |
| `design/` | The three design inputs: `combat-A.md` (opposed roll, chosen), `combat-B.md` (attack ladder + guard die, not chosen), `ux.md` (battle flow). |
| `ux-proto/` | The UX prototype: `index.html` (pure `render(t)` frames, `?sc=…&speed=…&lang=…&t=…`), `d20v4.js` (die pose functions, the starting point for `js/d20.js`), contact sheets. |

## Re-running the harness

```
cd docs/v4-proto/harness
./setup.sh                                   # rebuilds ./js from git a860d64 (the V3 engine) and patches it
AT3='{"HP":{"N":3,"B":3},"POW":{"N":1,"B":1}}'
node gates1.js A "$AT3"                      # exact P1/O1 gates (no simulation)
node tables.js A "$AT3"                      # 6×6 tables
./fullgate.sh MYTAG A "$AT3" noworth         # 12 simulated runs, ~3 min on 4 cores → out/gate-MYTAG.txt
node retime.js . out/g-MYTAG-vv-cut.jsonl 0 0 0.7   # real time with the binding V4 battle timeline (§3.2)
./worth.sh MYTAG A "$AT3" warlord "N B" 300  # piece worth by handicap (score of the side missing the piece)
```

The harness is pinned to the V3 engine on purpose (it injects the V4 rules through `models.js`), so it keeps working
while BUILD-ENGINE rewrites `js/engine.js`. After V4 ships, the same gates are re-measured on the real engine by
`tools/selfplay.js --v4gates` (contract §5, §8).
