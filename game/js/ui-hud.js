/* ui-hud.js — the match screen (REDESIGN.md §4.5, §4.6, §4.10, §6.3, §2.3) and the character card.
   Phone: opponent banner · big board · player banner · hand + Spirit. Desktop: left stage (last tapped troop) ·
   720 px board · right column (banners, 2×2 hand). No Chronicle, no army grid, no small print. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function A() { return BC.app; }
  function M() { return BC.match; }
  function ui() { return BC.ui; }
  function T(k, v) { return BC.ui.T(k, v); }
  function h() { return BC.ui.h.apply(null, arguments); }

  var CARD_ART = { katanaStrike: 'jp-young-samurai', kachidoki: 'jp-ashigaru', samuraiHit: 'jp-dark-samurai', minamotoStrike: 'jp-rider',
    sekigaharaFog: 'jp-ronin-kenshin', nagashinoStakes: 'jp-fortress-general', hatamotoGuard: 'jp-dark-samurai', fushimiLastStand: 'jp-fortress-general',
    naginataSlice: 'jp-queen', chandashokaRage: 'in-king', lionCapital: 'in-king', garudaKick: 'in-elephant-rider', kaliKill: 'in-elephant',
    striBodyguard: 'in-spear-maiden', kautilyaSpies: 'in-archer', dhammaShield: 'in-queen', gurusBlessing: 'in-queen' };
  function isDesktop() { return typeof window !== 'undefined' && window.innerWidth >= 1000 && window.innerHeight >= 600; }

  // ================================================================== character card (§6.3)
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
  /** info = {ch, piece:{cls,hp,maxHp,stars,armour,army,side}, team, matchKos?, career?:{battles,kos}, extra?} */
  function charCardContent(info, opts) {
    opts = opts || {};
    var ch = info.ch, p = info.piece, C = BC.data.CLASSES[p.cls] || BC.data.CLASSES.P;
    var fig = h('div.cc-fig', { 'data-team': info.team || 'tk' }, h('div.cc-ground'), h('img.cc-img', { src: ch.art, alt: '' }));
    if (ch.mirror) fig.classList.add('mirror');
    if (ch.shade) fig.classList.add('shade');
    if (ch.rival) fig.classList.add('rival');
    fig.addEventListener('click', function () {
      A().sound('select', { army: p.army === 'maurya' ? 'maurya' : 'tokugawa' });
      var img = fig.querySelector('.cc-img');
      if (img.animate && !A().reducedMotion()) img.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-26px) scale(1.04,.97)' }, { transform: 'translateY(0)' }], { duration: 240, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    });
    var stat = function (ic, val, label) { return h('div.cc-stat', { title: label, 'aria-label': label + ' ' + val }, ui().icon(ic), h('b', val), h('small', label)); };
    var aimPct = (C.atk || 0) * 5, grdPct = (C.grd || 0) * 5;
    var rows = h('div.cc-info',
      h('div.cc-name.stroke', ch.name),
      h('div.cc-title', h('span', ch.title), ch.trait && String(ch.title).toLowerCase().indexOf(String(ch.trait).toLowerCase()) < 0 ? h('span.chip.cc-trait', ch.trait) : null),
      ch.dates ? h('div.cc-dates', ch.dates) : null,
      h('div.cc-hs', ui().hearts(p.hp, p.maxHp, 'cc-hearts'), p.stars || p.cls !== 'K' ? ui().stars(p.stars || 0, 3, 'cc-stars') : null,
        (p.stars || 0) >= 3 ? h('span.chip.legend', T('char.legend')) : null),
      h('div.cc-stats', stat('heart', String(p.maxHp), T('char.health')), stat('sword', String(C.str), T('char.damage')),
        stat('aim', '+' + aimPct + '%', T('char.aim')), stat('shield', grdPct + '%', T('char.guard'))),
      p.cls === 'K' ? h('div.cc-armour' + (p.armour === false ? '.broken' : ''), ui().icon('shield'), h('span', p.armour === false ? T('char.armourBroken') : T('char.armourText'))) : null,
      h('div.cc-moves', h('span', T('char.movesAs')), h('b.glyph', GLYPH[p.cls] || ''), moveDiagram(p.cls)),
      ch.bio ? h('p.cc-bio', ch.bio) : null,
      h('div.cc-career',
        info.matchKos != null ? h('span', T('char.thisMatch', { n: info.matchKos })) : null,
        info.career ? h('span', T('char.career', { b: info.career.battles || 0, k: info.career.kos || 0 }) + ' · ' + T('rank.' + ui().rankOf(info.career.kos))) : null)
    );
    if (info.extra) {
      var ex = h('div.cc-extra');
      if (info.extra.level) ex.appendChild(h('span.chip', T('char.level', { n: info.extra.level })));
      if (info.extra.skill) ex.appendChild(h('span.chip.skill', ui().TX(info.extra.skill)));
      rows.appendChild(ex);
    }
    return h('div.cc' + (opts.inline ? '.cc-inline' : ''), { 'data-testid': opts.inline ? null : 'char-card' }, fig, rows);
  }
  /** open the character card as a sheet (phone) / panel (desktop) */
  /** info: the card data; getInfo (optional): rebuilds it, so the open card follows a language switch */
  function openCharCard(info, getInfo) {
    var open = document.querySelector('.cc-layer:not(.out)');
    if (open && open._close) open._close();                     // never two character cards at once
    A().sound('cardLift');
    var s = ui().sheet({ cls: 'cc-layer', panel: isDesktop(), testid: 'char-card-layer', onLang: function () {
      if (typeof getInfo !== 'function') return;
      var old = s.body.querySelector(':scope > .cc'), fresh = charCardContent(getInfo());
      if (old) s.body.replaceChild(fresh, old); else s.body.appendChild(fresh);
    } });
    s.body.classList.add('cc-sheet');
    s.body.appendChild(charCardContent(info));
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
    var E = BC.engine, ks = E.kingSq(state, side);
    if (ks) return state.board[BC.util.sqToIdx(ks, state.size)];
    var lead = state.board.filter(function (p) { return p && p.side === side && (p.leader || p.crewUid === 'hero'); })[0];
    return lead || state.board.filter(function (p) { return p && p.side === side; })[0] || null;
  }

  function mount(appEl) {
    var m = M();
    if (!m.state) { A().go('hub', {}, { replace: true }); return; }
    var root = h('div.match');
    appEl.appendChild(root);
    S = { root: root, appEl: appEl, timers: [], tagPid: null, stagePid: null, locked: false };
    S.left = h('div.m-stage', { 'aria-live': 'polite' });
    S.oppBanner = h('div.banner.b-opp');
    S.youBanner = h('div.banner.b-you');
    S.pauseBtn = ui().iconBtn('pause', T('a11y.pause'), openPause, { 'data-testid': 'pause', class: 'm-pause' });
    S.boardWrap = h('div.m-board');
    S.chipRow = h('div.m-chiprow');
    S.hand = h('div.hand', { 'data-testid': 'hand' });
    S.spirit = h('div.spirit');
    S.coach = h('div.coach');
    S.right = h('div.m-right', S.oppBanner, S.youBanner, S.hand, S.spirit);
    root.appendChild(S.left);
    root.appendChild(h('div.m-top', S.pauseBtn));
    root.appendChild(S.boardWrap);
    root.appendChild(S.right);
    S.boardWrap.appendChild(S.chipRow);
    root.appendChild(S.coach);
    if (m.guide) {
      root.appendChild(h('button.m-skip', { type: 'button', onClick: function () { A().sound('tap'); m.skipGuide(); } }, T('btn.skip')));
    }
    S.board = BC.board.create(S.boardWrap, { onTag: function (pid) { openCard(pid); },
      onKeyTap: function (sq) { if (S && S.input) S.input.tapAt(sq); } });
    S.board.setState(m.state);
    S.view = {
      root: root, board: S.board, refresh: refresh, refreshChrome: refreshChrome, lock: lock, thinking: thinking, aiPreview: aiPreview, clearSelection: clearSelection,
      cardFx: cardFx, floatText: floatText, crownTarget: crownTarget, turnStart: turnStart, nudge: function () {}, guideUpdate: guideUpdate
    };
    m.view = S.view;
    S.cards = cardsCtl();
    S.input = BC.input.attach({ board: S.board, openCard: openCard, stage: stage, refresh: refresh, cards: S.cards, hint: hintBubble,
      desk: isDesktop, pulseStage: pulseStage });
    S.onResize = function () { layout(); };
    window.addEventListener('resize', S.onResize);
    layout();
    refresh();
    // campaign twist banner (2 s) at match start
    if (m.script && m.script.twist && !m.meta.twistShown) {
      m.meta.twistShown = true;
      var tw = h('div.twist', h('div.tw-chip.stroke', ui().TX(m.script.twist.chip)), h('div.tw-rule', ui().TX(m.script.twist.rule)));
      root.appendChild(tw);
      S.timers.push(setTimeout(function () { tw.classList.add('out'); }, 2000 * (A().speedK() || 0.01)));
      S.timers.push(setTimeout(function () { if (tw.parentNode) tw.parentNode.removeChild(tw); }, 2400 * (A().speedK() || 0.01)));
    }
    // campaign: bounce the leader / courier markers once so the objective's target is easy to find
    if (m.script && m.script.objective) S.timers.push(setTimeout(function () { if (S) S.board.pulseMarks(); }, m.script.twist ? 2300 : 500));
    // kick off: whoever is to move
    setTimeout(function () { if (S && M().view === S.view) M().after(); }, 60);
  }
  function unmount() {
    if (!S) return;
    S.timers.forEach(clearTimeout);
    window.removeEventListener('resize', S.onResize);
    if (S.input) S.input.detach();
    if (M().view === S.view) M().view = null;
    M()._aiToken++; M().unpause();
    if (M().state && !M().state.over) { M().busy = false; M().save(); }
    S = null;
  }

  // ---------------------------------------------------------------- layout: the board as big as the viewport allows (§4.5)
  function layout() {
    if (!S) return;
    var W = window.innerWidth, H = window.innerHeight, m = M();
    var cards = m.cardsOn();
    var desk = isDesktop();
    S.root.classList.toggle('desk', desk);
    S.root.classList.toggle('cards', cards);
    S.root.classList.toggle('compact', !desk && H <= 740);
    S.root.classList.toggle('guiding', !!m.guide);
    var bs;
    if (desk) bs = Math.min(720, H - 150, W - 2 * 330 - 40);
    else {
      var reserve = cards ? (H <= 740 ? 300 : 410) : (H <= 740 ? 220 : 270);
      bs = Math.min(W - 6, H - reserve);
    }
    bs = Math.max(240, bs);
    S.root.style.setProperty('--bs', bs + 'px');
    S.board.layout(bs);
  }

  // ---------------------------------------------------------------- render
  function refresh() {
    if (!S) return;
    var m = M(), s = m.state;
    if (!s) return;
    S.board.setState(s);
    var deco = { last: m.meta.lastMove, lastAt: m.meta.lastMoveAt };
    if (m.ui.sel && m.myTurn()) {
      var p = BC.input.pieceAt(s, m.ui.sel);
      if (p && p.side === s.turn) {
        var sel = BC.input.selection(s, m.ui.sel);
        deco.sel = m.ui.sel; deco.dots = sel.dots; deco.targets = sel.targets; deco.selId = p.id;
      } else m.ui.sel = null;
    }
    if (m.ui.cardMode === 'pick') deco.picks = S.cards.pickSquares();
    S.board.decorate(deco);
    if (!m.ui.sel && S.board.tagPid() && m.myTurn() && !S.tagTimed) S.board.hideTag();
    refreshChrome();
    renderHand();
    guideUpdate();
  }
  function refreshChrome() {
    if (!S) return;
    var m = M(), s = m.state;
    renderBanner(S.oppBanner, topSide(), false);
    renderBanner(S.youBanner, m.bottomSide(), true);
    // "3 turns left" chip
    S.chipRow.innerHTML = '';
    var B = BC.data.BOARDS[s.cfg.board];
    var limit = B.dusk || (s.cfg.skirmish && s.cfg.skirmish.roundCap) || B.roundCap;
    if (limit && limit - s.round < 3 && limit - s.round >= 0 && !s.over) S.chipRow.appendChild(h('div.chip.turns', T('match.turnsLeft', { n: limit - s.round + 1 })));
    // a held turn (Two Heavens: attack again) can always be passed on
    if (s.pending && !s.over && m.myTurn()) {
      S.chipRow.appendChild(h('button.chip.skip-chip', { type: 'button', 'data-testid': 'pass', onClick: function () { A().sound('tap'); m.act({ type: 'pass' }); } }, T('btn.skip')));
    }
    if (S.stagePid) stage(S.stagePid, true);
  }
  function topSide() { var b = M().bottomSide(); return b === 'p1' ? 'p2' : 'p1'; }
  function renderBanner(el, side, isYou) {
    var m = M(), s = m.state, P = s.players[side];
    var king = kingOf(s, side);
    var tm = ui().team(side, s);
    el.innerHTML = '';
    el.dataset.team = tm;
    el.dataset.side = side;
    var active = !s.over && s.turn === side;
    el.classList.toggle('active', active);
    el.classList.toggle('idle', !active && !s.over);
    if (king) {
      var ch = ui().charOf(king, s);
      el.appendChild(bust(ch.art, 'b-head', !isYou !== ch.mirror ? true : false));
    }
    var name;
    if (m.hotseat()) name = ui().armyLabel(P.army);
    else if (isYou) name = T('match.you');
    else name = m.script ? ui().armyLabel(P.army) : ui().armyLabel(P.army);
    var mid = h('div.b-mid', h('div.b-name.stroke', name));
    /* the difficulty chip rides on the hearts row, so it never has to fight the army name for width */
    var sub = h('div.b-sub');
    if (king) sub.appendChild(ui().hearts(king.hp, king.maxHp, 'b-hearts'));
    if (!isYou && !m.hotseat() && !m.script) sub.appendChild(h('span.chip.diff', m.oppLabel()));
    if (sub.firstChild) mid.appendChild(sub);
    el.appendChild(mid);
    var dots = h('div.think', { 'aria-label': T('match.thinking') }, h('i'), h('i'), h('i'));
    el.appendChild(dots);
    // right block: crowns · objective chip (campaign) · K.O. progress (campaign)
    var sc = m.script;
    if (sc && sc.objective && !isYou) {
      var ob = sc.objective, nm = ob.name ? ui().TX(ob.name) : '';
      var key = { leader: 'obj.leader', courier: 'obj.courier', escort: 'obj.escort' }[ob.kind] || 'obj.leader';
      var campKey = { leader: 'camp.objLeader', courier: 'camp.objCourier', escort: 'camp.objEscort' }[ob.kind];
      var txt = campKey && BC.i18n && BC.i18n.has && BC.i18n.has(campKey) ? T(campKey, { name: nm, n: ob.n }) : T(key, { name: nm, n: ob.n });
      var urgent = false;
      if (ob.kind === 'courier' && ob.n) {          // a heist is a race: the chip counts the rounds down
        var left = Math.max(1, ob.n - s.round + 1);
        txt = T(left === 1 ? 'camp.objCourierLast' : 'camp.objCourierLeft', { name: nm, n: left });
        urgent = left <= 3 && !s.over;
      }
      el.appendChild(h('div.b-obj' + (urgent ? '.urgent' : ''), { 'data-testid': 'objective' }, txt));
    } else if (sc && sc.koTarget && isYou) {
      var need = sc.koTarget.need || Math.ceil(s.start[topSide()] / 2), have = s.players[side].captured.length;
      el.appendChild(h('div.b-obj.ko', T('match.koToWin', { have: have, need: need })));
    } else {
      var tgt = BC.data.BOARDS[s.cfg.board].wpTarget;
      if (tgt) {
        var cr = h('div.b-crowns', h('div.b-cr-top', ui().icon('crown'), h('b.stroke.b-wp', String(P.wp)), h('small', '/' + tgt)),
          h('div.b-bar', h('i', { style: { width: Math.min(100, P.wp / tgt * 100) + '%' } })));
        el.appendChild(cr);
      }
    }
  }
  function crownTarget(side) {
    if (!S) return null;
    var el = S.oppBanner.dataset.side === side ? S.oppBanner : S.youBanner;
    return el.querySelector('.b-crowns .ic') || el.querySelector('.b-obj') || el;
  }
  function lock(on) { if (S) { S.locked = on; S.root.classList.toggle('locked', !!on); } }
  /** an action was taken: dots, tints, % chips, the name tag, hints and a lifted card go at once, before the playback */
  function clearSelection() {
    if (!S) return;
    S.board.decorate({});
    S.board.hideTag();
    Array.prototype.forEach.call(S.boardWrap.querySelectorAll('.hint-bubble'), function (x) { x.remove(); });
    Array.prototype.forEach.call(S.hand.querySelectorAll('.card.lifted'), function (x) { x.classList.remove('lifted'); });
  }
  function thinking(on) {
    if (!S) return;
    var el = S.oppBanner.dataset.side === M().state.turn ? S.oppBanner : S.youBanner;
    S.oppBanner.classList.remove('thinking'); S.youBanner.classList.remove('thinking');
    if (on) el.classList.add('thinking');
  }
  /** YOUR TURN stamp: first turn and after an AI card play; vs Friend: the army name every turn (§4.5, §4.9) */
  function turnStart(side) {
    if (!S) return;
    var m = M(), s = m.state;
    if (m.hotseat()) {
      BC.fx.stamp(S.boardWrap, T('match.turnFlash', { army: ui().armyLabel(s.players[side].army).toUpperCase() }), 'turn', 800);
      A().sound('turn', { army: s.players[side].army });
      return;
    }
    if (!m.meta.yourTurnShown || m.meta.showYourTurn) {
      m.meta.yourTurnShown = true; m.meta.showYourTurn = false;
      if (!m.guide) BC.fx.stamp(S.boardWrap, T('match.yourTurn'), 'turn', 900);
      A().sound('turn', { army: s.players[side].army });
    }
  }
  /** AI attack/move preview: the piece lifts; the target square tints for 300 ms (§5) */
  function aiPreview(action) {
    if (!S) return Promise.resolve();
    var k = A().speedK();
    if (!k) return Promise.resolve();
    if (action.type !== 'move' && action.type !== 'attack') return Promise.resolve();
    var p = BC.input.pieceAt(M().state, action.from);
    if (!p) return Promise.resolve();
    S.board.lift(p.id, true);
    if (action.type === 'attack') {
      S.board.decorate({ targets: [], hint: [action.to], last: M().meta.lastMove, lastAt: M().meta.lastMoveAt });
      S.board.squares[action.to] && S.board.squares[action.to].classList.add('t-target');
      return A().delay(520 * k).then(function () { if (S && S.board.squares[action.to]) S.board.squares[action.to].classList.remove('t-target'); });
    }
    return A().delay(220 * k);
  }
  function floatText(id, text, cls) {
    if (!S) return;
    var el = S.board.unitEl(id); if (!el) return;
    var f = h('div.float.stroke.' + (cls || ''), text);
    var r = el.getBoundingClientRect(), br = S.board.el.getBoundingClientRect();
    f.style.left = (r.left - br.left + r.width / 2) + 'px'; f.style.top = (r.top - br.top) + 'px';
    S.board.overlay.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1100);
  }

  // ---------------------------------------------------------------- desktop left stage: the last tapped troop
  function stage(pid, quiet) {
    if (!S) return;
    S.stagePid = pid;
    if (!isDesktop()) return;
    var s = M().state, p = s.board.filter(function (q) { return q && q.id === pid; })[0];
    if (!p) { S.left.innerHTML = ''; S.left.classList.remove('on'); return; }
    var key = pid + ':' + p.hp + ':' + p.stars + ':' + p.cls + ':' + ui().lang() + ':' + ((M().stats && M().stats.kos[pid]) || 0);
    if (quiet && S.stageKey === key) return;
    S.stageKey = key;
    S.left.innerHTML = '';
    S.left.appendChild(charCardContent(infoForPiece(p, s), { inline: true }));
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
    openCharCard(infoForPiece(p, s), function () { return infoForPiece(p, M().state || s); });
  }
  function hintBubble(text, ms) {
    if (!S) return;
    Array.prototype.forEach.call(S.boardWrap.querySelectorAll('.hint-bubble'), function (x) { x.remove(); });
    var b = h('div.hint-bubble', text);
    S.boardWrap.appendChild(b);
    ms = ms || 1800;
    S.timers.push(setTimeout(function () { b.classList.add('out'); }, ms));
    S.timers.push(setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, ms + 400));
  }

  // ---------------------------------------------------------------- guided first match (§4.10)
  function guideUpdate() {
    if (!S) return;
    var m = M(), G = m.guide;
    S.coach.innerHTML = '';
    var sk = S.root.querySelector('.m-skip');
    if (!G || !G.step()) { S.coach.classList.remove('on'); if (sk && !G) sk.remove(); return; }
    var st = G.step();
    if (!st.line || !m.myTurn() && !st.auto) { S.coach.classList.remove('on'); return; }
    var target = null;
    if (st.pointer === 'crowns') target = S.youBanner.querySelector('.b-crowns') || S.youBanner;
    var rect;
    if (target) rect = target.getBoundingClientRect();
    else if (st.pointer) rect = S.board.sqClientRect(st.pointer);
    if (!rect) return;
    var rr = S.root.getBoundingClientRect();
    var n = BC.data.BOARDS[m.state.cfg.board].wpTarget || 7;
    var bubble = h('div.coach-bubble.stroke-sm', T(st.line, { n: n }));
    var hand = h('div.coach-hand', ui().icon('hand'));
    S.coach.appendChild(hand); S.coach.appendChild(bubble);
    /* the fingertip (43%, 8% of the icon) rests on the target's centre; the pill sits outside the board, below it */
    var x = rect.left - rr.left + rect.width / 2, y = rect.top - rr.top + rect.height / 2;
    var fs = parseFloat(getComputedStyle(hand).fontSize) || 42;
    hand.style.left = (x - fs * 0.43) + 'px'; hand.style.top = (y - fs * 0.08) + 'px';
    var bw = bubble.offsetWidth || 160, br = S.board.el.getBoundingClientRect();
    bubble.style.left = Math.max(bw / 2 + 8, Math.min(rr.width - bw / 2 - 8, st.pointer === 'crowns' ? x : br.left - rr.left + br.width / 2)) + 'px';
    bubble.style.top = (st.pointer === 'crowns' ? (rect.bottom - rr.top + 12) : (br.bottom - rr.top + 10)) + 'px';
    S.coach.classList.add('on');
    S.coach.classList.toggle('auto', !!st.auto);      // the goal pill stays readable while the AI takes its turn
    /* an auto step's timer starts only once the bubble can be seen (not under the cinematic or a hop), and it stays
       up at least 2.5 s, so the win condition is readable */
    if (st.auto && !st.autoArmed) {
      st.autoArmed = true;
      var need = Math.max(2500, st.auto), since = 0;
      var tick = function () {
        if (!S || m.guide !== G || G.step() !== st) return;
        if (document.querySelector('.cine')) { since = 0; S.timers.push(setTimeout(tick, 200)); return; }   // hidden under the face-off
        if (!since) since = Date.now();
        if (Date.now() - since >= need) m.guideAutoDone(); else S.timers.push(setTimeout(tick, 200));
      };
      S.timers.push(setTimeout(tick, 200));
    }
  }

  // ---------------------------------------------------------------- cards (§2.3): hand of 4 + Spirit
  function cardMeta(id) {
    var c = BC.data.card(id) || { id: id, cost: 1, name: id, short: '' };
    var kind = BC.input.cardKind(id);
    var nameK = 'card.' + id + '.name', fxK = 'card.' + id + '.fx';
    var name = T(nameK); if (name === nameK) name = c.name;
    var fx = T(fxK); if (fx === fxK) fx = c.short || '';
    var art = CARD_ART[id] ? ui().cut(CARD_ART[id]) : ui().cut(c.art || 'jp-ashigaru');
    return { id: id, cost: c.cost, name: name, fx: fx, kind: kind, art: art };
  }
  function cardEl(meta, o) {
    o = o || {};
    var el = h('button.card.k-' + meta.kind, { type: 'button', 'data-card': meta.id, 'aria-label': meta.name },
      h('div.cd-art', h('img', { src: meta.art, alt: '' })),
      h('div.cd-cost.stroke-sm', String(meta.cost)),
      h('div.cd-name', meta.name),
      h('div.cd-fx', meta.fx));
    return el;
  }
  function renderHand() {
    if (!S) return;
    var m = M(), s = m.state;
    if (!m.cardsOn()) { S.hand.innerHTML = ''; S.spirit.innerHTML = ''; S.hand.classList.add('off'); return; }
    S.hand.classList.remove('off');
    var side = m.hotseat() ? s.turn : m.bottomSide();
    var P = s.players[side];
    var key = P.hand.join(',') + '|' + P.spirit + '|' + (m.ui.card || '') + '|' + (P.cardPlayed ? 1 : 0) + '|' + (s.turn === side ? 1 : 0) + '|' + ui().lang() + side;
    if (S.handKey !== key) {
      var dealt = S.handKey == null ? null : (S.handIds || []);
      S.handKey = key; S.handIds = P.hand.slice();
      S.hand.innerHTML = '';
      P.hand.forEach(function (id, i) {
        var meta = cardMeta(id), el = cardEl(meta);
        var afford = meta.cost <= P.spirit && !P.cardPlayed && s.turn === side;
        if (!afford) el.classList.add('poor');
        if (m.ui.card === id) el.classList.add('lifted');
        if (dealt && dealt.indexOf(id) < 0 && !A().reducedMotion()) {
          el.animate([{ transform: 'translateY(40px) scale(.5)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }],
            { duration: 280, delay: 90 * i, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' });
        }
        el.addEventListener('click', function () { S.cards.tap(id, el); });
        S.hand.appendChild(el);
      });
    }
    // Spirit gem + bar (6 segments)
    var cap = BC.data.SPIRIT_CAP || 6;
    var skey = P.spirit + '/' + cap;
    if (S.spiritKey !== skey) {
      S.spiritKey = skey;
      S.spirit.innerHTML = '';
      var bar = h('div.sp-bar');
      for (var i = 0; i < cap; i++) bar.appendChild(h('i' + (i < P.spirit ? '.on' : '')));
      S.spirit.appendChild(h('div.sp-gem', h('b.stroke-sm', String(P.spirit))));
      S.spirit.appendChild(bar);
      S.spirit.setAttribute('aria-label', T('match.spirit') + ' ' + P.spirit);
    }
  }
  function cardsCtl() {
    var C = {};
    C.tap = function (id, el) {
      var m = M(), s = m.state;
      if (!m.myTurn()) return;
      var P = s.players[s.turn], meta = cardMeta(id);
      if (m.ui.card === id) {                       // tap the lifted card again: play an Instant, else cancel
        if (meta.kind === 'instant') { playInstant(id); return; }
        C.cancel(); return;
      }
      if (P.cardPlayed) { wobble(el); return; }
      if (meta.cost > P.spirit) { wobble(el); A().toast(T('match.needSpirit', { n: meta.cost })); return; }
      var cp = BC.engine.canPlay(s, id);
      if (!cp.ok) { wobble(el); return; }
      A().sound('cardLift');
      m.ui.card = id; m.ui.cardMode = meta.kind;
      hintBubble(meta.fx + (meta.kind === 'boost' ? ' · ' + T('match.cardBoost') : meta.kind === 'pick' ? ' · ' + T('match.cardPicked') : ''), 2600);
      refresh();
    };
    C.cancel = function (quiet) { var m = M(); if (!m.ui.card) return; m.ui.card = null; m.ui.cardMode = null; if (!quiet) A().sound('tap'); refresh(); };
    C.pickSquares = function () {
      var m = M(), id = m.ui.card; if (!id) return [];
      var cp = BC.engine.canPlay(m.state, id); if (!cp.ok) return [];
      var out = {};
      (cp.targets || []).forEach(function (set) { if (set && set.length === 1) out[set[0]] = true; });
      return Object.keys(out);
    };
    C.tryPick = function (sq) {
      var m = M(), id = m.ui.card;
      var cp = BC.engine.canPlay(m.state, id); if (!cp.ok) return false;
      var set = (cp.targets || []).filter(function (t) { return t && t.length === 1 && t[0] === sq; })[0];
      if (!set) return false;
      m.ui.cardMode = null;
      return m.act({ type: 'card', id: id, targets: set });
    };
    function playInstant(id) {
      var m = M(), cp = BC.engine.canPlay(m.state, id);
      if (!cp.ok) { C.cancel(); return; }
      m.act({ type: 'card', id: id, targets: (cp.targets && cp.targets[0]) || [] });
    }
    function wobble(el) {
      A().haptic([20, 40, 20]);
      if (el && el.animate && !A().reducedMotion()) el.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(0)' }], { duration: 260 });
    }
    return C;
  }
  /** card event playback: an AI card flies to the board centre and holds 900 ms; a human card pops away */
  function cardFx(ev, ctx) {
    if (!S) return Promise.resolve();
    var k = A().speedK();
    A().sound('spirit');
    if (!k) return Promise.resolve();
    var byAI = ctx && ctx.byAI;
    /* a Boost rides on its attack: the cinematic opens at once and shows the card as a reason chip (A3) */
    if (ev.kind === 'strike') return Promise.resolve();
    var meta = cardMeta(ev.id), el = cardEl(meta);
    el.classList.add('fly');
    var layer = h('div.card-fly-layer', el);
    S.root.appendChild(layer);
    var hold = byAI ? 900 : 380;
    var an = el.animate([
      { transform: 'translate(-50%,-50%) scale(.4) translateY(' + (byAI ? -260 : 260) + 'px)', opacity: 0, easing: 'cubic-bezier(.34,1.56,.64,1)' },
      { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: 0.8, easing: 'ease-in' },
      { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }
    ], { duration: (hold + 400) * k, easing: 'linear' });
    if (byAI) M().meta.showYourTurn = true;
    return an.finished.catch(function () {}).then(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); });
  }

  // ---------------------------------------------------------------- pause (§4.6)
  function openPause() {
    var m = M();
    if (document.querySelector('.pause-layer:not(.out)')) return;
    m.pause();
    var s = ui().sheet({ cls: 'pause-layer', panel: isDesktop(), onLang: fill, onClose: function () { m.unpause(); } });
    s.body.classList.add('pause');
    var sureT = 0;
    fill();
    /* builds the pause buttons; runs again on a language switch (the EN|RU pill lives in this sheet) */
    function fill() {
    clearTimeout(sureT);
    var old = s.body.querySelector(':scope > .pause-in'); if (old) old.remove();
    var sure = false;
    var surrenderLabel = m.script ? T('camp.leaveFight') : T('pause.surrender');
    var sur = ui().btn('dark', surrenderLabel, function () {
      if (!sure) { sure = true; sur.querySelector('.btn-label').textContent = T('pause.sure'); sureT = setTimeout(function () { sure = false; sur.querySelector('.btn-label').textContent = surrenderLabel; }, 2000); return; }
      clearTimeout(sureT); s.close(); m.surrender();
    }, { class: 'wide' });
    var snd = ui().btn('purple', T('pause.sound') + ' · ' + (A().settings.muted ? T('set.off') : T('set.on')), function () {
      A().toggleMute(); snd.querySelector('.btn-label').textContent = T('pause.sound') + ' · ' + (A().settings.muted ? T('set.off') : T('set.on'));
    }, { class: 'wide' });
    s.body.appendChild(h('div.pause-in',
      h('h2.title.stroke', T('pause.title')),
      ui().btn('orange', T('btn.resume'), function () { s.close(); }, { class: 'wide big' }),
      ui().btn('purple', T('pause.howto'), function () { BC.screens.howtoCarousel(); }, { class: 'wide' }),
      snd,
      h('div.pause-lang', ui().langToggle()),
      sur,
      m.script ? null : h('button.textbtn', { type: 'button', onClick: function () { A().sound('tap'); s.close(); m.leave(); } }, T('btn.home'))
    ));
    }
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      if (document.querySelector('.layer:not(.out), .cine')) return false;
      openPause(); return true;
    }
    return false;
  }
  function onLang() {
    if (!S) return;
    Array.prototype.forEach.call(S.boardWrap.querySelectorAll('.hint-bubble'), function (x) { x.remove(); });
    S.handKey = null; S.stageKey = null;
    var pid = S.board.tagPid();
    refresh();
    if (pid) S.board.showTag(pid, 0);
  }

  return { hud: { mount: mount, unmount: unmount, onKey: onKey, onLang: onLang, layout: layout, charCardContent: charCardContent,
    openCharCard: openCharCard, infoForPiece: infoForPiece, cardMeta: cardMeta, cardEl: cardEl, bust: bust, moveDiagram: moveDiagram, CARD_ART: CARD_ART } };
});
