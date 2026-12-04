/* TIMURAJI · Battle Chess — ui-v2.js (BC.v2ui): the V2 screens and readouts (docs/V2-mechanics.md §5, §6, §8).
 *   BC.v2ui.run(host, state, prelude, done) → layer   the General's gifts (each human side in prelude.sides), the AI side's
 *        gifts (E.autoGifts), then the Kings' roll (prelude.roll) → done({gifts:{p1, p2}, first}). host = the match root.
 *   BC.v2ui.badgeKinds(p) → [[kind, n], …]    pure: the badges under a V2 piece (rank, sword, shield, pips, grit, stand, banner)
 *   BC.v2ui.badgesEl(p, cls?) → element       tiny icons (board units, battle plates, the gifts board)
 *   BC.v2ui.linesOf(lines, side) → [{kind, label, value, txt}]   pure: the V2 breakdown lines, labelled in the UI language
 *   BC.v2ui.quipKey(seed, first) → 'kr.qN'    pure
 *   BC.v2ui.notesOf(events, nameOf?) → [{kind, id, sq, text, big}]   pure: the growth events of one ply as on-screen notices (§3–§4, §7)
 *   BC.v2ui.cardOf(piece, state, data?) → {atk, def, rank, xp, next, …}   pure: the numbers the V2 character card shows (§1, §3)
 *   BC.v2ui.skillGain(op) → 'gain' | 'nobf' | 'none' | null   pure: what an available class skill adds over a plain strike
 * Loads after ui-fx.js (d20 visuals); without a DOM only the pure helpers are used (tests). */
