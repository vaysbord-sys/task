/* ui-input.js — pointer state machine (tap / drag / long-press) + keyboard cursor & typed notation (BUILD_SPEC §10.3).
   IDLE → PRESSED → (TAP | DRAGGING | LONGPRESS). It turns gestures into intents on BC.match; it never decides a rule:
   legality comes from engine.legalMoves / canPlay / legalActions. */
(function (root, factory) {
  var api = factory(root.BC || (typeof require === 'function' ? requireAll() : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
  function requireAll() {
    var bc = {};
    ['./util.js', './rng.js', './data.js', './data-campaign.js', './engine.js', './cards.js', './ai.js', './campaign.js']
      .forEach(function (p) { try { Object.assign(bc, require(p)); } catch (e) { /* later files */ } });
    return bc;
  }
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function M() { return BC.match; }
  function E() { return BC.engine; }
  function A() { return BC.app; }
  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  var COMMIT_GUARD = 300, LONGPRESS = 450, DRAG_PX = 6, LP_SLOP = 8;

  // ------------------------------------------------------------------ helpers over the live state
  function st() { return M().state; }
  function ui() { return M().ui; }
  function pieceAt(sq) { var s = st(); if (!s || !sq) return null; var i = BC.util.sqToIdx(sq, s.size); return i >= 0 ? s.board[i] : null; }
  function mine(p) { return !!(p && st() && p.side === st().turn && M().isHuman(p.side)); }
  function canAct() { return M().myTurn(); }
  function refresh() { M().refresh(); }

  // ------------------------------------------------------------------ selection
  function select(sq) {
    var s = st(), u = ui(), p = pieceAt(sq);
    clearTarget();
    if (!p) { u.sel = null; u.moves = []; u.odds = {}; refresh(); return; }
    u.sel = sq;
    u.inspect = null;
    u.moves = (canAct() && mine(p)) ? E().legalMoves(s, sq) : [];
    if (s.pending && s.pending.sq !== sq) u.moves = [];
    if (u.armedStrike) {          // an armed Strike only shows the attacks it can modify
      var c = BC.data.card(u.armedStrike);
      if (c && c.target.attackerCls && c.target.attackerCls.indexOf(p.cls) < 0) u.moves = u.moves.filter(function (m) { return m.type !== 'attack'; });
    }
    u.odds = {};
    u.moves.forEach(function (m) {
      if (m.type === 'attack') { try { u.odds[m.to] = E().odds(s, sq, m.to); } catch (e) { /* none */ } }
    });
    A().sound('pick'); A().haptic('select');
    refresh();
  }
  function deselect() { var u = ui(); u.sel = null; u.moves = []; u.odds = {}; clearTarget(); u.promo = null; refresh(); }
  function clearTarget() { var u = ui(); u.target = null; u.strike = null; u.fate = false; u.keypad = null; u.promoPick = null; if (u.mode === 'keypad') u.mode = 'idle'; }
  function moveTo(sq) { var u = ui(); return (u.moves || []).find(function (m) { return m.to === sq; }) || null; }

  function openStrike(sq) {
    var u = ui();
    u.target = sq; u.targetAt = now(); u.fate = false; u.inspect = null;
    A().clearToasts();                                   // the sheet itself now explains the attack
    u.strike = null;
    if (u.armedStrike) {
      var a = pieceAt(u.sel), c = BC.data.card(u.armedStrike);
      if (a && c && (!c.target.attackerCls || c.target.attackerCls.indexOf(a.cls) >= 0)) u.strike = u.armedStrike;
    }
    A().sound('tap'); A().haptic('select');
    refresh();
  }
  function attackAction() {
    var u = ui(), m = moveTo(u.target);
    if (!u.sel || !u.target || !m || m.type !== 'attack') return null;
    var a = { type: 'attack', from: u.sel, to: u.target };
    if (u.strike) a.strike = u.strike;
    if (u.fate) a.fate = true;
    if (m.promo) a.promo = u.promoPick === 'N' ? 'N' : 'Q';         // chosen on the strike sheet (GDD §3.5: Queen or Knight on arrival by kill)
    return a;
  }
  /** ATTACK (button, second tap on the target, Space/Enter) */
  function commitAttack() {
    var u = ui();
    if (!canAct()) return false;
    var a = attackAction(); if (!a) return false;
    if (st().cfg.dice === 'table') { openKeypad(a); return true; }
    A().sound('tap');
    return M().act(a);
  }
  function openKeypad(action) {
    var u = ui(), o = null;
    try { o = E().odds(st(), action.from, action.to, { strike: action.strike, fate: action.fate }); } catch (e) { /* none */ }
    u.mode = 'keypad';
    u.keypad = { action: action, odds: o, faces: [], need: o && o.advantage ? 2 : 1 };
    refresh();
  }
  function keypadFace(f) {
    var u = ui(); if (!u.keypad) return;
    u.keypad.faces.push(f);
    if (u.keypad.faces.length < u.keypad.need) { refresh(); return; }
    var a = Object.assign({}, u.keypad.action);
    if (a.type === 'attack') { a.face = u.keypad.faces[0]; if (u.keypad.need > 1) a.face2 = u.keypad.faces[1]; }
    else a.faces = u.keypad.faces.slice();
    u.keypad = null; u.mode = 'idle';
    M().act(a);
  }

  function doMove(m) {
    var u = ui();
    if (m.promo) { u.promo = { from: u.sel, to: m.to }; refresh(); return; }
    A().sound('place'); A().haptic('move');
    M().act({ type: 'move', from: u.sel, to: m.to });
  }
  function promote(cls) {
    var u = ui(); if (!u.promo) return;
    var p = u.promo; u.promo = null;
    M().act({ type: 'move', from: p.from, to: p.to, promo: cls === 'N' ? 'N' : 'Q' });
  }

  // ------------------------------------------------------------------ the TAP rule (§10.3)
  function tap(sq) {
    var s = st(), u = ui(); if (!s || !sq) return;
    if (u.mode === 'keypad') return;
    if (u.mode === 'card' || u.mode === 'commander') { cardPick(sq); return; }
    if (u.mode === 'rest') {
      if ((u.cands || []).indexOf(sq) >= 0) { endMode(); M().act({ type: 'rest', sq: sq }); }
      else { endMode(); tap(sq); }
      return;
    }
    if (u.promo) { u.promo = null; refresh(); return; }
    var p = pieceAt(sq), m = moveTo(sq);
    if (u.target && sq === u.target) {
      if (now() - u.targetAt >= COMMIT_GUARD) commitAttack();
      return;                                          // a fast double tap never rolls (§12.3 check 7)
    }
    if (m && m.type === 'attack' && canAct()) { openStrike(sq); return; }
    if (m && canAct()) { doMove(m); return; }
    if (p && mine(p) && p.exhausted && p.turncoat && canAct()) {     // GDD §3.11: the turncoat cannot act on the turn he defects
      deselect(); A().toast('Turncoat · can\'t act this turn'); A().haptic('illegal'); return;
    }
    if (p && mine(p)) { if (u.sel === sq && !u.target) deselect(); else select(sq); return; }
    if (p) { u.sel = null; u.moves = []; u.odds = {}; clearTarget(); inspect(sq); return; }
    if (u.inspect) u.inspect = null;
    deselect();
  }
  function inspect(sq) {
    var u = ui(), p = pieceAt(sq);
    if (!p) return;
    u.inspect = sq;
    A().haptic('select');
    refresh();
  }
  function closeAll() {
    var u = ui();
    if (u.shortcuts) { u.shortcuts = false; refresh(); return true; }
    if (u.menu) { u.menu = false; refresh(); return true; }
    if (u.log) { u.log = false; refresh(); return true; }
    if (u.mode !== 'idle') { endMode(); return true; }
    if (u.promo) { u.promo = null; refresh(); return true; }
    if (u.inspect) { u.inspect = null; refresh(); return true; }
    if (u.target) { clearTarget(); refresh(); return true; }
    if (u.armedStrike) { u.armedStrike = null; refresh(); return true; }
    if (u.sel) { deselect(); return true; }
    return false;
  }

  // ------------------------------------------------------------------ cards, Commander, Rest
  function cardTap(id) {
    var s = st(), u = ui();
    if (!s) return;
    if (!canAct()) { A().toast(M().busy ? 'Wait for the move to finish' : 'Not your turn'); A().haptic('illegal'); return 'shake'; }
    var r = E().canPlay(s, id);
    if (!r.ok) { A().toast(r.reason); A().haptic('illegal'); return 'shake'; }
    var c = BC.data.card(id);
    if (r.strike) {
      if (u.armedStrike === id) { u.armedStrike = null; if (u.strike === id) u.strike = null; refresh(); return; }
      u.armedStrike = id;
      if (u.target) {
        var a = pieceAt(u.sel);
        if (a && (!c.target.attackerCls || c.target.attackerCls.indexOf(a.cls) >= 0)) u.strike = id;
      } else {
        A().toast(A().progress.firstMatchCards > 0 ? c.name + ': ' + String(c.text).replace(/[.\s]+$/, '') + ' · choose an attack' : c.name + ' ready · choose an attack');
        if (u.sel) select(u.sel);
      }
      A().sound('tap');
      refresh();
      return;
    }
    beginTargeting('card', id, r.targets);
  }
  function commanderTap() {
    var s = st(), u = ui(); if (!s) return;
    var P = s.players[s.turn], T = BC.data.TIERS[s.cfg.tier] || {};
    if (!T.commander) { A().toast('Commander Powers unlock at Tier 3 · Legends'); return 'shake'; }
    if (!canAct()) { A().toast('Not your turn'); return 'shake'; }
    if (P.cpUsed) { A().toast('Commander Power already used'); return 'shake'; }
    if (P.cardPlayed) { A().toast('One card per turn'); return 'shake'; }
    var id = BC.data.ARMIES[P.army].commander, cost = BC.data.COMMANDERS[id].cost;
    if (P.spirit < cost) { A().toast('Needs ' + cost + ' ' + BC.data.ARMIES[P.army].spiritName); A().haptic('illegal'); return 'shake'; }
    var sets = BC.cards.COMMANDER_FX[id].targets(s, s.turn);
    if (!sets.length) { A().toast('No legal target'); return 'shake'; }
    beginTargeting('commander', id, sets);
  }
  function beginTargeting(kind, id, sets) {
    var u = ui();
    u.sel = null; u.moves = []; u.odds = {}; clearTarget(); u.inspect = null; u.armedStrike = null;
    u.mode = kind; u.card = id; u.sets = sets; u.picks = [];
    computeCands();
    A().sound('tap');
    refresh();
  }
  function sameSet(a, b) { if (a.length !== b.length) return false; return a.every(function (x) { return b.indexOf(x) >= 0; }); }
  function computeCands() {
    var u = ui(), picks = u.picks || [], cands = {};
    u.complete = null;
    var stormFlip = u.card === 'arrowStorm' && M().flipped();
    (u.sets || []).forEach(function (set) {
      if (!picks.every(function (q) { return set.indexOf(q) >= 0; })) return;
      if (sameSet(set, picks)) u.complete = set;
      set.forEach(function (q) { if (picks.indexOf(q) < 0) cands[stormFlip ? stormShift(q, 1) : q] = true; });
    });
    u.cands = Object.keys(cands);
    u.picksShown = stormFlip ? picks.map(function (q) { return stormShift(q, 1); }) : null;
    u.block = null;
    if (u.card === 'arrowStorm' && picks.length === 1) {
      var cr = BC.util.sqToCR(picks[0]);
      u.block = [[0, 0], [1, 0], [0, 1], [1, 1]].map(function (d) { return BC.util.crToSq(cr.c + d[0], cr.r + d[1]); });
    }
  }
  /** Arrow Storm anchors its 2×2 block on the board's lower-left (min file, min rank). When the view is flipped (you are P2),
   *  the square you tap is the block's on-screen lower-left, i.e. the board's upper-right corner: shift by one file and rank. */
  function stormShift(sq, d) { var cr = BC.util.sqToCR(sq); return BC.util.crToSq(cr.c + d, cr.r + d); }
  function cardPick(sq) {
    var u = ui();
    if (u.card === 'arrowStorm' && M().flipped()) {
      var a = stormShift(sq, -1), cr0 = BC.util.sqToCR(sq);
      if (cr0.c < 1 || cr0.r < 1) { A().haptic('illegal'); return; }
      if (u.picks.indexOf(a) >= 0) { u.picks = []; computeCands(); refresh(); return; }
      if (u.cands.indexOf(sq) < 0) { A().haptic('illegal'); return; }
      u.picks = [a]; computeCands(); A().sound('tap'); refresh(); return;
    }
    var at = u.picks.indexOf(sq);
    if (at >= 0) { u.picks.splice(at, 1); computeCands(); refresh(); return; }
    if (u.cands.indexOf(sq) < 0) { A().haptic('illegal'); return; }
    if (u.card === 'arrowStorm' || maxPicks() === 1) u.picks = [sq]; else u.picks.push(sq);
    computeCands();
    if (u.complete && !u.cands.length && u.card !== 'arrowStorm') { commitCard(); return; }
    A().sound('tap');
    refresh();
  }
  function maxPicks() { var u = ui(); return (u.sets || []).reduce(function (m, s) { return Math.max(m, s.length); }, 0); }
  function commitCard() {
    var u = ui(); if (!u.complete) { A().toast('Choose a target'); return; }
    var a = u.mode === 'commander' ? { type: 'commander', targets: u.complete.slice() } : { type: 'card', id: u.card, targets: u.complete.slice() };
    var tableRolls = st().cfg.dice === 'table' ? cardDice(a) : 0;
    endMode();
    if (tableRolls) { u.mode = 'keypad'; u.keypad = { action: a, odds: null, faces: [], need: tableRolls, card: a.id }; refresh(); return; }
    M().act(a);
  }
  /** how many d20s a card rolls (table dice keypad) — Teppō one; Arrow Storm one per enemy in the block */
  function cardDice(a) {
    var s = st();
    if (a.id === 'teppoVolley') return 1;
    if (a.id === 'arrowStorm') {
      var cr = BC.util.sqToCR(a.targets[0]), n = 0;
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (d) { var p = pieceAt(BC.util.crToSq(cr.c + d[0], cr.r + d[1])); if (p && p.side !== s.turn) n++; });
      return n;
    }
    return 0;
  }
  function endMode() { var u = ui(); u.mode = 'idle'; u.card = null; u.sets = null; u.picks = []; u.picksShown = null; u.cands = []; u.block = null; u.complete = null; refresh(); }
  function restTap() {
    var s = st(), u = ui(); if (!s) return;
    if (!canAct()) { A().toast('Not your turn'); return 'shake'; }
    if (s.pending) { A().toast('Finish the current action first'); return 'shake'; }
    var wounded = [];
    s.board.forEach(function (p, i) { if (p && p.side === s.turn && p.hp < p.maxHp) wounded.push(BC.util.idxToSq(i, s.size)); });
    if (!wounded.length) { A().toast('Rest heals a wounded piece · none are wounded'); return 'shake'; }
    if (u.sel && wounded.indexOf(u.sel) >= 0) { M().act({ type: 'rest', sq: u.sel }); return; }
    u.sel = null; u.moves = []; clearTarget(); u.inspect = null;
    u.mode = 'rest'; u.cands = wounded; u.picks = [];
    refresh();
  }
  function passTap() {
    if (!canAct()) return;
    M().act({ type: 'pass' });
  }
  function fateToggle() {
    var s = st(), u = ui(); if (!s || !u.target) return;
    var P = s.players[s.turn];
    if (!(BC.data.TIERS[s.cfg.tier] || {}).fate) { A().toast('Fate unlocks at Tier 2'); return; }
    if (P.fate < 1 && !u.fate) { A().toast('No Fate yet · a melee miss earns one'); return 'shake'; }
    u.fate = !u.fate; A().sound('tap'); refresh();
  }
  function strikePick(id) {
    var u = ui();
    u.strike = u.strike === id ? null : id;
    if (u.strike) u.armedStrike = id; else if (u.armedStrike === id) u.armedStrike = null;
    A().sound('tap'); refresh();
  }

  // ------------------------------------------------------------------ pointer state machine on the board
  function attach(view) {
    var board = view.board, bel = board.board;
    var P = null;                // {id, t0, x0, y0, sq, state:'pressed'|'drag', timer, ghost}
    bel.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    bel.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button > 0) return;
      A().firstGesture();
      if (M().busy) return;
      var promoBtn = e.target.closest && e.target.closest('[data-promo]');
      if (promoBtn) { e.preventDefault(); promote(promoBtn.getAttribute('data-promo')); return; }
      var sq = board.sqAt(e.clientX, e.clientY); if (!sq) return;
      try { bel.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ }
      P = { id: e.pointerId, t0: now(), x0: e.clientX, y0: e.clientY, sq: sq, state: 'pressed', touch: e.pointerType !== 'mouse' };
      P.timer = setTimeout(function () {
        if (P && P.state === 'pressed') { P.state = 'long'; inspect(sq); A().haptic('select'); }
      }, LONGPRESS);
    });
    bel.addEventListener('pointermove', function (e) {
      if (!P) { hover(view, e); return; }
      if (P.id !== e.pointerId) return;
      var dx = e.clientX - P.x0, dy = e.clientY - P.y0, dist = Math.sqrt(dx * dx + dy * dy);
      if (P.state === 'pressed' && dist > LP_SLOP) clearTimeout(P.timer);
      if (P.state === 'pressed' && dist > DRAG_PX) {
        var p = pieceAt(P.sq);
        if (p && mine(p) && canAct() && ui().mode === 'idle') {
          clearTimeout(P.timer);
          if (ui().sel !== P.sq) select(P.sq);
          P.state = 'drag'; P.ghost = startGhost(view, p, P.touch);
        } else if (dist > LP_SLOP) P.state = 'cancel';
      }
      if (P.state === 'drag' && P.ghost) { moveGhost(view, P.ghost, e.clientX, e.clientY - (P.touch ? 40 : 0)); dropMark(view, board.sqAt(e.clientX, e.clientY - (P.touch ? 40 : 0)), P.sq); }
    });
    function up(e) {
      if (!P || P.id !== e.pointerId) return;
      clearTimeout(P.timer);
      var p = P; P = null;
      if (p.state === 'pressed') { tap(p.sq); return; }
      if (p.state === 'drag') {
        dropMark(view, null);
        var drop = board.sqAt(e.clientX, e.clientY - (p.touch ? 40 : 0));
        var m = drop && moveTo(drop);
        endGhost(view, p.ghost, !!m && m.type !== 'attack');
        if (m && m.type === 'attack') { openStrike(drop); return; }      // a drag never rolls
        if (m) { doMove(m); return; }
        if (drop !== p.sq) { A().haptic('illegal'); A().sound('illegal'); shakeSq(view, drop); }
        refresh();
      }
    }
    bel.addEventListener('pointerup', up);
    bel.addEventListener('pointercancel', function (e) { dropMark(view, null); if (P && P.ghost) endGhost(view, P.ghost, false); P = null; refresh(); });
    bel.addEventListener('pointerleave', function () { if (!P && ui() && ui().hover) { ui().hover = null; } });
  }
  function hover(view, e) {
    if (e.pointerType !== 'mouse' || !view.isDesktop()) return;
    var sq = view.board.sqAt(e.clientX, e.clientY), u = ui();
    if (!u || sq === u.hover) return;
    u.hover = sq;
    var m = sq && moveTo(sq);
    if (m && m.type === 'attack' && canAct() && u.mode === 'idle' && u.target !== sq) openStrike(sq);
  }
  /** while dragging, the square that will receive the drop is ringed (gold if legal, red if not) */
  var dropSq = null;
  function dropMark(view, sq, from) {
    if (dropSq && view.board.sqByName[dropSq]) view.board.sqByName[dropSq].classList.remove('drop-ok', 'drop-bad');
    dropSq = null;
    if (!sq || sq === from) return;
    var el = view.board.sqByName[sq]; if (!el) return;
    el.classList.add(moveTo(sq) ? 'drop-ok' : 'drop-bad');
    dropSq = sq;
  }
  function startGhost(view, p, touch) {
    var t = view.board.tokenEl(p.id); if (!t) return null;
    var g = t.cloneNode(true);
    g.classList.add('ghost'); g.classList.remove('sel');
    g.style.removeProperty('--c'); g.style.removeProperty('--r');
    view.board.drag.appendChild(g);
    t.classList.add('lifted');
    A().sound('pick');
    return { g: g, t: t };
  }
  function moveGhost(view, ghost, x, y) {
    var r = view.board.board.getBoundingClientRect(), s = r.width / view.board.N;
    ghost.g.style.transform = 'translate(' + (x - r.left - s / 2).toFixed(1) + 'px,' + (y - r.top - s / 2).toFixed(1) + 'px)';
  }
  function endGhost(view, ghost, ok) {
    if (!ghost) return;
    ghost.t.classList.remove('lifted');
    if (ghost.g.parentNode) ghost.g.parentNode.removeChild(ghost.g);
    if (!ok) { ghost.t.classList.add('spring'); setTimeout(function () { ghost.t.classList.remove('spring'); }, 320); }
  }
  function shakeSq(view, sq) {
    var s = sq && view.board.sqByName[sq]; if (!s) return;
    s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake');
  }

  // ------------------------------------------------------------------ keyboard (match screen)
  var typed = '', typedAt = 0;
  function key(e) {
    var s = st(), u = ui(); if (!s || !u) return false;
    var k = e.key;
    if (k === 'Escape') return closeAll();
    if (M().busy && BC.fx && BC.fx.busy && BC.fx.busy()) { BC.fx.skip(); return true; }
    if (u.mode === 'keypad' && /^[0-9]$/.test(k)) return false;
    if (/^Arrow/.test(k)) { moveCursor(k); return true; }
    if (k === 'Enter' || k === ' ') {
      if (u.target && (k === ' ' || !u.cursor || u.cursor === u.target)) { if (now() - u.targetAt >= 120) commitAttack(); return true; }
      if (u.mode === 'card' || u.mode === 'commander') { if (u.cursor && u.cands.indexOf(u.cursor) >= 0) cardPick(u.cursor); else if (u.complete) commitCard(); return true; }
      if (u.cursor) { tap(u.cursor); if (u.target === u.cursor) u.targetAt = now() - COMMIT_GUARD; return true; }
      return false;
    }
    var lowerK = k.toLowerCase();
    if (/^[1-4]$/.test(k)) {
      var hand = s.players[s.turn].hand, id = hand[+k - 1];
      if (id && M().isHuman(s.turn)) { if (u.target && BC.data.card(id).type === 'strike') strikePick(id); else cardTap(id); }
      return true;
    }
    if (HOTKEYS[lowerK]) { HOTKEYS[lowerK](); return true; }
    if (k === '?') { u.shortcuts = !u.shortcuts; refresh(); return true; }
    return false;
  }
  var HOTKEYS = {
    f: function () { fateToggle(); },
    r: function () { restTap(); },
    c: function () { commanderTap(); },
    i: function () { var u = ui(), q = u.cursor || u.sel || u.target; if (q && pieceAt(q)) inspect(q); },
    t: function () { var u = ui(); u.threat = !u.threat; u.threatAuto = false; A().toast(u.threat ? 'Threat view on' : 'Threat view off'); refresh(); },
    l: function () { var u = ui(); u.log = !u.log; refresh(); },
    z: function () { M().doUndo(); },
    m: function () { A().toggleMute(); }
  };
  // letters that are also hotkeys (f, r, c, l, …) start notation only when followed by a digit:
  // the first letter is buffered; a following digit completes a square, anything else runs the hotkey.
  function moveCursor(k) {
    var s = st(), u = ui(), N = s.size;
    if (!u.cursor) { u.cursor = u.sel || E().kingSq(s, M().bottomSide()) || 'a1'; refresh(); return; }
    var cr = BC.util.sqToCR(u.cursor), flip = M().flipped();
    var dc = 0, dr = 0;
    if (k === 'ArrowLeft') dc = -1; if (k === 'ArrowRight') dc = 1; if (k === 'ArrowUp') dr = 1; if (k === 'ArrowDown') dr = -1;
    if (flip) { dc = -dc; dr = -dr; }
    var c = Math.max(0, Math.min(N - 1, cr.c + dc)), r = Math.max(0, Math.min(N - 1, cr.r + dr));
    u.cursor = BC.util.crToSq(c, r);
    refresh();
  }
  function keyNotation(e) {
    // pre-filter used by the match screen: handles "letter then digit" before hotkeys run
    var s = st(); if (!s) return false;
    var k = e.key;
    if (/^[a-h]$/i.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey && k.toLowerCase().charCodeAt(0) - 97 < s.size) {
      if (typed && now() - typedAt < 1500 && HOTKEYS[typed]) HOTKEYS[typed]();
      typed = k.toLowerCase(); typedAt = now();
      return true;
    }
    if (/^[1-9]$/.test(k) && typed && now() - typedAt < 1500) {
      var sq = typed + k; typed = '';
      var u = ui();
      if (BC.util.sqToIdx(sq, s.size) >= 0) {
        u.cursor = sq;
        if (u.mode === 'card' || u.mode === 'commander') cardPick(sq);
        else { tap(sq); if (u.target === sq) u.targetAt = now() - COMMIT_GUARD; }
        refresh();
      }
      return true;
    }
    if (typed && now() - typedAt < 1500) {
      var t = typed; typed = '';
      if (HOTKEYS[t]) HOTKEYS[t]();
    }
    typed = '';
    return false;
  }
  /** flush a pending single letter (e.g. "t" typed alone) after a short pause */
  function tick() {
    if (typed && now() - typedAt > 650) { var t = typed; typed = ''; if (HOTKEYS[t]) HOTKEYS[t](); }
  }

  return { input: {
    attach: attach, tap: tap, select: select, deselect: deselect, openStrike: openStrike, commitAttack: commitAttack,
    attackAction: attackAction, cardTap: cardTap, commanderTap: commanderTap, commitCard: commitCard, endMode: endMode,
    restTap: restTap, passTap: passTap, fateToggle: fateToggle, strikePick: strikePick, keypadFace: keypadFace, promote: promote,
    inspect: inspect, closeAll: closeAll, key: function (e) { if (keyNotation(e)) return true; return key(e); }, tick: tick,
    clearTarget: clearTarget, COMMIT_GUARD: COMMIT_GUARD
  } };
});
