# Game mechanics — version 1 (frozen 2026-12-03)

Owner: «текущий расклад игрового баланса назовём версия 1… если скажу "откати игровую механику к версии 1" — откати».

Version 1 = commit `1b1fac9` on branch `claude/admiring-goodall-1j29hw` (local tag `mechanics-v1`; the git proxy refuses tag pushes).
Rollback: restore `js/data.js` (COMBAT4) and `js/engine.js` (combatCtx4 / outcome4 / stars) from that commit, or switch the
mechanics setting back to V1 once V2 ships as a selectable mode.

## V1 rules (tier `v4`)
- Both fighters throw a d20. margin = (attacker die + ATK + ★ + Support + Perfect/special) − (defender die + DEF + Guard + terrain).
- Bands by margin: BACKFIRE ≤ −14 (attacker takes 1) · MISS ≤ −6 · GRAZE ≤ +1 (1 dmg) · HIT ≤ +4 (2) · HEAVY ≤ +7 (3) · CRITICAL > +7 (K.O.; King: 4 dmg).
  Damage adds the attacker's POW (+1 for every class but the pawn).
- Class table (HP / ATK / DEF / POW): Pawn 2/0/0/0 · Knight 3/1/1/1 · Bishop 3/1/1/1 · Rook 3/2/2/1 · Queen 3/3/3/1 · King 4/1/3/1 (Royal Armour: the first lethal blow leaves 1 ❤).
- ★ stars: +1 per won battle, cap 3; each ★ = +1 to the attacker's total; 3★ = legend, +1 max HP.
- Elixir (5): a special = +3 to the die, +1 ❤, no backfire. V5 heroes' supers add their own aim / pierce.
- Equal pieces land a blow (graze or better) ~74% of the time; e.g. Queen→Pawn 84%, Pawn→Queen 62%.
