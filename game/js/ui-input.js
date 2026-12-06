/* ui-input.js — the tap grammar (REDESIGN.md §6.1, docs/V3.md D6). Tapping an attackable enemy opens the battle screen
   at once (where ATTACK / ⚡ SPECIAL and HOLD live). Long-press (450 ms) or a second tap opens the character card. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  var LONG_MS = 450;
  function M() { return BC.match; }
  function E() { return BC.engine; }
  function A() { return BC.app; }

  function pieceAt(s, sq) { var i = BC.util.sqToIdx(sq, s.size); return i >= 0 ? s.board[i] : null; }

  /** targets + dots for the selected square; every % is the engine's own odds() (V3 §2.4: the shown % is the truth) */
  function selection(s, sq) {
    var moves = E().legalMoves(s, sq) || [], out = { dots: [], targets: [], moves: moves };
    moves.forEach(function (m) {
      if (m.type === 'attack') {
        var def = pieceAt(s, m.to), o = null;
        try { o = E().odds(s, sq, m.to, {}); } catch (e) { o = null; }
        if (o && o.v === 4) {             // V4 §3.4: the board chip = odds().headline (K.O.%, or Wound% on an armoured King)
          out.targets.push({ sq: m.to, pct: o.headline.value, ko: o.headline.kind === 'ko' });
          return;
        }
        var dmg = o && o.dmgDef != null ? o.dmgDef : 1;
        out.targets.push({ sq: m.to, pct: o ? Math.round(o.hit * 100) : 70, ko: !!(def && !def.armour && def.hp <= dmg) });
      } else out.dots.push(m.to);
    });
    // V2 recovery rule: the attacker this piece may not strike back at this turn gets a small «recovering» tag (no chip)
    var me = pieceAt(s, sq);
    if (me && me.recov != null) s.board.forEach(function (q, i) { if (q && q.id === me.recov) out.recov = BC.util.idxToSq(i, s.size); });
    if (s.m3 && BC.m3ui) BC.m3ui.extendSel(s, sq, out);      // V3 "Brawl": Rob / Recruit-only targets
    return out;
  }

  /** attach to the match screen. scr = {board, openCard(pid), stage(pid), refresh(), hint, desk, pulseStage} */
  function attach(scr) {
    var B = scr.board, el = B.el;
    var down = null, lpTimer = 0, lpFired = false;

    var lastTap = null;
    function tapAt(sq, unitId) {
      var m = M(), s = m.state;
      if (!s || s.over) return;
      var au = !!(s.m3 && BC.autoui && BC.autoui.active && BC.autoui.active());   // Hybrid Auto (ui-auto.js)
      if (au && BC.autoui.focusMode() && BC.autoui.tap(sq)) return;             // Focus mode: the pick
      // V3 round 7 (owner): a double tap on an ENEMY piece or an NPC opens its info card (own pieces: tap, then tap again)
      var now = Date.now(), dbl = lastTap && lastTap.sq === sq && now - lastTap.t < 450;
      lastTap = dbl ? null : { sq: sq, t: now };
      if (dbl && s.m3) {
        var pc = sq ? pieceAt(s, sq) : null;
        if (pc && (pc.npc || pc.side !== s.turn || (s.cfg && s.cfg.human && s.cfg.human.indexOf(pc.side) < 0))) { B.hideTag(); scr.openCard(pc.id); return; }
      }
      if (au && BC.autoui.tap(sq)) return;                     // Hybrid Auto: Go now on the ghost's square, the rally flag
      if (s.m3 && BC.m3ui && BC.m3ui.tap(sq)) return;          // V3 "Brawl": spell aim, drop squares, the action fan, the promotion pick
      var piece = sq ? pieceAt(s, sq) : null;
      if (au && piece && !m.isHuman(piece.side) && !(m.ui && m.ui.sel)) { B.hideTag(); scr.openCard(piece.id); return; }   // Hybrid Auto: one tap on an enemy → its card (🎯 Target)
      if (!m.myTurn()) {
        if (piece) { B.showTag(piece.id, 2500, true); scr.stage(piece.id); A().sound('tap'); }
        return;
      }
      var me = s.turn, ui = m.ui;
      if (ui.sel) {
        var sel = selection(s, ui.sel), mv = sel.moves.filter(function (x) { return x.to === sq; })[0];
        if (mv) {
          var action = mv.type === 'attack' ? { type: 'attack', from: ui.sel, to: sq } : { type: 'move', from: ui.sel, to: sq };
          if (mv.promo) action.promo = 'Q';
          if (!m.guideAllows(action)) { nudge(sq); return; }
          B.hideTag();
          if (!m.act(action)) nudge(sq);
          return;
        }
        var selPiece = pieceAt(s, ui.sel);
        if (piece && selPiece && piece.id === selPiece.id) {
          /* a second tap on the selected troop opens its character card (desktop: the left panel already shows it,
             so the card opens with the story button in reach) */
          scr.openCard(piece.id); return;
        }
      }
      if (piece && piece.side === me) { select(sq); return; }
      if (piece) {                           // an enemy we can't attack: name tag for 2.5 s
        B.showTag(piece.id, 2500, !m.ui.sel); scr.stage(piece.id); A().sound('tap');
        return;
      }
      deselect();
    }
    function select(sq) {
      var m = M(), s = m.state, p = pieceAt(s, sq);
      if (m.guide && m.guide.step() && m.guide.step().wait && m.guide.step().wait.select && m.guide.step().wait.select !== sq) { nudge(sq); return; }
      m.ui.sel = sq;
      // a YOUR TURN stamp still on screen gets out of the way of the move dots
      Array.prototype.forEach.call(document.querySelectorAll('.stamp.turn'), function (x) { if (x.parentNode) x.parentNode.removeChild(x); });
      A().sound('select', { army: BC.ui.audioArmy(p), piece: p }); A().haptic(8);
      B.pop(p.id);
      var guiding = !!(m.guide && m.guide.step());
      if (!guiding) B.showTag(p.id, 0);            // the guided steps keep the board clean: dot + hand only
      scr.stage(p.id);
      m.guideSelect(sq);
      var pr = A().progress;
      pr.hints.details = pr.hints.details || 0;
      if (pr.hints.details < 3 && !guiding && !(scr.desk && scr.desk())) { pr.hints.details++; A().saveProgress(); if (scr.hint) scr.hint(BC.ui.T('hint.details'), 1800, B.xy(sq).y > B.sq * 3.5 ? 'top' : ''); }   // away from the troop's name tag
      scr.refresh(true);                           // V52:speed (round 3) — decorations only (the state is unchanged)
    }
    function deselect() {
      var m = M();
      if (!m.ui.sel) return;
      m.ui.sel = null; B.hideTag(); scr.refresh(true);
    }
    function nudge(sq) {
      A().haptic([20, 40, 20]);
      var s = sq && B.squares[sq]; if (s && s.animate) s.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(.85)' }, { filter: 'brightness(1)' }], { duration: 200 });
    }

    /** the square a tap means: a troop standing on the square under the finger wins, then a legal destination there,
        then a troop whose overflowing figure was hit (a head poking into an empty square), then the square itself */
    function resolve(e) {
      var sqUnder = B.sqFromPoint(e.clientX, e.clientY);
      var unitEl = e.target && e.target.closest ? e.target.closest('.unit') : null;
      var unitId = unitEl ? unitEl.dataset.id : null;
      var m = M(), s = m.state;
      if (s && sqUnder && pieceAt(s, sqUnder)) return { sq: sqUnder, unit: pieceAt(s, sqUnder).id };
      if (s && m.ui.sel && sqUnder) {
        var legal = (E().legalMoves(s, m.ui.sel) || []).some(function (x) { return x.to === sqUnder; });
        if (legal) return { sq: sqUnder, unit: null };
      }
      if (unitId && B.units[unitId]) return { sq: B.units[unitId].sqName, unit: unitId };
      return { sq: sqUnder, unit: null };
    }
    function tagPass(e) {
      var m = M(), s = m.state;
      if (!s || !m.myTurn() || !B.sqFromPoint) return false;
      var sq = B.sqFromPoint(e.clientX, e.clientY), p = sq ? pieceAt(s, sq) : null;
      if (!sq || (B.tagPid && p && p.id === B.tagPid())) return false;
      if (p && p.side === s.turn) return true;
      return !!(m.ui.sel && (E().legalMoves(s, m.ui.sel) || []).some(function (x) { return x.to === sq; }));
    }
    function onDown(e) {
      if (e.button != null && e.button !== 0) return;
      if (e.target.closest && e.target.closest('.name-tag')) {
        /* V51:debug — a tappable name tag (shown for 2.5 s when a troop is tapped during the rival's turn) floats over the
           squares above its troop. On my turn a finger that lands on one of my troops (or a legal destination) under the
           tag means the board: select / move instead of opening the tagged troop's card ("can't select pieces"). */
        if (!tagPass(e)) return;
        B.tagPassAt = Date.now();
      }
      down = { x: e.clientX, y: e.clientY, t: Date.now(), r: resolve(e) };
      lpFired = false;
      clearTimeout(lpTimer);
      var r = down.r, s = M().state, p = r.sq && s ? pieceAt(s, r.sq) : null;
      /* V51:debug — on a busy main thread (a slow phone mid-animation) a quick tap's pointerup can sit in the queue past
         LONG_MS: the timer then fired first and opened the troop's card instead of selecting it. The press counts as long
         only if, one task later (queued input runs first), the finger is still down. */
      var d0 = down;
      if (p) lpTimer = setTimeout(function () { lpTimer = setTimeout(function () { if (down !== d0) return; lpFired = true; A().haptic(15); scr.openCard(p.id); }, 0); }, LONG_MS);
    }
    function onMove(e) { if (down && (Math.abs(e.clientX - down.x) > 12 || Math.abs(e.clientY - down.y) > 12)) clearTimeout(lpTimer); }
    function onUp(e) {
      clearTimeout(lpTimer);
      if (!down) return;
      var d = down; down = null;
      if (lpFired) return;
      if (Math.abs(e.clientX - d.x) > 16 || Math.abs(e.clientY - d.y) > 16) return;
      tapAt(d.r.sq, d.r.unit);
    }
    function onCancel() { clearTimeout(lpTimer); down = null; }
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    return {
      tapAt: tapAt, select: select, deselect: deselect, nudge: nudge,
      detach: function () {
        clearTimeout(lpTimer);
        el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onCancel);
      }
    };
  }

  return { input: { attach: attach, selection: selection, pieceAt: pieceAt } };
});
