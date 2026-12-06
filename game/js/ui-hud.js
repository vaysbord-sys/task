/* ui-hud.js — the match screen and the character card (REDESIGN.md §4.5; docs/V3.md §4.5–§4.8, §4.11).
   Phone: opponent banner (score chip + elixir pips) · big board · your banner (score chip) · elixir row (5 drops + ⚡).
   Desktop: left panel (name → title + role chip → figure → stats → achievements → strengths & weaknesses → historical
   note → READ MORE) · 720 px board · right column (banners, elixir column, special card). No hand, no Spirit (V3 D4). */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function A() { return BC.app; }
  function E() { return BC.engine; }
  function M() { return BC.match; }
  function ui() { return BC.ui; }
  function T(k, v) { return BC.ui.T(k, v); }
  function h() { return BC.ui.h.apply(null, arguments); }
  /* V52:speed — cached per viewport: window.innerWidth forces a layout in Chromium, and the HUD asks after every DOM write
     (renderBanner: ~18 ms of forced reflow per ply at CPU ×4). Invalidated by resize / orientationchange (registered at load,
     before any other resize handler). */
  var DESK_C = null;
  if (typeof window !== 'undefined' && window.addEventListener) ['resize', 'orientationchange'].forEach(function (t) { window.addEventListener(t, function () { DESK_C = null; }); });
  function isDesktop() { if (typeof window === 'undefined') return false; if (DESK_C === null) DESK_C = window.innerWidth >= 1000 && window.innerHeight >= 600; return DESK_C; }
  function D() { return BC.data; }
  function elixirMax() { return (D().ELIXIR && D().ELIXIR.max) || 5; }
  function elixirCost() { return (D().ELIXIR && D().ELIXIR.cost) || 5; }
  function glyph(cls, team, size) {
    var s = h('span.gly');
    if (BC.glyphs) BC.glyphs.put(s, BC.glyphs.svg(cls, team || 'tk', size));   // V52:speed (round 3) — parsed once, cloned
    return s;
  }
  function badgeEl(kind, n, cls) {
    var s = h('span.bdg' + (cls ? '.' + cls : ''));
    if (BC.glyphs) BC.glyphs.put(s, BC.glyphs.badge(kind, n || 0));
    return s;
  }
  function clockPause(r) { try { if (M().clock) M().clock.pause(r); } catch (e) { /* no clock */ } }
  function clockResume(r) { try { if (M().clock) M().clock.resume(r); } catch (e) { /* no clock */ } }

  // ================================================================== character card (V3 §4.6, U §7)
  var MOVES = {
    P: { dots: [[0, -1]], hits: [[-1, -1], [1, -1]] }, N: { dots: [[1, -2], [-1, -2], [2, -1], [-2, -1], [1, 2], [-1, 2], [2, 1], [-2, 1]] },
    B: { lines: [[1, 1], [1, -1], [-1, 1], [-1, -1]] }, R: { lines: [[1, 0], [-1, 0], [0, 1], [0, -1]] },
    Q: { lines: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] },
    K: { dots: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] }
  };
  var GLYPH = { P: '♟', N: '♞', B: '♝', R: '♜', Q: '♛', K: '♚' };
  function moveDiagram(cls) {
    var g = h('div.mdiag'), m = MOVES[cls] || MOVES.K, on = {};
    (m.dots || []).forEach(function (d) { on[d[0] + ',' + d[1]] = 'dot'; });
    (m.hits || []).forEach(function (d) { on[d[0] + ',' + d[1]] = 'hit'; });
    (m.lines || []).forEach(function (d) { for (var k = 1; k <= 2; k++) on[d[0] * k + ',' + d[1] * k] = 'dot'; });
    for (var y = -2; y <= 2; y++) for (var x = -2; x <= 2; x++) {
      var c = h('i' + ((x + y) % 2 === 0 ? '.d' : '.l'));
      if (!x && !y) c.classList.add('me');
      else if (on[x + ',' + y]) c.classList.add(on[x + ',' + y]);
      g.appendChild(c);
    }
    return g;
  }
  /** the roster entry behind a card: piece.rid ('army.slot'), the persona, or the char's slot */
  function rosterOf(info) {
    var p = info.piece || {}, R = D().ROSTER || {};
    var rid = p.rid || (p.persona && p.persona.id) || (info.ch && info.ch.slot && p.army ? p.army + '.' + info.ch.slot : null);
    if (rid && typeof rid === 'string') { var a = rid.split('.'); if (R[a[0]] && R[a[0]][a[1]]) return R[a[0]][a[1]]; }
    if (p.persona && typeof p.persona === 'object' && (p.persona.note || p.persona.history)) return p.persona;
    return null;
  }
  /** a stable 'army.slot' / persona handle for the history board */
  function storyKey(info) {
    var r = rosterOf(info);
    if (r && r.id) return { kind: 'roster', id: r.id };
    if (r) return { kind: 'persona', persona: r };
    return null;
  }
  /** value line: "♜ Rook · 5 pts" / "♚ King · duel" (V3 §4.11) */
  function roleText(cls) {
    var role = T('cls.' + cls), v = (D().MATERIAL || {})[cls];
    if (!pointsOn()) return role;                       // missions score goals, not material
    if (m3On()) return role;                            // V3 / V4: the score counts pieces taken, not points per piece
    if (cls === 'K') return T('role.duel');
    return v != null ? T(v === 1 ? 'role.value1' : 'role.value', { role: role, n: v }) : role;
  }
  function m3On() { try { var m = M(); return !!(m && m.state && E().m3 && E().m3.on(m.state)); } catch (e) { return false; } }
  /** material points / King's duel matter in quick, friend and lesson matches; missions have their own goals */
  function pointsOn() { var m = M(); var k = m && m.kind ? m.kind() : 'quick'; return k !== 'mission' && k !== 'campaign'; }
  /** the stats a card shows come from the same numbers odds() reads (pieceInfo.stats → CLASSES) */
  function statsOf(info) {
    var p = info.piece || {}, C = D().CLASSES[p.cls] || D().CLASSES.P, st = null;
    try {
      var s = M().state;
      if (s && p.id && s.board.indexOf(p) >= 0 && D().pieceInfo) st = D().pieceInfo(s, p, ui().lang()).stats;
    } catch (e) { st = null; }
    st = st || { health: p.maxHp, damage: C.str, aim: 5 * (C.atk || 0), guard: 5 * (C.grd || 0) };
    return st;
  }
  /** V4: the class's opposed-roll numbers when the match runs on an opposed tier, else null */
  function combat4Of(info) {
    var p = info.piece || {};
    try {
      var s = M().state, C4 = D().COMBAT4;
      if (!C4 || !s || !(BC.engine._ && BC.engine._.opposed && BC.engine._.opposed(s))) return null;
      if (v2Of(info)) return D().COMBAT_V2.CLS[p.cls] || null;       // V2 (docs/V2-mechanics.md §1): equal pieces, not the V1 class table
      return C4.CLS[p.cls] || null;
    } catch (e) { return null; }
  }
  /** V2 (docs/V2-mechanics.md §1, §3): the card's numbers for a piece of a V2 match (null under V1) */
  function v2Of(info) {
    var p = info.piece || {};
    try {
      var s = M().state;
      if (!s || p.xp === undefined || !BC.engine.mech || BC.engine.mech(s) !== 'v2' || !BC.v2ui || !BC.v2ui.cardOf) return null;
      return BC.v2ui.cardOf(p, s, D());
    } catch (e) { return null; }
  }
  /** V3 "Brawl": the card's numbers for a piece of a V3 match (null otherwise) */
  function m3Of(info) {
    var p = info.piece || {};
    try {
      var s = M().state;
      if (!s || !s.m3 || !BC.engine.m3 || !BC.engine.m3.on(s)) return null;
      var C = D().COMBAT_M3, src = p.m3 ? p : (p.id ? s.board.filter(function (q) { return q && q.id === p.id; })[0] : null), m = (src && src.m3) || {};
      var rank = m.rank || 0;
      var daze = !!(C.DAZE && src && src.cls !== 'K' && m.dz != null && m.dz >= s.ply);   // round 4: wounded → sits out its next turn
      return { hp: p.cls === 'K' ? C.KING.hp : C.HP, atk: Math.min(rank, C.RANK_ATK_MAX), def: rank >= C.RANK_MAX ? C.HISTORIC_DEF : 0, rank: rank, wins: m.wins || 0, daze: daze };
    } catch (e) { return null; }
  }
  /** info = {ch, piece:{cls,hp,maxHp,stars,armour,army,side,kos,blocks,wounds,rid}, team, matchKos?, career?, extra?}
      opts = {inline: desktop left panel, onStory()} — the order is fixed (V3 §4.6). */
  function charCardContent(info, opts) {
    opts = opts || {};
    var ch = info.ch || {}, p = info.piece || {}, team = info.team || 'tk', r = rosterOf(info), L = ui().lang();
    var cls = p.cls || 'P';
    var root = h('div.cc' + (opts.inline ? '.cc-inline' : ''), { 'data-testid': opts.inline ? 'left-panel' : 'char-card', 'data-team': team });
    // 1 name
    root.appendChild(h('div.lp-name.cc-name.stroke' + (String(ch.name || '').length > 18 ? '.long' : ''), ch.name || T('cls.' + cls)));
    // 2 title + role chip + dates
    var sub = h('div.lp-title.cc-title');
    if (ch.title && ch.title !== T('cls.' + cls)) sub.appendChild(h('span.cc-nick', ch.title));
    sub.appendChild(h('span.role-chip', { 'data-testid': 'role-chip' }, glyph(cls, team, 14), h('span', roleText(cls))));
    if (ch.dates) sub.appendChild(h('span.cc-dates', ch.dates));
    root.appendChild(sub);
    // 3 figure
    var fig = h('div.lp-fig.cc-fig', { 'data-team': team }, h('div.cc-ground'), h('img.cc-img', { src: ch.art, alt: '' }));
    if (ch.mirror) fig.classList.add('mirror');
    if (ch.shade) fig.classList.add('shade');
    if (ch.rival) fig.classList.add('rival');
    fig.addEventListener('click', function () {
      var voice = (r && r.id) || (p.rid) || ('class.' + cls);
      A().sound('cry', { voice: voice, army: p.army });
      var img = fig.querySelector('.cc-img');
      if (img.animate && !A().reducedMotion()) img.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-26px) scale(1.04,.97)' }, { transform: 'translateY(0)' }], { duration: 260, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    });
    root.appendChild(fig);
    // 4 stats row
    var st = statsOf(info);
    var stat = function (ic, val, label, key) {
      return h('div.cc-stat', { 'data-stat': key, 'aria-label': label + ' ' + val }, h('span.cs-top', ui().icon(ic), h('b', val)), h('small', label));
    };
    var c4 = combat4Of(info), v2 = c4 ? v2Of(info) : null, m3c = m3Of(info);
    var sgn = function (n) { return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n); };
    if (m3c) {
      // V3 "Brawl" (QA #11, docs/V3-mechanics.md §2, §5): 2 ❤ (King 3), attack = rank (+1/+2/+3), defence +1 only at rank 5 — no class table
      var hp3 = p.hp != null ? p.hp : m3c.hp, hm3 = p.maxHp || m3c.hp;
      var hz = h('div.cc-hp4.cc-hearts', { 'data-testid': 'cc-hearts' });                 // round 7: hearts, as on the board
      if (BC.m3ui && BC.m3ui.heartsEl) hz.appendChild(BC.m3ui.heartsEl(Math.max(0, hp3)));
      hz.appendChild(h('b.hpn', hp3 + '/' + hm3));
      root.appendChild(hz);
      root.appendChild(h('div.lp-stats.cc-stats.cc-stats4.cc-m3', { 'data-testid': 'cc-m3-stats' },
        stat('sword', sgn(m3c.atk), T('char.atk'), 'attack'),
        stat('shield', sgn(m3c.def), T('char.def'), 'defence'),
        stat('star', String(m3c.rank), T('v2.cc.rank'), 'rank')));
    } else if (v2) {
      // V2 (docs/V2-mechanics.md §1, §3): HP, attack = rank (the gift sword included), defence = DEF + armour (cap +3), rank
      var hp2 = p.hp != null ? p.hp : c4.hp, hm2 = p.maxHp || c4.hp;
      var bar2 = ui().hpBar(hp2, hm2, { testid: 'cc-hpbar', armour: cls === 'K' ? p.armour !== false : null });
      root.appendChild(h('div.cc-hp4', bar2, h('b.hpn', hp2 + '/' + hm2)));
      root.appendChild(h('div.lp-stats.cc-stats.cc-stats4.cc-v2', { 'data-testid': 'cc-v2-stats' },
        stat('sword', sgn(v2.atk), T('char.atk'), 'attack'),
        stat('shield', sgn(v2.def), T('char.def'), 'defence'),
        stat('star', String(v2.rank), T('v2.cc.rank'), 'rank')));
    } else if (c4) {
      // V4 §3.6: the same segmented HP bar as the battle plate + the class's die bonuses (ATK / DEF / POW from COMBAT4)
      var hpN = p.hp != null ? p.hp : c4.hp, hpM = p.maxHp || c4.hp;
      var bar = ui().hpBar(hpN, hpM, { testid: 'cc-hpbar', armour: cls === 'K' ? p.armour !== false : null });
      root.appendChild(h('div.cc-hp4', bar, h('b.hpn', hpN + '/' + hpM)));
      root.appendChild(h('div.lp-stats.cc-stats.cc-stats4',
        stat('sword', sgn(c4.atk), T('char.atk'), 'attack'),
        stat('shield', sgn(c4.def), T('char.def'), 'defence'),
        stat('heart', sgn(c4.pow), T('char.pow'), 'power')));
    } else root.appendChild(h('div.lp-stats.cc-stats',
      stat('heart', (p.hp != null ? p.hp : st.health) + '/' + (p.maxHp || st.health), T('char.health'), 'health'),
      stat('sword', String(st.damage), T('char.damage'), 'damage'),
      stat('aim', '+' + st.aim + '%', T('char.accuracy'), 'accuracy'),
      stat('shield', st.guard + '%', T('char.defence'), 'defence')));
    if (!opts.inline) root.appendChild(h('div.cc-moves', h('span', T('char.movesAs')), glyph(cls, team, 26), moveDiagram(cls)));
    // 5 achievements
    var ach = h('div.lp-ach.cc-ach');
    var kos = p.kos != null ? p.kos : (info.matchKos || 0);
    if (m3c) {
      // V3 round 3 (owner: V2-style ranks): ⭐ per rank («⭐4» beyond 3), the V2 title, and the attack it adds (+1 per rank)
      if (m3c.rank) {
        var atkN = Math.min(m3c.rank, ((BC.data && BC.data.COMBAT_M3) || {}).RANK_ATK_MAX || 5);
        var chv = h('span.cc-chev'); if (BC.m3ui && BC.m3ui.chevSvg) chv.innerHTML = BC.m3ui.chevSvg(m3c.rank);   // round 7: V2 chevrons, not ⭐
        ach.appendChild(h('span.ach.cc-title', { 'data-testid': 'cc-title' }, chv, h('b', (m3c.rank > 3 ? m3c.rank + ' ' : '') + T('rank.t' + Math.min(5, m3c.rank)))));
        ach.appendChild(h('span.ach.cc-atk', { 'data-testid': 'cc-rank-atk' }, h('b', '⚔ ' + T('m3.rank.atk', { n: atkN }))));
      }
      ach.appendChild(h('span.ach.cc-wins', { 'data-testid': 'cc-wins' }, h('b', T('m3.cc.wins', { n: m3c.wins }))));
      var CM5 = (BC.data && BC.data.COMBAT_M3) || {};
      if (p.fame) ach.appendChild(h('span.ach.cc-bounty', { 'data-testid': 'cc-bounty' }, h('b', '🎯 ' + T('m3.cc.bounty', { n: (m3c.rank || 0) * ((CM5.BOUNTY || {}).mult || 2) }))));   // round 5: V2's bounty hunt
      if (p.npc) ach.appendChild(h('span.ach.cc-npc', { 'data-testid': 'cc-npc' }, h('b', '💰 ' + T('m3.cc.npc', { n: ((CM5.NPC || {})[p.npc.kind] || {}).gold || 0 }))));
      if (m3c.daze) ach.appendChild(h('span.ach.cc-daze', { 'data-testid': 'cc-daze' }, h('b', '💫 ' + T('m3.st.daze'))));
    } else if (v2) {
      // V2 §3–§5, §8: the V2 badges (rank, gifts, armour, grit …), XP towards the next rank, the bounty / exposed state
      var vb = BC.v2ui.badgesEl(p, 'cc-v2b');
      if (vb) ach.appendChild(vb);
      if (v2.rank) ach.appendChild(h('span.ach.cc-title', { 'data-testid': 'cc-title' }, h('b', BC.v2ui.starsText(v2.rank) + ' ' + T(BC.v2ui.rankTitleKey(v2.rank)))));
      if (p.recov != null) ach.appendChild(h('span.ach.cc-recov', { 'data-testid': 'cc-recov' }, h('b', '💫 ' + T('v2.tag.recover'))));
      ach.appendChild(h('span.ach.cc-xp', { 'data-testid': 'cc-xp' }, h('b', T('v2.cc.xp', { xp: v2.xp, next: v2.next }))));
      if (v2.fame) ach.appendChild(h('span.ach.cc-fame', h('b', T('v2.badge.fame'))));
      if (v2.exposed) ach.appendChild(h('span.ach.cc-exp', h('b', T('v2.badge.exposed'))));
    } else if (c4) ach.appendChild(ui().badgeRow({ kos: kos, wounds: p.wounds || 0, blocks: p.blocks || 0 }, { zeros: true, testid: 'cc-badges', cls: 'cc-bdgs' }));   // all three, zeros greyed
    else {
      if (kos) ach.appendChild(h('span.ach', badgeEl('star', 0), h('b', T('char.kos', { n: kos }))));
      if (p.blocks) ach.appendChild(h('span.ach', badgeEl('shield', 0), h('b', T('char.blocks', { n: p.blocks }))));
      if (p.wounds) ach.appendChild(h('span.ach', badgeEl('drop', 0), h('b', T('char.wounds', { n: p.wounds }))));
    }
    if (cls === 'K') ach.appendChild(h('span.ach.armour' + (p.armour === false ? '.broken' : ''), ui().icon('shield'), h('b', p.armour === false ? T('char.armourBroken') : T('char.armour'))));
    if (info.career && info.career.kos) { var rk = ui().rankOf(info.career.kos); if (rk !== 'recruit') ach.appendChild(h('span.ach.rank.r-' + rk, h('b', v2 ? T('v2.cc.career', { rank: T('rank.' + rk) }) : T('rank.' + rk)))); }
    if (info.extra && info.extra.level) ach.appendChild(h('span.ach', h('b', T('char.level', { n: info.extra.level }))));
    if (info.extra && info.extra.skill) ach.appendChild(h('span.ach', h('b', ui().TX(info.extra.skill))));
    if (!ach.firstChild) ach.appendChild(h('span.ach-none', T('char.noBattles')));
    root.appendChild(ach);
    // 6 strengths & weaknesses
    var sw = h('div.lp-sw.cc-sw');
    var swTxt = r && r.sw ? (typeof r.sw === 'string' ? r.sw : (r.sw[L] || r.sw.en)) : null;
    if (swTxt && typeof swTxt === 'object') swTxt = null;
    if (m3c) {
      // V3: the roster's V1 numbers («3 ❤, royal armour, 10% defence») do not apply — the V3 class skill and weak spot
      sw.setAttribute('data-testid', 'cc-m3-sw');
      sw.appendChild(h('p', h('b', '💪 ' + T('char.strong') + ': '), T('m3.sw.' + cls + '.s')));
      sw.appendChild(h('p', h('b', '⚠ ' + T('char.weak') + ': '), T(cls === 'K' ? 'm3.sw.K.w' : 'm3.sw.w')));
    } else if (v2) {
      // V2 (docs/V2-mechanics.md §1, §7): the roster's V1 numbers («+5 %, 2 ❤») do not apply — the class skill and the V2 weak spot
      sw.setAttribute('data-testid', 'cc-v2-sw');
      var skTxt = v2.skill ? T('sk2.' + v2.skill.id + '.name') + ' — ' + T('sk2.' + v2.skill.id + '.desc') + (v2.used ? ' (' + T('sk2.why.used') + ')' : '') : T('v2.sw.Q.s');
      sw.appendChild(h('p', h('b', '💪 ' + T('char.strong') + ': '), skTxt));
      sw.appendChild(h('p', h('b', '⚠ ' + T('char.weak') + ': '), T('v2.sw.' + cls + '.w')));
    } else if (swTxt) { sw.appendChild(h('div.cc-h', T('hist.sw'))); sw.appendChild(h('p', swTxt)); }
    else {
      sw.appendChild(h('p', h('b', '💪 ' + T('char.strong') + ': '), T('sw.' + cls + '.s')));
      sw.appendChild(h('p', h('b', '⚠ ' + T('char.weak') + ': '), T('sw.' + cls + '.w')));
    }
    root.appendChild(sw);
    // 7 historical note
    var note = r && r.note ? (r.note[L] || r.note.en) : (ch.bio || '');
    if (note) root.appendChild(h('div.lp-hist.cc-hist', h('div.cc-h.gold', '📜 ' + T('hist.note')), h('p', note)));
    // 8 READ MORE › / STORY & MAP
    var key = storyKey(info);
    if (key && BC.historyBoard) {
      var more = ui().btn('purple', opts.inline ? T('hist.more') : '📜 ' + T('char.storyMap'), function () {
        if (opts.onStory) opts.onStory();
        if (key.kind === 'roster') { var a = key.id.split('.'); BC.historyBoard.open(a[0], a[1]); }
        else BC.historyBoard.openPersona(key.persona);
      }, { class: 'lp-more wide', 'data-testid': 'read-more' });
      root.appendChild(more);
    }
    return root;
  }
  /** open the character card as a sheet (phone) / panel (desktop); getInfo (optional) rebuilds it on a language switch */
  function openCharCard(info, getInfo) {
    var open = document.querySelector('.cc-layer:not(.out)');
    if (open && open._close) open._close();                     // never two character cards at once
    A().sound('cardLift');
    var inMatch = !!(M().state && M().view);
    if (inMatch) clockPause('sheet');
    var s = ui().sheet({ cls: 'cc-layer', panel: isDesktop(), testid: 'char-card-layer', onClose: function () { if (inMatch) clockResume('sheet'); }, onLang: function () {
      if (typeof getInfo !== 'function') return;
      var old = s.body.querySelector(':scope > .cc'), fresh = charCardContent(getInfo());
      if (old) s.body.replaceChild(fresh, old); else s.body.appendChild(fresh);
    } });
    s.body.classList.add('cc-sheet');
    s.body.appendChild(charCardContent(info));
    if (inMatch && M().state.m3) {                               // round 7 (owner): a big Close at the bottom, in thumb reach
      s.body.classList.add('cc-m3card');
      s.body.appendChild(h('div.cc-closebar', ui().btn('purple', T('btn.close'), function () { s.close(); }, { class: 'cc-close wide', 'data-testid': 'cc-close' })));
    }
    return s;
  }
  function infoForPiece(p, state) {
    var m = M();
    var career = null, ch = ui().charOf(p, state);
    if (ch.slot && !p.skin && m.state && m.state.cfg.human.indexOf(p.side) >= 0) career = A().progress.career[p.army + '.' + ch.slot] || { battles: 0, kos: 0 };
    return { ch: ch, piece: p, team: ui().team(p.side, state), matchKos: (m.stats && m.stats.kos[p.id]) || 0, career: career, extra: ch.extra };
  }

  // ================================================================== the match screen
  var S = null;       // the mounted screen

  function bust(art, cls, mirror) {
    var b = h('div.bust' + (cls ? '.' + cls : ''));
    b.style.backgroundImage = 'url("' + art + '")';
    var m = /([a-z-]+)\.webp/.exec(String(art || ''));
    if (m) b.dataset.art = m[1];                  // per-art face focus (css: .bust[data-art=…])
    if (mirror) b.classList.add('mirror');
    return b;
  }
  function kingOf(state, side) {
    var E = BC.engine, ks = null;
    try { ks = E.kingSq(state, side); } catch (e) { ks = null; }
    if (ks) return state.board[BC.util.sqToIdx(ks, state.size)];
    var lead = state.board.filter(function (p) { return p && p.side === side && (p.leader || p.crewUid === 'hero'); })[0];
    return lead || state.board.filter(function (p) { return p && p.side === side; })[0] || null;
  }
  /* V2 (docs/V2-mechanics.md §7): no elixir under V2 — the bar, the pips and the ⚡ badge stay hidden */
  function v3() { var m = M(); return !!(m.tierHas && m.tierHas('elixir') && !(m.state && BC.engine && BC.engine.mech && BC.engine.mech(m.state) === 'v2')); }

  function mount(appEl) {
    var m = M();
    if (!m.state) { A().go('hub', {}, { replace: true }); return; }
    var root = h('div.match');
    appEl.appendChild(root);
    document.documentElement.classList.add('in-match');           // V52:speed (round 3) — replaces body:has(.match) (style.css)
    S = { root: root, appEl: appEl, timers: [], tagPid: null, stagePid: null, locked: false, seenEl: {}, seenWp: {} };
    S.left = h('div.m-stage', { 'aria-live': 'polite' });
    S.oppBanner = h('div.banner.b-opp');
    S.youBanner = h('div.banner.b-you');
    S.boardWrap = h('div.m-board');
    S.chipRow = h('div.m-chiprow');
    S.elixir = h('div.elixir', { 'data-testid': 'elixir' });
    S.spCard = h('div.sp-card');
    S.coach = h('div.coach');
    S.right = h('div.m-right', S.oppBanner, S.youBanner, S.elixir, S.spCard);
    root.appendChild(S.left);
    root.appendChild(h('div.m-top', h('span.m-pause')));          // the shell fills it: clock / lesson chip + ☰ MENU
    root.appendChild(S.boardWrap);
    root.appendChild(S.right);
    S.boardWrap.appendChild(S.chipRow);
    root.appendChild(S.coach);
    S.board = BC.board.create(S.boardWrap, { onTag: function (pid) { openCard(pid); },
      onKeyTap: function (sq) { if (S && S.input) S.input.tapAt(sq); } });
    S.board.setState(m.state);
    // V5:board — the Classic / Historical view toggle sits in the bottom-right corner directly under the board
    S.viewBar = h('div.m-viewbar', { 'data-testid': 'match-viewbar' }, ui().viewSeg('m-view'));
    S.boardWrap.appendChild(S.viewBar);
    advMount();
    S.view = {
      root: root, board: S.board, refresh: refresh, refreshChrome: refreshChrome, lock: lock, thinking: thinking, aiPreview: aiPreview, npcPreview: npcPreview, clearSelection: clearSelection,
      cardFx: function () { return Promise.resolve(); }, floatText: floatText, crownTarget: scoreTarget, scoreTarget: scoreTarget, elixirTarget: elixirTarget,
      turnStart: turnStart, nudge: function () {}, guideUpdate: guideUpdate, stage: stage,
      notice: notice
    };
    m.view = S.view;
    S.input = BC.input.attach({ board: S.board, openCard: openCard, stage: stage, refresh: refresh, hint: hintBubble, desk: isDesktop, pulseStage: pulseStage });
    S.onResize = function () { layout(); if (S) guideUpdate(); };
    S.onView = function () { if (!S) return; S.board.refreshBadges(); layout(); };
    window.addEventListener('resize', S.onResize);
    document.addEventListener('bc:view', S.onView);
    S.onBoardMode = function () { if (S) refresh(); };
    S.onClock = function (e) { advClock(e); };
    S.onAdvisor = function () { if (!S) return; if (A().settings.advisor === false) { advHide(true); genClear(true); } refreshChrome(); };
    document.addEventListener('bc:boardmode', S.onBoardMode);
    document.addEventListener('bc:clock', S.onClock);
    document.addEventListener('bc:advisor', S.onAdvisor);
    /* V3 "Brawl" (docs/V3-mechanics.md §11): phase chip, King widgets, fan, reserves, spells, weather — js/ui-m3.js */
    if (BC.m3ui && BC.m3ui.on(m.state)) BC.m3ui.mount({ root: root, boardWrap: S.boardWrap, board: S.board, oppBanner: S.oppBanner, youBanner: S.youBanner,
      hint: hintBubble, notice: notice, floatText: floatText, refreshChrome: refreshChrome,
      refresh: function () { if (S) { refresh(true); refreshChrome(); } }, nudge: function (sq) { if (S && S.input) S.input.nudge(sq); } });
    /* Hybrid Auto («Автобитва»): the command row, the ghost move, orders and markers — js/ui-auto.js (only in a Hybrid Auto match) */
    if (BC.autoui && m.autoActive && m.autoActive()) BC.autoui.mount({ root: root, boardWrap: S.boardWrap, board: S.board, oppBanner: S.oppBanner, youBanner: S.youBanner, left: S.left,
      hint: hintBubble, notice: notice, refresh: function () { if (S) refresh(true); }, layout: function () { layout(); } });
    layout();
    refresh();
    // default left panel: your King (V3 §4.6: never blank)
    var myK = kingOf(m.state, m.bottomSide());
    if (myK) stage(myK.id);
    // prerender this match's battle-cry voices so the first cry has a voice
    try {
      var ids = {};
      m.state.board.forEach(function (p) { if (p && p.rid) ids[p.rid] = 1; });
      if (BC.audio && BC.audio.prerender) BC.audio.prerender(Object.keys(ids));
    } catch (e) { /* audio is optional */ }
    if (m.script && m.script.twist && !m.meta.twistShown) {
      m.meta.twistShown = true;
      var tw = h('div.twist', h('div.tw-chip.stroke', ui().TX(m.script.twist.chip)), h('div.tw-rule', ui().TX(m.script.twist.rule)));
      root.appendChild(tw);
      S.timers.push(setTimeout(function () { tw.classList.add('out'); }, 2000 * (A().speedK() || 0.01)));
      S.timers.push(setTimeout(function () { if (tw.parentNode) tw.parentNode.removeChild(tw); }, 2400 * (A().speedK() || 0.01)));
    }
    if (m.script && m.script.objective) S.timers.push(setTimeout(function () { if (S) S.board.pulseMarks(); }, m.script.twist ? 2300 : 500));
    setTimeout(function () { if (S && M().view === S.view) M().after(); }, 60);
    if (m.state.ply <= 1 && !m.state.over) S.timers.push(setTimeout(function () { advSay('matchStart', advHome(), true); }, 900));
  }
  function unmount() {
    if (!S) return;
    document.documentElement.classList.remove('in-match');
    S.timers.forEach(clearTimeout);
    window.removeEventListener('resize', S.onResize);
    document.removeEventListener('bc:view', S.onView);
    document.removeEventListener('bc:boardmode', S.onBoardMode);
    document.removeEventListener('bc:clock', S.onClock);
    document.removeEventListener('bc:advisor', S.onAdvisor);
    if (S.adv) clearTimeout(S.adv.timer);
    if (S.input) S.input.detach();
    if (BC.m3ui) BC.m3ui.unmount();
    if (BC.autoui) BC.autoui.unmount();
    if (M().autoCancel) M().autoCancel();          // Hybrid Auto: no countdown runs without the match screen (re-armed on its return)
    if (M().view === S.view) M().view = null;
    M()._aiToken++; M()._playSeq = (M()._playSeq || 0) + 1; M().unpause();     // V51:debug — a battle still playing on the old screen never finishes into the new one
    if (BC.fx && BC.fx.closeAll) { try { BC.fx.closeAll(); } catch (e) { /* no fx */ } }
    if (M().state && !M().state.over) { M().busy = false; M()._playing = false; M().save(); }
    if (M().clock && M().clock.resume) M().clock.resume('cine');   // V51:debug — the battle that held the clock went away with this screen
    if (M().resetUI) M().resetUI();               // V51:debug — a troop selected on the old screen is not "selected" on the new one: its first tap selects, not opens its card
    S = null;
  }

  // ---------------------------------------------------------------- layout: the board as big as the viewport allows
  function layout() {
    if (!S) return;
    var W = window.innerWidth, H = window.innerHeight, m = M();
    var desk = isDesktop();
    var el = v3();
    S.root.classList.toggle('desk', desk);
    S.root.classList.toggle('cards', false);
    S.root.classList.toggle('v3', !!el);
    S.root.classList.toggle('compact', !desk && H <= 740);
    S.root.classList.toggle('tiny', !desk && H <= 700);
    S.root.classList.toggle('guiding', !!m.guide);
    var bs, m3 = !!(BC.m3ui && BC.m3ui.on(m.state));
    S.root.classList.toggle('m3', m3);
    if (m3) {
      /* V3 §11: the size table (top bar · enemy widget · board · your widget) by breakpoint */
      var z = BC.m3ui.sizes(W, H, desk);
      if (BC.autoui && BC.autoui.active() && BC.autoui.fit) z = BC.autoui.fit(z, W, H);   // Hybrid Auto: room for the command row
      ['s', 'm', 'l', 'd'].forEach(function (b) { S.root.classList.toggle('m3' + b, z.bp === b); });
      ['top', 'opp', 'you', 'gap', 'w', 'btn', 'chip'].forEach(function (key) { S.root.style.setProperty('--m3' + key, z[key] + 'px'); });
      S.root.style.setProperty('--bs', z.bs + 'px');
      S.board.layout(z.bs);
      genRelayout();
      return;
    }
    if (desk) bs = Math.min(720, H - 150, W - 2 * 330 - 40);
    else {
      /* top bar 60 + opp banner + your banner + elixir row + gaps */
      var reserve = (H <= 700 ? 236 : (H <= 740 ? 262 : 300)) + 46;     // V5:board: + the view-toggle row under the board
      bs = Math.min(W - 6, H - reserve);
    }
    bs = Math.max(240, bs);
    S.root.style.setProperty('--bs', bs + 'px');
    S.board.layout(bs);
    genRelayout();
  }

  // ---------------------------------------------------------------- render
  /* V52:speed (round 3) — refresh(true): a selection change (tap a troop / deselect). The state is the one on screen, so the
     32 units and both banners are not rebuilt — only the board's decorations (dots, targets, % chips, the tag): the select
     tap's task was a full refresh plus two forced tag layouts (45–70 ms at CPU ×4) */
  function refresh(light) {
    if (!S) return;
    var m = M(), s = m.state;
    if (!s) return;
    light = light === true && S.board.state === s;
    if (!light) S.board.setState(s);
    var deco = { last: m.meta.lastMove, lastAt: m.meta.lastMoveAt };
    if (m.ui.sel && m.myTurn()) {
      var p = BC.input.pieceAt(s, m.ui.sel);
      if (p && p.side === s.turn) {
        var sel = BC.input.selection(s, m.ui.sel);
        deco.sel = m.ui.sel; deco.dots = sel.dots; deco.targets = sel.targets; deco.selId = p.id; deco.recov = sel.recov || null;
        var P = s.players[s.turn];
        deco.bolt = v3() && P.elixir != null && P.elixir >= elixirCost();
      } else m.ui.sel = null;
    }
    if (m.lesson && m.lesson.flag && !m.lesson.done) deco.flag = m.lesson.flag;
    var m3 = !!(BC.m3ui && BC.m3ui.on(s));
    if (m3) BC.m3ui.deco(deco);
    S.board.decorate(deco);
    dualSync();
    drawFlag(deco.flag);
    if (!m.ui.sel && S.board.tagPid() && m.myTurn() && !S.tagTimed) S.board.hideTag();
    if (!light) refreshChrome();
    guideUpdate();
    advCheck();
    if (m3) BC.m3ui.refresh();
    if (BC.autoui && BC.autoui.active()) BC.autoui.refresh();
  }
  // ---------------------------------------------------------------- V5:board — board mode V2 (strategic + historical at once)
  /* V2: the side to move sees ITS pieces as Classic chess pieces (the strategy read), the other side stays historical.
     The mover's pieces stay Classic until its move has fully resolved (fx done → M.refresh), then morph back; the new side
     to move morphs to Classic. AI and hot-seat alike. Quick and friend battles only (lessons and the campaign keep V1). */
  function v2On() {
    var m = M();
    if (A().settings.boardMode !== 'v2' || !m.state || m.lesson || m.script) return false;
    var k = m.kind ? m.kind() : 'quick';
    return k === 'quick' || k === 'friend';
  }
  /** pure: whose pieces are Classic now. undefined = keep the current side (the move is still resolving) */
  function dualSide(o) { return o.playing ? undefined : (o.over ? null : o.turn); }
  function dualSync() {
    if (!S) return;
    var m = M(), s = m.state;
    if (!v2On()) { S.board.setDual(false); return; }
    var side = dualSide({ playing: !!m._playing, over: !!s.over, turn: s.turn });
    if (side !== undefined) S.board.setDual(true, side);     // while the move resolves, the mover stays Classic
  }
  function drawFlag(sq) {
    var old = S.board.overlay.querySelector('.sq-flag');
    if (!sq) { if (old) old.remove(); return; }
    var f = old || h('div.sq-flag', { 'data-testid': 'lesson-flag' }, ui().icon('flag'));
    var r = S.board.xy(sq);
    f.style.left = (r.x + S.board.sq * 0.62) + 'px'; f.style.top = (r.y + S.board.sq * 0.06) + 'px';   // left/top: the bounce animation owns transform
    if (!old) S.board.overlay.appendChild(f);
  }
  function refreshChrome() {
    if (!S) return;
    var m = M(), s = m.state;
    renderBanner(S.oppBanner, topSide(), false);
    renderBanner(S.youBanner, m.bottomSide(), true);
    renderElixir();
    S.chipRow.innerHTML = '';
    if (s.pending && !s.over && m.myTurn()) {
      S.chipRow.appendChild(h('button.chip.skip-chip', { type: 'button', 'data-testid': 'pass', onClick: function () { A().sound('tap'); m.act({ type: 'pass' }); } }, T('btn.skip')));
    }
    if (S.stagePid) stage(S.stagePid, true);
    if (BC.autoui && BC.autoui.active()) BC.autoui.chrome();      // Hybrid Auto: the enemy's stance, the queued spell, LAST CHANCE
  }
  function topSide() { var b = M().bottomSide(); return b === 'p1' ? 'p2' : 'p1'; }
  function renderBanner(box, side, isYou) {
    var m = M(), s = m.state, P = s.players[side];
    var king = kingOf(s, side);
    var tm = ui().team(side, s);
    box.dataset.team = tm;
    box.dataset.side = side;
    var active = !s.over && s.turn === side;
    box.classList.toggle('active', active);
    box.classList.toggle('idle', !active && !s.over);
    /* V52:speed — the banner is built off-document and swapped in only when it differs from what is on screen: every refresh
       (each landing) re-created both banners — portrait, hearts, medallion, score — and the style / layout / paint of that
       sat in the landing frame. The banner's nodes are always found by query (genMedEl …), never kept. */
    var el = document.createElement('div');
    bannerBody(el, m, s, P, king, side, isYou);
    if (el.innerHTML !== box.innerHTML) { box.innerHTML = ''; while (el.firstChild) box.appendChild(el.firstChild); }
    box.classList.toggle('has-gen', !!box.querySelector('.gen-med'));   // V52:speed (round 3) — a class, not .banner:has(.gen-med) (see style.css)
  }
  function bannerBody(el, m, s, P, king, side, isYou) {
    if (king) {
      var ch = ui().charOf(king, s);
      var head = bust(ch.art, 'b-head', !isYou !== ch.mirror ? true : false);
      head.setAttribute('role', 'button'); head.setAttribute('tabindex', '0'); head.setAttribute('aria-label', ch.name);
      head.dataset.testid = 'king-head';
      var openK = function (e) { e.stopPropagation(); A().sound('tap'); openCard(king.id); };
      head.addEventListener('click', openK);
      head.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openK(e); } });
      el.appendChild(head);
    }
    var name;
    name = ui().armyLabel(P.army);   // V53 (owner): «не пиши "ты" — пиши название короля, за которого я играю»
    var mid = h('div.b-mid', h('div.b-name.stroke', name));
    var sub = h('div.b-sub');
    if (king) sub.appendChild(ui().hearts(king.hp, king.maxHp, 'b-hearts'));
    if (!isYou && !m.hotseat() && !m.script) sub.appendChild(h('span.chip.diff', m.oppLabel()));
    var m3 = !!(BC.m3ui && BC.m3ui.on(s));
    if (sub.firstChild || m3) mid.appendChild(sub);
    el.appendChild(mid);
    /* V53 (owner): «внутри виджетов королей не надо в жёлтом кружочке ещё лицо воина — все комментарии от этих королей».
       No general's medallion: the King's own portrait (.b-head) is the speaker and the bubble's anchor (genMedEl). */
    el.appendChild(h('div.think', { 'aria-label': T('match.thinking') }, h('i'), h('i'), h('i')));
    var sc = m.script;
    if (sc && sc.objective && !isYou) {
      var ob = sc.objective, nm = ob.name ? ui().TX(ob.name) : '';
      var key = { leader: 'obj.leader', courier: 'obj.courier', escort: 'obj.escort' }[ob.kind] || 'obj.leader';
      el.appendChild(h('div.b-obj', { 'data-testid': 'objective' }, T(key, { name: nm, n: ob.n })));
    } else if (!m3 && (s.cfg.clock || M().tierHas('material')) && pointsOn()) {
      // running score (V3 §4.11): material points = players[side].wp
      var n = P.wp || 0;
      var chip = h('div.b-score', { 'data-testid': 'score-' + side, 'data-value': String(n), 'aria-label': T('score.a11y', { army: ui().armyLabel(P.army), n: n }) },
        badgeEl('crown', 0, 'b-medal'), h('b.stroke', String(n)), h('small', T('score.ptsShort')));
      if (S.seenWp[side] != null && n > S.seenWp[side] && !A().reducedMotion() && chip.animate) {
        chip.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      }
      S.seenWp[side] = n;
      el.appendChild(chip);
    }
    // the opponent's elixir: 5 mini pips (glowing when full, so a special can be seen coming)
    if (m3) { BC.m3ui.banner(el, side, isYou); return; }   // V3 "Brawl": gold, spell, elixir, Spell · Skill · Reserve (ui-m3.js)
    if (v3() && P.elixir != null && (!isYou || isDesktop())) {
      var full = P.elixir >= elixirCost(), pips = h('div.b-pips' + (full ? '.full' : ''), { 'data-testid': 'pips-' + side, 'data-value': String(P.elixir), 'aria-label': T('elixir.a11y', { n: P.elixir }) });
      for (var i = 0; i < elixirMax(); i++) pips.appendChild(h('i.pip' + (i < P.elixir ? '.on' : '')));   // V52:speed — .pip: the cover's pause rule names the class, not the tag
      if (!isYou || m.hotseat()) el.appendChild(pips);
      if (!isYou && full && !m.hotseat() && S.foeFullAt !== s.ply && S.seenEl['foe' + side] !== 'full') {
        S.seenEl['foe' + side] = 'full';
        A().toast(T('elixir.foeReady'));
      }
      if (!isYou && !full) S.seenEl['foe' + side] = 'charging';
    }
  }
  /* the elixir bar under your banner (V3 §4.7). Tapping ⚡ never arms anything: the choice is made when you aim. */
  function renderElixir() {
    var m = M(), s = m.state;
    if (!v3() || (BC.m3ui && BC.m3ui.on(s))) { S.elixir.innerHTML = ''; S.elixir.classList.add('off'); S.spCard.innerHTML = ''; S.elKey = null; return; }   // V3 "Brawl": the drops live in your King widget
    if (m.lesson && (m.lesson.id === 'move' || m.lesson.id === 'fight')) { S.elixir.classList.add('off'); return; }   // taught in lesson 3: no noise before it
    var side = m.hotseat() ? (s.turn) : m.bottomSide();
    var P = s.players[side], n = P.elixir || 0, max = elixirMax(), full = n >= elixirCost();
    S.elixir.classList.remove('off');
    S.elixir.dataset.value = String(n);
    S.elixir.dataset.side = side;
    S.elixir.dataset.team = ui().team(side, s);
    var key = n + '/' + side + '/' + ui().lang() + '/' + isDesktop();
    if (S.elKey !== key) {
      var prev = S.seenEl[side];
      S.elKey = key;
      S.elixir.innerHTML = '';
      S.elixir.setAttribute('aria-label', T('elixir.a11y', { n: n }));
      var drops = h('div.el-drops');
      for (var i = 0; i < max; i++) {
        var d = h('i.el-drop' + (i < n ? '.on' : ''));
        if (prev != null && i >= prev && i < n && !A().reducedMotion() && d.animate) d.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 300, delay: 60 * (i - prev), easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' });
        drops.appendChild(d);
      }
      var cnt = h('b.el-count.stroke-sm', T('elixir.count', { n: n }));
      var bolt = h('button.el-bolt' + (full ? '.ready' : ''), { type: 'button', 'data-testid': 'elixir-btn', 'aria-label': full ? T('elixir.ready') : T('elixir.need', { n: n }) });
      if (BC.glyphs) BC.glyphs.put(bolt, BC.glyphs.badge('bolt', 0)); else bolt.textContent = '⚡';
      if (full) bolt.appendChild(h('span.el-ready.stroke-sm', T('elixir.ready')));
      bolt.addEventListener('click', function () { A().sound('tap'); A().toast(full ? T('elixir.howto') : T('elixir.need', { n: n })); });
      S.elixir.appendChild(h('div.el-label', T('elixir.name')));
      S.elixir.appendChild(h('div.el-row', drops, cnt, bolt));
      if (prev != null && n > prev && !A().reducedMotion()) {
        var fl = h('div.el-plus.stroke-sm', '+' + (n - prev));
        S.elixir.appendChild(fl);
        S.timers.push(setTimeout(function () { if (fl.parentNode) fl.parentNode.removeChild(fl); }, 900));
      }
      S.seenEl[side] = n;
      // the first time the bar fills (per profile): a coach bubble
      if (full && m.isHuman(side) && !m.lesson) {
        var seen = false; try { seen = localStorage.getItem('bc3.tip.special') === '1'; } catch (e) { seen = true; }
        if (!seen) { try { localStorage.setItem('bc3.tip.special', '1'); } catch (e) { /* private mode */ } hintBubble(T('elixir.tipFull'), 4200, 'el-tip'); }
      }
    }
    // desktop: the special card for the selected troop
    if (isDesktop()) {
      var selP = m.ui && m.ui.sel ? BC.input.pieceAt(s, m.ui.sel) : null;
      if (selP && selP.side !== side) selP = null;
      var ck = (selP ? selP.id + selP.cls : '-') + '/' + full + '/' + ui().lang();
      if (S.spKey !== ck) {
        S.spKey = ck;
        S.spCard.innerHTML = '';
        if (!selP) S.spCard.appendChild(h('div.sp-empty', T('elixir.pick')));
        else {
          var info = null; try { info = D().pieceInfo(s, selP, ui().lang()); } catch (e) { info = null; }
          var sp = info && info.special;
          var ch = ui().charOf(selP, s);
          S.spCard.appendChild(bust(ch.art, 'sp-bust', ch.mirror));
          S.spCard.appendChild(h('div.sp-txt',
            h('div.sp-name.stroke', '⚡ ' + (sp ? sp.name : T('fx.special'))),
            sp ? h('div.sp-fx', sp.effect) : null,
            sp && sp.flavour ? h('div.sp-fl', sp.flavour) : null,
            h('div.sp-state' + (full ? '.ready' : ''), full ? T('elixir.ready') : T('elixir.need', { n: n }))));
        }
      }
    } else if (S.spCard.firstChild) { S.spCard.innerHTML = ''; S.spKey = null; }
  }
  function scoreTarget(side) {
    if (!S) return null;
    var el = S.oppBanner.dataset.side === side ? S.oppBanner : S.youBanner;
    return el.querySelector('.b-score') || el.querySelector('.b-obj') || el;
  }
  function elixirTarget(side) {
    if (!S) return null;
    if (S.elixir.dataset.side === side) return S.elixir.querySelector('.el-drops') || S.elixir;
    var el = S.oppBanner.dataset.side === side ? S.oppBanner : S.youBanner;
    return el.querySelector('.b-pips, .m3-drops') || el;
  }
  function lock(on) { if (S) { S.locked = on; S.root.classList.toggle('m-locked', !!on); calm(); } }   // V52:speed (round 3) — not «locked»: the campaign's .locked rules made that class invalidate every .ic in the match
  /* V52:speed (round 2) — the troops' idle breathing (32 composited, drop-shadowed images: Blink re-styles and re-commits all
     of them in every frame something else animates) plays only while the board waits for a person. It holds still (paused —
     no snap) while the board is locked (a hop, a battle, the AI's turn) or the AI thinks. Measured at CPU ×4 over a quiet
     move: frames ≥ 33 ms 2.6 → 1.0 per move, style + commit −65 ms. The pause goes on in the frame AFTER the lock (the tap's
     own frame has no room for 32 restyles) and comes off 250 ms after the unlock (a player move → AI turn hand-over does not
     flap it). */
  var CALM_ON = 280, CALM_OFF = 600;
  function calm() {
    if (!S) return;
    var want = !!(S.locked || S.thinkingOn), root = S.root;
    clearTimeout(S.calmT); S.calmT = 0;
    if (want === root.classList.contains('still')) return;
    var go = function () {
      if (!S || S.root !== root || !!(S.locked || S.thinkingOn) !== want) return;
      // a battle screen is up / mounting: html.cine-on already stops the troops; a 32-image restyle here would land in its mount frame
      if (want && document.querySelector('.cine')) return;
      root.classList.toggle('still', want);
    };
    /* V52:speed (round 3) — the troops now STOP (not pause: a paused animation keeps its 32 image layers, and every unit box
       overlapping one was layerised and committed with them in each frame of a hop). The stop lands just after the player's own
       hop (~0.28 s: dropping 32 layers mid-hop was a 50 ms frame), the restart 0.6 s into the player's turn, in the quiet
       before the next touch. */
    if (want && typeof requestAnimationFrame === 'function' && !document.hidden) S.calmT = setTimeout(function () { requestAnimationFrame(go); }, S.thinkingOn ? 0 : CALM_ON);
    else S.calmT = setTimeout(go, want ? 0 : CALM_OFF);
  }
  function clearSelection() {
    if (!S) return;
    S.board.decorate({});
    S.board.hideTag();
    Array.prototype.forEach.call(S.boardWrap.querySelectorAll('.hint-bubble'), function (x) { x.remove(); });
  }
  function thinking(on) {
    if (!S) return;
    var el = S.oppBanner.dataset.side === M().state.turn ? S.oppBanner : S.youBanner;
    S.oppBanner.classList.remove('thinking'); S.youBanner.classList.remove('thinking');
    if (on) el.classList.add('thinking');
    S.thinkingOn = !!on; calm();                             // V52:speed — the troops hold their breath while the AI thinks (board.css)
  }
  function turnStart(side) {
    if (!S) return;
    var m = M(), s = m.state;
    if (m.hotseat()) {
      BC.fx.stamp(S.boardWrap, T('match.turnFlash', { army: ui().armyLabel(s.players[side].army).toUpperCase() }), 'turn', 800);
      A().sound('turn', { army: s.players[side].army });
      return;
    }
    if (BC.m3ui && BC.m3ui.on(s)) {                           // panel round: «ТВОЙ ХОД» is a 0.8 s chip on my general's panel
      if (!m.guide && S.youBanner) {
        Array.prototype.forEach.call(S.youBanner.querySelectorAll('.m3-turn'), function (x) { x.remove(); });
        var tc = h('div.m3-turn.stroke-sm', { 'data-testid': 'turn-chip', role: 'status' }, T('match.yourTurn'));
        S.youBanner.appendChild(tc);
        S.timers.push(setTimeout(function () { if (tc.parentNode) tc.parentNode.removeChild(tc); }, 800 * Math.max(0.6, A().speedK() || 1)));
      }
      if (!m.meta.yourTurnShown) { m.meta.yourTurnShown = true; A().sound('turn', { army: s.players[side].army }); }
      m.meta.showYourTurn = false;
      return;
    }
    if (!m.meta.yourTurnShown || m.meta.showYourTurn) {
      m.meta.yourTurnShown = true; m.meta.showYourTurn = false;
      if (!m.guide) BC.fx.stamp(S.boardWrap, T('match.yourTurn'), 'turn', 900);
      A().sound('turn', { army: s.players[side].army });
    }
  }
  /** V52:speed — the AI's lift preview from THE timing table (was 220 ms for a move, 520 ms for an attack) */
  function aiPv(key, dflt) { var t = BC.timing && BC.timing.NORMAL && BC.timing.NORMAL.ai; return t && t[key] != null ? t[key] : dflt; }
  /* V3 round 5 (owner: «AI атакует слишком быстро, не видно, кто нападает»): every AI strike (attack, super, class skill, recruit)
     and every NPC strike holds the preview — the attacker lifted with its name, the path in translucent red, the target square in
     saturated red — for at least 1.2 s at Normal (Fast: ×0.75, never shorter), THEN the battle window opens. The old hold scaled
     with the speed down to 0.6 (≈ 0.66 s on Fast) and Recruit (an engine action of its own) skipped the preview entirely. AI drops
     and spells get a short highlight too. */
  function aiHold(k) { return Math.max(1200, aiPv('previewAttack', 1100)) * Math.max(k, 0.75); }
  function strikePreview(st, p, from, to, k) {
    S.board.decorate({ targets: [], hint: [], last: M().meta.lastMove, lastAt: M().meta.lastMoveAt });
    var marks = [];
    var mark = function (i, cls) { var q = S.board.squares[i]; if (q) { q.classList.add(cls); marks.push([q, cls]); } };
    mark(from, 'ai-from');
    var U = BC.util, n = st.size || 8;
    attackPath(st, U.sqToIdx(from, n), U.sqToIdx(to, n), p).forEach(function (i) { mark(U.idxToSq(i, n), 'ai-path'); });
    mark(to, 'ai-target');
    // V3 round 7 (owner): no arrow any more — the old path squares (translucent red) + the target (saturated red), and the
    // attacker's name (V3: on the board edge above its file, so it never covers a square; V1/V2: floating over the piece)
    var offN = function () {};
    try {
      var ch = ui().charOf(p, st);
      if (ch && ch.name) { if (BC.m3ui && BC.m3ui.on(st) && BC.m3ui.edgeName) offN = BC.m3ui.edgeName(from, ch.name); else floatText(p.id, ch.name, 'ai-name'); }
    } catch (e) { /* no card data */ }
    if (S.boardWrap) S.boardWrap.dataset.aiPreview = 'strike';
    return A().delay(aiHold(k)).then(function () { offN(); marks.forEach(function (x) { x[0].classList.remove(x[1]); }); if (S && S.boardWrap) delete S.boardWrap.dataset.aiPreview; });
  }
  function aiPreview(action, o) {
    if (!S) return Promise.resolve();
    var k = A().speedK();
    if (!k) return Promise.resolve();
    var st = M().state;
    if (o && o.quick && (action.type === 'attack' || action.type === 'recruit' || action.type === 'hire')) {   // Hybrid Auto: a board fight's short preview
      var pq = BC.input.pieceAt(st, action.from);
      if (pq) {
        S.board.lift(pq.id, true);
        var qa = S.board.squares[action.from], qb = S.board.squares[action.to];
        if (qa) qa.classList.add('ai-from'); if (qb) qb.classList.add('ai-target');
        return A().delay(aiPv('previewMove', 420) * k).then(function () { if (qa) qa.classList.remove('ai-from'); if (qb) qb.classList.remove('ai-target'); });
      }
    }
    if (action.type === 'drop' && action.to) {                // round 5: an AI reserve call — its square glows red a moment
      var q = S.board.squares[action.to];
      if (q) q.classList.add('ai-target');
      return A().delay(650 * Math.max(k, 0.75)).then(function () { if (q) q.classList.remove('ai-target'); });
    }
    if (action.type === 'spell') {                            // round 5: an AI spell — its name stamps over the board first
      try { var sp = BC.v3 && BC.v3.spellOf ? BC.v3.spellOf(st.players[st.turn].army) : null, nm = sp && sp.short ? (ui().lang() === 'ru' ? sp.short[1] : sp.short[0]) : null; BC.fx.stamp(S.boardWrap, '✨ ' + (nm || T('m3.act.spell')), 'turn', 700); } catch (e) { /* no stamp */ }
      return A().delay(650 * Math.max(k, 0.75));
    }
    if (action.type !== 'move' && action.type !== 'attack' && action.type !== 'recruit' && action.type !== 'hire') return Promise.resolve();
    var p = BC.input.pieceAt(st, action.from);
    if (!p) return Promise.resolve();
    S.board.lift(p.id, true);
    if (action.type === 'attack' || action.type === 'recruit' || action.type === 'hire') return strikePreview(st, p, action.from, action.to, k);
    return A().delay(aiPv('previewMove', 110) * k);
  }
  /** round 5: the preview of a neutral NPC's strike (ev = its combat event), played by BC.fx.play just before its battle window */
  function npcPreview(ev, ctx) {
    if (!S) return Promise.resolve();
    var k = A().speedK();
    if (!k) return Promise.resolve();
    var st = (ctx && ctx.prev) || M().state, p = null;
    (st.board || []).forEach(function (q) { if (q && q.id === ev.attId) p = q; });
    if (!p) return Promise.resolve();
    S.board.lift(p.id, true);
    return strikePreview(st, p, ev.from, ev.to, k);
  }
  /** the squares an attacker crosses from `from` to `to` (both excluded): a slider's line; a knight's L (two along the
      longer leg, then the turn); nothing for an adjacent strike. Board index = row * size + col. */
  function attackPath(s, from, to, p) {
    var n = s.size || 8, fr = Math.floor(from / n), fc = from % n, tr = Math.floor(to / n), tc = to % n, dr = tr - fr, dc = tc - fc, out = [];
    if (p && p.cls === 'N') {
      if (Math.abs(dr) === 2) { out.push((fr + Math.sign(dr)) * n + fc, (fr + 2 * Math.sign(dr)) * n + fc); }
      else if (Math.abs(dc) === 2) { out.push(fr * n + fc + Math.sign(dc), fr * n + fc + 2 * Math.sign(dc)); }
      return out.filter(function (i) { return i !== to; });
    }
    if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return out;
    var sr = Math.sign(dr), sc = Math.sign(dc), r = fr + sr, c = fc + sc;
    while ((r !== tr || c !== tc) && out.length < n) { out.push(r * n + c); r += sr; c += sc; }
    return out;
  }
  function floatText(id, text, cls) {
    if (!S) return;
    var el = S.board.unitEl(id); if (!el) return;
    var f = h('div.float.stroke.' + (cls || ''), text);
    var r = el.getBoundingClientRect(), br = S.board.el.getBoundingClientRect();
    f.style.left = (r.left - br.left + r.width / 2) + 'px'; f.style.top = (r.top - br.top) + 'px';
    S.board.overlay.appendChild(f);
    // QA #12: a name tag over an a- / h-file troop was cut by the board's edge — keep the whole text on the board
    var fw = f.offsetWidth, cx = r.left - br.left + r.width / 2, half = fw / 2, W0 = br.width;
    if (fw && W0 && (cx - half < 2 || cx + half > W0 - 2)) f.style.left = Math.round(Math.max(half + 2, Math.min(W0 - half - 2, cx))) + 'px';
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1100);
  }

  // ---------------------------------------------------------------- desktop left panel: the last tapped troop (default: your King)
  function stage(pid, quiet) {
    if (!S) return;
    var s = M().state, p = s.board.filter(function (q) { return q && q.id === pid; })[0];
    if (!p) { var k = kingOf(s, M().bottomSide()); if (k && k.id !== pid) { stage(k.id, quiet); return; } }
    S.stagePid = p ? pid : null;
    if (!isDesktop()) return;
    if (!p) { S.left.innerHTML = ''; S.left.classList.remove('on'); return; }
    var key = pid + ':' + p.hp + ':' + p.kos + ':' + p.blocks + ':' + p.wounds + ':' + p.cls + ':' + p.armour + ':' + ui().lang() + ':' + ((M().stats && M().stats.kos[pid]) || 0) +
      (p.xp !== undefined && BC.v2ui ? ':' + p.xp + ':' + BC.v2ui.badgeKey(p) : '');          // V2: rank / armour / XP changes refresh the panel
    if (quiet && S.stageKey === key) return;
    S.stageKey = key;
    S.left.innerHTML = '';
    S.left.appendChild(charCardContent(infoForPiece(p, s), { inline: true }));
    /* V51:fix (round 3) — a quiet refresh (the HUD after a ply; it runs under the battle screen and in its teardown) only swaps the
       card's content: replaying the entrance needed a forced reflow of the whole page (offsetWidth), ~20 ms at CPU ×4 each time */
    if (quiet) { S.left.classList.add('on'); return; }
    S.left.classList.remove('on'); void S.left.offsetWidth; S.left.classList.add('on');
  }
  function pulseStage() {
    if (!S || !S.left.firstChild || A().reducedMotion() || !S.left.animate) return;
    S.left.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    A().sound('tap');
  }
  function openCard(pid) {
    var s = M().state, p = s && s.board.filter(function (q) { return q && q.id === pid; })[0];
    if (!p) return;
    stage(pid);
    var sh = openCharCard(infoForPiece(p, s), function () { return infoForPiece(p, M().state || s); });
    if (BC.autoui && BC.autoui.active() && BC.autoui.onCard) { try { BC.autoui.onCard(sh, p); } catch (e) { console.warn(e); } }   // Hybrid Auto: 🎯 Target on an enemy's card
  }
  /** V2 (docs/V2-mechanics.md §3–§4, QA #3): a growth notice over the board (fame, Slayer, Last stand, Banner). Its own element:
   *  clearSelection() wipes the hint bubbles right after the ply that raised it */
  function notice(text, ms) {
    if (!S || !text) return;
    Array.prototype.forEach.call(S.boardWrap.querySelectorAll('.v2-notice'), function (x) { x.remove(); });
    var b = h('div.v2-notice.stroke-sm', { 'data-testid': 'v2-notice', role: 'status' }, text);
    S.boardWrap.appendChild(b);
    ms = ms || 2800;
    S.timers.push(setTimeout(function () { b.classList.add('out'); }, ms));
    S.timers.push(setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, ms + 400));
    try { A().announce(text); } catch (e) { /* no live region */ }
  }
  function hintBubble(text, ms, cls) {
    if (!S) return;
    Array.prototype.forEach.call(S.boardWrap.querySelectorAll('.hint-bubble'), function (x) { x.remove(); });
    var b = h('div.hint-bubble' + (cls ? '.' + cls : ''), text);
    S.boardWrap.appendChild(b);
    ms = ms || 1800;
    S.timers.push(setTimeout(function () { b.classList.add('out'); }, ms));
    S.timers.push(setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, ms + 400));
  }

  // ---------------------------------------------------------------- lesson coach (shell's M.lessonCoach via M.guide.step())
  function guideUpdate() {
    if (!S) return;
    var m = M(), G = m.guide;
    S.coach.innerHTML = '';
    if (!G || !G.step()) { S.coach.classList.remove('on'); return; }
    var st = G.step();
    if (!st.line || !m.myTurn() && !st.auto) { S.coach.classList.remove('on'); return; }
    if (st.target === 'special') { S.coach.classList.remove('on'); }     // the battle screen draws this pointer itself
    var rect = null;
    if (st.pointer && S.board.squares[st.pointer]) rect = S.board.sqClientRect(st.pointer);
    var rr = S.root.getBoundingClientRect();
    var text = st.key ? T(st.key, st.vars || {}) : T(st.line, st.vars || {});
    var bubble = h('div.coach-bubble.stroke-sm', text);
    S.coach.appendChild(bubble);
    var br = S.board.el.getBoundingClientRect();
    if (rect) {
      var hand = h('div.coach-hand', ui().icon('hand'));
      S.coach.appendChild(hand);
      var x = rect.left - rr.left + rect.width / 2, y = rect.top - rr.top + rect.height / 2;
      var fs = parseFloat(getComputedStyle(hand).fontSize) || 42;
      hand.style.left = (x - fs * 0.43) + 'px'; hand.style.top = (y - fs * 0.08) + 'px';
    }
    /* the pill sits next to the pointed square, inside the board: above it when the square is in the lower half,
       below the hand when it is in the upper half; never over a banner */
    var bw = bubble.offsetWidth || 160, bh = bubble.offsetHeight || 36;
    var cxp = rect ? rect.left - rr.left + rect.width / 2 : br.left - rr.left + br.width / 2;
    bubble.style.left = Math.max(bw / 2 + 8, Math.min(rr.width - bw / 2 - 8, cxp)) + 'px';
    var top;
    if (!rect) top = br.top - rr.top + br.height / 2 - bh / 2;
    else if (rect.top + rect.height / 2 > br.top + br.height / 2) top = rect.top - rr.top - bh - 8;
    else top = rect.top + rect.height - rr.top + 44;
    bubble.style.top = Math.max(br.top - rr.top + 4, Math.min(br.bottom - rr.top - bh - 4, top)) + 'px';
    S.coach.classList.add('on');
    S.coach.classList.toggle('auto', !!st.auto);
    if (st.auto && !st.autoArmed) {
      st.autoArmed = true;
      var need = Math.max(2500, st.auto), since = 0;
      var tick = function () {
        if (!S || m.guide !== G) return;
        if (document.querySelector('.cine')) { since = 0; S.timers.push(setTimeout(tick, 200)); return; }
        if (!since) since = Date.now();
        if (Date.now() - since >= need) m.guideAutoDone(); else S.timers.push(setTimeout(tick, 200));
      };
      S.timers.push(setTimeout(tick, 200));
    }
  }

  // ---------------------------------------------------------------- V5:board — the GENERAL ADVISOR
  /* A small cutout of the army's general (BC.lines.general(army), js/data-lines.js) slides in at the edge of the HUD —
     phone: the bottom strip under your banner (never over the board squares); desktop: the foot of the right column —
     says one short line for an event, and hides after ~2.5 s. Rate limit: at most one line per 3 plies (matchStart and
     the API's force flag aside). Settings: «General's advice» on / off. Quick and friend battles only. */
  var ADV_MS = 3000, ADV_GAP = 3;
  function advLines() { return BC.lines && typeof BC.lines.say === 'function' && typeof BC.lines.general === 'function' ? BC.lines : null; }
  function advOn() {
    var m = M();
    if (A().settings.advisor === false || !advLines() || !m.state || m.lesson || m.script) return false;
    var k = m.kind ? m.kind() : 'quick';
    return k === 'quick' || k === 'friend';
  }
  /** whose general talks by default: yours (AI match) or the side to move (hot-seat) */
  function advHome() { var m = M(); return m.hotseat() ? m.state.turn : m.bottomSide(); }
  function advMount() {
    S.adv = { node: null, timer: 0, last: -99, ply: null, snap: null, firsts: {}, peril: {}, elFull: {}, timeLow: false, timePending: false };
    S.adv.snap = advSnap(M().state);
    ['p1', 'p2'].forEach(function (sd) {
      try { S.adv.peril[sd] = BC.engine.perilFor(M().state, sd).length > 0; } catch (e) { S.adv.peril[sd] = false; }
      var P = M().state.players[sd]; S.adv.elFull[sd] = !!(P && P.elixir != null && P.elixir >= elixirCost());
    });
    S.adv.ply = M().state.ply;
    S.gen = { tok: 0, timers: [], speak: {} };                 // V5:generals
  }
  function advSnap(s) {
    var o = { p1: {}, p2: {} };
    s.board.forEach(function (p) { if (p && o[p.side]) o[p.side][p.id] = p.cls; });
    return o;
  }
  /** the portrait art: the general's cutout, else the side's King (an army without its own general) */
  function advArt(side, g) {
    if (g && g.src) return 'assets/' + g.src;
    if (!M().state) return '';
    var k = kingOf(M().state, side);
    try { return k ? ui().charOf(k, M().state).art : ''; } catch (e) { return ''; }
  }
  /** build the advisor node: portrait + speech panel (name / title, the line) — shared by the match and the results */
  function advNode(army, side, text, team, opts) {
    opts = opts || {};
    var L = advLines(), g = L.general(army), lang = ui().lang();
    var art = opts.art || advArt(side, g);
    var por = h('div.adv-por', bust(art, 'adv-bust', !!opts.mirror));
    var name = h('div.adv-name.stroke-sm', ui().TX(g.name), h('small', ui().TX(g.title)));
    var box = h('div.adv' + (opts.cls ? '.' + opts.cls : ''), { 'data-testid': opts.testid || 'advisor', 'data-team': team || 'tk', 'data-army': army, role: 'status', 'aria-live': 'polite', lang: lang },
      por, h('div.adv-say', name, h('p.adv-line', { 'data-testid': 'advisor-line' }, text)));
    return box;
  }
  function advHide(now) {
    if (!S || !S.adv || !S.adv.node) return;
    var n = S.adv.node; S.adv.node = null; clearTimeout(S.adv.timer);
    n.classList.remove('on'); n.classList.add('out');
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, now ? 0 : 320);
  }
  /** advSay(event, side, force): one line from `side`'s general (rate-limited unless force); → true when shown */
  function advSay(event, side, force) {
    if (!S || !S.adv || !advOn()) return false;
    var m = M(), s = m.state; if (!s || (s.over && !force)) return false;
    side = side || advHome();
    if (!advGate(s.ply, S.adv.last, force)) return false;
    if (document.querySelector('.cine')) return false;          // never over the battle screen
    var m3on = BC.m3ui && BC.m3ui.on(s);
    if (m3on && (event !== 'matchStart' || !BC.m3ui.genOk())) return false;   // panel round: in V3 the advisor only opens the match
    var army = s.players[side] && s.players[side].army; if (!army) return false;
    var text = '';
    try { text = advLines().say(army, event, (s.cfg.seed || 0) + ':' + s.ply + ':' + event + ':' + side, ui().lang()); } catch (e) { text = ''; }
    if (!text) return false;
    advHide(true);
    if (genOn() && m3on) {                                      // panel round: through the one message slot (a quip, 2.2 s)
      var item = { role: 'line', side: side, army: army, mood: ADV_MOOD[event] || 'deadpan', text: { en: text, ru: text }, ttlMs: BC.m3ui.MSG_MS.bubble };
      S.adv.last = s.ply;
      return BC.m3ui.msg({ pri: 'quip', type: 'bubble', show: function () { genClear(true); var b = genBubble(item); if (b) b.dataset.event = event; return b || false; }, kill: function (b) { genDrop(b); } });
    }
    if (genOn()) {                                              // V5:generals: the same bubble over the speaker's medallion
      genClear(true);
      var gb = genBubble({ role: 'line', side: side, army: army, mood: ADV_MOOD[event] || 'deadpan', text: { en: text, ru: text }, ttlMs: ADV_MS + 400 });
      if (!gb) return false;
      gb.dataset.event = event; S.adv.last = s.ply;
      return true;
    }
    var desk = isDesktop();
    var n = advNode(army, side, text, ui().team(side, s), { mirror: desk ? false : side !== M().bottomSide(), cls: desk ? 'adv-desk' : 'adv-phone' });
    n.dataset.event = event; n.dataset.side = side;
    (desk ? S.right : S.root).appendChild(n);
    S.adv.node = n; S.adv.last = s.ply;
    void n.offsetWidth; n.classList.add('on');
    S.adv.timer = setTimeout(function () { if (S && S.adv && S.adv.node === n) advHide(); }, ADV_MS);
    return true;
  }
  function advClock(e) {
    if (!S || !S.adv || S.adv.timeLow) return;
    var l = e && e.detail ? e.detail.left : null;
    if (l != null && l > 0 && l <= 60000) { S.adv.timeLow = true; S.adv.timePending = true; }
  }
  /** pure: may a (non-forced) line be said at `ply` when the last one was at `last`? (≤ 1 line per ADV_GAP plies) */
  function advGate(ply, last, force) { return !!force || ply - last >= ADV_GAP; }
  /** pure: the advisor's candidate events for one resolved ply, most important first.
      prev / cur: {p1:{id:cls}, p2:{id:cls}} board snapshots; now: {peril:{side:bool}, full:{side:bool}};
      mem (updated): {firsts, peril, elFull, lostAt}; o: {ply, elixir, timePending, home, only (side or null = both)} */
  function advEvents(prev, cur, now, mem, o) {
    o = o || {}; var cand = [], MAT = (D() && D().MATERIAL) || { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
    ['p1', 'p2'].forEach(function (sd) {
      var foe = sd === 'p1' ? 'p2' : 'p1';
      var lost = Object.keys(prev[sd] || {}).filter(function (id) { return !(cur[sd] || {})[id]; });
      var took = Object.keys(prev[foe] || {}).filter(function (id) { return !(cur[foe] || {})[id]; });
      var big = took.some(function (id) { return (MAT[prev[foe][id]] || 0) >= 5; });
      var peril = !!(now.peril && now.peril[sd]), full = !!(now.full && now.full[sd]);
      if (peril && !mem.peril[sd]) cand.push({ e: 'kingInDanger', side: sd, pr: 6 });
      mem.peril[sd] = peril;
      if (took.length && !mem.firsts[sd]) { mem.firsts[sd] = true; cand.push({ e: 'firstBlood', side: sd, pr: 5 }); }
      else if (big) cand.push({ e: 'bigCapture', side: sd, pr: 4 });
      // a lost piece: always for an officer; a lost pawn at most once per 8 plies (the general sighs, he does not nag)
      var officer = lost.some(function (id) { return prev[sd][id] !== 'P'; });
      mem.lostAt = mem.lostAt || {};
      if (lost.length && (officer || o.ply == null || o.ply - (mem.lostAt[sd] == null ? -99 : mem.lostAt[sd]) >= 8)) {
        mem.lostAt[sd] = o.ply; cand.push({ e: 'lostPiece', side: sd, pr: officer ? 3 : 1 });
      }
      if (full && !mem.elFull[sd] && o.elixir) cand.push({ e: 'elixirReady', side: sd, pr: 2 });
      mem.elFull[sd] = full;
    });
    if (o.timePending) cand.push({ e: 'timeLow', side: o.home || 'p1', pr: 2.5, time: true });
    if (o.only) cand = cand.filter(function (c) { return c.side === o.only; });
    return cand.sort(function (a, b) { return b.pr - a.pr; });
  }
  /** after each resolved ply: diff the board, pick the most important event, say it (≤ 1 line per 3 plies).
      V5:generals: while the generals' banter runs, refresh() leaves this to genSay(), which calls advCheck(true, silent)
      after BC.generals.react(): silent (an exchange was shown) = update the diff memory, say nothing. */
  function advCheck(fromGen, silent) {
    if (!S || !S.adv) return;
    if (!fromGen && genOn()) return;
    var m = M(), s = m.state;
    if (!s || m._playing || s.ply === S.adv.ply) return;
    var prev = S.adv.snap, cur = advSnap(s), now = { peril: {}, full: {} };
    S.adv.ply = s.ply; S.adv.snap = cur;
    ['p1', 'p2'].forEach(function (sd) {
      try { now.peril[sd] = BC.engine.perilFor(s, sd).length > 0; } catch (e) { now.peril[sd] = false; }
      var P = s.players[sd]; now.full[sd] = !!(P && P.elixir != null && P.elixir >= elixirCost());
    });
    var cand = advEvents(prev, cur, now, S.adv, { ply: s.ply, elixir: v3(), timePending: S.adv.timePending, home: advHome(), only: m.hotseat() ? null : m.bottomSide() });
    if (!cand.length || s.over || silent) return;
    if (advSay(cand[0].e, cand[0].side) && cand[0].time) S.adv.timePending = false;
  }

  // ---------------------------------------------------------------- V5:generals — both generals' banter (js/data-generals.js)
  /* docs/V5-generals.md §5. Each side's HUD banner carries its general's medallion (BC.lines.general(army) art). After
     every resolved ply (moves and battles: ui-app.js M.act → BC.hud.generals(prev, events)) BC.generals.react() may
     return a line from one general and a retort from the other ~1.2 s later. Each opens a speech bubble with its tail on
     the speaker's medallion: phone — above it (or beside it) inside that side's strip, never over the board squares;
     desktop — beside it, in the right column. ~3 s each, tap to dismiss; a new exchange replaces the old one; never over
     the battle screen (.cine): the bubble waits until it closes. The old advisor (advCheck) speaks only on plies without
     an exchange and through the same bubble. Same switch and scope as the advisor (advOn). */
  var GEN_TAIL = 9, GEN_PAD = 6, GEN_CINE_WAIT = 8000, GEN_RETORT_MS = 1800;
  var ADV_MOOD = { matchStart: 'heroic', firstBlood: 'heroic', bigCapture: 'gloat', lostPiece: 'despair', kingInDanger: 'panic',
    elixirReady: 'heroic', superUsed: 'gloat', timeLow: 'panic', victory: 'heroic', defeat: 'despair' };
  function genOn() { return !!(BC.generals && typeof BC.generals.react === 'function' && typeof BC.generals.general === 'function') && advOn(); }
  /** one memory per match: a new match / rematch (M.begin) or a load (M.resume) brings a new M.meta object */
  function genMem() {
    var m = M();
    if (!m._genMem || m._genMeta !== m.meta) { m._genMeta = m.meta; m._genMem = BC.generals.newMemory(); }
    return m._genMem;
  }
  /** pure: which HUD section a speaker's bubble belongs to — the bottom banner is the home side (you / p1 in hot-seat) */
  function genSlot(side, bottom) { return side === bottom ? 'bottom' : 'top'; }
  /** pure: react() output → the display plan [{side, slot, role, mood, at}] (at = ms after the exchange starts) */
  function genPlan(out, bottom) {
    return (out || []).filter(function (x) { return x && (x.side === 'p1' || x.side === 'p2'); }).map(function (x) {
      return { side: x.side, slot: genSlot(x.side, bottom), role: x.role || 'line', mood: x.mood || 'deadpan', at: x.delayMs || 0, ttl: x.ttlMs || 3000 };
    });
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  /** pure: where a bubble goes. o = {w, h: the screen; board, med: {l,t,r,b}; slot 'top'|'bottom'; desk; maxW;
      measure(width) → height; avoid: [{l,t,r,b}] (the clock / menu bar)}. Phone: the bubble stays in its side's band (above
      the board for 'top', below it for 'bottom'), preferably ABOVE the medallion (tail down) when that clears `avoid`, else
      BESIDE it on the left (tail right). Desktop: beside, never
      left of the board's right edge. → {pl:'above'|'left', left, top, w, h, tail, fit} (tail: px along the tail edge) */
  function genPlace(o) {
    var T = o.tail || GEN_TAIL, P = o.pad || GEN_PAD, b = o.board, m = o.med, W = o.w, H = o.h;
    var mcx = (m.l + m.r) / 2, mcy = (m.t + m.b) / 2;
    var zone = o.desk ? { t: P, b: H - P } : (o.slot === 'top' ? { t: P, b: b.t - P } : { t: b.b + P, b: H - P });
    var w, hh, left, top;
    if (!o.desk) {
      w = Math.min(o.maxW || 340, W - 2 * P); hh = o.measure(w);
      top = m.t - T - hh;
      left = clamp(mcx - w * 0.7, P, W - P - w);
      var box = { l: left, t: top, r: left + w, b: top + hh };
      var hit = (o.avoid || []).some(function (a) { return a && box.l < a.r && box.r > a.l && box.t < a.b && box.b > a.t; });
      if (top >= zone.t && top + hh <= zone.b && !hit) {
        return { pl: 'above', left: left, top: top, w: w, h: hh, tail: clamp(mcx - left, 14, w - 14), fit: true };
      }
    }
    var minL = o.desk ? Math.max(P, b.r + P) : P;
    /* V53 (owner): «диалоговые окна генералов должны открываться вправо… сейчас влево и выходят за рамки телефона».
       The speaker is the King's portrait at the banner's LEFT edge: on a phone the bubble opens to its RIGHT whenever
       there is more room there, sized to the free width, kept inside the strip and off the clock / view toggle. */
    var roomR = W - P - (m.r + T), roomL = m.l - T - minL;
    var right = (!o.desk || o.right) && roomR >= roomL;          // V3 "Brawl" desktop (o.right): inside the widget, right of the portrait
    if (right) { w = Math.max(120, Math.min(o.maxW || 340, roomR)); hh = o.measure(w); left = Math.min(m.r + T, W - P - w); }
    else { w = Math.max(120, Math.min(o.maxW || 340, roomL)); hh = o.measure(w); left = Math.max(minL, m.l - T - w); }
    top = clamp(mcy - hh / 2, zone.t, zone.b - hh);
    if (o.free) {
      /* V3 "Brawl" (QA #9): the King's bubble sits in its widget's free band — never over the Spell · Skill · Reserve row
         or the enemy's indicators. Free vertical gaps of the zone (minus every avoid rect it would cross), the one nearest
         the portrait's centre that fits; else the tallest (the caller retries tight). */
      var cuts = (o.avoid || []).filter(function (a) { return a && left < a.r && left + w > a.l && a.b > zone.t && a.t < zone.b; })
        .map(function (a) { return [Math.max(zone.t, a.t - P), Math.min(zone.b, a.b + P)]; }).sort(function (x, y) { return x[0] - y[0]; });
      var gaps = [], y0 = zone.t;
      cuts.forEach(function (c) { if (c[0] > y0) gaps.push([y0, c[0]]); y0 = Math.max(y0, c[1]); });
      if (zone.b > y0) gaps.push([y0, zone.b]);
      var fitG = gaps.filter(function (g) { return g[1] - g[0] >= hh; });
      var pickG = fitG.length ? fitG.sort(function (x, y) { return Math.abs((x[0] + x[1]) / 2 - mcy) - Math.abs((y[0] + y[1]) / 2 - mcy); })[0]
        : gaps.sort(function (x, y) { return (y[1] - y[0]) - (x[1] - x[0]); })[0];
      if (pickG) {
        top = clamp(mcy - hh / 2, pickG[0], Math.max(pickG[0], pickG[1] - hh));
        return { pl: right ? 'right' : 'left', left: left, top: top, w: w, h: hh, tail: clamp(mcy - top, 12, hh - 12), fit: true, clash: !fitG.length };
      }
    }
    var over = function (a) { return a && left < a.r && left + w > a.l && top < a.b && top + hh > a.t; }, clash = false;
    if (!o.desk) (o.avoid || []).forEach(function (a) {      // never over the view toggle / clock: slide below (else above) it
      if (!over(a)) return;
      if (a.b + P + hh <= zone.b) top = Math.max(top, a.b + P); else if (a.t - P - hh >= zone.t) top = a.t - P - hh;
      if (over(a)) clash = true;                             // still on it: the caller retries with the tight style
    });
    return { pl: right ? 'right' : 'left', left: left, top: top, w: w, h: hh, tail: clamp(mcy - top, 12, hh - 12), fit: hh <= zone.b - zone.t, clash: clash };
  }
  function genArmy(side) { var s = M().state; return s && s.players[side] ? s.players[side].army : null; }
  /** the medallion in a banner: the general's portrait (else the side's King), glowing while he speaks */
  function genMed(side) {
    var army = genArmy(side), g = BC.generals.general(army), L = advLines(), lg = L ? L.general(army) : null;
    var art = advArt(side, lg);
    var med = h('div.gen-med', { 'data-testid': 'gen-med-' + side, 'data-side': side, 'aria-label': ui().TX(g.name) + (g.title && g.title.en ? ' · ' + ui().TX(g.title) : ''), title: ui().TX(g.name) },
      bust(art, 'gen-bust', false));
    var sp = S && S.gen && S.gen.speak[side];
    if (sp) { med.classList.add('speaking'); med.dataset.mood = sp; }
    return med;
  }
  function genMedEl(side) {
    if (!S) return null;
    var el = S.oppBanner.dataset.side === side ? S.oppBanner : S.youBanner;
    return el.querySelector('.gen-med') || el.querySelector('.b-head') || el;
  }
  function genSpeak(side, mood) {
    if (!S || !S.gen) return;
    if (mood) S.gen.speak[side] = mood; else delete S.gen.speak[side];
    var med = genMedEl(side); if (!med) return;
    med.classList.toggle('speaking', !!mood);
    if (mood) med.dataset.mood = mood; else delete med.dataset.mood;
  }
  /** remove one bubble (tap, time-out or replacement) */
  function genDrop(b, now) {
    if (!b || b._gone) return;
    b._gone = true; clearTimeout(b._t);
    b.dataset.gone = '1'; b.classList.remove('on'); b.classList.add('out');
    var sd = b.dataset.side;
    if (S && S.gen && !S.root.querySelector('.gen-bub[data-side="' + sd + '"]:not([data-gone])')) genSpeak(sd, null);
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, now ? 0 : 240);
  }
  /** a new exchange replaces the old one: cancel the pending retort, drop every bubble */
  function genClear(now) {
    if (!S || !S.gen) return;
    S.gen.tok++;
    S.gen.timers.forEach(clearTimeout); S.gen.timers = [];
    Array.prototype.forEach.call(S.root.querySelectorAll('.gen-bub'), function (b) { genDrop(b, now); });
    genSpeak('p1', null); genSpeak('p2', null);
  }
  function genPlaceEl(b) {
    var med = genMedEl(b.dataset.side); if (!med || !S) return false;
    var rr = S.root.getBoundingClientRect(), br = S.board.el.getBoundingClientRect(), mr = med.getBoundingClientRect(), desk = isDesktop();
    var rel = function (r) { return { l: r.left - rr.left, t: r.top - rr.top, r: r.right - rr.left, b: r.bottom - rr.top }; };
    var measure = function (w) { b.style.width = w + 'px'; return b.offsetHeight; };
    var top = S.root.querySelector('.m-top'), avoid = top && !desk ? [rel(top.getBoundingClientRect())] : [];
    if (!desk && S.viewBar && S.viewBar.offsetWidth) avoid.push(rel(S.viewBar.getBoundingClientRect()));   // never over the view toggle under the board
    var m3p = S.root.classList.contains('m3');
    if (m3p) Array.prototype.forEach.call(S.root.querySelectorAll('.banner .m3-row, .banner .m3-ind'), function (x) { if (x.offsetWidth) avoid.push(rel(x.getBoundingClientRect())); });   // QA #9
    var o = { w: rr.width, h: Math.min(rr.height, window.innerHeight - rr.top), board: rel(br), med: rel(mr), slot: b.dataset.slot, desk: desk, maxW: desk ? 300 : 340, measure: measure, avoid: avoid, right: desk && m3p, free: m3p };
    b.classList.remove('tight');
    var p = genPlace(o);
    if (!p.fit || p.clash) { b.classList.add('tight'); p = genPlace(o); }
    b.classList.remove('pl-above', 'pl-left', 'pl-right'); b.classList.add('pl-' + p.pl);
    b.style.width = p.w + 'px'; b.style.left = Math.round(p.left) + 'px'; b.style.top = Math.round(p.top) + 'px';
    b.style.setProperty('--tail', Math.round(p.tail) + 'px');
    return true;
  }
  /** show one bubble: x = a react() item {side, army, mood, role, text:{en,ru}, ttlMs} */
  function genBubble(x) {
    var s = M().state; if (!S || !s || !genOn()) return null;
    var slot = genSlot(x.side, M().bottomSide());
    Array.prototype.forEach.call(S.root.querySelectorAll('.gen-bub[data-side="' + x.side + '"]'), function (o) { genDrop(o, true); });
    var g = BC.generals.general(x.army || genArmy(x.side)), lang = ui().lang();
    var text = x.text ? (x.text[lang] || x.text.en || '') : '';
    if (!text) return null;
    var mood = BC.generals.MOODS && BC.generals.MOODS.indexOf(x.mood) >= 0 ? x.mood : 'deadpan';
    var b = h('div.gen-bub', { 'data-testid': 'gen-bubble', 'data-side': x.side, 'data-slot': slot, 'data-mood': mood, 'data-role': x.role || 'line',
      'data-team': ui().team(x.side, s), role: 'status', 'aria-live': 'polite', lang: lang },
      h('div.gb-name.stroke-sm', ui().armyLabel(x.army || genArmy(x.side))), h('p.gb-line', { 'data-testid': 'gen-line' }, text), h('i.gb-tail', { 'aria-hidden': 'true' }));
    if (x.scenario) b.dataset.scenario = x.scenario;
    b.addEventListener('click', function (e) { e.stopPropagation(); A().sound('tap'); genDrop(b); });
    S.root.appendChild(b);
    if (!genPlaceEl(b)) { b.remove(); return null; }
    genSpeak(x.side, mood);
    void b.offsetWidth; b.classList.add('on');
    b._t = setTimeout(function () { genDrop(b); }, x.ttlMs || 3000);
    S.timers.push(b._t);
    return b;
  }
  /** play an exchange: the line now (or when the battle screen closes), each next item its delay after the previous */
  function genShow(out) {
    if (!S || !S.gen || !out || !out.length) return;
    genClear(true);
    var tok = S.gen.tok;
    var step = function (i, ms, waited) {
      var t = setTimeout(function () {
        if (!S || S.gen.tok !== tok) return;
        if (document.querySelector('.cine:not(.out)')) { if (waited < GEN_CINE_WAIT) step(i, 200, waited + 200); return; }
        genBubble(out[i]);
        if (out[i + 1]) step(i + 1, Math.max(0, (out[i + 1].delayMs != null ? out[i + 1].delayMs : GEN_RETORT_MS) - (out[i].delayMs || 0)), 0);
      }, ms);
      S.gen.timers.push(t); S.timers.push(t);
    };
    step(0, out[0].delayMs || 0, 0);
  }
  function genClockLeft() {
    try { var c = M().clock; return c && c.live() ? Math.round(c.left()) : undefined; } catch (e) { return undefined; }
  }
  /** after every resolved ply (ui-app.js M.act, once the battle screen has closed) */
  function genSay(prev, events) {
    if (!S || !S.adv || !prev) return [];
    var m = M(), s = m.state;
    if (!s || !genOn()) return [];
    var out = [];
    try {
      out = BC.generals.react({ prev: prev, next: s, events: events || [], side: m.hotseat() ? undefined : m.bottomSide(), mover: prev.turn,
        armies: { p1: s.players.p1.army, p2: s.players.p2.army }, memory: genMem(), timeLeftMs: genClockLeft() }) || [];
    } catch (e) { console.warn(e); out = []; }
    if (BC.m3ui && BC.m3ui.on(s)) {               // panel round: V3 generals speak only at the key moments, one at a time, via the slot
      advCheck(true, true);
      var g = null; try { g = BC.m3ui.genLine(prev, events, s, m.bottomSide()); } catch (e) { console.warn(e); g = null; }
      if (!g) return [];
      S.adv.last = s.ply;
      BC.m3ui.msg({ pri: g.pri, type: 'bubble', show: function () { if (document.querySelector('.cine:not(.out)')) return false; genClear(true); return genBubble(g.item) || false; }, kill: function (b) { genDrop(b); } });
      return [g.item];
    }
    advCheck(true, out.length > 0);              // the old advisor speaks only on a ply without an exchange
    if (out.length) { S.adv.last = s.ply; genShow(out); }
    return out;
  }
  function genRelayout() {
    if (!S || !S.gen) return;
    Array.prototype.forEach.call(S.root.querySelectorAll('.gen-bub:not([data-gone])'), function (b) { if (!genPlaceEl(b)) genDrop(b, true); });
  }

  // ---------------------------------------------------------------- keys / language
  function onKey(e) {
    if (e.key === 'Escape') {
      if (document.querySelector('.layer:not(.out), .cine, .hist')) return false;
      if (ui().menuPanel) { ui().menuPanel({ kind: M().lesson ? 'lesson' : (M().script || (M().kind && M().kind() === 'mission')) ? 'campaign' : 'match' }); return true; }
    }
    return false;
  }
  function onLang() {
    if (!S) return;
    Array.prototype.forEach.call(S.boardWrap.querySelectorAll('.hint-bubble'), function (x) { x.remove(); });
    S.stageKey = null; S.elKey = null; S.spKey = null;
    genClear(true);
    var pid = S.board.tagPid();
    refresh();
    if (pid) S.board.showTag(pid, 0);
  }

  return { hud: { mount: mount, unmount: unmount, onKey: onKey, onLang: onLang, layout: layout, charCardContent: charCardContent,
    openCharCard: openCharCard, infoForPiece: infoForPiece, bust: bust, moveDiagram: moveDiagram, roleText: roleText, statsOf: statsOf,
    refresh: function () { refresh(); }, openCard: function (p) { openCard(p && p.id ? p.id : p); }, view: function () { return S && S.view; },
    /* V5:board — the general advisor: advisor(event, side?, force?) → shown?; advisorNode(army, side, text, team, opts) for other screens */
    advisor: function (ev, side, force) { return advSay(ev, side, force); }, advisorNode: function (a, sd, t, tm, o) { return advLines() ? advNode(a, sd, t, tm, o) : null; },
    advisorHide: function () { advHide(); },
    /* V5:generals — generals(prev, events) after each resolved ply (ui-app.js M.act) → the react() output shown */
    generals: function (prev, events) { return genSay(prev, events); }, generalsClear: function () { genClear(true); },
    _v5: { advEvents: advEvents, advGate: advGate, dualSide: dualSide, ADV_GAP: ADV_GAP, ADV_MS: ADV_MS,
      genSlot: genSlot, genPlan: genPlan, genPlace: genPlace, ADV_MOOD: ADV_MOOD, GEN_TAIL: GEN_TAIL,
      genShow: function (out) { genShow(out); } } } };
});
