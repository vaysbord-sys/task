/* ui-board.js — the board view (REDESIGN.md §3.2, §3.3, §3.6; docs/V3.md §4.4, §4.5, §4.8, §6.1).
   A flat two-tone slab; units are transparent cutouts (Heroes), cutouts + a chess sign disc (Hybrid) or chunky Staunton
   glyphs (Classic), each with a team-coloured health bar. Badges (⚡ ⭐ 🛡 🩸) live in a status layer, one box per
   unit clipped to its own square, so they never cover a neighbour. Captions read "Name / ♟ Pawn ❤". */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  var FIG_K = { P: 1.05, N: 1.15, B: 1.15, R: 1.20, Q: 1.22, K: 1.32 };
  var FIG_W = { P: 1.25, N: 1.05, B: 1.2, R: 1.25, Q: 1.2, K: 1.3 };

  function ui() { return BC.ui; }
  function U() { return BC.util; }
  function hasSkill(p, id) { return !!(p && p.skills && p.skills.indexOf(id) >= 0); }

  /** BC.board.create(host) → view */
  function create(host, opts) {
    opts = opts || {};
    var h = ui().h;
    var el = h('div.board', { 'data-testid': 'board', role: 'grid', 'aria-label': ui().T('a11y.board') });
    /* layers, bottom to top: squares · figures (stacked by view row) · status (per unit: HP bar, badges, "!", Hybrid disc —
       always above every square and figure, kept in the thin strip under the unit's own feet) · move dots · fx ·
       name tag and % chips. */
    var sqLayer = h('div.b-squares'), unitLayer = h('div.b-units'), stLayer = h('div.b-status', { 'aria-hidden': 'true' }),
      dotLayer = h('div.b-dots', { 'aria-hidden': 'true' }), fxLayer = h('div.b-fx', { 'aria-hidden': 'true' }), over = h('div.b-over');
    var wxLayer = h('div.b-wx', { 'aria-hidden': 'true' });       // V3 "Brawl" §11: weather tints, telegraph, crack (ui-m3.js)
    el.appendChild(sqLayer); el.appendChild(unitLayer); el.appendChild(stLayer); el.appendChild(dotLayer); el.appendChild(fxLayer); el.appendChild(over);
    el.insertBefore(wxLayer, unitLayer);                          // right after .b-squares, under the troops
    host.appendChild(el);

    var V = { el: el, N: 0, sq: 48, flipped: false, bottom: 'p1', state: null, units: {}, squares: {}, chips: {}, tag: null,
      tagTimer: 0, lastKey: '', bsPx: 0, deco: {}, focusSq: null, dualOn: false, dualSide: null };

    // ---------------------------------------------------------------- geometry
    V.vc = function (sq) {           // square → view {c, r}
      var cr = U().sqToCR(sq), N = V.N;
      return V.flipped ? { c: N - 1 - cr.c, r: cr.r } : { c: cr.c, r: N - 1 - cr.r };
    };
    V.sqAt = function (c, r) {       // view col/row → square
      var N = V.N;
      if (c < 0 || r < 0 || c >= N || r >= N) return null;
      return V.flipped ? U().crToSq(N - 1 - c, r) : U().crToSq(c, N - 1 - r);
    };
    V.xy = function (sq) { var v = V.vc(sq); return { x: v.c * V.sq, y: v.r * V.sq, r: v.r, c: v.c }; };
    V.sqFromPoint = function (cx, cy) {
      var b = sqLayer.getBoundingClientRect();
      var c = Math.floor((cx - b.left) / (b.width / V.N)), r = Math.floor((cy - b.top) / (b.height / V.N));
      return V.sqAt(c, r);
    };
    /** client rect of a square (viewport px) */
    V.sqClientRect = function (sq) {
      var b = sqLayer.getBoundingClientRect(), s = b.width / V.N, v = V.vc(sq);
      return { left: b.left + v.c * s, top: b.top + v.r * s, width: s, height: s };
    };
    /** client rect of a unit's figure image */
    V.figClientRect = function (id) {
      var u = V.units[id]; if (!u) return null;
      return u.img.getBoundingClientRect();
    };
    V.layout = function (px) {
      px = Math.max(160, Math.floor(px / Math.max(1, V.N || 8)) * Math.max(1, V.N || 8));
      V.bsPx = px;
      el.style.setProperty('--bs', px + 'px');
      if (V.N) { V.sq = px / V.N; el.style.setProperty('--sq', V.sq + 'px'); }
      Object.keys(V.units).forEach(function (id) { place(V.units[id]); });
      if (V.tag && V.tag.pid) positionTag();
      Object.keys(V.chips).forEach(function (sq) { positionChip(V.chips[sq], sq); });
      positionDots();
      V.refreshBadges();
    };

    // ---------------------------------------------------------------- squares
    function buildSquares(N) {
      sqLayer.innerHTML = ''; V.squares = {};
      sqLayer.style.setProperty('--n', N);
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
        var sq = V.sqAt(c, r), cr = U().sqToCR(sq);
        var dark = (cr.c + cr.r) % 2 === 0;               // a1 dark
        var d = h('div.sq' + (dark ? '.dk' : '.lt'), { 'data-sq': sq, role: 'gridcell', tabindex: '-1' });
        V.squares[sq] = d; sqLayer.appendChild(d);
      }
      V.focusSq = null;
    }
    // ---------------------------------------------------------------- keyboard: roving tabindex, arrows move, Enter/Space tap
    function setFocusSq(sq, focus) {
      if (!V.squares[sq]) return;
      if (V.focusSq && V.squares[V.focusSq]) V.squares[V.focusSq].setAttribute('tabindex', '-1');
      V.focusSq = sq; V.squares[sq].setAttribute('tabindex', '0');
      if (focus) V.squares[sq].focus({ preventScroll: true });
    }
    function sqLabel(sq) {
      var st = V.state, p = st && st.board[U().sqToIdx(sq, st.size)];
      if (!p) return sq;
      var ch = ui().charOf(p, st);
      var bits = [sq + ': ' + ch.name, ui().T('cls.' + p.cls), ui().T('sq.hearts', { hp: p.hp, max: p.maxHp })];
      if (p.kos) bits.push(ui().T('char.kos', { n: p.kos }));
      if (p.blocks) bits.push(ui().T('char.blocks', { n: p.blocks }));
      if (p.wounds) bits.push(ui().T('char.wounds', { n: p.wounds }));
      return bits.join(', ');
    }
    V.focusSquare = function (sq) { setFocusSq(sq, true); };
    sqLayer.addEventListener('keydown', function (e) {
      var sq = e.target && e.target.dataset && e.target.dataset.sq; if (!sq) return;
      if (document.querySelector('.layer:not(.out), .cine')) return;      // a sheet or the cinematic owns the keyboard
      var v = V.vc(sq), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) {
        var nx = V.sqAt(v.c + d[0], v.r + d[1]);
        if (nx) setFocusSq(nx, true);
        e.preventDefault(); e.stopPropagation(); return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation();
        if (opts.onKeyTap) opts.onKeyTap(sq);
      }
    });
    sqLayer.addEventListener('focusin', function (e) {
      var sq = e.target && e.target.dataset && e.target.dataset.sq;
      if (sq) { e.target.setAttribute('aria-label', sqLabel(sq)); if (V.focusSq !== sq) setFocusSq(sq, false); }
    });

    // ---------------------------------------------------------------- units
    function makeUnit(p) {
      var u = { id: p.id, el: h('div.unit', { 'data-id': p.id }) };
      u.shadow = h('div.u-shadow');
      u.fig = h('div.u-fig');
      u.img = h('img.u-img', { alt: '', draggable: 'false', decoding: 'async' });
      u.fig.appendChild(u.img);
      u.hp = h('div.u-hp', { 'data-testid': 'unit-hp' });
      u.alert = h('div.u-alert', '!');
      u.mark = h('div.u-mark');
      u.hpw = h('div.u-hpw', { 'data-id': p.id, 'aria-hidden': 'true' }, u.hp, u.alert, u.mark);
      u.cls = h('div.u-cls');                                   // Classic: the Staunton glyph
      u.el.appendChild(u.shadow); u.el.appendChild(u.fig); u.el.appendChild(u.cls);
      u.el.style.setProperty('--ph', String(Math.random() * -3.4).slice(0, 5) + 's');
      unitLayer.appendChild(u.el);
      // V42 (owner: "badges must sit on top of the board, they sink under the squares"): the status box is the unit's square
      // in the status layer, ABOVE every figure and square, and it does not clip. It holds the HP-bar row (bar, King "!",
      // objective marker), the badge pills and the Hybrid chess-sign disc, all kept in the strip under the feet.
      u.bdgs = h('div.u-bdgs');
      u.gly = h('div.u-gly');
      u.v2 = h('div.u-v2', { 'aria-hidden': 'true' });             // V2 (docs/V2-mechanics.md §8): rank / gifts / armour / grit
      u.st = h('div.u-st', { 'data-id': p.id }, u.hpw, u.bdgs, u.gly);
      u.st.appendChild(u.v2);
      stLayer.appendChild(u.st);
      u.counts = {};
      return u;
    }
    function place(u) {
      if (!u.sqName) return;
      var p = V.xy(u.sqName), tr = 'translate(' + p.x + 'px,' + p.y + 'px)';
      u.el.style.transform = tr;
      u.el.style.zIndex = String(10 + p.r);
      if (u.st) { u.st.style.transform = tr; u.st.style.zIndex = String(10 + p.r); }
      u.x = p.x; u.y = p.y;
    }
    function updUnit(u, p, sq, state) {
      var ch = ui().charOf(p, state);
      /* V52:speed (round 3) — a unit whose every input is unchanged is left alone: each HUD refresh re-wrote all 32 units'
         data attributes, classes, custom properties, transform and badges (~10 ms of script at CPU ×4, plus the style
         invalidations those writes schedule) although a ply changes two or three of them */
      var team0 = ui().team(p.side, state);
      var ukey = [p.cls, p.side, sq, team0, ch.shade ? 1 : 0, ch.rival ? 1 : 0, V.bottom, ch.mirror ? 1 : 0, ch.art, ch.name, p.hp, p.maxHp, p.stars, p.kos, p.blocks, p.wounds,
        p.leader ? 1 : 0, p.courier ? 1 : 0, p.promoted ? 1 : 0, p.hunter ? 1 : 0, hasSkill(p, 'courier') ? 1 : 0, u.bolt ? 1 : 0, V.dualOn ? 1 : 0, V.dualSide, V.sq, V.N, V.flipped ? 1 : 0, hybrid() ? 1 : 0,
        BC.v2ui ? BC.v2ui.badgeKey(p) : '', m3Key(p, sq, state)].join('|');
      if (u.ukey === ukey && u.sqName === sq) { u.piece = p; return; }
      u.ukey = ukey;
      u.sqName = sq; u.piece = p;
      u.el.dataset.cls = p.cls; u.el.dataset.side = p.side;
      u.el.dataset.team = ui().team(p.side, state);
      u.el.classList.toggle('shade', !!ch.shade);
      u.el.classList.toggle('rival', !!ch.rival);
      u.el.classList.toggle('top', p.side !== V.bottom);
      // owner round 2: who is who at a glance — the player's pieces get a green outline, the enemy's a red one (css/board.css)
      u.el.classList.toggle('own', p.side === V.bottom);
      u.el.classList.toggle('foe', p.side !== V.bottom);
      var face = (p.side !== V.bottom) !== !!ch.mirror;
      u.el.classList.toggle('face-l', face);
      if (u.src !== ch.art) {
        u.src = ch.art;
        // V3 round 5: a neutral NPC (skin 'npc-<kind>') falls back to its emoji when assets/cut/npc-*.webp is missing
        if (p.npc) {
          var nk = (BC.data.COMBAT_M3.NPC[p.npc.kind] || {}).icon || '🌀';
          u.img.onerror = function () { this.onerror = null; this.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><text x="32" y="46" font-size="40" text-anchor="middle">' + nk + '</text></svg>'); };
        }
        u.img.src = ch.art;
      }
      var tm = u.el.dataset.team, gk = p.cls + '/' + tm;
      if (u.glyKey !== gk && BC.glyphs) {                      // Classic glyph + Hybrid disc follow promotion and team
        u.glyKey = gk;
        var gsv = BC.glyphs.svg(p.cls, tm); BC.glyphs.put(u.cls, gsv); BC.glyphs.put(u.gly, gsv);   // V52:speed (round 3) — parsed once, cloned
      }
      u.st.dataset.team = tm;
      dualMark(u, p);
      u.el.style.setProperty('--k', FIG_K[p.cls] || 1.1);
      u.el.style.setProperty('--kw', FIG_W[p.cls] || 1.2);
      u.hpw.style.setProperty('--k', FIG_K[p.cls] || 1.1);
      u.hpw.dataset.team = u.el.dataset.team;
      // campaign objective markers: a crown (leader) or a coin bag (courier) bobbing over the head
      var mk = p.cls !== 'K' && (p.courier || hasSkill(p, 'courier')) ? 'bag' : (p.cls !== 'K' && p.leader ? 'crown' : '');
      if (u.markKind !== mk) {
        u.markKind = mk; u.mark.innerHTML = '';
        if (mk) u.mark.appendChild(ui().icon(mk));
        u.hpw.classList.toggle('marked', !!mk);
      }
      u.el.setAttribute('aria-label', ch.name);
      // health bar: one segment per max heart, team colour; crown pip (King) left, star pips right
      var key = p.hp + '/' + p.maxHp + '/' + p.stars + '/' + p.cls + '/' + (p.leader ? 1 : 0) + (p.courier ? 1 : 0) + (p.promoted ? 1 : 0);
      if (u.hpKey !== key) {
        u.hpKey = key; u.hp.innerHTML = '';
        if (p.cls === 'K' || p.promoted) u.hp.appendChild(h('span.u-pip.crown', ui().icon('crown')));
        u.hp.classList.toggle('one', p.hp === 1 && p.maxHp >= 2);      // V4: the last heart gets a red outline ("one more blow")
        u.hp.dataset.hp = String(p.hp); u.hp.dataset.max = String(p.maxHp);
        // V7: Auto Battle shows the bar only on the wounded and the King (css/rt.css); the flags say which
        u.hpw.classList.toggle('hp-full', !(p.hp < p.maxHp)); u.hpw.dataset.cls = p.cls;
        var bar = h('span.u-bar');
        for (var i = 0; i < p.maxHp; i++) bar.appendChild(h('i' + (i < p.hp ? '.on' : '')));
        u.hp.appendChild(bar);
        if (p.stars) { var st = h('span.u-pip.st'); for (var k = 0; k < p.stars; k++) st.appendChild(ui().icon('star')); u.hp.appendChild(st); }
        if (p.hunter || /^p2-hunter/.test(p.id)) u.hp.insertBefore(h('span.u-pip.skull', ui().icon('skull')), u.hp.firstChild);
      }
      badges(u, p);
      v2Badges(u, p, sq, state);
      place(u);
    }
    /* V3 "Brawl" (docs/V3-mechanics.md §11): statuses (Bound, Stunned, Mired, Cursed, Robbed, recovering — at most 2 on small
       squares), rank stars and blood drops, in the same strip as the V2 badges */
    function m3Max() { return V.sq < 50 ? 2 : 3; }
    function m3Key(p, sq, state) { return p && p.m3 && BC.m3ui && state ? BC.m3ui.badgeKey(p, BC.m3ui.statusAt(state, sq), m3Max()) : ''; }
    /* V2 (docs/V2-mechanics.md §8): the tiny strip over the HP bar (rank chevrons, sword / shield gifts, armour pips, grit ember,
       last stand, banner) and the aura of a named veteran (rank ≥ 3); exposed troops look a little shaken */
    function v2Badges(u, p, sq, state) {
      var m3 = !!(p && p.m3 && BC.m3ui && state);
      var key = m3 ? 'm3:' + m3Key(p, sq, state) : (BC.v2ui ? BC.v2ui.badgeKey(p) : '');
      if (u.v2Key === key) return;
      var had = u.v2Kinds || null;
      u.v2Key = key;
      u.v2.innerHTML = '';
      var row = m3 ? BC.m3ui.badgesEl(p, BC.m3ui.statusAt(state, sq), m3Max()) : (key && BC.v2ui ? BC.v2ui.badgesEl(p) : null);
      if (row) u.v2.appendChild(row);
      // a badge that is new or grew (rank up, a pip gained, grit) pops, like the V1 counters did
      var now = {};
      if (row) Array.prototype.forEach.call(row.children, function (b) {
        var kd = b.dataset.kind, n = +b.dataset.n || 0; now[kd] = n;
        if (had && n > (had[kd] || 0) && !BC.app.reducedMotion() && b.animate) b.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.5)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      });
      u.v2Kinds = now;
      u.st.classList.toggle('has-v2', !!row);
      u.el.classList.toggle('fame', !!(p && p.fame));
      u.el.classList.toggle('exposed', !!(p && p.exposed));
    }
    /* badges (V3 §4.8): ⚡ (selected troop, special ready) ⭐ K.O. 🛡 blocks 🩸 wounds; max 3 (Hybrid 2), "+N" overflow;
       the count digit only when the badge is ≥ 18 px. A badge pops when its counter rises. */
    function hybrid() { return document.documentElement.getAttribute('data-view') === 'hybrid'; }
    function badges(u, p) {
      if (!BC.glyphs) return;
      var kinds = [], v1c = p.xp === undefined && !p.m3;   // V3 "Brawl": its own stars / statuses (ui-m3.js), no V1 counters       // V2 (docs/V2-mechanics.md §8): no V1 ⭐ / 🛡 / 🩸 counters on a V2 piece
      if (u.bolt) kinds.push(['bolt', 1]);
      if (p.kos && v1c) kinds.push(['star', p.kos]);
      if (p.blocks && v1c) kinds.push(['shield', p.blocks]);
      if (p.wounds && v1c) kinds.push(['drop', p.wounds]);
      // V41 (owner N5): small pills in the HP-bar row under the feet (never over the body); the bar shortens to make room
      var max = hybrid() ? 2 : 3, b = Math.max(10, Math.min(16, V.sq * 0.22)), digits = b >= 15;
      // V42: Hybrid shares the strip with the chess-sign disc; on small squares keep ≥ 8 px of HP bar (else "+N" folds the rest)
      if (hybrid()) max = Math.max(1, Math.min(max, Math.floor((V.sq * 0.58 - 12) / (b + 1))));
      var shown = kinds.length > max ? kinds.slice(0, max - 1).concat([['plus', kinds.length - max + 1]]) : kinds;
      var key = shown.map(function (k) { return k[0] + (digits || k[0] === 'plus' ? k[1] : ''); }).join(',') + '|' + max;
      var grew = [];
      ['star', 'shield', 'drop', 'bolt'].forEach(function (kd) {
        var n = kd === 'star' ? p.kos || 0 : kd === 'shield' ? p.blocks || 0 : kd === 'drop' ? p.wounds || 0 : (u.bolt ? 1 : 0);
        if (u.counts[kd] != null && n > u.counts[kd]) grew.push(kd);
        u.counts[kd] = n;
      });
      if (u.bdgKey === key) return;
      u.bdgKey = key;
      u.bdgs.innerHTML = '';
      if (shown.length) { u.hpw.dataset.nb = String(shown.length); u.hpw.style.setProperty('--nb', shown.length); } else { delete u.hpw.dataset.nb; u.hpw.style.removeProperty('--nb'); }
      shown.forEach(function (k) {
        var d = h('span.u-bdg.k-' + k[0], { 'data-kind': k[0] });
        BC.glyphs.put(d, BC.glyphs.badge(k[0], k[0] === 'plus' ? k[1] : (digits ? k[1] : 0)));
        u.bdgs.appendChild(d);
        if (grew.indexOf(k[0]) >= 0 && !BC.app.reducedMotion() && d.animate) {
          d.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.3)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.34,1.56,.64,1)' });
        }
      });
    }
    /* V5:board — board mode V2: the side to move shows Classic chess pieces, the other side stays historical (Heroes /
       Hybrid). The figure and the glyph cross-fade (~250 ms, css .board.v2 / .unit.v2c); nothing moves, so no layout jump. */
    function dualMark(u, p) {
      var on = !!(V.dualOn && V.dualSide && p && p.side === V.dualSide);
      if (u.v2c === on) return;
      u.v2c = on;
      u.el.classList.toggle('v2c', on);
      u.st.classList.toggle('v2c', on);
    }
    /** V.setDual(on, side): V2 on/off and whose pieces are Classic right now (null = nobody, e.g. the match is over) */
    V.setDual = function (on, side) {
      on = !!on; side = on ? (side || null) : null;
      if (V.dualOn === on && V.dualSide === side) return;
      V.dualOn = on; V.dualSide = side;
      el.classList.toggle('v2', on);
      if (on) el.dataset.dual = side || ''; else delete el.dataset.dual;
      Object.keys(V.units).forEach(function (id) { var u = V.units[id]; if (u.piece) dualMark(u, u.piece); });
    };
    V.dual = function () { return V.dualOn ? V.dualSide : undefined; };
    /** rect of a unit's badge slot (cinematic flyers end there) */
    V.badgeRect = function (id, kind) {
      var u = V.units[id]; if (!u) return null;
      var b = u.bdgs.querySelector('.k-' + kind) || u.bdgs;
      return b.getBoundingClientRect();
    };
    /** keyed sync of units to a state (no animation; moved units jump).
        V5 on-board fights (js/ui-field.js): o.hold = [ids] — those sprites stay exactly where and as they are (a K.O.'d
        defender is not removed, an attacker that moved in does not jump) until the fight releases them; the next setState
        without them snaps the board to the true state. */
    V.setState = function (state, o) {
      var hold = {};
      ((o && o.hold) || []).forEach(function (id) { hold[id] = true; });
      V.held = hold;
      V.state = state;
      if (V.N !== state.size || V.bottom !== (BC.match.bottomSide ? BC.match.bottomSide() : 'p1')) {
        V.N = state.size;
        V.bottom = BC.match.bottomSide ? BC.match.bottomSide() : 'p1';
        V.flipped = V.bottom === 'p2';
        buildSquares(V.N);
        el.style.setProperty('--n', V.N);
        if (V.bsPx) V.layout(V.bsPx);
      }
      var seen = {}, occ = {};
      for (var i = 0; i < state.board.length; i++) {
        var p = state.board[i]; if (!p) continue;
        var sq = U().idxToSq(i, state.size);
        occ[sq] = p.side === 'npc' ? 'npc' : ui().team(p.side, state) + (p.side === V.bottom ? ' own' : ' foe');
        if (hold[p.id] && V.units[p.id]) { seen[p.id] = true; continue; }   // V5: a fight still owns this sprite
        var u = V.units[p.id] || (V.units[p.id] = makeUnit(p));
        u.el.classList.remove('gone'); u.hpw.classList.remove('gone'); u.st.classList.remove('gone');
        updUnit(u, p, sq, state);
        seen[p.id] = true;
      }
      Object.keys(hold).forEach(function (id) { if (V.units[id]) seen[id] = true; });
      // round 5 (owner): the square under each piece takes a soft tone of its army colour (NPCs grey) — replaces the ellipse
      Object.keys(V.squares).forEach(function (q) { var o = occ[q] || ''; if ((V.squares[q].dataset.occ || '') !== o) { if (o) V.squares[q].dataset.occ = o; else delete V.squares[q].dataset.occ; } });
      Object.keys(V.units).forEach(function (id) {
        if (seen[id]) return;
        var u = V.units[id]; delete V.units[id];
        u.el.classList.add('gone'); u.hpw.classList.add('gone'); u.st.classList.add('gone');
        setTimeout(function () { if (u.el.parentNode) u.el.parentNode.removeChild(u.el); if (u.st.parentNode) u.st.parentNode.removeChild(u.st); }, 260);
      });
      // King under threat: a gold "!" bubble (no ring, no banner)
      var E = BC.engine;
      Object.keys(V.units).forEach(function (id) { V.units[id].hpw.classList.remove('peril'); });
      if (!state.over) ['p1', 'p2'].forEach(function (side) {
        try {
          if (E.perilFor(state, side).length) {
            var ks = E.kingSq(state, side), kp = ks && state.board[U().sqToIdx(ks, state.size)];
            if (kp && V.units[kp.id]) V.units[kp.id].hpw.classList.add('peril');
          }
        } catch (e) { /* skirmish boards without kings */ }
      });
      if (!V.focusSq || !V.squares[V.focusSq]) {
        var mine = null;
        for (var j = 0; j < state.board.length && !mine; j++) { var q = state.board[j]; if (q && q.side === V.bottom && q.cls === 'K') mine = U().idxToSq(j, state.size); }
        setFocusSq(mine || V.sqAt(0, V.N - 1), false);
      }
    };

    /** decorations: {sel, dots:[sq], targets:[{sq,pct,ko}], last:{from,to}, picks:[sq], selId} */
    V.decorate = function (d) {
      d = d || {};
      V.deco = d;
      Object.keys(V.squares).forEach(function (sq) {
        var s = V.squares[sq];
        s.classList.remove('t-sel', 't-target', 't-pick', 't-hint');
      });
      if (d.sel && V.squares[d.sel]) V.squares[d.sel].classList.add('t-sel');
      dotLayer.innerHTML = '';
      (d.dots || []).forEach(function (sq) { if (V.squares[sq]) { var dt = h('i.dot', { 'data-sq': sq }); dotLayer.appendChild(dt); } });
      positionDots();
      (d.picks || []).forEach(function (sq) { if (V.squares[sq]) V.squares[sq].classList.add('t-pick'); });
      (d.hint || []).forEach(function (sq) { if (V.squares[sq]) V.squares[sq].classList.add('t-hint'); });
      // targets + % chips
      var want = {};
      (d.targets || []).forEach(function (t) { want[t.sq] = t; if (V.squares[t.sq]) V.squares[t.sq].classList.add('t-target'); });
      Object.keys(V.chips).forEach(function (sq) {
        if (want[sq] && V.chips[sq].pct === want[sq].pct && V.chips[sq].ko === !!want[sq].ko) return;
        var c = V.chips[sq]; delete V.chips[sq]; if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
      });
      /* V52:speed (round 3) — all new chips go in first, then one measuring pass: positioning each right after its append
         forced a layout per chip (up to 6 in the select tap) */
      var fresh = [];
      Object.keys(want).forEach(function (sq) {
        if (V.chips[sq]) return;
        var t = want[sq];
        var c = { pct: t.pct, ko: !!t.ko, el: h('div.pct-chip', { 'data-testid': 'pct-chip', 'data-sq': sq }) };
        if (t.ko) c.el.appendChild(ui().icon('skull', 'ko'));
        var num = h('b', '0'); c.el.appendChild(num); c.el.appendChild(h('small', '%'));
        over.appendChild(c.el); V.chips[sq] = c; fresh.push([c, sq]);
        countUp(num, t.pct, 200);
      });
      var cw = fresh.map(function (f) { return f[0].el.offsetWidth; });
      fresh.forEach(function (f, i) { positionChip(f[0], f[1], cw[i]); });
      // V2 recovery rule: «recovering» on the attacker the selected piece may not strike back at this turn
      if (V.recovTag && V.recovTag.parentNode) V.recovTag.parentNode.removeChild(V.recovTag);
      V.recovTag = null;
      if (d.recov && V.squares[d.recov]) {
        var rt = h('div.pct-chip.recov-tag', { 'data-testid': 'recov-tag', 'data-sq': d.recov }, '💫 ' + ui().T('v2.tag.recover'));
        over.appendChild(rt); V.recovTag = rt; positionChip({ el: rt }, d.recov, rt.offsetWidth);
      }
      // last move tint (1,600 ms, then a 400 ms fade)
      var lk = d.last ? d.last.from + d.last.to + (d.lastAt || '') : '';
      if (lk !== V.lastKey) {
        V.lastKey = lk;
        /* V52:speed — the tint restarts by switching its animation name (t-alt), not by a forced reflow per square */
        V.lastAlt = !V.lastAlt;
        Object.keys(V.squares).forEach(function (sq) { V.squares[sq].classList.remove('t-last', 't-alt'); });
        if (d.last) [d.last.from, d.last.to].forEach(function (sq) {
          var s = V.squares[sq]; if (!s) return;
          s.classList.add('t-last'); if (V.lastAlt) s.classList.add('t-alt');
        });
      }
      Object.keys(V.units).forEach(function (id) {
        var u = V.units[id], bolt = !!(d.bolt && id === d.selId);
        u.el.classList.toggle('sel', id === d.selId);
        if (u.bolt !== bolt) { u.bolt = bolt; if (u.piece) badges(u, u.piece); }
      });
      if (V.tag && V.tag.pid) positionTag();
    };
    /** re-draw badges (view change: Hybrid shows 2, the others 3) */
    V.refreshBadges = function () { Object.keys(V.units).forEach(function (id) { var u = V.units[id]; u.bdgKey = null; if (u.piece) badges(u, u.piece); }); };
    function countUp(node, to, ms) {
      if (BC.app.reducedMotion() || BC.app.speed() === 'instant') { node.textContent = String(to); return; }
      var t0 = performance.now();
      (function step(t) {
        var k = Math.min(1, (t - t0) / ms);
        node.textContent = String(Math.round(to * k));
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }
    function positionDots() {
      Array.prototype.forEach.call(dotLayer.children, function (dt) {
        var p = V.xy(dt.dataset.sq);
        dt.style.transform = 'translate(' + (p.x + V.sq / 2) + 'px,' + (p.y + V.sq / 2) + 'px)';
      });
    }
    /* the % chip sits at the bottom-right of the target square, clear of the target's face */
    function positionChip(c, sq, w0) {
      var p = V.xy(sq), w = w0 || c.el.offsetWidth || 36;
      var x = Math.min(p.x + V.sq - w / 2 + 2, V.sq * V.N - w / 2);
      c.el.style.transform = 'translate(' + x + 'px,' + (p.y + V.sq * 0.5) + 'px)';
    }

    // ---------------------------------------------------------------- name tag (§6.2)
    /* the tag goes above the head, unless that would cover a move dot, a target or a % chip; then below the feet, then
       beside the figure. Ties prefer the spot that covers fewer troops. It never leaves the screen (8 px gutter). */
    function positionTag() {
      var t = V.tag, u = V.units[t.pid]; if (!u) { V.hideTag(); return; }
      var p = V.xy(u.sqName), figH = V.sq * (FIG_K[u.piece.cls] || 1.1), S = V.sq;
      /* V52:speed (round 3) — the tag's size and the board's rect are read once per showTag (its content changes there); the
         decorate pass that follows in the same tap reuses them instead of forcing a second layout */
      var fresh = t.mAt && performance.now() - t.mAt < 400 && t.mPid === t.pid;
      if (!fresh) { t.mW = t.el.offsetWidth || 100; t.mH = t.el.offsetHeight || 40; t.mBl = sqLayer.getBoundingClientRect(); t.mAt = performance.now(); t.mPid = t.pid; }
      var feet = p.y + S * 0.88, w = t.mW, th = t.mH;
      var cx = p.x + S / 2, bs = S * V.N;
      var cands = [
        { k: 'above', x: cx, y: feet - figH - 4, box: function (x, y) { return [x - w / 2, y - th, x + w / 2, y]; } },
        { k: 'below', x: cx, y: feet + S * 0.18, box: function (x, y) { return [x - w / 2, y, x + w / 2, y + th]; } },
        { k: 'side', x: cx + S / 2 + w / 2 + 2, y: feet - figH / 2, box: function (x, y) { return [x - w / 2, y - th / 2, x + w / 2, y + th / 2]; } },
        { k: 'side', x: cx - S / 2 - w / 2 - 2, y: feet - figH / 2, box: function (x, y) { return [x - w / 2, y - th / 2, x + w / 2, y + th / 2]; } }
      ];
      var gut = 8, bl = t.mBl, vw = (typeof window !== 'undefined' && window.innerWidth) || bs;
      var minX = Math.max(w / 2 - 6, w / 2 + gut - bl.left), maxX = Math.min(bs - w / 2 + 6, vw - bl.left - gut - w / 2);
      var keySq = {}, d = V.deco || {};
      (d.dots || []).forEach(function (q) { keySq[q] = 10; });
      (d.targets || []).forEach(function (q) { keySq[q.sq] = 10; });
      (d.hint || []).forEach(function (q) { keySq[q] = 10; });
      Object.keys(V.units).forEach(function (id) { if (id !== t.pid && keySq[V.units[id].sqName] == null) keySq[V.units[id].sqName] = 1; });
      function cost(bx) {
        var c = 0;
        if (bx[1] < -S * 0.25 || bx[3] > bs + S * 0.25) c += 6;            // off the board, top or bottom
        Object.keys(keySq).forEach(function (q) {
          var v = V.xy(q), m = S * 0.18;                                  // the middle of a square (dot, chip, face)
          var ix = Math.min(bx[2], v.x + S - m) - Math.max(bx[0], v.x + m), iy = Math.min(bx[3], v.y + S - m) - Math.max(bx[1], v.y + m * 0.2);
          if (ix > 0 && iy > 0) c += keySq[q];
        });
        return c;
      }
      var best = null;
      cands.forEach(function (c, i) {
        var x = Math.max(minX, Math.min(maxX, c.x));
        if (c.k === 'side' && Math.abs(x - c.x) > 4) return;                // no room beside it
        var sc = cost(c.box(x, c.y)) + i * 0.01;
        if (!best || sc < best.sc) best = { sc: sc, k: c.k, x: x, y: c.y };
      });
      t.el.classList.toggle('below', best.k === 'below');
      t.el.classList.toggle('side', best.k === 'side');
      t.el.style.transform = 'translate(' + best.x + 'px,' + best.y + 'px)';
    }
    V.showTag = function (pid, ms, tappable) {
      var u = V.units[pid]; if (!u) return;
      var ch = ui().charOf(u.piece, V.state);
      if (!V.tag) {
        V.tag = { el: h('button.name-tag', { type: 'button', 'data-testid': 'name-tag' }) };
        over.appendChild(V.tag.el);
        V.tag.el.addEventListener('click', function (e) { e.stopPropagation(); if (V.tagPassAt && Date.now() - V.tagPassAt < 800) return; if (Date.now() - (V.tag.shownAt || 0) < 400) return; if (opts.onTag && V.tag.pid) opts.onTag(V.tag.pid); });   // V51:debug — a tap passed through to the board (ui-input.js tagPass)
      }
      var t = V.tag; t.pid = pid;
      t.el.innerHTML = '';
      var pc = u.piece, role = h('span.nt-role', ui().T('cls.' + pc.cls) + (pc.leader && pc.cls !== 'K' ? ' · ' + ui().T('role.leader') : ''));
      var gl = h('span.nt-gly');
      if (BC.glyphs) BC.glyphs.put(gl, BC.glyphs.svg(pc.cls, ui().team(pc.side, V.state), 14));
      t.el.dataset.team = ui().team(pc.side, V.state);
      t.mAt = 0;                                       // V52:speed (round 3) — new content: positionTag measures it again
      t.el.appendChild(h('b.nt-name', ch.name));
      t.el.appendChild(h('span.nt-sub', gl, role, ui().hearts(pc.hp, pc.maxHp, 'nt-h')));
      t.el.setAttribute('aria-label', ch.name + ', ' + ui().T('cls.' + pc.cls) + ', ' + ui().T('sq.hearts', { hp: pc.hp, max: pc.maxHp }));
      positionTag();
      t.el.classList.toggle('tap', !!tappable);
      t.el.classList.remove('hide'); void t.el.offsetWidth; t.el.classList.add('on');
      t.shownAt = Date.now();                         // V51:debug — the click of the very tap that summoned the tag (it lands on the tag under the finger) never opens the card
      clearTimeout(V.tagTimer);
      if (ms) V.tagTimer = setTimeout(V.hideTag, ms);
    };
    V.hideTag = function () {
      clearTimeout(V.tagTimer);
      if (V.tag) { V.tag.el.classList.remove('on'); V.tag.pid = null; }
    };
    V.tagPid = function () { return V.tag && V.tag.el.classList.contains('on') ? V.tag.pid : null; };

    // ---------------------------------------------------------------- motion (§3.6)
    function dur(ms) { return Math.round(ms * BC.app.speedK()); }
    /** V52:speed — the board's motion from THE timing table (js/timing.js, Normal ms; dur() applies Fast) */
    function MT() { var t = BC.timing && BC.timing.NORMAL; return (t && t.move) || { hop: 150, hopStep: 8, hopMax: 165, knight: 165, land: 150, lift: 90, squash: 140, reducedFade: 120 }; }
    function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
    /** hop a unit from one square to another: arc + squash; resolves on landing */
    V.hop = function (id, from, to, o) {
      o = o || {};
      var u = V.units[id];
      var mt = MT();
      if (!u || dur(mt.hop) === 0) { if (u) { u.sqName = to; place(u); } if (u && o.sound !== false) moveSound(u, 0); return Promise.resolve(); }
      var a = V.xy(from), b = V.xy(to);
      var dist = Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r));
      var knight = u.piece && u.piece.cls === 'N';
      // V52:speed (owner: «долго фигура ходит»): 150–165 ms (was 380–540) — the same arc, landing squash and gait sound
      var ms = knight ? mt.knight : Math.min(mt.hopMax, mt.hop + mt.hopStep * Math.max(0, dist - 1));
      var arc = V.sq * (knight ? 0.6 : 0.35);
      if (BC.app.reducedMotion()) {
        u.sqName = to; place(u);
        if (o.sound !== false) moveSound(u, dur(mt.reducedFade));
        return settle(u.el.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: dur(mt.reducedFade) }), dur(mt.reducedFade));
      }
      u.el.style.zIndex = '40';
      var kf = [];
      for (var i = 0; i <= 10; i++) {
        var t = i / 10, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;   // V53: ease-in-out, a softer glide
        var x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e - arc * 4 * t * (1 - t);
        kf.push({ transform: 'translate(' + x + 'px,' + y + 'px)', offset: t });
      }
      u.sqName = to;
      var D = dur(ms);
      if (o.sound !== false) moveSound(u, D);
      // V7: the HP row rides along hidden — mid-arc it would cross the heads of the figures it passes (they share its row z)
      if (u.st) { u.st.animate(kf, { duration: D, easing: 'linear' }); u.st.classList.add('hopping'); }
      u.shadow.animate([{ transform: 'scale(1)' }, { transform: 'scale(.6)', opacity: 0.5 }, { transform: 'scale(1)' }], { duration: D });
      var an = u.el.animate(kf, { duration: D, easing: 'linear' });
      return settle(an, D).then(function () {
        if (u.st) u.st.classList.remove('hopping');
        place(u);
        u.img.animate([
          { transform: 'scale(1,1)' }, { transform: 'scale(1.10,.88)', offset: 0.36 }, { transform: 'scale(.97,1.04)', offset: 0.7 }, { transform: 'scale(1,1)' }
        ], { duration: dur(mt.land), easing: 'ease-out' });
      });
    };
    /** V51:debug — an animation's end, or its duration + 400 ms, whichever comes first: Animation.finished never settles while
        the document timeline is held (hidden tab, a frozen frame, an element pulled out mid-hop), and the ply waits on it */
    function settle(an, ms) {
      return new Promise(function (r) {
        var done = false, t = setTimeout(fin, (ms || 0) + 400);
        function fin() { if (done) return; done = true; clearTimeout(t); r(); }
        if (an && an.finished) an.finished.then(fin, fin); else fin();
      });
    }
    /** the gait cue starts with the slide; its landing falls at t = dur (V3 §6, core audio) */
    function moveSound(u, D) {
      var p = u.piece; if (!p) return;
      var ch = ui().charOf(p, V.state);
      BC.app.sound('move', { cls: p.cls, art: (p.art || '') + ' ' + (ch && ch.art || ''), army: ui().audioArmy(p), piece: p, dur: D, reduced: BC.app.reducedMotion() });
    }
    V.lift = function (id, on) {
      var u = V.units[id]; if (!u) return Promise.resolve();
      u.el.classList.toggle('lift', !!on);
      return BC.app.delay(on ? dur(MT().lift) : 0);
    };
    V.squash = function (id) {
      var u = V.units[id]; if (!u || BC.app.reducedMotion()) return;
      u.img.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.06,.9)' }, { transform: 'scale(1,1)' }], { duration: dur(MT().squash) || 1 });
    };
    V.pop = function (id) {
      var u = V.units[id]; if (!u || BC.app.reducedMotion()) return;
      u.fig.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    };
    V.flash = function (id) {
      var u = V.units[id]; if (!u) return;
      u.img.animate([{ filter: 'brightness(3)' }, { filter: 'brightness(1)' }], { duration: 260 });
    };
    V.hideUnit = function (id, on) { var u = V.units[id]; if (u) { u.el.classList.toggle('ghost', !!on); u.hpw.classList.toggle('ghost', !!on); u.st.classList.toggle('ghost', !!on); } };
    /** bounce the leader / courier markers once (match start, objective reminder) */
    V.pulseMarks = function () {
      Object.keys(V.units).forEach(function (id) {
        var u = V.units[id]; if (!u.markKind || BC.app.reducedMotion() || !u.mark.animate) return;
        u.mark.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.7) translateY(-6px)' }, { transform: 'scale(1)' }, { transform: 'scale(1.4) translateY(-3px)' }, { transform: 'scale(1)' }],
          { duration: 1100, easing: 'ease-out' });
      });
    };
    // ---------------------------------------------------------------- V5 on-board fights (js/ui-field.js) hooks
    /** V.anchor(idOrSq) → {x, y, sq, r, c, s}: the centre of the square's top edge in board px (the fx layer's frame) */
    V.anchor = function (k) {
      if (!k || !V.N) return null;
      var sq = V.units[k] ? V.units[k].sqName : (V.squares[k] ? k : null);
      if (!sq) return null;
      var p = V.xy(sq);
      return { x: p.x + V.sq / 2, y: p.y, sq: sq, r: p.r, c: p.c, s: V.sq };
    };
    /** the readiness-ring layer (real-time mode): under the troops, above the squares; made on first use */
    V.ringLayer = function () {
      if (!V.rings) { V.rings = h('div.b-rings', { 'aria-hidden': 'true' }); el.insertBefore(V.rings, unitLayer); }
      return V.rings;
    };
    /** the attack-lane layer (js/ui-field.js): lane tiles, the attacker's outline and the dark-red target square — under the
        troops (so the pieces stay readable on their tinted squares), above the squares; made on first use */
    V.laneLayer = function () {
      if (!V.lanes) { V.lanes = h('div.b-lanes', { 'aria-hidden': 'true' }); el.insertBefore(V.lanes, unitLayer); }
      return V.lanes;
    };
    /** a local hit-stop: the running animations of these units freeze for ms, then go on (other fights keep moving) */
    V.hitStop = function (ids, ms) {
      var an = [];
      (ids || []).forEach(function (id) {
        var u = V.units[id]; if (!u || !u.el.getAnimations) return;
        try { an = an.concat(u.el.getAnimations({ subtree: true })); } catch (e) { /* old engine */ }
      });
      an.forEach(function (a) { try { a.pause(); } catch (e) { /* finished */ } });
      setTimeout(function () { an.forEach(function (a) { try { if (a.playState === 'paused') a.play(); } catch (e) { /* gone */ } }); }, Math.max(0, ms || 0));
      return an.length;
    };
    /** redraw one unit from a state (default V.state) where it stands now — a fight ticks the hearts at its result beat */
    V.syncUnit = function (id, state) {
      var st = state || V.state, u = V.units[id]; if (!u || !st) return false;
      for (var i = 0; i < st.board.length; i++) { var p = st.board[i]; if (p && p.id === id) { updUnit(u, p, u.sqName || U().idxToSq(i, st.size), st); return true; } }
      return false;
    };
    V.unitHpw = function (id) { return V.units[id] ? V.units[id].hpw : null; };
    V.unitEl = function (id) { return V.units[id] ? V.units[id].el : null; };
    V.unitPiece = function (id) { return V.units[id] ? V.units[id].piece : null; };
    V.overlay = over;
    V.fxLayer = fxLayer;
    V.unitFig = function (id) { return V.units[id] ? V.units[id].fig : null; };
    V.unitSq = function (id) { return V.units[id] ? V.units[id].sqName : null; };
    V.destroy = function () { clearTimeout(V.tagTimer); if (el.parentNode) el.parentNode.removeChild(el); };
    return V;
  }

  return { board: { create: create, FIG_K: FIG_K } };
});
