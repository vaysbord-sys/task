/* V3 round 7 (owner): red path preview (no arrow), chevrons + hearts at the piece's feet, the info card on a double tap,
   fighters never covered, the commander spell back on (wound only), NPCs off + equidistant placement, the normal battle pace */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { BC, E, CM, mk, at, phase, idx, K1, K2 } = require('./m3-helpers.js');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('m3 r7 1: data — spell ON (wound only, once a match), weather off, NPCs off, the normal battle pace', () => {
  const data = rd('js/data.js');   // the shipped values (other test files flip the runtime flags to cover dormant code)
  assert.match(data, /SPELL:\{ off:false, woundOnly:true, bank:1, once:true,/);
  assert.match(data, /WX:\{ off:true,/); assert.match(data, /NPC:\{ on:false,/); assert.match(data, /fastBattle:false/);
  const fx = rd('js/ui-fx.js');
  assert.match(fx, /if \(C\.mechM3 && m3Battle\(\) && autoFlow && !engaged && !first\) idleMs/, 'the 0.15 s auto-throw only with fastBattle');
});

test('m3 r7 2: the spell wounds only (1 ❤, never the last), never the King or the Queen; one cast a match', () => {
  const s0 = phase(mk({ p1: [K1, { sq: 'b2', cls: 'P' }], p2: [K2, { sq: 'd5', cls: 'N' }, { sq: 'e5', cls: 'Q' }, { sq: 'c5', cls: 'R' }, { sq: 'd6', cls: 'B' }] }, { armies: { p1: 'tokugawa', p2: 'maurya' } }), 'brawl');
  s0.players.p1.m3.spell = 1;
  at(s0, 'd6').hp = 1;
  const w0 = CM.SPELL.woundOnly; CM.SPELL.woundOnly = true;
  let r; try { r = E.apply(s0, { type: 'spell', at: 'd5' }); } finally { CM.SPELL.woundOnly = w0; }
  const s = r.state;
  const ev = r.events.find(e => e.t === 'm3spell');
  assert.ok(ev && ev.hits.length >= 2);
  ev.hits.forEach(h => assert.ok(h.effect === 'wound' || h.effect === 'none', h.effect));
  assert.strictEqual(at(s, 'e5').hp, at(s0, 'e5').hp, 'the Queen is untouched');
  assert.strictEqual(at(s, 'd6').hp, 1, 'a 1-heart piece is never finished');
  assert.strictEqual(at(s, 'd5').hp, at(s0, 'd5').hp - 1); assert.strictEqual(at(s, 'c5').hp, at(s0, 'c5').hp - 1);
  ['d5', 'c5'].forEach(q => { const p = at(s, q); assert.ok(!p.m3.st.stun && !p.m3.st.bound && !p.m3.st.curse, 'no status: wound only'); });
  assert.strictEqual(E.m3.spell(s, 'p1').used, true, 'once a match');
});

test('m3 r7 3: an NPC drops on the empty square equidistant from both armies, never next to a King', () => {
  const s = mk({ p1: [K1, { sq: 'b2', cls: 'P' }, { sq: 'c2', cls: 'P' }], p2: [K2, { sq: 'g7', cls: 'P' }, { sq: 'f7', cls: 'P' }] });
  const N = s.size, A = [], B = [];
  s.board.forEach((p, i) => { if (p) (p.side === 'p1' ? A : B).push(i); });
  const ch = (a, b) => Math.max(Math.abs(Math.floor(a / N) - Math.floor(b / N)), Math.abs(a % N - b % N));
  const near = (arr, t) => Math.min.apply(null, arr.map(a => ch(a, t)));
  const t = E._.m3NpcSquare(s);
  assert.ok(t >= 0 && !s.board[t]);
  assert.strictEqual(Math.abs(near(A, t) - near(B, t)), 0, 'equidistant');
  assert.ok(ch(t, idx('a1')) > 1 && ch(t, idx('h8')) > 1, 'not next to a King');
});

test('m3 r7 4 (wheel round): the board row — 💫 + 🩸 when wounded + rank chevrons + ⭐ veteran + 🛡; no hearts, no HP bar', () => {
  const U3 = require('../js/ui-m3.js').m3ui, p = { cls: 'N', hp: 1, maxHp: 2, m3: { rank: 2, st: {} } };
  assert.deepStrictEqual(U3.badgeKinds(p, { daze: true }, 2), [['daze', 1], ['blood', 1], ['chev', 2]]);
  assert.deepStrictEqual(U3.badgeKinds({ cls: 'N', hp: 2, maxHp: 2, fame: true, m3: { rank: 3, banner: true, st: {} } }, null, 2), [['chev', 3], ['vet', 1], ['shield', 1]]);
  assert.deepStrictEqual(U3.badgeKinds({ cls: 'N', hp: 2, maxHp: 2, m3: { rank: 0, st: {} } }, null, 2), [], 'a healthy recruit wears nothing');
  assert.match(U3.chevSvg(3), /class="ch"/);
  const css = rd('css/m3.css');
  assert.match(css, /\.match\.m3 \.u-hp\{ display:none; \}/);
  assert.match(css, /\.match\.m3 \.u-v2\{ top:auto; bottom:1px;/);
  assert.match(rd('js/ui-m3.js'), /function heartsEl\(hp\)/);
});

test('m3 r7 5: AI preview = red path squares + red target + the name (no arrow); double tap = info card with a big Close', () => {
  const hud = rd('js/ui-hud.js'), inp = rd('js/ui-input.js'), fx = rd('js/ui-fx.js');
  assert.doesNotMatch(hud, /m3ui\.arrow\(/); assert.doesNotMatch(fx, /m3ui\.arrow\(ev\.from/);
  assert.match(hud, /mark\(U\.idxToSq\(i, n\), 'ai-path'\)/); assert.match(hud, /mark\(to, 'ai-target'\)/);
  assert.match(inp, /now - lastTap\.t < 450/); assert.match(inp, /pc\.npc \|\| pc\.side !== s\.turn/);
  assert.match(hud, /'data-testid': 'cc-close'/);
  assert.match(fx, /if \(g\.tray && C\.mechM3\) \{/, 'V3: the quip lane sits on the tray, never over the fighters');
  assert.match(rd('css/m3.css'), /\.cine-v4\.m3l \.f-you, \.cine-v4\.m3l \.f-foe\{ --feet:/);
  const en = BC.i18n.DICT.en['m3.spell.hint'], ru = BC.i18n.DICT.ru['m3.spell.hint'];
  assert.ok(en && ru && !/[A-Za-z]/.test(ru));
  assert.match(rd('js/ui-m3.js'), /spellHint\(\); \}/);
});
