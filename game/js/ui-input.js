/* ui-input.js — the tap grammar (REDESIGN.md §6.1). Tapping an attackable enemy attacks at once: no sheet,
   no confirm, no second tap. Long-press (450 ms) opens the character card. Cards: Boost / Instant / Pick (§2.3). */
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
  function cardOf(id) { return BC.data.card ? BC.data.card(id) : null; }
  /** Boost (strike) · Instant (no target) · Pick (own troop) */
  function cardKind(id) {
    var c = cardOf(id); if (!c) return 'instant';
    if (c.type === 'strike' || (c.target && c.target.kind === 'attack')) return 'boost';
    var k = c.target && c.target.kind;
    return (k === 'ownNonKing' || k === 'ownPiece' || k === 'ownWounded' || k === 'ownPawn') ? 'pick' : 'instant';
  }
  function boostFor(s, attacker) {
    var id = M().ui.card;
    if (!id || cardKind(id) !== 'boost') return null;
    var c = cardOf(id);
    if (c && c.target && c.target.attackerCls && c.target.attackerCls.indexOf(attacker.cls) < 0) return null;
    return id;
  }

  /** targets + dots for the selected square */
  function selection(s, sq) {
    var moves = E().legalMoves(s, sq) || [], att = pieceAt(s, sq), out = { dots: [], targets: [], moves: moves };
    moves.forEach(function (m) {
      if (m.type === 'attack') {
        var def = pieceAt(s, m.to), o = null, strike = boostFor(s, att);
        try { o = E().odds(s, sq, m.to, strike ? { strike: strike } : {}); } catch (e) { o = null; }
        var str = BC.data.CLASSES[att.cls].str;
        out.targets.push({ sq: m.to, pct: o ? Math.round(o.hit * 100) : 70, ko: !!(def && !def.armour && def.hp <= str) });
      } else out.dots.push(m.to);
    });
    return out;
  }

  /** attach to the match screen. scr = {board, openCard(pid), stage(pid), refresh(), cards} */
  function attach(scr) {
    var B = scr.board, el = B.el;
    var down = null, lpTimer = 0, lpFired = false;

    function tapAt(sq, unitId) {
      var m = M(), s = m.state;
      if (!s || s.over) return;
      var piece = sq ? pieceAt(s, sq) : null;
      if (!m.myTurn()) {
        if (piece) { B.showTag(piece.id, 2500, true); scr.stage(piece.id); A().sound('tap'); }
        return;
      }
      var me = s.turn, ui = m.ui;
      // Pick card: tap a tinted troop
      if (ui.cardMode === 'pick') {
        if (piece && piece.side === me && scr.cards && scr.cards.tryPick(sq)) return;
        scr.cards && scr.cards.cancel();
        if (!piece) return;
      }
      if (ui.sel) {
        var sel = selection(s, ui.sel), mv = sel.moves.filter(function (x) { return x.to === sq; })[0];
        if (mv) {
          var att = pieceAt(s, ui.sel);
          var action = mv.type === 'attack' ? { type: 'attack', from: ui.sel, to: sq } : { type: 'move', from: ui.sel, to: sq };
          if (mv.promo) action.promo = 'Q';
          if (mv.type === 'attack') { var st = boostFor(s, att); if (st) action.strike = st; }
          if (!m.guideAllows(action)) { nudge(sq); return; }
          if (mv.type !== 'attack' && ui.card && cardKind(ui.card) === 'boost' && scr.cards) scr.cards.cancel(true);
          B.hideTag();
          if (!m.act(action)) nudge(sq);
          return;
        }
        var selPiece = pieceAt(s, ui.sel);
        if (piece && selPiece && piece.id === selPiece.id) {
          /* desktop: the left stage already is the card, so a second click pulses it and puts the troop down;
             phone: a second tap opens the full character card */
          if (scr.desk && scr.desk()) { if (scr.pulseStage) scr.pulseStage(); deselect(); return; }
          scr.openCard(piece.id); return;
        }
      }
      if (piece && piece.side === me) { select(sq); return; }
      if (piece) {                           // an enemy we can't attack: name tag for 2.5 s
        B.showTag(piece.id, 2500, !m.ui.sel); scr.stage(piece.id); A().sound('tap');
        return;
      }
      deselect();
      if (ui.card && cardKind(ui.card) !== 'pick' && scr.cards) scr.cards.cancel();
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
      if (pr.hints.details < 3 && !guiding && !(scr.desk && scr.desk())) { pr.hints.details++; A().saveProgress(); if (scr.hint) scr.hint(BC.ui.T('hint.details')); }
      scr.refresh();
    }
    function deselect() {
      var m = M();
      if (!m.ui.sel) return;
      m.ui.sel = null; B.hideTag(); scr.refresh();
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
    function onDown(e) {
      if (e.button != null && e.button !== 0) return;
      if (e.target.closest && e.target.closest('.name-tag')) return;
      down = { x: e.clientX, y: e.clientY, t: Date.now(), r: resolve(e) };
      lpFired = false;
      clearTimeout(lpTimer);
      var r = down.r, s = M().state, p = r.sq && s ? pieceAt(s, r.sq) : null;
      if (p) lpTimer = setTimeout(function () { lpFired = true; A().haptic(15); scr.openCard(p.id); }, LONG_MS);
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

  return { input: { attach: attach, selection: selection, cardKind: cardKind, pieceAt: pieceAt } };
});
