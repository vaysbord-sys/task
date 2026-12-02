/* ui-screens.js — hub (PLAY mode), TUTORIAL mode, How to Win, army (collection), results and settings
   (docs/V3.md §4.1–§4.4, §4.12; REDESIGN §4). One glance, one action: every screen has one obvious big thing to tap,
   and every screen starts with the same top bar (☰ MENU in the top-right corner). */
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
  var OPPS = ['rookie', 'veteran', 'warlord'];
  var OPP_KEY = { rookie: 'opp.easy', veteran: 'opp.normal', warlord: 'opp.hard', hotseat: 'opp.friend' };
  var OPP_ICON = { rookie: 'smile', veteran: 'swords', warlord: 'skull' };
  var SLOTS8 = ['K', 'Q', 'N1', 'N2', 'B1', 'B2', 'R1', 'R2', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];
  var GLYPH = { P: '♟', N: '♞', B: '♝', R: '♜', Q: '♛', K: '♚' };
  function isDesktop() { return window.innerWidth >= 1000 && window.innerHeight >= 600; }
  function armies() { return ui().armyIds(); }
  function teamOf(army) { return ui().teamOf(army); }
  function matVal(cls) { var V = (BC.data && BC.data.MATERIAL) || { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 }; return V[cls] || 0; }
  function glyphEl(cls, team, cls2) {
    var w = h('span.glyph-ic' + (cls2 ? '.' + cls2 : ''));
    if (BC.glyphs) w.innerHTML = BC.glyphs.svg(cls, team); else w.textContent = GLYPH[cls] || '♟';
    return w;
  }

  /** roster entry for army/slot, or a class fallback when js/data.js has no ROSTER for that army yet */
  function rosterOf(army, slot) {
    var R = BC.data.ROSTER;
    if (R && R[army] && R[army][slot]) return R[army][slot];
    var cls = slot.charAt(0), FA = ui().FALLBACK_ART;
    return { art: (FA[army] || FA.tokugawa)[cls], name: null, title: null, cls: cls };
  }
  function chFromRoster(army, slot) {
    var r = rosterOf(army, slot), cls = slot.charAt(0);
    return { name: r.name ? ui().TX(r.name) : T('cls.' + cls), title: r.title ? ui().TX(r.title) : T('cls.' + cls),
      trait: r.trait ? ui().TX(r.trait) : null, bio: r.bio ? ui().TX(r.bio) : (r.note ? ui().TX(r.note) : ''), dates: r.real && r.dates ? ui().TX(r.dates) : null,
      art: ui().cut(r.art), mirror: !!r.mirror, cls: cls, army: army, slot: slot };
  }
  function kingArt(army) { return ui().cut(rosterOf(army, 'K').art); }
  /** the hub's choices: army, rival ('random' or an army id), difficulty. A new player starts on Easy and steps up to
   *  Normal after 2 wins, unless they picked a difficulty themselves; the auto value always shows as selected. */
  function setup() {
    var p = A().progress, s = p.lastSetup || {}, ids = armies();
    var auto = (p.wins || 0) < 2 ? 'rookie' : 'veteran';
    var army = ids.indexOf(s.army) >= 0 ? s.army : ids[0];
    var rival = s.rival === 'random' || (ids.indexOf(s.rival) >= 0 && s.rival !== army) ? s.rival : 'random';
    return { opponent: s.picked && OPPS.indexOf(s.opponent) >= 0 ? s.opponent : auto, army: army, rival: rival, picked: !!s.picked };
  }
  function saveSetup(st) { A().progress.lastSetup = { opponent: st.opponent, army: st.army, rival: st.rival, picked: !!st.picked }; A().saveProgress(); }
  function figure(art, cls, mirror) {
    var f = h('div.figure' + (cls ? '.' + cls : ''), h('div.fg-shadow'), h('img.fg-img', { src: art, alt: '', draggable: 'false' }));
    if (mirror) f.classList.add('mirror');
    return f;
  }
  function startMatch(st, kind) {
    saveSetup(st);
    M().start({ kind: kind || 'quick', opponent: st.opponent, army: st.army, rival: st.rival });
    A().go('match', {}, { replace: false });
  }
  function startLesson(id, army) {
    M().start({ kind: 'lesson', lesson: id, army: army || setup().army });
    A().go('match', {}, { replace: false });
  }
  function rerender(scr) { return function () { if (scr._el) { var el = scr._el, p = scr._p; scr.unmount && scr.unmount(); el.innerHTML = ''; scr.mount(el, p); } }; }
  function lessonTitle(id) { return T('tut.' + id + '.t'); }
  /** lesson icons: ♞ (move), crossed swords (attack), ⚡ elixir (special), 👑 (win) */
  function lessonIcon(id, team) {
    if (id === 'move') return glyphEl('N', team);
    if (id === 'fight') return h('span.glyph-ic.li-ic', { 'data-team': team, style: { '--team-c': 'var(--' + team + ')' } }, ui().icon('swords'));
    var w = h('span.glyph-ic');
    if (BC.glyphs) w.innerHTML = BC.glyphs.badge(id === 'special' ? 'bolt' : 'crown'); else w.textContent = id === 'special' ? '⚡' : '👑';
    return w;
  }

  // ================================================================== HUB = PLAY mode (V3 §4.2, U §2)
  var hub = {};
  hub.mount = function (el, p) {
    hub._el = el; hub._p = p;
    var st = setup(), ids = armies();
    var root = h('div.hub');
    el.appendChild(root);
    root.appendChild(ui().topBar({ menu: { kind: 'hub' } }));
    root.appendChild(h('div.hub-logo', h('div.logo-glow'), h('img.logo', { src: 'assets/ui/logo.webp', alt: 'TIMURAJI · Battle Chess' })));
    // the King stage: your army's King, big, breathing; ‹ › (or swipe) cycle every playable army
    var kingBox = h('div.hub-kings');
    var mine = figure(kingArt(st.army), 'hub-king');
    var rivalShown = function () { return st.rival === 'random' ? A().otherArmy(st.army) : st.rival; };
    var rival = figure(kingArt(rivalShown()), 'hub-rival', true);
    var nameEl = h('div.hub-army.stroke', { 'data-testid': 'hub-army' }, ui().armyLabel(st.army).toUpperCase());
    function paintRival() {
      var r = rivalShown();
      rival.querySelector('img').src = kingArt(r);
      rival.classList.toggle('random', st.rival === 'random');
      vsChip.innerHTML = '';
      vsChip.appendChild(st.rival === 'random' ? h('span.vs-dice', ui().icon('dice')) : BC.hud.bust(kingArt(st.rival), 'vs-head', true));
      vsChip.appendChild(h('span', T('hub.vs', { army: st.rival === 'random' ? T('army.random') : ui().armyLabel(st.rival) })));
      vsChip.appendChild(ui().icon('next', 'vs-go'));
    }
    function switchArmy(dir) {
      var i = ids.indexOf(st.army);
      st.army = ids[(i + dir + ids.length) % ids.length];
      if (st.rival === st.army) st.rival = 'random';
      saveSetup(st);
      mine.querySelector('img').src = kingArt(st.army);
      nameEl.textContent = ui().armyLabel(st.army).toUpperCase();
      paintRival();
      A().sound('select', { army: st.army });
      if (!A().reducedMotion()) {
        mine.animate([{ transform: 'translateX(' + (dir * 40) + 'px) translateY(0)', opacity: 0 }, { transform: 'translateY(-30px)', opacity: 1, offset: 0.5 }, { transform: 'translateY(0)' }],
          { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      }
    }
    function cycleRival() {
      var pool = ['random'].concat(ids.filter(function (x) { return x !== st.army; }));
      st.rival = pool[(pool.indexOf(st.rival) + 1) % pool.length];
      saveSetup(st); paintRival();
      A().sound('select', { army: st.rival === 'random' ? st.army : st.rival });
    }
    var swiped = false;
    mine.addEventListener('click', function () { if (swiped) { swiped = false; return; } A().sound('tap'); A().go('army', { army: st.army }); });
    rival.addEventListener('click', function () { cycleRival(); });
    var sx = null;
    kingBox.addEventListener('pointerdown', function (e) { sx = e.clientX; });
    kingBox.addEventListener('pointerup', function (e) {
      if (sx != null && Math.abs(e.clientX - sx) > 50) { swiped = true; setTimeout(function () { swiped = false; }, 400); switchArmy(e.clientX < sx ? 1 : -1); }   // a drag is not a click
      sx = null;
    });
    kingBox.appendChild(rival); kingBox.appendChild(mine);
    kingBox.appendChild(ui().iconBtn('back', T('a11y.prevArmy'), function () { switchArmy(-1); }, { class: 'chev chev-l', 'data-testid': 'army-prev' }));
    kingBox.appendChild(ui().iconBtn('next', T('a11y.nextArmy'), function () { switchArmy(1); }, { class: 'chev chev-r', 'data-testid': 'army-next' }));
    kingBox.appendChild(ui().iconBtn('friends', T('hub.seeArmy'), function () { A().go('army', { army: st.army }); }, { class: 'hub-roster', 'data-testid': 'see-army' }));
    root.appendChild(kingBox);

    var vsChip = h('button.vs-chip', { type: 'button', 'data-testid': 'vs-chip', onClick: function () { cycleRival(); } });
    paintRival();
    // difficulty: always visible (point 23)
    var diff = ui().seg(OPPS.map(function (o) {
      return { v: o, node: h('span.df-in', ui().icon(OPP_ICON[o]), h('span', T(OPP_KEY[o]))) };
    }), st.opponent, function (v) { st.opponent = v; st.picked = true; saveSetup(st); }, 'seg-wide diff-seg');
    diff.setAttribute('data-testid', 'difficulty'); diff.setAttribute('aria-label', T('hub.difficulty'));
    var saved = M().hasSave() ? M().savedSummary() : null;
    var play = ui().btn('orange', saved ? T('btn.continue') : T('btn.play'), function () {
      if (saved) { A().go('match'); return; }
      var pr = A().progress, done = M().lessonProgress ? M().lessonProgress().done : 0;
      if (!done && !pr.chooserSeen) { chooser(st); return; }
      startMatch(st);
    }, { 'data-testid': 'play', class: 'big play-btn' });
    if (saved) {
      play.appendChild(h('span.play-sub', T('hub.saved', { n: saved.round, opp: T(OPP_KEY[saved.opponent] || 'opp.normal') }) +
        (saved.clockMs != null ? ' · ' + M().clock.fmt(saved.clockMs) : '')));
    }
    var lp = M().lessonProgress ? M().lessonProgress() : { done: 0, total: 4 };
    var tutNew = lp.done === 0;
    var tut = ui().btn(tutNew ? 'orange' : 'purple', '', function () { A().go('tutorial'); }, { class: 'mode-btn tut-btn', 'data-testid': 'tutorial' });
    tut.innerHTML = '';
    tut.appendChild(ui().icon('cap', 'mode-ic'));
    tut.appendChild(h('span.btn-label.stroke', T('hub.tutorial')));
    tut.appendChild(h('span.mode-chip' + (lp.done >= lp.total ? '.done' : ''), lp.done >= lp.total ? ui().icon('check') : T('hub.lessons', { n: lp.done })));
    if (tutNew) tut.appendChild(h('span.new-ribbon.stroke-sm', T('hub.new')));
    var camp = ui().btn('purple', '', function () { A().go('campaign'); }, { class: 'mode-btn camp-btn', 'data-testid': 'campaign' });
    camp.innerHTML = '';
    camp.appendChild(ui().icon('map', 'mode-ic'));
    camp.appendChild(h('span.btn-label.stroke', T('hub.campaign')));
    var hc = null;
    try { hc = BC.uiCampaign && typeof BC.uiCampaign.hubChip === 'function' ? BC.uiCampaign.hubChip() : null; } catch (e) { hc = null; }
    if (hc && hc.progress) camp.appendChild(h('span.mode-chip', String(hc.progress)));
    var friend = ui().btn('purple', '', function () { var s2 = Object.assign({}, st); saveSetup(st); startMatch(s2, 'friend'); }, { class: 'mode-btn friend-btn', 'data-testid': 'friend' });
    friend.innerHTML = '';
    friend.appendChild(ui().icon('friends', 'mode-ic'));
    friend.appendChild(h('span.btn-label.stroke', T('hub.friend')));
    var center = h('div.hub-center',
      nameEl, vsChip,
      h('div.diff-label', T('hub.difficulty')), diff,
      play,
      saved ? h('button.textbtn.new-game', { type: 'button', 'data-testid': 'new-battle', onClick: function () { A().sound('tap'); M().discard(); hub.onLang(); } }, T('hub.newBattle')) : null,
      h('div.hub-modes', tut, camp, friend),
      h('button.textbtn.see-army', { type: 'button', onClick: function () { A().sound('tap'); A().go('army', { army: st.army }); } }, T('hub.seeArmy')));
    root.appendChild(center);
    if (tutNew && !A().reducedMotion() && !A().progress.hints.hubTutHand) {
      A().progress.hints.hubTutHand = true; A().saveProgress();
      tut.appendChild(h('span.tut-hand', ui().icon('hand')));
    }
  };
  hub.unmount = function () {};
  hub.onLang = rerender(hub);

  /** first PLAY with 0 lessons: "New here?" (U §2.3) */
  function chooser(st) {
    var s = ui().sheet({ cls: 'chooser-layer', panel: true, testid: 'chooser' });
    s.body.classList.add('chooser');
    var done = function () { A().progress.chooserSeen = true; A().saveProgress(); };
    s.body.appendChild(h('div.ch-in',
      BC.hud.bust(kingArt(st.army), 'ch-bust'),
      h('h2.title.stroke', T('chooser.title')),
      ui().btn('orange', T('chooser.learn'), function () { done(); s.close(); startLesson('move', st.army); }, { class: 'wide big', 'data-testid': 'chooser-learn' }),
      ui().btn('purple', T('chooser.play'), function () { done(); s.close(); startMatch(st); }, { class: 'wide', 'data-testid': 'chooser-play' })));
  }

  // ================================================================== TUTORIAL mode (V3 §4.3, U §3.3)
  var tutorial = {};
  tutorial.mount = function (el, p) {
    tutorial._el = el; tutorial._p = p;
    var st = setup(), team = teamOf(st.army);
    var root = h('div.tutorial');
    el.appendChild(root);
    root.appendChild(ui().topBar({ left: 'back', title: T('tut.title'), menu: { kind: 'other' }, onBack: function () { A().go('hub', {}, { replace: true }); } }));
    var L = M().lessons(), prog = M().lessonProgress();
    var next = prog.next || L[0].id;
    root.appendChild(h('div.tut-sub', T('tut.sub', { n: L.length })));
    var list = h('div.tut-list');
    L.forEach(function (lsn, i) {
      var done = !!prog.map[lsn.id], isNext = lsn.id === next && !done;
      var state = done ? h('span.tc-state.done', ui().icon('check')) : isNext ? h('span.tc-state.next', ui().icon('play')) : h('span.tc-state.num.stroke-sm', String(i + 1));
      var card = h('button.tut-card' + (done ? '.done' : '') + (isNext ? '.next' : ''), { type: 'button', 'data-lesson': lsn.id, 'data-testid': 'lesson-' + lsn.id },
        h('span.tc-icon', { 'data-team': team }, lessonIcon(lsn.id, team)),
        h('span.tc-txt', h('b.tc-title.stroke-sm', lessonTitle(lsn.id)), h('span.tc-line', T('tut.' + lsn.id + '.b'))),
        state);
      card.addEventListener('click', function () { A().sound('tap'); startLesson(lsn.id, st.army); });
      list.appendChild(card);
    });
    root.appendChild(list);
    var allDone = prog.done >= prog.total;
    root.appendChild(h('div.tut-foot',
      ui().btn('orange', allDone ? T('tut.playNow') : T('tut.start', { name: lessonTitle(next) }), function () {
        if (allDone) startMatch(setup()); else startLesson(next, st.army);
      }, { class: 'big tut-start', 'data-testid': 'start-lesson' })));
  };
  tutorial.unmount = function () {};
  tutorial.onLang = rerender(tutorial);

  /** LESSON DONE! overlay over the board; after the last lesson: the points card + "You're ready!" (V3 §4.3) */
  function lessonDone(o) {
    o = o || {};
    var s = ui().sheet({ cls: 'ldone-layer', panel: true, dismiss: false, testid: 'lesson-done' });
    s.body.classList.add('ldone');
    var burst = h('div.ld-burst');
    for (var i = 0; i < 8; i++) burst.appendChild(h('i', { style: { '--k': i } }, ui().icon('star')));
    var stamp = h('h2.ld-title.stroke', T('tut.done'));
    var sub = h('div.ld-sub.stroke-sm', T('tut.' + o.lesson + '.t'));
    var body = h('div.ld-in', burst, stamp, sub);
    if (o.last) {
      var team = teamOf(o.army || 'tokugawa');
      var chips = h('div.ld-chips');
      ['P', 'N', 'B', 'R', 'Q'].forEach(function (c) { chips.appendChild(h('span.pt-chip', glyphEl(c, team), h('b.stroke-sm', String(matVal(c))))); });
      body.appendChild(h('div.ld-points',
        h('div.ld-rule', ui().icon('clock'), h('span', T('tut.clockRule'))),
        chips,
        h('div.ld-rule', ui().icon('crown'), h('span', T('tut.duelRule')))));
      body.appendChild(h('div.ld-ready.stroke', T('tut.ready')));
      body.appendChild(ui().btn('orange', T('tut.playNow'), function () {
        s.close(); var st = setup(); st.opponent = 'rookie'; startMatch(st);
      }, { class: 'wide big', 'data-testid': 'lesson-play' }));
      body.appendChild(h('button.textbtn', { type: 'button', onClick: function () { A().sound('tap'); s.close(); M().leave('hub'); } }, T('btn.home')));
    } else {
      body.appendChild(ui().btn('orange', T('tut.next'), function () { s.close(); startLesson(o.next, o.army); }, { class: 'wide big', 'data-testid': 'lesson-next' }));
      body.appendChild(h('button.textbtn', { type: 'button', 'data-testid': 'lesson-list', onClick: function () { A().sound('tap'); s.close(); M().leave('tutorial'); } }, T('menu.toTutorial')));
    }
    s.body.appendChild(body);
    A().sound('victory', { army: o.army, mini: true });
    return s;
  }

  // ================================================================== HOW TO WIN (§4.3) — kept as a route; How to play = the carousel
  var howto = {};
  howto.mount = function (el, p) {
    howto._el = el; howto._p = p;
    p = p || {};
    var army = p.army || setup().army, foe = A().otherArmy(army);
    var root = h('div.howto');
    el.appendChild(root);
    root.appendChild(ui().topBar({ left: 'back', title: T('howto.title'), menu: { kind: 'other' } }));
    var order = ['P', 'N', 'B', 'R', 'Q', 'K'];
    var slotOf = { P: 'P2', N: 'N1', B: 'B1', R: 'R1', Q: 'Q', K: 'K' };
    var heads = h('div.ht-heads');
    order.forEach(function (c, i) {
      var b = BC.hud.bust(ui().cut(rosterOf(army, slotOf[c]).art), 'ht-head');
      b.style.animationDelay = (i * 0.12) + 's';
      heads.appendChild(h('div.ht-hd', b, h('span.glyph', GLYPH[c])));
    });
    // V4: an even fight seen from your die — backfire · miss · wound · K.O. (the legend names the four result kinds)
    var zones = []; for (var f = 1; f <= 20; f++) zones.push(f <= 2 ? 'clash' : f <= 7 ? 'miss' : f <= 14 ? 'hit' : 'crit');
    var S = BC.fx && BC.fx.buildScale ? BC.fx.buildScale(zones, { team: teamOf(army), cls: 'ht-scale', plain: true }) : null;
    var legend = h('div.ht-legend');
    var LEG = [{ z: 'miss', k: 'kind.none', t: 'howto.lgMiss' }, { z: 'clash', k: 'kind.backfire', t: 'howto.lgClash' }, { z: 'hit', k: 'kind.wound', t: 'howto.lgHit' }, { z: 'crit', k: 'kind.ko', t: 'howto.lgCrit' }];
    LEG.forEach(function (l) { legend.appendChild(h('div.lg.lg-' + l.z, { 'data-z': l.z }, h('b', T(l.k)), h('span', T(l.t)))); });
    var demo = h('div.ht-demo', h('div.ht-tap', BC.hud.bust(kingArt(foe), 'ht-foe', true), h('div.ht-hand', ui().icon('hand'))), S ? S.el : null, legend);
    var row3 = h('div.ht-goal', BC.hud.bust(kingArt(foe), 'ht-foe2', true), h('div.ht-crown.stroke', '⏱ 5:00'));
    root.appendChild(h('div.ht-rows',
      h('div.ht-row', heads, h('p', T('howto.r1'))),
      h('div.ht-row', demo, h('p', T('howto.r2'))),
      h('div.ht-row', row3, h('p', T('howto.r3'))))
    );
    var fight = ui().btn('orange', T('btn.fight'), function () { startMatch(setup()); }, { class: 'big', 'data-testid': 'fight' });
    root.appendChild(h('div.ht-foot', fight, h('button.textbtn', { type: 'button', onClick: function () { A().sound('tap'); howtoCarousel(); } }, T('howto.more'))));
    if (!S) return;
    var LAND = [12, 5, 2, 18], ZONE = { 12: 'hit', 5: 'miss', 2: 'clash', 18: 'crit' };
    var hops = [3, 9, 16, 5, 12, 18, 8];
    var i = 0, round = 0;
    function lightLegend(z) { Array.prototype.forEach.call(legend.children, function (c) { c.classList.toggle('on', c.dataset.z === z); }); }
    howto._timer = setInterval(function () {
      var face = LAND[round % LAND.length];
      try {
        if (i < hops.length) {
          S.place(hops[i], true); S.cells.forEach(function (c) { c.classList.remove('dim', 'landed'); });
          S.nums.querySelectorAll('.cn.land').forEach(function (n) { n.remove(); });
          var first = S.nums.querySelector('.cn.first'); if (first) first.style.display = '';
          lightLegend(null);
        } else if (i === hops.length) { S.land(face); lightLegend(ZONE[face]); }
      } catch (e) { clearInterval(howto._timer); }
      i++;
      if (i >= hops.length + 9) { i = 0; round++; }
    }, 150);
  };
  howto.unmount = function () { clearInterval(howto._timer); };
  howto.onLang = rerender(howto);

  /** the How to play swipe carousel: 8 cards (V3 §4.13: clock & points, elixir, throw) */
  function howtoCarousel() {
    var s = ui().sheet({ cls: 'carousel-layer', panel: isDesktop(), testid: 'howto-sheet' });
    s.body.classList.add('carousel');
    var track = h('div.car-track');
    var team = teamOf(setup().army);
    var N = 8;
    for (var n = 1; n <= N; n++) {
      var picEl;
      if (n === 2) {
        var z = []; for (var f = 1; f <= 20; f++) z.push(f <= 2 ? 'clash' : f <= 7 ? 'miss' : f <= 14 ? 'hit' : 'crit');
        picEl = BC.fx && BC.fx.buildScale ? BC.fx.buildScale(z, { cls: 'car-scale', plain: true }).el : h('div.car-pic.stroke', '🎲');
      } else if (n === 4) {
        picEl = h('div.car-pic.car-points');
        ['P', 'N', 'B', 'R', 'Q'].forEach(function (c) { picEl.appendChild(h('span.pt-chip', glyphEl(c, team), h('b.stroke-sm', String(matVal(c))))); });
      } else if (n === 6) picEl = h('div.car-pic', ui().icon('shield'));
      else if (n === 7) {
        picEl = h('div.car-pic.car-elixir');
        for (var d = 0; d < 5; d++) picEl.appendChild(h('i' + (d < 4 ? '.on' : '')));
        if (BC.glyphs) picEl.appendChild(BC.glyphs.el(BC.glyphs.badge('bolt')));
      } else if (n === 8) picEl = h('div.car-pic.car-hold', h('span.ch-ring'), ui().icon('dice'));
      else picEl = h('div.car-pic.stroke', { 1: '♞', 3: '★', 5: '★★★' }[n]);
      track.appendChild(h('div.car-card', picEl, h('h3.stroke', T('howto.c' + n + '.t')), h('p', T('howto.c' + n + '.b'))));
    }
    var dots = h('div.car-dots');
    for (var k = 0; k < N; k++) dots.appendChild(h('i' + (k === 0 ? '.on' : '')));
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
    var ids = armies();
    var cur = (p && p.army) || setup().army; if (ids.indexOf(cur) < 0) cur = ids[0];
    var root = h('div.army');
    el.appendChild(root);
    var grid = h('div.army-grid');
    function draw() {
      grid.innerHTML = '';
      grid.dataset.team = teamOf(cur);
      SLOTS8.forEach(function (slot, i) {
        var ch = chFromRoster(cur, slot), cls = slot.charAt(0);
        var car = A().progress.career[cur + '.' + slot] || { battles: 0, kos: 0 };
        var rank = ui().rankOf(car.kos);
        var tile = h('button.tile', { type: 'button', 'data-slot': slot, 'aria-label': ch.name + ', ' + T('cls.' + cls) },
          BC.hud.bust(ch.art, 'tile-bust', ch.mirror), h('div.tile-name', ch.name), h('div.tile-title', h('span.tile-gly', GLYPH[cls]), ' ' + T('cls.' + cls)),
          rank !== 'recruit' ? h('div.ribbon.r-' + rank, T('rank.' + rank)) : null);
        if (!A().reducedMotion()) tile.style.animationDelay = (i * 30) + 'ms';
        tile.addEventListener('click', function () {
          var C = BC.data.CLASSES[cls], a = cur;
          var info = function () {
            return { ch: chFromRoster(a, slot), team: teamOf(a), career: car,
              piece: { cls: cls, hp: C.hp, maxHp: C.hp, stars: 0, armour: cls === 'K', army: a, rid: a + '.' + slot } };
          };
          BC.hud.openCharCard(info(), info);
        });
        grid.appendChild(tile);
      });
    }
    root.appendChild(ui().topBar({ left: 'back', title: T('army.title'), menu: { kind: 'other' }, onBack: function () { A().back('hub'); } }));
    var pick = ui().seg(ids.map(function (id) { return { v: id, label: ui().armyLabel(id) }; }), cur, function (v) { cur = v; army._p = { army: v }; draw(); }, 'army-seg');
    pick.setAttribute('data-testid', 'army-seg');
    root.appendChild(h('div.army-pick', pick));
    root.appendChild(grid);
    draw();
  };
  army.unmount = function () {};
  army.onLang = rerender(army);

  // ================================================================== RESULTS (§4.7, V3 §4.12)
  /** the score lines of a finished match: from s.over.score (V3) or the engine's material() (regicide / legacy) */
  function scoreOf(s) {
    var over = s.over || {}, E = BC.engine;
    var mat = function (side) {
      try { if (E && typeof E.material === 'function') return E.material(s, side); } catch (e) { /* legacy engine */ }
      var list = (s.players[side].captured || []).map(function (c) { var cls = c && c.cls ? c.cls : 'P'; return { cls: cls, pts: c && c.pts != null ? c.pts : matVal(cls), promoted: !!(c && c.promoted) }; });
      return { pts: list.reduce(function (a, c) { return a + c.pts; }, 0), list: list };
    };
    var m1 = mat('p1'), m2 = mat('p2');
    var cap = over.captured || { p1: m1.list, p2: m2.list };
    var sc = over.score || { p1: { material: m1.pts, duel: 0, total: m1.pts }, p2: { material: m2.pts, duel: 0, total: m2.pts } };
    return { score: sc, captured: cap, duel: over.duel || null };
  }
  function breakdownCard(s, meSide, hot) {
    var foeSide = meSide === 'p1' ? 'p2' : 'p1', over = s.over || {};
    var R = scoreOf(s), duel = R.duel;
    var card = h('div.breakdown', { 'data-testid': 'breakdown' });
    function col(side, label) {
      var tm = ui().team(side, s);
      var chips = h('div.bd-chips');
      var list = (R.captured[side] || []).filter(function (c) { return c && c.cls !== 'K'; });   // the King is never counted
      if (!list.length) chips.appendChild(h('span.bd-none', T('tally.none')));
      list.forEach(function (c) { chips.appendChild(h('span.pt-chip.sm', { title: c.name || T('cls.' + c.cls) }, glyphEl(c.cls, ui().team(side === 'p1' ? 'p2' : 'p1', s)), h('b.stroke-sm', String(c.pts)))); });
      return h('div.bd-col', { 'data-team': tm, 'data-side': side },
        h('div.bd-head.stroke-sm', label),
        chips,
        h('div.bd-row', h('span', T('tally.subtotal')), h('b.stroke-sm', { 'data-testid': 'res-sub-' + side }, String(R.score[side].material))));
    }
    var myLabel = hot ? ui().armyLabel(s.players[meSide].army) : T('match.you');
    var foeLabel = ui().armyLabel(s.players[foeSide].army);
    card.appendChild(h('div.bd-title.stroke-sm', T('tally.title')));
    card.appendChild(h('div.bd-cols', col(meSide, myLabel), col(foeSide, foeLabel)));
    if (duel) {
      var last = duel.rolls && duel.rolls.length ? duel.rolls[duel.rolls.length - 1] : null;
      var b = duel.bonus || { p1: 0, p2: 0 };
      var rollTxt = last ? (last[meSide] + '+' + b[meSide] + ' ' + T('res.vsShort') + ' ' + last[foeSide] + '+' + b[foeSide]) : '';
      var cell = function (side) { return duel.winner === side ? h('b.bd-prize.stroke-sm', ui().icon('crown'), '+' + (duel.prize || 5)) : h('b.bd-zero', '0'); };
      card.appendChild(h('div.bd-duel', { 'data-testid': 'res-duel' },
        cell(meSide), h('div.bd-duel-mid', h('span.bd-duel-t.stroke-sm', T('res.duelRow')), h('small', rollTxt)), cell(foeSide)));
    } else if (over.reason === 'regicide') {
      card.appendChild(h('div.bd-king', T('res.kingWin')));
    }
    card.appendChild(h('div.bd-total',
      h('b.bd-tot.stroke', { 'data-testid': 'res-total-' + meSide }, String(R.score[meSide].total)),
      h('span.bd-tot-l', T('res.total')),
      h('b.bd-tot.stroke', { 'data-testid': 'res-total-' + foeSide }, String(R.score[foeSide].total))));
    return card;
  }
  var results = {};
  results.mount = function (el, p) {
    results._el = el; results._p = p;
    var r = p && p.state ? p : null;
    if (!r) { A().go('hub', {}, { replace: true }); return; }
    var s = r.state, over = s.over || {};
    var hot = r.human == null;
    var draw = !!(r.draw || over.draw || over.winner == null);
    var won = draw ? false : (hot ? true : !!r.win);
    var winSide = over.winner || 'p1';
    var meSide = hot ? (draw ? 'p1' : winSide) : r.human;
    var root = h('div.results' + (draw ? '.draw' : won ? '.won' : '.lost'));
    el.appendChild(root);
    root.appendChild(ui().topBar({ left: 'home', menu: { kind: 'other' }, onBack: function () { A().go('hub', {}, { replace: true }); } }));
    root.appendChild(h('div.rays'));
    var titleTxt = draw ? T('res.draw') : won ? T('res.victory') : T('res.defeat');
    root.appendChild(h('div.res-head', hot && !draw ? h('div.res-army.stroke', ui().armyLabel(s.players[winSide].army).toUpperCase()) : null,
      h('h1.res-title.stroke', { 'data-testid': 'res-title' }, titleTxt)));
    var oppWas = (r.meta && r.meta.opponent) || 'veteran';
    // the winning King (or a gloating rival)
    var finalKing = function (side) { return s.board.filter(function (q) { return q && q.side === side && (q.cls === 'K' || q.leader); })[0]; };
    var king = finalKing(draw ? meSide : winSide) || finalKing(meSide);
    var art = king ? ui().charOf(king, s).art : kingArt(s.players[draw ? meSide : winSide].army);
    root.appendChild(figure(art, 'res-king' + (won ? '.hop' : '.gloat'), (draw ? meSide : winSide) !== M().bottomSide()));
    var reason = { regicide: 'res.king', time: 'res.time', surrender: 'res.surrender', duel: won ? 'res.duel' : 'res.duelLost',
      leader: 'res.reasonLeader', rout: 'res.reasonRout' }[over.reason] || (over.reason ? 'res.king' : 'res.king');
    var info = h('div.res-info',
      h('div.res-reason', { 'data-testid': 'res-reason' }, T(reason)),
      !won && !draw && !hot && over.reason === 'regicide' ? h('div.res-coach.stroke-sm', T('res.guardKing')) : null,
      won && !hot && A().progress.wins === 2 && !(A().progress.lastSetup || {}).picked ? h('div.res-coach.stroke-sm', T('res.nextNormal')) : null);
    root.appendChild(info);
    var col = h('div.res-col');
    root.appendChild(col);
    var T0 = BC.data.TIERS[s.cfg.tier] || {};
    if (over.score || over.reason === 'time' || (T0.material && ['regicide', 'surrender'].indexOf(over.reason) >= 0)) col.appendChild(breakdownCard(s, meSide, hot));
    if (!won && !draw && !hot && r.lossStreak >= 1 && oppWas !== 'rookie') {
      col.appendChild(h('button.chip.try-easy', { type: 'button', onClick: function () {
        A().sound('tap'); var st = setup(); st.opponent = 'rookie'; st.picked = true; startMatch(st);
      } }, T('res.tryEasy')));
    }
    // MVP strip
    var kos = (r.stats && r.stats.kos) || {};
    var allMine = [];
    Object.keys(kos).forEach(function (id) { if (id.indexOf(meSide + '-') === 0 && kos[id] > 0) allMine.push(id); });
    allMine.sort(function (a, b) { return kos[b] - kos[a]; });
    var pieceById = function (id) {
      var q = s.board.filter(function (x) { return x && x.id === id; })[0];
      if (q) return q;
      try { var st0 = BC.engine.newMatch(s.cfg); var p0 = st0.board.filter(function (x) { return x && x.id === id; })[0]; if (p0) return p0; } catch (e) { /* custom board */ }
      return { id: id, side: meSide, army: s.players[meSide].army, cls: 'P', hp: 0, maxHp: 1, stars: 0 };
    };
    if (allMine.length && !hot) {
      var mvp = pieceById(allMine[0]), mch = ui().charOf(mvp, s);
      col.appendChild(h('div.mvp', BC.hud.bust(mch.art, 'mvp-bust'),
        h('div.mvp-txt', h('div.mvp-name.stroke', mch.name), h('div.mvp-line', kos[mvp.id] + ' K.O.' + (mvp.stars ? ' · ' + '★★★'.slice(0, mvp.stars) : ''))),
        h('div.mvp-tag.stroke-sm', T('res.mvp'))));
      if ((r.rankUps || []).length) {
        var strip = h('div.ko-strip');
        r.rankUps.forEach(function (ru) {
          var nm = ui().charOf(pieceById(ru.id), s).name;
          strip.appendChild(h('span.chip.rankup', T('res.rankUp', { name: nm, rank: T('rank.' + ru.rank).toUpperCase() })));
        });
        col.appendChild(strip);
      }
    }
    col.appendChild(ui().btn('orange', T('btn.playAgain'), function () {
      var st = setup();
      startMatch(st, hot ? 'friend' : 'quick');
    }, { class: 'big', 'data-testid': 'play-again' }));
    col.appendChild(h('button.textbtn.home', { type: 'button', onClick: function () { A().sound('tap'); A().go('hub', {}, { replace: true }); } }, T('btn.home')));
    A().sound(won || draw ? 'victory' : 'defeat', { army: s.players[meSide].army });
  };
  results.unmount = function () {};
  results.onLang = rerender(results);

  // ================================================================== SETTINGS (§4.6 + V3: View, Battle cries)
  function settingsPanel(onLangRerender) {
    var S = A().settings;
    var onOff = function (v, fn) { return ui().seg([{ v: true, label: T('set.on') }, { v: false, label: T('set.off') }], !!v, fn); };
    var vol = h('input.slider', { type: 'range', min: '0', max: '1', step: '0.05', value: String(S.volume), 'aria-label': T('set.volume') });
    vol.addEventListener('input', function () { S.volume = +vol.value; S.muted = S.volume === 0; A().saveSettings(); });
    vol.addEventListener('change', function () { A().sound('tap'); });
    var hold = h('button.btn.btn-dark.hold', { type: 'button' }, h('i.hold-fill'), h('span.btn-label.stroke', T('set.reset')));
    var ht = 0;
    var startHold = function () { hold.classList.add('holding'); ht = setTimeout(function () { hold.classList.remove('holding'); A().resetProgress(); A().toast(T('set.resetDone')); A().sound('crown'); }, 1500); };
    var stopHold = function () { hold.classList.remove('holding'); clearTimeout(ht); };
    hold.addEventListener('pointerdown', startHold); hold.addEventListener('pointerup', stopHold); hold.addEventListener('pointerleave', stopHold);
    var row = function (label, ctl, cls) { return h('div.set-row' + (cls ? '.' + cls : ''), h('span.set-label', label), ctl); };
    var view = ui().seg(A().VIEWS.map(function (v) { return { v: v, label: T('view.' + v) }; }), S.view, function (v) { A().setView(v); }, 'set-view');
    view.setAttribute('data-testid', 'set-view');
    ui().live(view, 'bc:view', function () { Array.prototype.forEach.call(view.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === A().settings.view)); }); });
    return h('div.set-panel',
      row(T('set.volume'), vol),
      row(T('set.view'), view, 'wrap'),
      row(T('set.cries'), onOff(S.cries !== false, function (v) { A().setCries(v); })),
      row(T('set.speed'), ui().seg([{ v: 'normal', label: T('set.speedNormal') }, { v: 'fast', label: T('set.speedFast') }], S.speed === 'fast' ? 'fast' : 'normal',
        function (v) { S.speed = v; A().saveSettings(); })),
      // V4 §3.5: every battle ends on TAP TO CONTINUE (default) or closes by itself after 2 / 4 s
      row(T('set.battleAuto'), ui().seg([{ v: 0, label: T('set.battleAuto.tap') }, { v: 2, label: T('set.battleAuto.a2') }, { v: 4, label: T('set.battleAuto.a4') }], S.battleAuto || 0,
        function (v) { S.battleAuto = v; A().saveSettings(); }, 'set-auto'), 'wrap'),
      row(T('set.vibration'), onOff(S.vibration, function (v) { S.vibration = v; A().saveSettings(); })),
      row(T('set.language'), ui().langToggle()),
      row(T('set.reducedMotion'), onOff(S.reducedMotion, function (v) { S.reducedMotion = v; A().saveSettings(); })),
      onLangRerender === false ? null : hold);
  }
  var settings = {};
  settings.mount = function (el, p) {
    settings._el = el; settings._p = p;
    var root = h('div.settings');
    el.appendChild(root);
    root.appendChild(ui().topBar({ left: 'back', title: T('set.title'), menu: { kind: 'other' }, quick: false, onBack: function () { A().back('hub'); } }));
    root.appendChild(settingsPanel());
  };
  settings.unmount = function () {};
  settings.onLang = rerender(settings);
  /** settings as a sheet over a running match (the match stays mounted and paused) */
  function settingsSheet() {
    var s = ui().sheet({ cls: 'set-layer', panel: isDesktop(), testid: 'settings-sheet', onLang: function () { fillS(); } });
    function fillS() {
      var old = s.body.querySelector(':scope > .ss-in'); if (old) old.remove();
      s.body.appendChild(h('div.ss-in', h('h2.title.stroke', T('set.title')), settingsPanel(false)));
    }
    fillS();
    return s;
  }

  // ================================================================== match (the screen lives in ui-hud.js; the shell adds ☰ + clock)
  /* Until match-ui builds its own V3 top row (it may render [data-testid=menu] itself), the shell swaps the v2 pause
     button for the ☰ MENU button and puts the clock / lesson chip / round chip next to it (V3 §4.1). */
  function matchCtx() {
    var m = M(), k = m.kind ? m.kind() : 'quick';
    return { kind: k === 'lesson' ? 'lesson' : (k === 'mission' || k === 'campaign' || m.script) ? 'campaign' : 'match' };
  }
  function lessonChipText() {
    var L = M().lesson; if (!L) return '';
    return (L.idx + 1) + '/' + L.n + ' · ' + T('tut.' + L.id + '.t');
  }
  function decorateMatch(el) {
    var root = el.querySelector('.match'); if (!root) return;
    if (root.querySelector('[data-testid=menu]')) return;           // match-ui renders its own bar
    var top = root.querySelector('.m-top') || root.appendChild(h('div.m-top'));
    var old = top.querySelector('.m-pause'); if (old) old.remove();
    top.classList.add('shell-top');
    var m = M();
    var mid = null;
    if (m.lesson) mid = h('div.tb-chip.lesson-chip.stroke-sm', { 'data-testid': 'lesson-chip' }, lessonChipText());
    else if (m.clock && m.clock.live()) mid = ui().clockChip();
    var wrap = h('span.pause-wrap', { 'data-testid': 'pause' }, ui().menuButton(matchCtx));
    if (mid) top.appendChild(mid);
    top.appendChild(wrap);
  }
  var match = {
    mount: function (el, p) { BC.hud.mount(el, p); try { decorateMatch(el); } catch (e) { console.warn(e); } match._el = el; if (M().clock) M().clock.resume('away'); },
    unmount: function () { if (M().clock) M().clock.pause('away'); BC.hud.unmount(); },
    onKey: function (e) {
      /* Esc / P open the ☰ panel (the v2 pause sheet is retired) */
      if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && M().state && !document.querySelector('.layer:not(.out)') && match._el && match._el.querySelector('.shell-top')) {
        ui().menuPanel(matchCtx()); return true;
      }
      return BC.hud.onKey(e);
    },
    onLang: function () {
      BC.hud.onLang();
      var chip = match._el && match._el.querySelector('.shell-top .lesson-chip'); if (chip) chip.textContent = lessonChipText();
      if (match._el && !match._el.querySelector('[data-testid=menu]')) { try { decorateMatch(match._el); } catch (e) { console.warn(e); } }
      var mb = match._el && match._el.querySelector('.shell-top .menu-btn');
      if (mb) { mb.setAttribute('aria-label', T('menu.a11y')); mb.setAttribute('title', T('menu.a11y')); var l = mb.querySelector('.mb-l'); if (l) l.textContent = T('menu.title'); }
    }
  };

  return { screens: { hub: hub, tutorial: tutorial, howto: howto, army: army, results: results, settings: settings, match: match,
    howtoCarousel: howtoCarousel, settingsSheet: settingsSheet, lessonDone: lessonDone, chooser: chooser, chFromRoster: chFromRoster, rosterOf: rosterOf,
    breakdownCard: breakdownCard, scoreOf: scoreOf } };
});
