/* ui-screens.js — hub, play sheet, How to Win, army (collection), results and settings (REDESIGN.md §4.1–§4.8).
   One glance, one action: every screen has one obvious big thing to tap. */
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
  var ARMIES = ['tokugawa', 'maurya'];
  var OPPS = ['rookie', 'veteran', 'warlord', 'hotseat'];
  var OPP_KEY = { rookie: 'opp.easy', veteran: 'opp.normal', warlord: 'opp.hard', hotseat: 'opp.friend' };
  var SLOTS8 = ['K', 'Q', 'N1', 'N2', 'B1', 'B2', 'R1', 'R2', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];
  function isDesktop() { return window.innerWidth >= 1000 && window.innerHeight >= 600; }

  /** roster entry for army/slot, or a class fallback when js/data.js has no ROSTER yet */
  function rosterOf(army, slot) {
    var R = BC.data.ROSTER;
    if (R && R[army] && R[army][slot]) return R[army][slot];
    var cls = slot.charAt(0);
    return { art: ui().FALLBACK_ART[army][cls], name: null, title: null, cls: cls };
  }
  function chFromRoster(army, slot) {
    var r = rosterOf(army, slot), cls = slot.charAt(0);
    return { name: r.name ? ui().TX(r.name) : T('cls.' + cls), title: r.title ? ui().TX(r.title) : T('cls.' + cls),
      trait: r.trait ? ui().TX(r.trait) : null, bio: r.bio ? ui().TX(r.bio) : '', dates: r.real && r.dates ? ui().TX(r.dates) : null,
      art: ui().cut(r.art), mirror: false, cls: cls, army: army, slot: slot };
  }
  function kingArt(army) { return ui().cut(rosterOf(army, 'K').art); }
  function setup() {
    var p = A().progress, s = p.lastSetup || {};
    /* a new player starts on Easy and steps up to Normal after 2 wins, unless they picked an opponent themselves */
    var auto = (p.wins || 0) < 2 ? 'rookie' : 'veteran';
    return { opponent: s.picked && OPPS.indexOf(s.opponent) >= 0 ? s.opponent : auto, board: s.board === 'dhauli6' ? 'dhauli6' : 'sekigahara8',
      army: s.army === 'maurya' || s.army === 'random' ? s.army : 'tokugawa', picked: !!s.picked };
  }
  function saveSetup(st) { A().progress.lastSetup = st; A().saveProgress(); }
  function figure(art, cls, mirror) {
    var f = h('div.figure' + (cls ? '.' + cls : ''), h('div.fg-shadow'), h('img.fg-img', { src: art, alt: '', draggable: 'false' }));
    if (mirror) f.classList.add('mirror');
    return f;
  }
  function startMatch(st) {
    saveSetup(st);
    M().start({ board: st.board, opponent: st.opponent, army: st.army });
    A().go('match', {}, { replace: false });
  }
  function rerender(scr) { return function () { if (scr._el) { var el = scr._el, p = scr._p; scr.unmount && scr.unmount(); el.innerHTML = ''; scr.mount(el, p); } }; }

  // ================================================================== HUB (§4.1)
  var hub = {};
  hub.mount = function (el, p) {
    hub._el = el; hub._p = p;
    var st = setup();
    var shown = st.army === 'random' ? 'tokugawa' : st.army;
    var root = h('div.hub');
    el.appendChild(root);
    var sndBtn = ui().iconBtn(A().settings.muted ? 'mute' : 'sound', T('a11y.sound'), function () {
      A().toggleMute(); sndBtn.querySelector('use').setAttribute('href', '#i-' + (A().settings.muted ? 'mute' : 'sound'));
    });
    root.appendChild(h('div.hub-top', ui().langToggle(), h('div.sp'), sndBtn,
      ui().iconBtn('gear', T('a11y.settings'), function () { A().go('settings'); })));
    root.appendChild(h('div.hub-logo', h('div.logo-glow'), h('img.logo', { src: 'assets/ui/logo.webp', alt: 'Battle Chess' })));
    // the King stage: your army's King, big, breathing; chevrons (or swipe) switch army
    var kingBox = h('div.hub-kings');
    var mine = figure(kingArt(shown), 'hub-king');
    var rival = figure(kingArt(A().otherArmy(shown)), 'hub-rival', true);
    var nameEl = h('div.hub-army.stroke', ui().armyLabel(shown).toUpperCase());
    function switchArmy(dir) {
      shown = A().otherArmy(shown);
      st.army = shown; saveSetup(st);
      mine.querySelector('img').src = kingArt(shown);
      rival.querySelector('img').src = kingArt(A().otherArmy(shown));
      nameEl.textContent = ui().armyLabel(shown).toUpperCase();
      chip.firstChild.textContent = modeText();
      A().sound('select', { army: shown });
      if (!A().reducedMotion()) {
        mine.animate([{ transform: 'translateX(' + (dir * 40) + 'px) translateY(0)', opacity: 0 }, { transform: 'translateY(-30px)', opacity: 1, offset: 0.5 }, { transform: 'translateY(0)' }],
          { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      }
    }
    mine.addEventListener('click', function () { switchArmy(1); });
    rival.addEventListener('click', function () { switchArmy(-1); });
    var sx = null;
    kingBox.addEventListener('pointerdown', function (e) { sx = e.clientX; });
    kingBox.addEventListener('pointerup', function (e) { if (sx != null && Math.abs(e.clientX - sx) > 50) switchArmy(e.clientX < sx ? 1 : -1); sx = null; });
    kingBox.appendChild(rival); kingBox.appendChild(mine);
    kingBox.appendChild(ui().iconBtn('back', T('a11y.prevArmy'), function () { switchArmy(-1); }, { class: 'chev chev-l' }));
    kingBox.appendChild(ui().iconBtn('next', T('a11y.nextArmy'), function () { switchArmy(1); }, { class: 'chev chev-r' }));
    root.appendChild(kingBox);
    // centre column: army name · mode chip · PLAY · Campaign / Army
    function modeText() { return T('hub.mode', { board: T(st.board === 'dhauli6' ? 'board.6' : 'board.8'), opp: T(OPP_KEY[st.opponent]) }); }
    /* the play sheet edits st in place; the hub follows without a re-render (a re-render would remove the open sheet) */
    function syncFromSheet() {
      chip.firstChild.textContent = modeText();
      var want = st.army === 'random' ? shown : st.army;
      if (want !== shown) {
        shown = want;
        mine.querySelector('img').src = kingArt(shown);
        rival.querySelector('img').src = kingArt(A().otherArmy(shown));
        nameEl.textContent = ui().armyLabel(shown).toUpperCase();
      }
    }
    var chip = h('button.mode-chip', { type: 'button', onClick: function () { A().sound('tap'); playSheet(st, syncFromSheet); } }, h('span', modeText()), ui().icon('down'));
    var saved = M().hasSave() ? M().savedSummary() : null;
    var play = ui().btn('orange', saved ? T('btn.continue') : T('btn.play'), function () {
      if (saved) { A().go('match'); return; }
      if (!A().progress.tutorialDone) { A().go('howto', { then: 'guide', army: shown, board: 'dhauli6' }); return; }
      startMatch(st);
    }, { 'data-testid': 'play', class: 'big play-btn' });
    var center = h('div.hub-center', nameEl, saved ? h('div.chip.saved', T('hub.saved', { n: saved.round, opp: T(OPP_KEY[saved.opponent] || 'opp.normal') })) : chip, play);
    var camp = ui().btn('purple', T('hub.campaign'), function () { A().go('campaign'); }, { class: 'camp-btn' });
    var hc = null;
    try { hc = BC.uiCampaign && typeof BC.uiCampaign.hubChip === 'function' ? BC.uiCampaign.hubChip() : null; } catch (e) { hc = null; }
    if (hc) {
      camp.appendChild(h('span.camp-chip', hc.head ? h('img', { src: 'assets/' + String(hc.head).replace(/^assets\//, ''), alt: '' }) : null,
        h('span', ui().TX(hc.place)), h('b', hc.progress || '')));
    }
    center.appendChild(h('div.hub-row', camp, ui().btn('purple', T('hub.army'), function () { A().go('army', { army: shown }); })));
    if (saved) center.appendChild(h('button.textbtn.new-game', { type: 'button', onClick: function () { A().sound('tap'); M().discard(); hub.onLang(); } }, T('btn.play') + ' · ' + T('hub.mode', { board: T(st.board === 'dhauli6' ? 'board.6' : 'board.8'), opp: T(OPP_KEY[st.opponent]) })));
    root.appendChild(center);
  };
  hub.unmount = function () {};
  hub.onLang = rerender(hub);

  // ================================================================== PLAY SHEET (§4.2)
  function playSheet(st, onChange) {
    var s = ui().sheet({ cls: 'play-layer', panel: isDesktop() });
    s.body.classList.add('play-sheet');
    var head = function (army) { var b = BC.hud.bust(kingArt(army), 'seg-head'); return b; };
    s.body.appendChild(h('div.ps-in',
      h('div.ps-label', T('play.opponent')),
      ui().seg(OPPS.map(function (o) { return { v: o, label: T(OPP_KEY[o]) }; }), st.opponent, function (v) { st.opponent = v; st.picked = true; saveSetup(st); onChange(); }, 'seg-wide'),
      h('div.ps-label', T('play.board')),
      ui().seg([{ v: 'sekigahara8', label: T('board.8') }, { v: 'dhauli6', label: T('board.6') }], st.board, function (v) { st.board = v; saveSetup(st); onChange(); }, 'seg-wide'),
      h('div.ps-label', T('play.army')),
      ui().seg([{ v: 'tokugawa', node: h('span.seg-army', head('tokugawa'), h('span', T('army.tokugawa'))) },
        { v: 'maurya', node: h('span.seg-army', head('maurya'), h('span', T('army.maurya'))) },
        { v: 'random', node: h('span.seg-army', ui().icon('dice', 'seg-dice'), h('span', T('army.random'))) }], st.army, function (v) { st.army = v; saveSetup(st); onChange(); }, 'seg-wide seg-armies'),
      ui().btn('orange', T('btn.play'), function () { s.close(); startMatch(st); }, { class: 'big wide' })
    ));
  }

  // ================================================================== HOW TO WIN (§4.3)
  var howto = {};
  howto.mount = function (el, p) {
    howto._el = el; howto._p = p;
    p = p || {};
    var army = p.army || 'tokugawa', foe = A().otherArmy(army);
    var root = h('div.howto');
    el.appendChild(root);
    root.appendChild(h('div.ht-top', h('div.sp'), ui().langToggle()));
    root.appendChild(h('h1.title.stroke', T('howto.title')));
    var order = ['P', 'N', 'B', 'R', 'Q', 'K'], glyph = { P: '♟', N: '♞', B: '♝', R: '♜', Q: '♛', K: '♚' };
    var slotOf = { P: 'P2', N: 'N1', B: 'B1', R: 'R1', Q: 'Q', K: 'K' };
    var heads = h('div.ht-heads');
    order.forEach(function (c, i) {
      var b = BC.hud.bust(ui().cut(rosterOf(army, slotOf[c]).art), 'ht-head');
      b.style.animationDelay = (i * 0.12) + 's';
      heads.appendChild(h('div.ht-hd', b, h('span.glyph', glyph[c])));
    });
    var zones = []; for (var f = 1; f <= 20; f++) zones.push(f === 20 ? 'crit' : f <= 4 ? 'miss' : f <= 6 ? 'clash' : 'hit');
    var S = BC.fx.buildScale(zones, { team: army === 'maurya' ? 'mr' : 'tk', cls: 'ht-scale' });
    /* the legend under the scale: what each zone does (the user asked for the Clash rule to be clear) */
    var legend = h('div.ht-legend');
    var LEG = [{ z: 'miss', t: 'howto.lgMiss' }, { z: 'clash', t: 'howto.lgClash' }, { z: 'hit', t: 'howto.lgHit' }, { z: 'crit', t: 'howto.lgCrit' }];
    LEG.forEach(function (l) { legend.appendChild(h('div.lg.lg-' + l.z, { 'data-z': l.z }, h('b', T('zone.' + l.z)), h('span', T(l.t)))); });
    var demo = h('div.ht-demo', h('div.ht-tap', BC.hud.bust(kingArt(foe), 'ht-foe', true), h('div.ht-hand', ui().icon('hand'))), S.el, legend);
    var row3 = h('div.ht-goal', BC.hud.bust(kingArt(foe), 'ht-foe2', true), h('div.ht-crown.stroke', '👑 ' + (p.board === 'dhauli6' ? 7 : 10)));
    root.appendChild(h('div.ht-rows',
      h('div.ht-row', heads, h('p', T('howto.r1'))),
      h('div.ht-row', demo, h('p', T('howto.r2'))),
      h('div.ht-row', row3, h('p', T(p.board === 'dhauli6' ? 'howto.r3b' : 'howto.r3'))))
    );
    var fight = ui().btn('orange', T('btn.fight'), function () {
      if (p.then === 'guide') { M().start({ tutorial: true, army: army }); A().go('match', {}, { replace: true }); }
      else A().back('hub');
    }, { class: 'big', 'data-testid': 'fight' });
    root.appendChild(h('div.ht-foot', fight, h('button.textbtn', { type: 'button', onClick: function () { A().sound('tap'); howtoCarousel(); } }, T('howto.more'))));
    // the gem bounces and lands in turn on a HIT, a CLASH, a MISS and a CRIT; the matching legend chip lights up
    var LAND = [14, 5, 3, 20], ZONE = { 14: 'hit', 5: 'clash', 3: 'miss', 20: 'crit' };
    var hops = [3, 9, 16, 5, 12, 18, 8];
    var i = 0, round = 0;
    function lightLegend(z) { Array.prototype.forEach.call(legend.children, function (c) { c.classList.toggle('on', c.dataset.z === z); }); }
    howto._timer = setInterval(function () {
      var face = LAND[round % LAND.length];
      if (i < hops.length) {
        S.place(hops[i], true); S.cells.forEach(function (c) { c.classList.remove('dim', 'landed'); });
        S.nums.querySelectorAll('.cn.land').forEach(function (n) { n.remove(); });
        var first = S.nums.querySelector('.cn.first'); if (first) first.style.display = '';
        lightLegend(null);
      } else if (i === hops.length) { S.land(face); lightLegend(ZONE[face]); }
      i++;
      if (i >= hops.length + 9) { i = 0; round++; }
    }, 150);
  };
  howto.unmount = function () { clearInterval(howto._timer); };
  howto.onLang = rerender(howto);

  /** the 7-card swipe carousel (§4.3) */
  function howtoCarousel() {
    var s = ui().sheet({ cls: 'carousel-layer', panel: isDesktop() });
    s.body.classList.add('carousel');
    var track = h('div.car-track');
    var pics = ['♞', 'scale', '★', '👑', '★★★', 'shield', 'card'];
    for (var n = 1; n <= 7; n++) {
      var pic = pics[n - 1], picEl;
      if (pic === 'scale') {
        var z = []; for (var f = 1; f <= 20; f++) z.push(f === 20 ? 'crit' : f <= 4 ? 'miss' : f <= 6 ? 'clash' : 'hit');
        picEl = BC.fx.buildScale(z, { cls: 'car-scale' }).el;
      } else if (pic === 'shield') picEl = h('div.car-pic', ui().icon('shield'));
      else if (pic === 'card') picEl = h('div.car-pic.cardpic', h('div.mini-card.k-boost'), h('div.mini-card.k-instant'), h('div.mini-card.k-pick'));
      else picEl = h('div.car-pic.stroke', pic);
      track.appendChild(h('div.car-card', picEl, h('h3.stroke', T('howto.c' + n + '.t')), h('p', T('howto.c' + n + '.b'))));
    }
    var dots = h('div.car-dots');
    for (var d = 0; d < 7; d++) dots.appendChild(h('i' + (d === 0 ? '.on' : '')));
    track.addEventListener('scroll', function () {
      var i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      Array.prototype.forEach.call(dots.children, function (x, j) { x.classList.toggle('on', j === i); });
    });
    s.body.appendChild(h('h2.title.stroke', T('howto.more')));
    s.body.appendChild(track); s.body.appendChild(dots);
  }

  // ================================================================== ARMY (§4.4)
  var army = {};
  army.mount = function (el, p) {
    army._el = el; army._p = p;
    var cur = (p && p.army) || setup().army; if (cur === 'random') cur = 'tokugawa';
    var root = h('div.army');
    el.appendChild(root);
    var grid = h('div.army-grid');
    function draw() {
      grid.innerHTML = '';
      grid.dataset.team = cur === 'maurya' ? 'mr' : 'tk';
      SLOTS8.forEach(function (slot, i) {
        var ch = chFromRoster(cur, slot), cls = slot.charAt(0);
        var car = A().progress.career[cur + '.' + slot] || { battles: 0, kos: 0 };
        var rank = ui().rankOf(car.kos);
        var tile = h('button.tile', { type: 'button', 'data-slot': slot, 'aria-label': ch.name },
          BC.hud.bust(ch.art, 'tile-bust'), h('div.tile-name', ch.name), h('div.tile-title', ch.title),
          rank !== 'recruit' ? h('div.ribbon.r-' + rank, T('rank.' + rank)) : null);
        if (!A().reducedMotion()) tile.style.animationDelay = (i * 30) + 'ms';
        tile.addEventListener('click', function () {
          var C = BC.data.CLASSES[cls], army = cur;
          var info = function () {
            return { ch: chFromRoster(army, slot), team: army === 'maurya' ? 'mr' : 'tk', career: car,
              piece: { cls: cls, hp: C.hp, maxHp: C.hp, stars: 0, armour: cls === 'K', army: army } };
          };
          BC.hud.openCharCard(info(), info);
        });
        grid.appendChild(tile);
      });
    }
    root.appendChild(h('div.army-top',
      ui().iconBtn('back', T('btn.back'), function () { A().back('hub'); }),
      h('h1.title.stroke', T('army.title')),
      ui().seg([{ v: 'tokugawa', label: T('army.tokugawa') }, { v: 'maurya', label: T('army.maurya') }], cur, function (v) { cur = v; army._p = { army: v }; draw(); })));
    root.appendChild(grid);
    draw();
  };
  army.unmount = function () {};
  army.onLang = rerender(army);

  // ================================================================== RESULTS (§4.7)
  var results = {};
  results.mount = function (el, p) {
    results._el = el; results._p = p;
    var r = p && p.state ? p : null;
    if (!r) { A().go('hub', {}, { replace: true }); return; }
    var s = r.state, over = s.over || {};
    var hot = r.human == null;
    var won = hot ? true : !!r.win;
    var winSide = over.winner || 'p1', loseSide = winSide === 'p1' ? 'p2' : 'p1';
    var meSide = hot ? winSide : r.human, foeSide = meSide === 'p1' ? 'p2' : 'p1';
    var root = h('div.results' + (won ? '.won' : '.lost') + (r.unlockedCards ? '.has-unlock' : ''));
    el.appendChild(root);
    root.appendChild(h('div.rays'));
    var titleTxt = won ? T('res.victory') : T('res.defeat');
    var title = h('h1.res-title.stroke', titleTxt);
    root.appendChild(h('div.res-head', hot ? h('div.res-army.stroke', ui().armyLabel(s.players[winSide].army).toUpperCase()) : null, title));
    var oppWas = (r.meta && r.meta.opponent) || 'veteran';
    if (!won && !hot && r.lossStreak >= 1 && oppWas !== 'rookie') {
      root.appendChild(h('button.chip.try-easy', { type: 'button', onClick: function () {
        A().sound('tap'); var st = setup(); st.opponent = 'rookie'; st.picked = true; startMatch(st);
      } }, T('res.tryEasy')));
    }
    // the winning King (or a gloating rival)
    var king = null;
    var finalKing = function (side) { return s.board.filter(function (q) { return q && q.side === side && (q.cls === 'K' || q.leader); })[0]; };
    king = finalKing(winSide) || finalKing(meSide);
    var art = king ? ui().charOf(king, s).art : kingArt(s.players[winSide].army);
    var fig = figure(art, 'res-king' + (won ? '.hop' : '.gloat'), winSide !== M().bottomSide());
    root.appendChild(fig);
    // crowns + reason
    var wpT = BC.data.BOARDS[s.cfg.board] && BC.data.BOARDS[s.cfg.board].wpTarget;
    var reason = { regicide: 'res.king', wp: 'res.crowns', dusk: 'res.limit', duel: won ? 'res.duel' : 'res.duelLost', surrender: 'res.surrender',
      leader: 'res.reasonLeader', rout: 'res.reasonRout', cap: 'res.limit' }[over.reason] || 'res.king';
    var info = h('div.res-info',
      h('div.res-crowns.stroke', '👑 ' + s.players[meSide].wp + ' – ' + s.players[foeSide].wp),
      h('div.res-reason', T(reason, { n: wpT || '' })),
      // lost to a King kill: one coach line, so the next match goes better
      !won && !hot && over.reason === 'regicide' ? h('div.res-coach.stroke-sm', T('res.guardKing')) : null,
      won && !hot && !r.tutorial && A().progress.wins === 2 && !(A().progress.lastSetup || {}).picked ? h('div.res-coach.stroke-sm', T('res.nextNormal')) : null);
    root.appendChild(info);
    var col = h('div.res-col');
    root.appendChild(col);
    // the card unlock reveal after the guided match
    if (r.unlockedCards) {
      var fan = h('div.fan');
      var deck = (BC.data.ARMIES[s.players[meSide].army] || {}).deck || BC.data.ARMIES[s.players[meSide].army].starter;
      deck.slice(0, 4).forEach(function (id, i) { var c = BC.hud.cardEl(BC.hud.cardMeta(id)); c.style.setProperty('--i', i - 1.5); fan.appendChild(c); });
      col.appendChild(h('div.unlock', h('div.unlock-title.stroke', T('res.cardsNew')), fan, h('div.unlock-line', T('res.cardsLine'))));
    }
    // MVP strip
    var kos = (r.stats && r.stats.kos) || {};
    var allMine = [];
    Object.keys(kos).forEach(function (id) { if (id.indexOf(meSide + '-') === 0 && kos[id] > 0) allMine.push(id); });
    allMine.sort(function (a, b) { return kos[b] - kos[a]; });
    var pieceById = function (id) {
      var q = s.board.filter(function (x) { return x && x.id === id; })[0];
      if (q) return q;
      var sq = id.split('-')[1], cls = 'P';
      try { var st0 = BC.engine.newMatch(s.cfg); var p0 = st0.board.filter(function (x) { return x && x.id === id; })[0]; if (p0) return p0; } catch (e) { /* custom board */ }
      return { id: id, side: meSide, army: s.players[meSide].army, cls: cls, hp: 0, maxHp: 1, stars: 0 };
    };
    if (allMine.length && !hot) {
      var mvp = pieceById(allMine[0]), mch = ui().charOf(mvp, s);
      col.appendChild(h('div.mvp', BC.hud.bust(mch.art, 'mvp-bust'),
        h('div.mvp-txt', h('div.mvp-name.stroke', mch.name), h('div.mvp-line', kos[mvp.id] + ' K.O.' + (mvp.stars ? ' · ' + '★★★'.slice(0, mvp.stars) : ''))),
        h('div.mvp-tag.stroke-sm', T('res.mvp'))));
      var strip = h('div.ko-strip');
      allMine.slice(0, 8).forEach(function (id) { strip.appendChild(BC.hud.bust(ui().charOf(pieceById(id), s).art, 'ko-head')); });
      (r.rankUps || []).forEach(function (ru) {
        var nm = ui().charOf(pieceById(ru.id), s).name;
        strip.appendChild(h('span.chip.rankup', T('res.rankUp', { name: nm, rank: T('rank.' + ru.rank).toUpperCase() })));
      });
      col.appendChild(strip);
    }
    col.appendChild(ui().btn('orange', T('btn.playAgain'), function () {
      var st = setup();
      if (r.tutorial) { startMatch(st); return; }
      if (hot) st.opponent = 'hotseat';
      startMatch(st);
    }, { class: 'big', 'data-testid': 'play-again' }));
    col.appendChild(h('button.textbtn.home', { type: 'button', onClick: function () { A().sound('tap'); A().go('hub', {}, { replace: true }); } }, T('btn.home')));
    A().sound(won ? 'victory' : 'defeat', { army: s.players[meSide].army });
  };
  results.unmount = function () {};
  results.onLang = rerender(results);

  // ================================================================== SETTINGS (§4.6)
  var settings = {};
  settings.mount = function (el, p) {
    settings._el = el; settings._p = p;
    var S = A().settings;
    var root = h('div.settings');
    el.appendChild(root);
    var onOff = function (v, fn) { return ui().seg([{ v: true, label: T('set.on') }, { v: false, label: T('set.off') }], !!v, fn); };
    var vol = h('input.slider', { type: 'range', min: '0', max: '1', step: '0.05', value: String(S.volume), 'aria-label': T('set.volume') });
    vol.addEventListener('input', function () { S.volume = +vol.value; S.muted = S.volume === 0; A().saveSettings(); });
    vol.addEventListener('change', function () { A().sound('tap'); });
    var hold = h('button.btn.btn-dark.hold', { type: 'button' }, h('i.hold-fill'), h('span.btn-label.stroke', T('set.reset')));
    var ht = 0;
    var startHold = function () { hold.classList.add('holding'); ht = setTimeout(function () { hold.classList.remove('holding'); A().resetProgress(); A().toast(T('set.resetDone')); A().sound('crown'); }, 1500); };
    var stopHold = function () { hold.classList.remove('holding'); clearTimeout(ht); };
    hold.addEventListener('pointerdown', startHold); hold.addEventListener('pointerup', stopHold); hold.addEventListener('pointerleave', stopHold);
    var row = function (label, ctl) { return h('div.set-row', h('span.set-label', label), ctl); };
    root.appendChild(h('div.set-top', ui().iconBtn('back', T('btn.back'), function () { A().back('hub'); }), h('h1.title.stroke', T('set.title'))));
    root.appendChild(h('div.set-panel',
      row(T('set.volume'), vol),
      row(T('set.vibration'), onOff(S.vibration, function (v) { S.vibration = v; A().saveSettings(); })),
      row(T('set.speed'), ui().seg([{ v: 'normal', label: T('set.speedNormal') }, { v: 'fast', label: T('set.speedFast') }], S.speed === 'fast' ? 'fast' : 'normal',
        function (v) { S.speed = v; A().saveSettings(); })),
      row(T('set.language'), ui().langToggle()),
      row(T('set.reducedMotion'), onOff(S.reducedMotion, function (v) { S.reducedMotion = v; A().saveSettings(); })),
      hold));
  };
  settings.unmount = function () {};
  settings.onLang = rerender(settings);

  // ================================================================== match (the screen lives in ui-hud.js)
  var match = {
    mount: function (el, p) { BC.hud.mount(el, p); },
    unmount: function () { BC.hud.unmount(); },
    onKey: function (e) { return BC.hud.onKey(e); },
    onLang: function () { BC.hud.onLang(); }
  };

  return { screens: { hub: hub, howto: howto, army: army, results: results, settings: settings, match: match,
    howtoCarousel: howtoCarousel, playSheet: playSheet, chFromRoster: chFromRoster, rosterOf: rosterOf } };
});