(function (root, factory) {
  var api = factory(root.BC || (root.BC = {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC.v2ui = api;
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function E() { return BC.engine; }
  function T(k, v) { return BC.ui && BC.ui.T ? BC.ui.T(k, v) : (BC.t ? BC.t(k, v) : k); }
  function h() { return ui().h.apply(null, arguments); }
  function reduced() { try { return !!(A() && A().reducedMotion && A().reducedMotion()); } catch (e) { return false; } }
  function speedK() { try { return A().speedK(); } catch (e) { return 1; } }

  var GIFT_KEYS = ['sword1', 'shield1', 'sword2', 'shield2'];
  var LINE_ATT = ['rank', 'gift', 'grit', 'wounds', 'fame', 'cornered'];
  var LINE_DEF = ['def', 'pips', 'stand', 'banner', 'spear', 'cap', 'exposed'];

  // ================================================================== pure helpers
  /** the badges a V2 piece shows (§8), in display order; [] for a V1 piece */
  function badgeKinds(p) {
    if (!p || p.xp === undefined) return [];
    var out = [], miss = p.maxHp && p.hp > 0 ? p.maxHp - p.hp : 0;
    // 2026-12-04 (owner): the V1-style emoji badges — 🩸 per missing heart, ⭐ per rank («⭐4» beyond 3); no rank chevrons
    if (miss > 0) out.push(['blood', miss]);
    if (p.rank) out.push(['stars', p.rank]);
    if (p.recov != null) out.push(['recover', 1]);
    if (p.sword) out.push(['sword', 1]);
    if (p.shield) out.push(['shield', 1]);
    if (p.pips) out.push(['pips', Math.min(3, p.pips)]);
    if (p.grit) out.push(['grit', p.grit]);
    if (p.lsReady) out.push(['stand', 1]);
    if (p.banner) out.push(['banner', 1]);
    return out;
  }
  /** V2 breakdown lines (odds().atk.lines / def.lines, combat event lines.att / lines.def) → labelled chips; side 'att' | 'def'.
   *  Only the V2 kinds the readout explains (§3–§4, §7); the King's DEF +2 shows as «DEF +2». */
  function linesOf(lines, side, m3) {
    var want = side === 'def' ? LINE_DEF : LINE_ATT, out = [];
    (lines || []).forEach(function (l) {
      if (!l || !l.value || (!m3 && want.indexOf(l.kind) < 0)) return;
      var label = m3 ? T('m3.line.' + l.kind) : 'm3.line.' + l.kind;          // V3 round 3: every V3 line (Rank +N first)
      if (label === 'm3.line.' + l.kind) label = T('v2.line.' + l.kind);
      if (label === 'v2.line.' + l.kind) label = l.label || l.kind;
      var v = l.value, sign = side === 'def' && !m3 ? (l.kind === 'exposed' || l.kind === 'cap' ? (v < 0 ? '−' : '+') : '+') : (v < 0 ? '−' : '+');
      out.push({ kind: l.kind, label: label, value: v, txt: label + ' ' + sign + Math.abs(v), num: sign + Math.abs(v), up: side === 'def' ? v < 0 : v > 0 });
    });
    return out;
  }
  function quipKey(seed, first) { return 'kr.q' + (1 + ((((seed >>> 0) ^ (first === 'p2' ? 0x5A : 0)) >>> 0) % 6)); }
  function r1(n) { return String(Math.round((n || 0) * 10) / 10); }
  /** V2 (docs/V2-mechanics.md §3–§4, §7): the growth events of a ply (engine 'rank', 'fame', 'slayer', 'pips', 'lastStand2',
   *  'banner') → notices. big = a line for the bubble over the board (fame, Slayer, Last stand, Banner); the rest float. */
  function notesOf(events, nameOf) {
    var out = [];
    (events || []).forEach(function (ev) {
      if (!ev) return;
      if (typeof nameOf === 'function') {               // the UI's names (RU / EN), not the engine's English log names
        ev = Object.assign({}, ev);
        var nm = ev.id ? nameOf(ev.id) : null, vn = ev.of ? nameOf(ev.of) : null;
        if (nm) ev.name = nm;
        if (vn) ev.victim = vn;
      }
      if (ev.t === 'rank') out.push({ kind: 'rank', id: ev.id, sq: ev.sq, text: starsText(Math.min(ev.rank, 9)) + ' ' + T(rankTitleKey(ev.rank)), big: false });
      else if (ev.t === 'legendQueen') out.push({ kind: 'queen', id: ev.id, sq: ev.sq, text: T('v2.ev.queen', { name: ev.name || '' }), big: true });
      else if (ev.t === 'recover') out.push({ kind: 'recover', id: ev.id, sq: ev.sq, text: '💫 ' + T('v2.ev.recover'), big: false });
      else if (ev.t === 'fame') out.push({ kind: 'fame', id: ev.id, sq: ev.sq, text: T('v2.ev.fame', { name: ev.name || '' }), big: true });
      else if (ev.t === 'slayer') out.push({ kind: 'slayer', id: ev.id, sq: ev.sq, text: T('v2.ev.slayer', { name: ev.name || '', victim: ev.victim || '', xp: r1(ev.xp) }), big: true });
      else if (ev.t === 'pips' && ev.delta) out.push({ kind: ev.delta > 0 ? 'pip' : 'crack', id: ev.id, sq: ev.sq, text: T(ev.delta > 0 ? 'v2.ev.pip' : 'v2.ev.crack'), big: false });
      else if (ev.t === 'lastStand2') out.push({ kind: 'stand', id: ev.id, sq: ev.sq, text: T('v2.ev.stand', { name: ev.name || '' }), big: true });
      else if (ev.t === 'banner') out.push({ kind: 'banner', id: ev.id, sq: (ev.squares || [])[0], squares: (ev.squares || []).slice(), text: T('v2.ev.banner', { n: (ev.squares || []).length }), big: true });
    });
    return out;
  }
  /** V2 §1, §3: the character card's numbers for a V2 piece (null for V1): attack = rank (gift sword included), defence = class
   *  DEF + armour pips (+ Banner / Last stand while they last) up to the cap, XP towards the next rank */
  function cardOf(p, state, Dx) {
    if (!p || p.xp === undefined) return null;
    var D = Dx || BC.data || {}, C2 = D.COMBAT_V2 || { CLS: {}, DEF_CAP: 3, BANNER: 1, STAND: 2, rankXp: function (r) { return r; } };
    var base = (C2.CLS[p.cls] || { def: 0, hp: 3 }), rank = p.rank || 0;
    var dRaw = (base.def || 0) + (p.pips || 0) + (p.banner ? C2.BANNER : 0) + (p.lsReady ? C2.STAND : 0);
    var sk = (D.SKILLS_V2 || {})[p.cls] || null, used = !!(sk && state && state.players && state.players[p.side] && state.players[p.side].sk2 && state.players[p.side].sk2[p.cls]);
    return { atk: rank, def: Math.min(C2.DEF_CAP, dRaw), rank: rank, xp: Math.round((p.xp || 0) * 10) / 10, next: C2.rankXp(rank + 1),
      pips: p.pips || 0, sword: !!p.sword, shield: !!p.shield, fame: !!p.fame, exposed: !!p.exposed, grit: p.grit || 0, skill: sk, used: used };
  }
  /** V2 §7: an available class skill that changes nothing here (Ram / Charge on a 1-❤ target …) must not burn its one use */
  function skillGain(op) {
    if (!op || op.slot !== 'skill' || !op.available || !op.delta) return null;
    var d = op.delta, e = 0.0005;
    if (d.ko > e || d.wound > e) return 'gain';
    if (d.backfire < -e) return 'nobf';
    return 'none';
  }

  // ================================================================== badge icons (§8)
  var NS = 'http://www.w3.org/2000/svg';
  var P_SHIELD = 'M12 2.2 20.2 5.4v6.1c0 5-3.5 8.8-8.2 10.3-4.7-1.5-8.2-5.3-8.2-10.3V5.4z';
  var P_SWORD = 'M19.8 2.5h1.7v1.7L10.9 14.8l-1.7-1.7zM6.4 13.4l4.2 4.2-1.4 1.4-1.3-1.3-2.6 2.6.6.6-1.4 1.4-2.6-2.6 1.4-1.4.6.6 2.6-2.6-1.3-1.3z';
  var P_EMBER = 'M12.6 1.8c.6 3.6 5.9 6 5.9 12a6.5 6.5 0 0 1-13 0c0-3.2 1.8-5.2 3-7 .1 2 1 3.2 2.2 3.6-.4-3.4.3-6.2 1.9-8.6z';
  var P_FLAG = 'M5 2.5h2v19H5zm3 1.2h11.5l-3 4.3 3 4.3H8z';
  var P_HEART = 'M12 21.2s-7.6-4.6-9.6-9.3C1.1 8.7 3.1 4.8 6.7 4.8c2 0 3.4 1.1 4.3 2.6h2c.9-1.5 2.3-2.6 4.3-2.6 3.6 0 5.6 3.9 4.3 7.1-2 4.7-9.6 9.3-9.6 9.3z';
  function svgEl(inner, vb) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', vb || '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    s.innerHTML = inner;
    return s;
  }
  function chevrons(n) {
    var ys = n === 1 ? [8] : n === 2 ? [4.5, 11.5] : [1.5, 8, 14.5], d = '';
    ys.forEach(function (y) { d += 'M2.5 ' + (y + 6.5) + 'L12 ' + y + 'l9.5 6.5v3.6L12 ' + (y + 3.6) + 'l-9.5 6.5z'; });
    return '<path class="ch" d="' + d + '"/>';
  }
  /** one badge icon: rank (1–3 chevrons, ★n beyond), sword / shield gifts, armour pips, grit ember, last stand, banner */
  /** ⭐ per rank, «⭐4» beyond 3; 🩸 per missing heart (2 at most on a 3 ❤ piece, «🩸3» beyond) */
  function starsText(n) { return n <= 0 ? '' : (n <= 3 ? new Array(n + 1).join('⭐') : '⭐' + n); }
  function bloodText(n) { return n <= 0 ? '' : (n <= 2 ? new Array(n + 1).join('🩸') : '🩸' + n); }
  /** 'rank.tN' — the rank title key (1 Battle-tested … 5+ Immortal of History) */
  function rankTitleKey(r) { return r > 0 ? 'rank.t' + Math.min(5, r) : null; }
  function badgeIcon(kind, n) {
    var el = h('span.v2b.k-' + kind, { 'data-kind': kind, 'data-n': String(n) });
    if (kind === 'stars' || kind === 'blood' || kind === 'recover') {
      el.classList.add('emo');
      el.appendChild(h('b', kind === 'stars' ? starsText(n) : kind === 'blood' ? bloodText(n) : '💫'));
      el.setAttribute('title', kind === 'stars' ? T(rankTitleKey(n)) : kind === 'blood' ? T('v2.badge.blood', { n: n }) : T('v2.tag.recover'));
      return el;
    }
    if (kind === 'rank') {
      if (n <= 3) el.appendChild(svgEl(chevrons(n)));
      else { el.classList.add('wide'); el.appendChild(h('b', '★' + n)); }
    } else if (kind === 'sword') el.appendChild(svgEl('<circle class="bg" cx="12" cy="12" r="11"/><path class="fg" transform="translate(2.4 2.4) scale(.8)" d="' + P_SWORD + '"/>'));
    else if (kind === 'shield') el.appendChild(svgEl('<circle class="bg" cx="12" cy="12" r="11"/><path class="fg" transform="translate(3.6 3.4) scale(.7)" d="' + P_SHIELD + '"/>'));
    else if (kind === 'pips') {
      el.classList.add('n' + n);
      var w = 9 * n + 3, inner = '';
      for (var i = 0; i < n; i++) inner += '<path class="pp" transform="translate(' + (i * 9) + ' 0) scale(.5)" d="' + P_SHIELD + '"/>';
      el.appendChild(svgEl(inner, '0 0 ' + w + ' 12'));
    } else if (kind === 'grit') el.appendChild(svgEl('<path class="em" d="' + P_EMBER + '"/><path class="em2" transform="translate(6 9) scale(.5)" d="' + P_EMBER + '"/>'));
    else if (kind === 'stand') el.appendChild(svgEl('<path class="ht" d="' + P_HEART + '"/>'));
    else if (kind === 'banner') el.appendChild(svgEl('<path class="fl" d="' + P_FLAG + '"/>'));
    var tk = { rank: 'v2.badge.rank', sword: 'v2.badge.sword', shield: 'v2.badge.shield', pips: 'v2.badge.pips', grit: 'v2.badge.grit', stand: 'v2.badge.stand', banner: 'v2.badge.banner' }[kind];
    if (tk) el.setAttribute('title', T(tk, { n: n }));
    return el;
  }
  /** V2 §3–§4: a breakdown line's icon (compact readouts on short phones): the same marks as the badges where there is one */
  var P_CROWN = 'M3 8l4.5 3.5L12 4l4.5 7.5L21 8l-2 11H5z', P_SPEAR = 'M12 1.5l2.6 6h-1.7V22h-1.8V7.5H9.4z';
  function lineIcon(kind) {
    var el = h('span.v2b.k-' + kind);
    if (kind === 'rank') el.appendChild(svgEl(chevrons(1)));
    else if (kind === 'gift') return badgeIcon('sword', 1);
    else if (kind === 'grit') return badgeIcon('grit', 1);
    else if (kind === 'pips') return badgeIcon('pips', 1);
    else if (kind === 'stand') return badgeIcon('stand', 1);
    else if (kind === 'banner') return badgeIcon('banner', 1);
    else if (kind === 'wounds') el.appendChild(svgEl('<path class="wd" d="' + P_HEART + '"/><path class="wx" d="M12.6 6.5l-2 4 2.4 1.6-2 4.4"/>'));
    else if (kind === 'fame') el.appendChild(svgEl('<path class="ch" d="M12 2.2l2.9 6.2 6.8.7-5.1 4.6 1.5 6.7L12 17l-6.1 3.4 1.5-6.7L2.3 9.1l6.8-.7z"/>'));
    else if (kind === 'cornered') el.appendChild(svgEl('<path class="ch" d="' + P_CROWN + '"/>'));
    else if (kind === 'spear') el.appendChild(svgEl('<path class="ch" d="' + P_SPEAR + '"/>'));
    else if (kind === 'def' || kind === 'cap') el.appendChild(svgEl('<path class="pp" transform="scale(1)" d="' + P_SHIELD + '"/>'));
    else if (kind === 'exposed') el.appendChild(svgEl('<path class="xo" d="' + P_SHIELD + '"/><path class="xx" d="M5 19L19 5"/>'));
    return el;
  }
  /** the badge strip of a V2 piece (null for V1 or nothing to show) */
  function badgesEl(p, cls) {
    var kinds = badgeKinds(p);
    if (!kinds.length) return null;
    var row = h('span.v2bs' + (cls ? '.' + cls : ''), { 'data-testid': 'v2-badges' });
    kinds.forEach(function (k) { row.appendChild(badgeIcon(k[0], k[1])); });
    row.setAttribute('aria-label', kinds.map(function (k) { return k[0] + (k[1] > 1 ? ' ' + k[1] : ''); }).join(', '));
    return row;
  }
  /** a key that changes whenever the badges (or the aura) would */
  function badgeKey(p) { return p && p.xp !== undefined ? badgeKinds(p).map(function (k) { return k[0] + k[1]; }).join(',') + (p.fame ? '|f' : '') + (p.exposed ? '|x' : '') : ''; }

  // ================================================================== the prelude (§5 gifts, §6 the Kings' roll)
  function layer(host, cls, testid) {
    var el = h('div.v2-layer.' + cls, { 'data-testid': testid, role: 'dialog', 'aria-modal': 'true' });
    if (reduced()) el.classList.add('rm');
    host.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('in'); });
    return el;
  }
  function closeLayer(el) {
    if (!el) return;
    el.classList.remove('in'); el.classList.add('out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, reduced() || !speedK() ? 0 : 220);
  }
  function backBtn(onBack) {
    var b = h('button.ibtn.v2-back', { type: 'button', 'aria-label': T('btn.back'), title: T('btn.back'), 'data-testid': 'v2-back' }, ui().icon('back'));
    b.addEventListener('click', function () { A().sound('tap'); onBack(); });
    return b;
  }
  function leave() {
    var M = BC.match;
    if (M) { M.prelude = null; M.state = null; }
    A().go('hub', {}, { replace: true });
  }

  /** run the whole prelude on `host` (the match screen root); calls done({gifts, first}) once */
  function run(host, state, P, done) {
    var gifts = { p1: null, p2: null }, holder = h('div.v2-host');
    host.appendChild(holder);
    var steps = (P.sides || []).slice();
    function next() {
      if (!holder.isConnected) return;
      var side = steps.shift();
      if (side) { giftsScreen(holder, state, side, P, function (g) { gifts[side] = g; next(); }); return; }
      (P.ai || []).forEach(function (sd) {
        try {
          var g = E().autoGifts(state, sd, (state.cfg.seed ^ 0xA1) >>> 0);
          if (E().giftsValid(state, sd, g).ok) gifts[sd] = g;
        } catch (e) { console.warn(e); }
      });
      if (!P.roll) { finish(state.first || 'p1'); return; }
      rollScreen(holder, state, function (first) { finish(first); });
    }
    function finish(first) {
      if (holder.parentNode) holder.parentNode.removeChild(holder);
      done({ gifts: gifts.p1 || gifts.p2 ? gifts : null, first: first });
    }
    next();
    return holder;
  }

  // ---------------------------------------------------------------- the General's gifts (§5)
  function giftsScreen(host, state, side, P, done) {
    var L = layer(host, 'gf-layer', 'gifts');
    L.dataset.side = side;
    var M = BC.match, hot = state.cfg.human.length > 1;
    var tm = ui().team(side, state), army = state.players[side].army;
    L.dataset.team = tm;
    var N = state.size, flip = side === 'p2';                  // the giver's own half, seen from the giver's side
    var rows = [], files = [];
    for (var r = 3; r >= 0; r--) rows.push(flip ? N - 1 - r : r);
    for (var c = 0; c < N; c++) files.push(flip ? N - 1 - c : c);
    var placed = { sword1: null, shield1: null, sword2: null, shield2: null }, armed = null, rndN = 0;
    var targets = {};
    GIFT_KEYS.forEach(function (k) { targets[k] = E().giftTargets(state, side, k); });

    var who = h('div.gf-who.stroke-sm', { 'data-team': tm }, hot ? T('gf.player', { n: side === 'p1' ? 1 : 2, army: ui().armyLabel(army) }) : ui().armyLabel(army));
    var head = h('div.gf-head', who, h('h2.gf-title.stroke', T('gf.title')), h('p.gf-sub', T('gf.sub')));
    var board = h('div.gf-board', { 'data-testid': 'gift-board', 'data-team': tm });
    var cells = {};
    rows.forEach(function (rr, ri) {
      files.forEach(function (cc, ci) {
        var sq = BC.util.idxToSq(rr * N + cc, N), p = state.board[rr * N + cc];
        var cell = h('button.gf-sq' + (((rr + cc) % 2) ? '.lt' : '.dk'), { type: 'button', 'data-sq': sq, 'data-testid': 'gsq-' + sq, style: { '--r': ri, '--c': ci }, tabindex: p && p.side === side ? '0' : '-1' });
        if (p && p.side === side) {
          var ch = ui().charOf(p, state);
          cell.dataset.cls = p.cls; cell.dataset.id = p.id;
          cell.setAttribute('aria-label', ch.name + ' · ' + T('cls.' + p.cls));
          var fig = h('span.gf-fig', h('img', { src: ch.art, alt: '', draggable: 'false', decoding: 'async' }));
          if (ch.mirror !== flip) fig.classList.add('mirror');
          var gly = h('span.gf-gly', { 'data-team': tm });
          if (BC.glyphs) BC.glyphs.put(gly, BC.glyphs.svg(p.cls, tm));
          cell.appendChild(fig); cell.appendChild(gly); cell.appendChild(h('span.gf-bd'));
        } else cell.disabled = true;
        cells[sq] = cell;
        board.appendChild(cell);
      });
    });
    var tray = h('div.gf-tray', { 'data-testid': 'gift-tray', role: 'group', 'aria-label': T('gf.title') });
    var toks = {};
    GIFT_KEYS.forEach(function (k) {
      var isSword = k.indexOf('sword') === 0, cat = k.slice(-1);
      var glyphs = h('span.gt-cls');
      (cat === '1' ? ['P'] : ['R', 'B', 'N']).forEach(function (cl) { var g = h('i'); if (BC.glyphs) BC.glyphs.put(g, BC.glyphs.svg(cl, tm)); glyphs.appendChild(g); });
      var t = h('button.gf-tok.' + (isSword ? 'sword' : 'shield'), { type: 'button', 'data-key': k, 'data-testid': 'gift-' + k, 'aria-label': T('gf.' + k), title: T('gf.' + k) + ' — ' + T(isSword ? 'gf.sword' : 'gf.shield') },
        h('span.gt-flag', ui().icon(isSword ? 'sword' : 'shield'), glyphs), h('span.gt-cap', T('gf.cat' + cat)), h('span.gt-ok', ui().icon('check')));
      toks[k] = t; tray.appendChild(t);
    });
    var hint = h('div.gf-hint', { 'aria-live': 'polite', 'data-testid': 'gift-hint' }, T('gf.hint'));
    var bRnd = ui().btn('dark', T('gf.random'), function () { randomise(); }, { 'data-testid': 'gift-random', class: 'gf-rnd' });
    var bGo = ui().btn('orange', T('gf.go'), function () { go(); }, { 'data-testid': 'gift-go', class: 'gf-go' });
    var wrap = h('div.gf-wrap', head, board, tray, hint, h('div.gf-act', bRnd, bGo));
    L.appendChild(wrap);
    L.appendChild(backBtn(function () { closeLayer(L); leave(); }));

    function keyName(k) { return T('gf.' + k); }
    function pieceById(id) { var q = null; state.board.forEach(function (x) { if (x && x.id === id) q = x; }); return q; }
    function sqOfId(id) { var i = -1; state.board.forEach(function (x, j) { if (x && x.id === id) i = j; }); return i < 0 ? null : BC.util.idxToSq(i, N); }
    function render(pop) {
      Object.keys(cells).forEach(function (sq) {
        var cell = cells[sq], id = cell.dataset.id; if (!id) return;
        var bd = cell.querySelector('.gf-bd'); bd.innerHTML = '';
        var sw = placed.sword1 === id || placed.sword2 === id, sh = placed.shield1 === id || placed.shield2 === id;
        if (sw) bd.appendChild(badgeIcon('sword', 1));
        if (sh) bd.appendChild(badgeIcon('shield', 1));
        cell.classList.toggle('gifted', sw || sh);
        if (pop === id && !reduced() && bd.animate) bd.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.35)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 280, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      });
      var left = 0;
      GIFT_KEYS.forEach(function (k) {
        toks[k].classList.toggle('done', !!placed[k]);
        toks[k].classList.toggle('armed', armed === k);
        toks[k].setAttribute('aria-pressed', String(armed === k));
        if (!placed[k]) left++;
      });
      bGo.disabled = left > 0; bGo.classList.toggle('off', left > 0);
      L.dataset.left = String(left);
      if (!armed) hint.textContent = left ? (left === 4 ? T('gf.hint') : T('gf.left', { n: left })) : T('gf.ready');
    }
    function glow(k) {
      Object.keys(cells).forEach(function (sq) { cells[sq].classList.toggle('ok', !!k && targets[k].indexOf(sq) >= 0); cells[sq].classList.remove('hov'); });
      L.classList.toggle('arming', !!k);
    }
    function arm(k) {
      armed = armed === k ? null : k;
      glow(armed);
      if (armed) hint.textContent = T(armed.indexOf('sword') === 0 ? 'gf.sword' : 'gf.shield');
      render();
    }
    function place(k, sq) {
      var cell = cells[sq];
      if (!cell || targets[k].indexOf(sq) < 0) return false;
      placed[k] = cell.dataset.id;
      armed = null; glow(null);
      A().sound('superArm', { type: 'aim' }); A().haptic(15);
      render(cell.dataset.id);
      var p = pieceById(cell.dataset.id);
      // the fourth gift: the ready line, not the last placement (V2 §5)
      hint.textContent = GIFT_KEYS.every(function (x) { return placed[x]; }) ? T('gf.ready') : T('gf.placed', { gift: keyName(k), name: p ? ui().charOf(p, state).name : sq });
      return true;
    }
    function refuse(cell) {
      A().sound('illegal');
      hint.textContent = T('gf.bad');
      if (cell && !reduced() && cell.animate) cell.animate([{ translate: '0 0' }, { translate: '-5px 0' }, { translate: '5px 0' }, { translate: '0 0' }], { duration: 220 });
    }
    function randomise() {
      // V2 (docs/V2-mechanics.md §5): each side gets its own draw (one seed for both mirrored P1's placement for P2)
      var g = E().randomGifts(state, side, ((state.cfg.seed >>> 0) + 7919 * (++rndN) + (side === 'p2' ? 0x2545F49 : 0)) >>> 0);
      GIFT_KEYS.forEach(function (k) { placed[k] = g[k]; });
      armed = null; glow(null);
      A().sound('dieThrow', { role: 'att' });
      render();
      if (!reduced()) Object.keys(cells).forEach(function (sq) { var bd = cells[sq].querySelector('.gf-bd'); if (bd && bd.children.length && bd.animate) bd.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.34,1.56,.64,1)' }); });
    }
    function go() {
      if (GIFT_KEYS.some(function (k) { return !placed[k]; })) return;
      var g = {}; GIFT_KEYS.forEach(function (k) { g[k] = placed[k]; });
      if (!E().giftsValid(state, side, g).ok) { refuse(null); return; }
      A().sound('crown');
      cleanup(); closeLayer(L);
      done(g);
    }
    // ---- tap fallback (mouse, touch, keyboard): banner, then troop
    GIFT_KEYS.forEach(function (k) {
      toks[k].addEventListener('click', function (e) { if (drag.justDropped) { e.preventDefault(); return; } A().sound('tap'); arm(k); });
    });
    Object.keys(cells).forEach(function (sq) {
      cells[sq].addEventListener('click', function () {
        if (drag.justDropped) return;
        var cell = cells[sq];
        if (armed) { if (!place(armed, sq)) refuse(cell); return; }
        // nothing armed: tapping a gifted troop picks its gift back up (then tap another troop to move it)
        var id = cell.dataset.id, k = GIFT_KEYS.filter(function (x) { return placed[x] === id; })[0];
        if (k) { A().sound('tap'); placed[k] = null; render(); arm(k); }
      });
    });
    // ---- drag-and-drop with pointer events (touch + mouse); valid troops glow, a drop elsewhere bounces back
    var drag = { k: null, id: null, ghost: null, x0: 0, y0: 0, on: false, hov: null, justDropped: false };
    function cellAt(x, y) {
      var el = document.elementFromPoint(x, y);
      return el && el.closest ? el.closest('.gf-sq') : null;
    }
    function onDown(e) {
      var t = e.currentTarget, k = t.dataset.key;
      if (e.button != null && e.button > 0) return;
      drag.k = k; drag.id = e.pointerId; drag.x0 = e.clientX; drag.y0 = e.clientY; drag.on = false; drag.src = t;
      try { t.setPointerCapture(e.pointerId); } catch (er) { /* old browsers */ }
    }
    function startDrag(e) {
      drag.on = true;
      var r = drag.src.getBoundingClientRect();
      var g = h('div.gf-ghost.' + (drag.k.indexOf('sword') === 0 ? 'sword' : 'shield'), { 'data-team': tm, 'data-testid': 'gift-ghost' }, ui().icon(drag.k.indexOf('sword') === 0 ? 'sword' : 'shield'));
      g.style.left = '0px'; g.style.top = '0px';
      drag.home = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      L.appendChild(g); drag.ghost = g;
      if (placed[drag.k]) { placed[drag.k] = null; render(); }
      armed = null; glow(drag.k); drag.src.classList.add('lifted');
      moveGhost(e.clientX, e.clientY);
      A().sound('tap');
    }
    function moveGhost(x, y) {
      var lr = L.getBoundingClientRect();
      drag.ghost.style.transform = 'translate(' + Math.round(x - lr.left) + 'px,' + Math.round(y - lr.top - 18) + 'px) translate(-50%,-50%)';
    }
    function onMove(e) {
      if (drag.id !== e.pointerId || !drag.k) return;
      if (!drag.on) { if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) < 8) return; startDrag(e); }
      e.preventDefault();
      moveGhost(e.clientX, e.clientY);
      var c = cellAt(e.clientX, e.clientY - 18);
      if (drag.hov && drag.hov !== c) drag.hov.classList.remove('hov');
      drag.hov = c; if (c) c.classList.add('hov');
    }
    function onUp(e) {
      if (drag.id !== e.pointerId || !drag.k) return;
      var k = drag.k, was = drag.on, g = drag.ghost;
      drag.k = null; drag.id = null; drag.on = false;
      if (drag.src) drag.src.classList.remove('lifted');
      if (drag.hov) drag.hov.classList.remove('hov');
      if (!was) return;                                       // a tap: the click handler arms the banner
      drag.justDropped = true; setTimeout(function () { drag.justDropped = false; }, 60);
      var c = e.type === 'pointercancel' ? null : cellAt(e.clientX, e.clientY - 18);
      if (c && place(k, c.dataset.sq)) { if (g && g.parentNode) g.parentNode.removeChild(g); drag.ghost = null; return; }
      // bounce back to the banner
      glow(null); render(); if (c && c.dataset.sq) refuse(c);
      var lr = L.getBoundingClientRect(), hx = drag.home.x - lr.left, hy = drag.home.y - lr.top;
      if (g && g.animate && !reduced()) {
        var a = g.animate([{ transform: g.style.transform }, { transform: 'translate(' + Math.round(hx) + 'px,' + Math.round(hy) + 'px) translate(-50%,-50%) scale(.6)' }], { duration: 260, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'forwards' });
        a.onfinish = function () { if (g.parentNode) g.parentNode.removeChild(g); };
      } else if (g && g.parentNode) g.parentNode.removeChild(g);
      drag.ghost = null;
    }
    GIFT_KEYS.forEach(function (k) {
      toks[k].addEventListener('pointerdown', onDown);
      toks[k].addEventListener('pointermove', onMove);
      toks[k].addEventListener('pointerup', onUp);
      toks[k].addEventListener('pointercancel', onUp);
    });
    function onKey(e) {
      if (!L.isConnected) { cleanup(); return; }
      if (e.key === 'Escape' && armed) { e.preventDefault(); e.stopPropagation(); arm(armed); }
    }
    document.addEventListener('keydown', onKey, true);
    function cleanup() { document.removeEventListener('keydown', onKey, true); }
    render();
    // test hooks (Playwright): place / random / state
    L._api = { place: function (k, sq) { return place(k, sq); }, random: randomise, placed: function () { return Object.assign({}, placed); }, go: go, sqOf: sqOfId };
    if (M && M.state === state) L.dataset.ready = '1';
    return L;
  }

  // ---------------------------------------------------------------- the Kings' roll (§6)
  function rollScreen(host, state, done) {
    var L = layer(host, 'kr-layer', 'kings-roll');
    var M = BC.match, bottom = M && M.bottomSide ? M.bottomSide() : 'p1', top = bottom === 'p1' ? 'p2' : 'p1';
    var hot = state.cfg.human.length > 1;
    var res = E().firstRoll(state.cfg.seed);
    var k = speedK(), rm = reduced(), desk = window.innerWidth >= 1000 && window.innerHeight >= 600;
    var dieSize = desk ? 96 : (window.innerHeight <= 700 ? 64 : 76);
    function kingOf(side) { var q = null; state.board.forEach(function (x) { if (x && x.side === side && x.cls === 'K') q = x; }); return q; }
    var cols = {};
    [bottom, top].forEach(function (side, i) {
      var kp = kingOf(side), tm = ui().team(side, state), ch = kp ? ui().charOf(kp, state) : { art: '', name: '' };
      var die = BC.d20 ? BC.d20.create({ size: dieSize, team: tm, testid: 'kr-die-' + side }) : null;
      var face = h('div.kr-face', h('img', { src: ch.art, alt: '', draggable: 'false' }));
      if ((i === 1) !== !!ch.mirror) face.classList.add('mirror');
      var who = (hot ? '' : (side === bottom ? T('kr.you') + ' · ' : '')) + ui().armyLabel(state.players[side].army);
      var col = h('div.kr-col.' + (i === 0 ? 'c-you' : 'c-foe'), { 'data-team': tm, 'data-side': side, 'data-testid': 'kr-' + side },
        h('div.kr-quip.stroke-sm', ''), face, h('div.kr-name.stroke-sm', ch.name), h('div.kr-army', who), h('div.kr-die', die ? die.el : null), h('div.kr-num.stroke', ''));
      cols[side] = { el: col, die: die, num: col.querySelector('.kr-num'), quip: col.querySelector('.kr-quip') };
      if (die) die.show(20);
    });
    var line = h('div.kr-line.stroke', { 'data-testid': 'kr-line', 'aria-live': 'polite' }, '');
    var bGo = ui().btn('orange', T('gf.go'), function () { end(); }, { 'data-testid': 'kr-go', class: 'kr-go' });
    bGo.style.visibility = 'hidden';
    L.appendChild(h('div.kr-wrap', h('h2.kr-title.stroke', T('kr.title')), h('p.kr-sub', T('kr.sub')),
      h('div.kr-duel', cols[bottom].el, h('div.kr-vs.stroke', 'VS'), cols[top].el), line, bGo));
    L.appendChild(backBtn(function () { finished = true; clearTimeout(autoT); closeLayer(L); leave(); }));
    var finished = false, autoT = 0, i0 = 0;
    function throwOnce() {
      if (finished || !L.isConnected) return;
      var pair = res.rolls[i0], last = i0 === res.rolls.length - 1;
      [bottom, top].forEach(function (s) { cols[s].num.textContent = ''; cols[s].el.classList.remove('win', 'lose'); });
      line.textContent = '';
      A().sound('dieThrow', { role: 'att' });
      var ps = [bottom, top].map(function (s, j) {
        var f = pair[s === 'p1' ? 0 : 1], C = cols[s];
        if (!C.die || !k) { if (C.die) C.die.show(f); return Promise.resolve(); }
        return C.die.roll({ face: f, seed: ((state.cfg.seed >>> 0) ^ (i0 * 977) ^ (j * 131)) >>> 0, k: 0.62 * k, reduced: rm,
          onBounce: function (n) { if (j === 0) A().sound('dieClack', { k: n }); } });
      });
      Promise.all(ps).then(function () {
        if (finished || !L.isConnected) return;
        A().sound('land'); A().haptic(25);
        [bottom, top].forEach(function (s) { cols[s].num.textContent = String(pair[s === 'p1' ? 0 : 1]); });
        if (!last) {
          line.textContent = T('kr.tie');
          setTimeout(function () { i0++; throwOnce(); }, k ? 900 * k : 0);
          return;
        }
        var w = res.first, l = w === 'p1' ? 'p2' : 'p1';
        cols[w].el.classList.add('win'); cols[l].el.classList.add('lose');
        cols[w].quip.textContent = T(quipKey(state.cfg.seed, w));
        cols[w].quip.classList.add('on');
        line.textContent = T('kr.first', { army: ui().armyLabel(state.players[w].army) });
        L.dataset.first = w;
        A().sound('crown');
        bGo.style.visibility = '';
        autoT = setTimeout(end, k ? 2600 : 0);
      });
    }
    function end() {
      if (finished) return;
      finished = true; clearTimeout(autoT);
      closeLayer(L);
      done(res.first);
    }
    L.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('.v2-back, .kr-go')) return;
      if (L.dataset.first) end();
      else [bottom, top].forEach(function (s) { if (cols[s].die) cols[s].die.snap(); });
    });
    setTimeout(throwOnce, k ? 350 * k : 0);
    L._api = { end: end, res: res };
    return L;
  }

  return { starsText: starsText, bloodText: bloodText, rankTitleKey: rankTitleKey, run: run, badgeKinds: badgeKinds, badgesEl: badgesEl, badgeIcon: badgeIcon, badgeKey: badgeKey, linesOf: linesOf, quipKey: quipKey,
    lineIcon: lineIcon, notesOf: notesOf, cardOf: cardOf, skillGain: skillGain, GIFT_KEYS: GIFT_KEYS, LINE_ATT: LINE_ATT, LINE_DEF: LINE_DEF };
});
