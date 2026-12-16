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
   *  Normal after 2 wins, unless they picked a difficulty themselves; the auto value always shows as selected. Auto Battle
   *  (settings.play 'auto', real time) starts on Normal: its autopilot is tuned to win 35–40 % hands-off there; Siege
   *  (settings.play 'siege', V6) starts on Normal too. */
  function setup() {
    var p = A().progress, s = p.lastSetup || {}, ids = armies();
    var sg = A().settings.play === 'siege' || A().settings.play === 'treasure';   // V6 «Осада» / V8 «Сокровища»: Normal from the first match, like Auto Battle
    var auto = !sg && (p.wins || 0) < 2 && A().settings.play !== 'auto' ? 'rookie' : 'veteran';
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
    var rv = st.rival === 'random' && st.shown && st.shown !== st.army ? st.shown : st.rival;   // V41 N1: the rival you saw
    M().start({ kind: kind || 'quick', opponent: st.opponent, army: st.army, rival: rv });
    if (A().current() !== 'rt' && A().current() !== 'siege' && A().current() !== 'treasure' && A().current() !== 'aibattle') A().go('match', {}, { replace: false });   // V5: «Автобитва» / V6 «Осада» / AI BATTLE went to their own real-time screens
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

  // ================================================================== HUB = PLAY mode (V3 §4.2, U §2; V41 N1/N2)
  /* V41: the characters are the hero in the CENTRE — a swipe/drag/scroll carousel of every army's King (neighbours
     peek in at the sides), the rival King faces you on desktop — and every action lives in the bottom thumb zone.
     Nobody hides behind a "?": a 🎲 rival is a real, randomly picked army shown in full colour (re-picked on every
     visit and on a tap of the dice chip); the match is played against exactly the rival you saw. */
  function pickRival(army, not) {
    var pool = armies().filter(function (x) { return x !== army; });
    if (pool.length > 1 && not) pool = pool.filter(function (x) { return x !== not; });
    if (!pool.length) return A().otherArmy(army);
    return pool[Math.floor(Math.random() * pool.length) % pool.length];   // UI-only pick (not engine randomness)
  }
  var hub = {};
  hub.mount = function (el, p) {
    hub._el = el; hub._p = p;
    var st = setup(), ids = armies();
    st.shown = pickRival(st.army);
    var rivalShown = function () { return st.rival === 'random' ? st.shown : st.rival; };
    var root = h('div.hub.v41');
    el.appendChild(root);
    root.appendChild(ui().topBar({ menu: { kind: 'hub' } }));
    root.appendChild(h('div.hub-logo', h('div.logo-glow'), h('img.logo', { src: 'assets/ui/logo.webp', alt: 'TIMURAJI · Battle Chess' })));

    // ---- the stage: your King carousel (+ the rival King on desktop)
    var stage = h('div.hub-kings.hub-stage', { 'data-testid': 'hub-stage' });
    var car = h('div.hub-car', { 'data-testid': 'hub-car' });
    var items = ids.map(function (id) {
      var f = figure(kingArt(id), 'car-item');
      f.dataset.army = id;
      f.setAttribute('aria-label', ui().armyLabel(id));
      car.appendChild(f);
      return f;
    });
    var mine = items[ids.indexOf(st.army)] || items[0];
    var nameEl = h('div.hub-army.stroke', { 'data-testid': 'hub-army' }, ui().armyLabel(st.army).toUpperCase());
    var rival = figure(kingArt(rivalShown()), 'hub-rival', true);
    rival.setAttribute('data-testid', 'hub-rival');
    var rivalName = h('div.rv-name.stroke-sm');
    var rivalPlate = h('button.rv-plate', { type: 'button', 'data-testid': 'rival-plate', 'aria-label': T('hub.vs', { army: '' }).trim(), onClick: function () { cycleRival(); } }, rivalName, ui().icon('next', 'rv-go'));
    var vsMark = h('div.hub-vs.stroke', T('hub.vsMark'));
    var vsChip = h('button.vs-chip', { type: 'button', 'data-testid': 'vs-chip', onClick: function () { cycleRival(); } });
    var dice = h('button.dice-chip', { type: 'button', 'data-testid': 'rival-dice', 'aria-label': T('hub.reroll'), title: T('hub.reroll'),
      onClick: function (e) { e.stopPropagation(); reroll(); } }, ui().icon('dice'));

    function spacing() {
      var w = car.clientWidth || window.innerWidth;
      return isDesktop() ? Math.min(210, w * 0.36) : Math.min(190, w * 0.44);
    }
    var dragDx = 0;
    function layout() {
      var cur = ids.indexOf(st.army), n = ids.length, sp = spacing();
      items.forEach(function (f, i) {
        var o = i - cur;
        if (o > n / 2) o -= n; if (o < -n / 2) o += n;
        var x = o + dragDx / sp, a = Math.min(1, Math.abs(x));
        f.style.transform = 'translateX(-50%) translateX(' + (x * sp).toFixed(1) + 'px) scale(' + (1 - 0.4 * a).toFixed(3) + ')';
        f.style.opacity = Math.abs(x) > 1.55 ? '0' : String(1 - 0.45 * a);
        f.style.zIndex = String(10 - Math.round(Math.abs(x) * 3));
        f.classList.toggle('cur', o === 0);
        f.classList.toggle('side', o !== 0);
        f.setAttribute('aria-hidden', String(o !== 0));
      });
      mine = items[cur];
    }
    function paintRival() {
      var r = rivalShown(), rnd = st.rival === 'random';
      rival.querySelector('img').src = kingArt(r);
      rival.classList.toggle('random', rnd);
      rival.dataset.army = r;
      rivalName.textContent = ui().armyLabel(r);
      rivalPlate.classList.toggle('rnd', rnd);
      if (rnd) rivalPlate.insertBefore(dice, rivalName); else if (dice.parentNode) dice.remove();
      vsChip.innerHTML = '';
      var head = h('span.vs-headwrap', BC.hud.bust(kingArt(r), 'vs-head', true));
      if (rnd) head.appendChild(h('span.vs-dice-mini', ui().icon('dice')));
      vsChip.appendChild(head);
      vsChip.appendChild(h('span', T('hub.vs', { army: ui().armyLabel(r) })));
      vsChip.appendChild(ui().icon('next', 'vs-go'));
      vsChip.dataset.rival = r; vsChip.classList.toggle('rnd', rnd);
    }
    function bump(node) {
      if (A().reducedMotion() || !node.animate) return;
      node.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-14px) scale(1.04)', offset: 0.45 }, { transform: 'translateY(0) scale(1)' }],
        { duration: 380, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    }
    function switchArmy(dir) {
      var i = ids.indexOf(st.army);
      st.army = ids[(i + dir + ids.length) % ids.length];
      if (st.rival === st.army) st.rival = 'random';
      if (st.shown === st.army) st.shown = pickRival(st.army);
      saveSetup(st);
      nameEl.textContent = ui().armyLabel(st.army).toUpperCase();
      dragDx = 0; layout(); paintRival();
      A().sound('select', { army: st.army });
      var img = mine.querySelector('.fg-img'); if (img) bump(img);
    }
    function goTo(army) { var d = ids.indexOf(army) - ids.indexOf(st.army), n = ids.length; if (d > n / 2) d -= n; if (d < -n / 2) d += n; if (d) switchArmy(d); }
    function reroll() {
      if (st.rival !== 'random') st.rival = 'random';
      st.shown = pickRival(st.army, st.shown);
      saveSetup(st); paintRival();
      A().sound('select', { army: st.shown });
      var img = rival.querySelector('.fg-img'); if (img) bump(img);
    }
    function cycleRival() {
      var pool = ['random'].concat(ids.filter(function (x) { return x !== st.army; }));
      st.rival = pool[(pool.indexOf(st.rival) + 1) % pool.length];
      if (st.rival === 'random') st.shown = pickRival(st.army, st.shown);
      saveSetup(st); paintRival();
      A().sound('select', { army: rivalShown() });
      var img = rival.querySelector('.fg-img'); if (img) bump(img);
    }
    // drag / swipe (pointer), wheel / trackpad scroll, tap a neighbour to bring it to the centre
    var sx = null, sy = 0, moved = false, swallow = false;
    car.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; moved = false; });
    car.addEventListener('pointermove', function (e) {
      if (sx == null) return;
      var dx = e.clientX - sx;
      if (!moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - sy)) { moved = true; car.classList.add('dragging'); try { car.setPointerCapture(e.pointerId); } catch (er) { /* synthetic */ } }
      if (moved) { dragDx = Math.max(-spacing() * 1.2, Math.min(spacing() * 1.2, dx)); layout(); }
    });
    function endDrag(e) {
      if (sx == null) return;
      var dx = e && e.clientX != null ? e.clientX - sx : dragDx;
      car.classList.remove('dragging');
      sx = null;
      if (moved) {
        swallow = true; setTimeout(function () { swallow = false; }, 300);   // a drag is not a click
        if (Math.abs(dx) > Math.min(60, spacing() * 0.28)) switchArmy(dx < 0 ? 1 : -1); else { dragDx = 0; layout(); }
      }
      moved = false;
    }
    car.addEventListener('pointerup', endDrag);
    car.addEventListener('pointercancel', function () { car.classList.remove('dragging'); sx = null; moved = false; dragDx = 0; layout(); });
    var wheelAt = 0;
    stage.addEventListener('wheel', function (e) {
      var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) < 12) return;
      e.preventDefault();
      var now = Date.now(); if (now - wheelAt < 380) return; wheelAt = now;
      switchArmy(d > 0 ? 1 : -1);
    }, { passive: false });
    items.forEach(function (f) {
      f.addEventListener('click', function () {
        if (swallow) return;
        if (f.dataset.army !== st.army) { goTo(f.dataset.army); return; }
        A().sound('tap'); A().go('army', { army: st.army });
      });
    });
    rival.addEventListener('click', function () { cycleRival(); });
    stage.appendChild(car);
    stage.appendChild(h('div.hub-rival-wrap', rival, rivalPlate));
    stage.appendChild(vsMark);
    stage.appendChild(ui().iconBtn('back', T('a11y.prevArmy'), function () { switchArmy(-1); }, { class: 'chev chev-l', 'data-testid': 'army-prev' }));
    stage.appendChild(ui().iconBtn('next', T('a11y.nextArmy'), function () { switchArmy(1); }, { class: 'chev chev-r', 'data-testid': 'army-next' }));
    stage.appendChild(ui().iconBtn('friends', T('hub.seeArmy'), function () { A().go('army', { army: st.army }); }, { class: 'hub-roster', 'data-testid': 'see-army' }));
    root.appendChild(stage);
    var dots = h('div.hub-dots');
    function paintDots() { dots.innerHTML = ''; ids.forEach(function (id) { dots.appendChild(h('i' + (id === st.army ? '.on' : ''))); }); }
    // V5:board — the BOARD switch [V1 | V2] next to the rival line (phone) / under the difficulty, beside PLAY (desktop)
    var bmode = h('div.hub-bm', { 'data-testid': 'hub-board-mode' }, h('span.hub-bm-l.stroke-sm', T('bm.title')), ui().boardSeg('hub-bm-seg'));
    root.appendChild(h('div.hub-names', h('div.hub-me', nameEl, dots), h('div.hub-vsline', vsChip, isDesktop() ? null : bmode)));
    paintRival();
    var _layout = layout; layout = function () { _layout(); paintDots(); };
    layout();
    hub._onResize = function () { layout(); };
    window.addEventListener('resize', hub._onResize);
    requestAnimationFrame(function () { layout(); });

    // ---- the thumb zone: difficulty, PLAY, modes
    var diff = ui().seg(OPPS.map(function (o) {
      return { v: o, node: h('span.df-in', ui().icon(OPP_ICON[o]), h('span', T(OPP_KEY[o]))) };
    }), st.opponent, function (v) { st.opponent = v; st.picked = true; saveSetup(st); }, 'seg-wide diff-seg');
    diff.setAttribute('data-testid', 'difficulty'); diff.setAttribute('aria-label', T('hub.difficulty'));
    var saved = M().hasSave() ? M().savedSummary() : null;
    var play = ui().btn('orange', saved ? T('btn.continue') : T('btn.play'), function () {
      if (saved) { A().go('match'); return; }
      // owner (round 5): Play starts the match at once — no Tutorial / Play sheet; the Tutorial lives on the hub's own button
      A().progress.chooserSeen = true;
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
    var games = ui().btn('purple', '', function () { A().go('games'); }, { class: 'mode-btn games-btn', 'data-testid': 'games' });
    games.innerHTML = '';
    games.appendChild(ui().icon('dice', 'mode-ic'));
    games.appendChild(h('span.btn-label.stroke', T('hub.games')));
    // the GAME MODE choice before the match — [♟ Classic] [⚡ Auto Battle], what it means under it
    var playD = h('small.play-d', { 'data-testid': 'play-d' }, T('play.' + A().normPlay(A().settings.play) + '.d'));
    // V5 real time: the deck chip under the mode switch (only in «Автобитва»)
    var deckChip = h('button.chip.hub-rtdeck', { type: 'button', 'data-testid': 'rt-deck', onClick: function () { A().sound('tap'); if (BC.rtui && BC.rtui.deckSheet) BC.rtui.deckSheet(); } }, '🂠 ' + T('rt.deck'));
    var deckVis = function () { deckChip.hidden = A().normPlay(A().settings.play) !== 'auto' || !(BC.rtui && BC.rtui.deckSheet); };
    deckVis();
    if (BC.late && !BC.late.ready && BC.late.then) BC.late.then(function () { deckVis(); });   // the deck sheet lives in the late bundle
    var playRow = h('div.hub-play', ui().playSeg('hub-playseg'), playD, deckChip);
    ui().live(playD, 'bc:play', function () {
      playD.textContent = T('play.' + A().normPlay(A().settings.play) + '.d'); deckVis();
      if (!st.picked) {                                       // the auto difficulty follows the mode (Auto Battle starts on Normal)
        st.opponent = setup().opponent;
        Array.prototype.forEach.call(diff.children, function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === st.opponent)); });
      }
    });
    var center = h('div.hub-center.hub-thumb',
      diff,
      play,
      isDesktop() ? bmode : null,
      saved ? h('button.textbtn.new-game', { type: 'button', 'data-testid': 'new-battle', onClick: function () { A().sound('tap'); M().discard(); hub.onLang(); } }, T('hub.newBattle')) : null,
      h('div.hub-modes', tut, camp, friend, games));
    center.insertBefore(playRow, play);                     // GAME MODE right above PLAY
    root.appendChild(center);
    if (tutNew && !A().reducedMotion() && !A().progress.hints.hubTutHand) {
      A().progress.hints.hubTutHand = true; A().saveProgress();
      tut.appendChild(h('span.tut-hand', ui().icon('hand')));
    }
    hub._st = st;
  };
  hub.unmount = function () { if (hub._onResize) window.removeEventListener('resize', hub._onResize); hub._onResize = null; };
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
        // V3 «higher total wins» against an average roll: ≈ 5 % backfire · 20 % miss · 20 % wound · 55 % K.O. (exact 7 / 23 / 17.5 / 52.5)
        var v3s = A().settings && A().settings.mech === 'v3';
        var z = []; for (var f = 1; f <= 20; f++) z.push(v3s ? (f <= 1 ? 'clash' : f <= 5 ? 'miss' : f <= 9 ? 'hit' : 'crit') : (f <= 2 ? 'clash' : f <= 7 ? 'miss' : f <= 14 ? 'hit' : 'crit'));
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
      // V3 (the default Brawl rules) reads its own dice card: «higher total wins» (COMBAT_M3 KO / MISS / BF)
      var bKey = n === 2 && A().settings && A().settings.mech === 'v3' ? 'howto.c2.m3' : 'howto.c' + n + '.b';
      track.appendChild(h('div.car-card', picEl, h('h3.stroke', T('howto.c' + n + '.t')), h('p', T(bKey))));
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
  /** V3 "Brawl": {board: {p1:[{cls,pts}], p2}, score: {side: {material, bounty, total}}} for the results card, else null */
  function m3Board(s, R) {
    var E = BC.engine;
    if (!s || !s.m3 || !E || !E.m3 || !E.m3.on(s)) return null;
    var sc = R.score && R.score.p1 && R.score.p1.bounty != null ? R.score : E.m3.score(s), board = (s.over && s.over.board) || { p1: [], p2: [] };
    if (!(s.over && s.over.board)) s.board.forEach(function (p) { if (p && p.cls !== 'K') board[p.side].push({ cls: p.cls, pts: matVal(p.cls) }); });
    return { board: board, score: sc };
  }
  /** V7 «Осада»: ONE definition of the tallies everywhere on the results — the two time tiebreaks: the King's ❤ at the end, then
   *  the material each side ate (pawn 1, knight 3, bishop 3, rook 5, queen 9; the King never counts). The engine's numbers
   *  (sgEnd: kingHp, eaten, eatenValue) when there, else the captured lists. Pure.
   *  siegeTally(sgm, s) → {eaten: {p1, p2} (pieces), value: {p1, p2} (material), kingHp: {p1, p2}, list: {p1: [captured], p2}} */
  function siegeTally(sgm, s) {
    sgm = sgm || {};
    var D0 = BC.data && BC.data.SIEGE_V6, M = (D0 && D0.MATERIAL) || null;
    var out = { eaten: {}, value: {}, kingHp: {}, list: {} };
    ['p1', 'p2'].forEach(function (side) {
      var cap = (s && s.players && s.players[side] && s.players[side].captured) || [];
      var pieces = cap.filter(function (c) { return c && c.cls !== 'K'; });
      out.list[side] = pieces;
      out.eaten[side] = sgm.eaten && sgm.eaten[side] != null ? sgm.eaten[side] : pieces.length;
      out.value[side] = sgm.eatenValue && sgm.eatenValue[side] != null ? sgm.eatenValue[side]
        : pieces.reduce(function (a, c) { return a + (M && M[c.cls] != null ? M[c.cls] : matVal(c.cls)); }, 0);
      out.kingHp[side] = sgm.kingHp && sgm.kingHp[side] != null ? sgm.kingHp[side] : null;
    });
    return out;
  }
  function breakdownCard(s, meSide, hot, sgm) {
    var foeSide = meSide === 'p1' ? 'p2' : 'p1', over = s.over || {};
    var R = scoreOf(s), duel = R.duel;
    var card = h('div.breakdown', { 'data-testid': 'breakdown' });
    if (sgm) return siegeCard(s, meSide, hot, sgm, card);
    var m3b = m3Board(s, R);                       // V3 "Brawl" (QA #8): troops on the board + bounty, as the score counts
    function col(side, label) {
      var tm = ui().team(side, s);
      var chips = h('div.bd-chips');
      if (m3b) {                                  // owner (score round): only the enemy pieces this side ate
        var eat = (R.captured[side] || []).filter(function (c) { return c && c.cls !== 'K'; }), foeTm = ui().team(side === 'p1' ? 'p2' : 'p1', s);
        chips.appendChild(h('div.bd-lbl', T('m3.tally.eaten')));
        if (!eat.length) chips.appendChild(h('span.bd-none', T('tally.none')));
        eat.forEach(function (c) { chips.appendChild(h('span.pt-chip.sm', { title: c.name || T('cls.' + c.cls) }, glyphEl(c.cls, foeTm))); });
        return h('div.bd-col', { 'data-team': tm, 'data-side': side },
          h('div.bd-head.stroke-sm', label),
          chips,
          h('div.bd-row', h('span', T('m3.tally.kills')), h('b.stroke-sm', { 'data-testid': 'res-sub-' + side }, String(eat.length))));
      }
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
    card.appendChild(h('div.bd-title.stroke-sm', T(m3b ? 'm3.tally.title' : 'tally.title')));
    card.appendChild(h('div.bd-cols', col(meSide, myLabel), col(foeSide, foeLabel)));
    // V3/V4: level on pieces taken → the value of the pieces taken is the tiebreak — shown, so a 5 : 5 «win» is explained
    var sc3 = m3b && m3b.score;
    if (sc3 && sc3[meSide] && sc3[foeSide] && sc3[meSide].kills === sc3[foeSide].kills && over.reason === 'time')
      card.appendChild(h('div.bd-row.bd-value', { 'data-testid': 'res-value' }, h('b.stroke-sm', String(sc3[meSide].value || 0)), h('span', T('m3.tally.value')), h('b.stroke-sm', String(sc3[foeSide].value || 0))));
    if (duel) {
      var last = duel.rolls && duel.rolls.length ? duel.rolls[duel.rolls.length - 1] : null;
      var b = duel.bonus || { p1: 0, p2: 0 };
      var rollTxt = last ? (last[meSide] + '+' + b[meSide] + ' ' + T('res.vsShort') + ' ' + last[foeSide] + '+' + b[foeSide]) : '';
      var cell = function (side) { return duel.winner === side ? h('b.bd-prize.stroke-sm', ui().icon('crown'), duel.prize === 0 ? '' : '+' + (duel.prize || 5)) : h('b.bd-zero', '0'); };
      card.appendChild(h('div.bd-duel', { 'data-testid': 'res-duel' },
        cell(meSide), h('div.bd-duel-mid', h('span.bd-duel-t.stroke-sm', T('res.duelRow')), h('small', rollTxt)), cell(foeSide)));
    } else if (over.reason === 'regicide') {
      card.appendChild(h('div.bd-king', T('res.kingWin')));
    }
    card.appendChild(h('div.bd-total',
      h('b.bd-tot.stroke', { 'data-testid': 'res-total-' + meSide }, String((m3b || R).score[meSide].total)),
      h('span.bd-tot-l', T('res.total')),
      h('b.bd-tot.stroke', { 'data-testid': 'res-total-' + foeSide }, String((m3b || R).score[foeSide].total))));
    return card;
  }
  /** V7 «Осада»: the score card — per side the enemy pieces it ate (chips), «Съедено (очки) 17» (the chips show the pieces) and «❤ короля ❤2»;
   *  the same numbers as the block on top (siegeTally) */
  function siegeCard(s, meSide, hot, sgm, card) {
    var foeSide = meSide === 'p1' ? 'p2' : 'p1', g = siegeTally(sgm, s);
    card.classList.add('bd-siege');
    function col(side, label) {
      var chips = h('div.bd-chips'), foeTm = ui().team(side === 'p1' ? 'p2' : 'p1', s);
      chips.appendChild(h('div.bd-lbl', T('m3.tally.eaten')));
      if (!g.list[side].length) chips.appendChild(h('span.bd-none', T('tally.none')));
      g.list[side].forEach(function (c) { chips.appendChild(h('span.pt-chip.sm', { title: c.name || T('cls.' + c.cls) }, glyphEl(c.cls, foeTm))); });
      return h('div.bd-col', { 'data-team': ui().team(side, s), 'data-side': side },
        h('div.bd-head.stroke-sm', label),
        chips,
        h('div.bd-row', h('span', T('sg.res.material')), h('b.stroke-sm', { 'data-testid': 'res-sub-' + side, title: T('sg.res.materialN', { n: g.eaten[side] }) }, String(g.value[side]))),
        g.kingHp[side] != null ? h('div.bd-row', h('span', T('sg.res.kingHp')), h('b.stroke-sm', { 'data-testid': 'res-kinghp-' + side }, '❤' + g.kingHp[side])) : null);
    }
    card.appendChild(h('div.bd-title.stroke-sm', T('m3.tally.title')));
    card.appendChild(h('div.bd-cols', col(meSide, hot ? ui().armyLabel(s.players[meSide].army) : T('match.you')), col(foeSide, ui().armyLabel(s.players[foeSide].army))));
    return card;
  }
  /** V7 «Осада»: the one-screen results block (testid res-siege) — «❤ короля 2 : 1 · Съедено 17 : 14» (you first; the number that
   *  decided a time win is lit: King ❤ for timeKing, material for timeEaten) and «Высадок 21 · Ходов 26 · Ударов по королю 2» */
  function siegeBlock(g, s) {
    var tl = siegeTally(g, s), st = g.stats || {};
    var two = function (o, pre) { o = o || {}; return (pre || '') + (o.p1 != null ? o.p1 : 0) + ' : ' + (pre || '') + (o.p2 != null ? o.p2 : 0); };
    var dec = g.reason === 'timeKing' ? 'king' : g.reason === 'timeEaten' ? 'eaten' : '';
    var kingPart = tl.kingHp.p1 != null || tl.kingHp.p2 != null ? h('span.res-sg-k' + (dec === 'king' ? '.dec' : ''), { 'data-testid': 'res-sg-king' }, T('sg.res.kingHp') + ' ' + two(tl.kingHp)) : null;
    var eatPart = h('span.res-sg-e' + (dec === 'eaten' ? '.dec' : ''), { 'data-testid': 'res-sg-eaten' }, T('sg.res.eaten') + ' ' + two(tl.value));
    var line2 = [T('sg.res.deploys') + ' ' + (st.deploys || 0), T('sg.res.turns') + ' ' + (st.turns || g.turns || 0)];
    if (st.kingBlows) line2.push(T('sg.res.kingBlows') + ' ' + st.kingBlows);
    return h('div.res-auto.res-siege', { 'data-testid': 'res-siege' },
      h('div.res-auto-t', kingPart, kingPart ? ' · ' : '', eatPart),
      h('div.res-auto-k', line2.join(' · ')));
  }
  /** V8 «Сокровища»: the results block (testid res-treasure) — four clean stat chips (gold brought home you : foe, the Camps' lives,
   *  fights won, the XP earned; the deciding one lit), then one quiet line (turns · castle) and the hero's moment. No outlined box. */
  function treasureBlock(g, v6) {
    var st = g.stats || {}, two = function (o) { o = o || {}; return (o.p1 != null ? o.p1 : 0) + ' : ' + (o.p2 != null ? o.p2 : 0); };
    var dec = { limitCamp: 'camp', camp: 'camp', limitGold: 'gold', limitCastle: 'castle' }[g.reason] || '';
    var own = g.castle === 'p1' ? T('tr.res.you') : g.castle === 'p2' ? T('tr.res.foe') : T('tr.res.nobody');
    var chip = function (cls, tid, label, val, on) {
      return h('div.res-tr-chip.' + cls + (on ? '.dec' : ''), { 'data-testid': tid }, h('b', String(val)), h('small', label));
    };
    var xp = v6 && v6.reward ? v6.reward.xp || 0 : null;
    if (g.rt) return treasureBlockRt(g, v6, chip, two, own, xp);
    var chips = h('div.res-tr-chips',
      chip('res-tr-g', 'res-tr-gold', T('tr.res.bankedVs'), two(g.banked), dec === 'gold'),   // r2: «you : foe» named — not the reward
      chip('res-tr-c', 'res-tr-camp', T('tr.camp'), two(g.campHp), dec === 'camp'),
      chip('res-tr-w', 'res-tr-fights', T('tr.res.fights'), st.won || 0, false),
      xp != null ? chip('res-tr-x', 'res-tr-xp', T('tr.res.xp'), '+' + xp, false) : null);
    var line2 = h('div.res-auto-k.res-tr-line', T('tr.res.turns') + ' ' + (g.round || 0) + ' · ',
      h('span.res-tr-k' + (dec === 'castle' ? '.dec' : ''), { 'data-testid': 'res-tr-castle' }, T('tr.res.castle') + ': ' + own));
    var prog = null;
    if (v6 && v6.reward) {
      var bits = [T('tr.res.prize', { n: v6.reward.gold || 0 })];        // r2: the purse reward, labelled (≠ the gold brought home)
      if (v6.levelUps && v6.levelUps.length) bits.push(T('tr.res.level', { n: v6.levelUps[v6.levelUps.length - 1] }));
      prog = h('span.res-tr-prog', { 'data-testid': 'res-tr-reward' }, ' · ' + bits.join(' · '));
      line2.appendChild(prog);
    }
    var hero = null, hs = st.heroes || {}, best = null;
    Object.keys(hs).forEach(function (slot) { var x = hs[slot]; if (x && x.moment && (!best || (x.kills || 0) > (best.x.kills || 0))) best = { slot: slot, x: x }; });
    if (best) {
      var nm = heroNm(g, best);
      hero = h('div.res-auto-k.res-tr-hero', { 'data-testid': 'res-tr-hero' }, '⭐ ' + T('tr.res.hero', { name: nm, line: T('tr.moment.' + best.x.moment) }));
    }
    return h('div.res-treasure', { 'data-testid': 'res-treasure' }, scoreTable(g), chips, line2, hero);
  }
  /** BASH BATTLE (real time, ADDENDUM 22): the turn-era items go («Ходов N», «Ставка 100 : 100», «Боёв выиграно») — the points
   *  table (incl. «Форты к гонгу»), then chips that mean something in real time: the battle time, kills and forts taken
   *  (you : foe) and the XP; one quiet line (castle · reward) and the hero's moment */
  function treasureBlockRt(g, v6, chip, two, own, xp) {
    var mmss = function (ms) { var s = Math.max(0, Math.round((ms || 0) / 1000)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); };
    var chips = h('div.res-tr-chips',
      g.ms != null ? chip('res-tr-t', 'res-tr-time', T('tr.res.time'), mmss(g.ms), false) : null,
      chip('res-tr-kl', 'res-tr-kills', T('tr.res.killed'), two(g.kills || { p1: (g.stats || {}).kills, p2: (g.foe || {}).kills }), false),
      chip('res-tr-f', 'res-tr-forts', T('tr.res.forts'), two(g.forts), false),
      g.felled ? chip('res-tr-fl', 'res-tr-felled', T('tr.res.felled'), two(g.felled), false) : null,   // ADDENDUM 27 B: structures felled
      xp != null ? chip('res-tr-x', 'res-tr-xp', T('tr.res.xp'), '+' + xp, false) : null);
    var line2 = h('div.res-auto-k.res-tr-line', h('span.res-tr-k', { 'data-testid': 'res-tr-castle' }, T('tr.res.castle') + ': ' + own));
    if (v6 && v6.reward) {
      var bits = [T('tr.res.prize', { n: v6.reward.gold || 0 })];
      if (v6.levelUps && v6.levelUps.length) bits.push(T('tr.res.level', { n: v6.levelUps[v6.levelUps.length - 1] }));
      line2.appendChild(h('span.res-tr-prog', { 'data-testid': 'res-tr-reward' }, ' · ' + bits.join(' · ')));
    }
    return h('div.res-treasure.res-tr-live', { 'data-testid': 'res-treasure' }, scoreTable(g), chips, line2, heroLine(g));
  }
  /** the best fighter's REAL name: his roster name when he carried one (COMMANDER IV names every figure: x.named), a roster
   *  character only when his troop IS that chess piece (archers stand on R slots, guns on B slots — never the Rook's or the
   *  Bishop's name), else his troop type; never a raw slot id («R3») */
  function heroNm(g, best) {
    var x = best.x || {}, slot = best.slot, hty = x.type || (g.heroTypes || {})[slot], nm = null;
    var FIT = { horse: /^(N|Q)/, foot: /^P/, archer: /^B/, shield: /^R/ };
    try {
      var army = g.army || (A().progress.lastSetup || {}).army, ros = BC.data.ROSTER[army] || {};
      var key = x.named || (x.type ? null : slot), re = key ? ros[key] : null;
      if (re && (x.named || (hty !== 'grenadier' && (!FIT[hty] || FIT[hty].test(slot))))) nm = ui().TX(re.name);
    } catch (e) { /* roster */ }
    return nm || (hty ? T('tr.unit.' + hty) : T('tr.res.someone'));
  }
  /** the hero's moment under the results (the best of your squad leaders by kills), or null */
  function heroLine(g) {
    var st = g.stats || {}, hs = st.heroes || {}, best = null;
    Object.keys(hs).forEach(function (slot) { var x = hs[slot]; if (x && x.moment && (!best || (x.kills || 0) > (best.x.kills || 0))) best = { slot: slot, x: x }; });
    if (!best) return null;
    var nm = heroNm(g, best);
    return h('div.res-auto-k.res-tr-hero', { 'data-testid': 'res-tr-hero' }, ui().icon('star', 'res-tr-star'), ' ' + T('tr.res.hero', { name: nm, line: T('tr.moment.' + best.x.moment) }));
  }
  /** V8 BASH BATTLE (ADDENDUM 19): the points breakdown — gold home, kills (×2), the enemy General (+10), the total — you : foe,
   *  the winning total lit (testid res-tr-score); null when the match carries no score */
  function scoreTable(g) {
    var sc = g && g.score; if (!sc || !sc.p1 || !sc.p2) return null;
    var pt = function (s, k) { var p = s.points || {}; return p[k] != null ? p[k] : (k === 'gold' ? s.gold : k === 'kills' ? (s.kills || 0) * 2 : (s.general ? 10 : 0)); };
    var won = sc.p1.total > sc.p2.total ? 'p1' : sc.p2.total > sc.p1.total ? 'p2' : null;
    var row = function (key, label, a, b, cls) {
      return h('div.res-tr-sr' + (cls ? '.' + cls : ''), { 'data-testid': 'res-tr-s-' + key }, h('span.res-tr-sl', label), h('b.me' + (cls && won === 'p1' ? '.dec' : ''), String(a)), h('b.foe' + (cls && won === 'p2' ? '.dec' : ''), String(b)));
    };
    return h('div.res-tr-score', { 'data-testid': 'res-tr-score' },
      h('div.res-tr-sr.res-tr-sh', h('span.res-tr-sl', T('tr.res.score')), h('small.me', T('tr.res.me')), h('small.foe', T('tr.res.them'))),
      goldPaused(sc, pt) ? null : row('gold', T('tr.res.sGold'), pt(sc.p1, 'gold'), pt(sc.p2, 'gold')),
      row('kills', T('tr.res.sKills', { a: sc.p1.kills || 0, b: sc.p2.kills || 0 }), pt(sc.p1, 'kills'), pt(sc.p2, 'kills')),
      row('general', T('tr.res.sGen'), pt(sc.p1, 'general') ? '+' + pt(sc.p1, 'general') : '—', pt(sc.p2, 'general') ? '+' + pt(sc.p2, 'general') : '—'),
      razedRow(sc, row),
      fortRow(sc, row),
      ptsRow(sc, row, 'siege', 'tr.res.sSiege'),
      ptsRow(sc, row, 'hold', 'tr.res.sHold'),
      ptsRow(sc, row, 'hero', 'tr.res.sHero'),
      ptsRow(sc, row, 'genLost', 'tr.res.sGenLost'),
      row('total', T('tr.res.sTotal'), sc.p1.total, sc.p2.total, 'tot'));
  }
  /** owner, after Stage B: GOLD.on false pauses the gold-taking — no «Золото домой» row while nobody brought any home */
  function goldPaused(sc, pt) {
    var G = BC.data && BC.data.TREASURE_V8 && BC.data.TREASURE_V8.GOLD;
    return !!G && G.on === false && !pt(sc.p1, 'gold') && !pt(sc.p2, 'gold');
  }
  /** owner, after Stage B (FORTS.wear.pts): «Форты разрушены» — the points for the forts / the castle each side razed (it landed
   *  the last blow); only when someone razed one (score.points.razed) */
  function razedRow(sc, row) {
    var f = function (s) { var p = s && s.points; return p && typeof p.razed === 'number' ? p.razed : 0; };
    var a = f(sc.p1), b = f(sc.p2);
    if (!a && !b) return null;
    var cell = function (v) { return v ? '+' + v : '—'; };
    return row('razed', T('tr.res.sRazed'), cell(a), cell(b));
  }
  /** owner COMMANDER «очки и победа — одно»: the extra point rows (siege = the enemy defences felled and HP destroyed, hero, own General lost)
   *  so the rows add up to the total; only when a side has them (score.points[key]) */
  function ptsRow(sc, row, key, label) {
    var f = function (s) { var p = s && s.points; return p && typeof p[key] === 'number' ? p[key] : 0; };
    var a = f(sc.p1), b = f(sc.p2);
    if (!a && !b) return null;
    var cell = function (v) { return v > 0 ? '+' + v : v < 0 ? '−' + (-v) : '—'; };
    return row(key, T(label), cell(a), cell(b));
  }
  /** design21 §3 SCORE.fort: «Форты к гонгу» — the points for the forts (+5) and the castle (+8) each side held at the whistle;
   *  only when the match counts them (score.points.fort present) */
  function fortRow(sc, row) {
    var f = function (s) { var p = s && s.points; return p && typeof p.fort === 'number' ? p.fort : null; };
    var a = f(sc.p1), b = f(sc.p2);
    if (a == null && b == null) return null;
    var cell = function (v) { return v ? '+' + v : '—'; };
    return row('fort', T('tr.res.sFort'), cell(a), cell(b));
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
    var root = h('div.results.v41' + (draw ? '.draw' : won ? '.won' : '.lost'));
    el.appendChild(root);
    root.appendChild(ui().topBar({ left: 'home', menu: { kind: 'other' }, onBack: function () { A().go('hub', {}, { replace: true }); } }));
    root.appendChild(h('div.rays'));
    var titleTxt = draw ? T('res.draw') : won ? T('res.victory') : T('res.defeat');
    root.appendChild(h('div.res-head', hot && !draw ? h('div.res-army.stroke', ui().armyLabel(s.players[winSide].army).toUpperCase()) : null,
      h('h1.res-title.stroke', { 'data-testid': 'res-title' }, titleTxt),
      draw ? h('div.res-trade-desk.stroke', ui().icon('swords'), h('span', T('res.trade')), ui().icon('swords')) : null));
    var oppWas = (r.meta && r.meta.opponent) || 'veteran';
    // V41 N8: a podium — the winning King on the LEFT, the MVP on the RIGHT, each with a plate (name + role);
    // an even result is a РАЗМЕН / TRADE: both Kings face each other across crossed swords
    var foeOf = function (side) { return side === 'p1' ? 'p2' : 'p1'; };
    var finalKing = function (side) { return s.board.filter(function (q) { return q && q.side === side && (q.cls === 'K' || q.leader); })[0]; };
    var kos = (r.stats && r.stats.kos) || {};
    var sideOfId = function (id) { return String(id).split('-')[0] === 'p2' ? 'p2' : 'p1'; };
    var pieceById = function (id) {
      var q = s.board.filter(function (x) { return x && x.id === id; })[0];
      if (q) return q;
      try { var st0 = BC.engine.newMatch(s.cfg); var p0 = st0.board.filter(function (x) { return x && x.id === id; })[0]; if (p0) return p0; } catch (e) { /* custom board */ }
      return { id: id, side: sideOfId(id), army: s.players[sideOfId(id)].army, cls: 'P', hp: 0, maxHp: 1, stars: 0 };
    };
    /** the heroes of a side, best first: K.O.s this match, then blocks, then rank */
    var heroes = function (side) {
      var byId = {}, list = [];
      Object.keys(kos).forEach(function (id) { if (id.indexOf(side + '-') === 0 && kos[id] > 0) { byId[id] = { p: pieceById(id), k: kos[id], b: 0 }; list.push(byId[id]); } });
      s.board.forEach(function (q) {
        if (!q || q.side !== side) return;
        if (byId[q.id]) { byId[q.id].b = q.blocks || 0; return; }
        if ((q.kos || 0) > 0 || (q.blocks || 0) > 0) list.push({ p: q, k: q.kos || 0, b: q.blocks || 0 });
      });
      list.sort(function (x, y) { return (y.k - x.k) || (y.b - x.b) || (matVal(y.p.cls) - matVal(x.p.cls)); });
      return list;
    };
    var kingPiece = function (side) { return finalKing(side) || { id: side + '-K', side: side, army: s.players[side].army, cls: 'K', hp: 1, maxHp: 1 }; };
    var charOfQ = function (q) {
      var c = null; try { c = ui().charOf(q, s); } catch (e) { c = null; }
      return c || { name: T('cls.' + q.cls), art: kingArt(s.players[q.side].army) };
    };
    var statLine = function (x) {
      var bits = [];
      if (x.k) bits.push(T('char.kos', { n: x.k }));
      if (x.b) bits.push(x.b === 1 ? T('res.blocks1') : T('res.blocksN', { n: x.b }));
      return bits.join(' · ');
    };
    /** one hero: the figure, a glow UNDER the feet, and a plate with the role and the name */
    var hero = function (q, role, extra, cls, testid) {
      var c = charOfQ(q), side = q.side;
      var fig = figure(c.art, 'rh-fig', side !== M().bottomSide());
      return h('div.res-hero' + (cls ? '.' + cls : ''), { 'data-testid': testid, 'data-team': ui().team(side, s), 'data-side': side },
        h('div.rh-stage', h('div.rh-glow'), fig),
        h('div.rh-plate', h('div.rh-role.stroke-sm', role), h('div.rh-name.stroke', c.name), extra ? h('div.rh-line', extra) : null));
    };
    var podium = h('div.res-podium' + (draw ? '.trade' : ''), { 'data-testid': 'res-podium' });
    if (draw) {
      var rvSide = foeOf(meSide);
      var meLbl = hot ? ui().armyLabel(s.players[meSide].army) : T('match.you') + ' · ' + ui().armyLabel(s.players[meSide].army);
      podium.appendChild(hero(kingPiece(meSide), meLbl, null, 'rh-left.rh-king', 'res-trade-me'));
      podium.appendChild(h('div.res-trade-mark', { 'data-testid': 'res-trade' },
        h('div.rt-swords', ui().icon('swords')), h('div.rt-word.stroke', T('res.trade')), h('div.rt-sub', T('res.tradeSub'))));
      podium.appendChild(hero(kingPiece(rvSide), (hot ? '' : T('res.rival') + ' · ') + ui().armyLabel(s.players[rvSide].army), null, 'rh-right.rh-king', 'res-trade-rival'));
    } else {
      var wk = kingPiece(winSide), wh = heroes(winSide);
      var kingIsMvp = !!(wh.length && wh[0].p.id === wk.id);
      var winRole = kingIsMvp ? T('res.role.winner') + ' · MVP' : T('res.role.winner') + ' · ' + ui().armyLabel(s.players[winSide].army);
      podium.appendChild(hero(wk, winRole, kingIsMvp ? statLine(wh[0]) : null, 'rh-left.rh-king' + (won || hot ? '.hop' : '.gloat'), 'res-winner'));
      var right = null, rightRole = '';
      if (won || hot) {
        if (kingIsMvp) { if (wh[1]) { right = wh[1]; rightRole = T('res.role.second'); } }
        else if (wh[0]) { right = wh[0]; rightRole = T('res.mvp'); }
      } else {
        var mineH = heroes(meSide);                        // you lost: your own best piece, clearly labelled as yours
        if (mineH[0]) { right = mineH[0]; rightRole = T('res.role.yourBest'); }
        else if (wh[0] && !kingIsMvp) { right = wh[0]; rightRole = T('res.role.rivalMvp'); }
      }
      if (right) podium.appendChild(hero(right.p, rightRole, statLine(right), 'rh-right.rh-mvp' + (won || hot ? '.hop' : ''), 'res-mvp'));
      else {
        // V41 fixer: nobody scored (time-up / King's Duel with no captures) — never leave the right half empty:
        // the other King stands there, labelled (your King when you lost, the beaten King when you won)
        var loseSide = foeOf(winSide);
        var rRole = (won || hot ? T('res.role.beaten') : T('res.role.yourKing')) + ' · ' + ui().armyLabel(s.players[loseSide].army);
        podium.appendChild(hero(kingPiece(loseSide), rRole, null, 'rh-right.rh-king.rh-loser', 'res-mvp'));
      }
    }
    var oSc = over.score && over.score.p1 && over.score.p2 && over.score.p1.kills != null ? over.score : null;   // V3/V4: level kills → value decided
    var m3Time = s.m3 ? (oSc && oSc.p1.kills === oSc.p2.kills && !over.duel ? 'm3.res.timeValue' : 'm3.res.time') : 'res.time';
    var reason = { regicide: 'res.king', time: m3Time, surrender: 'res.surrender', duel: won ? 'res.duel' : 'res.duelLost',
      leader: 'res.reasonLeader', rout: 'res.reasonRout' }[over.reason] || (over.reason ? 'res.king' : 'res.king');
    var sgm = r.meta && r.meta.siege && typeof r.meta.siege === 'object' ? r.meta.siege : null;   // V6 «Осада»: its own reasons
    if (sgm && sgm.reason) reason = 'sg.reason.' + sgm.reason;
    var trm = r.meta && r.meta.treasure && typeof r.meta.treasure === 'object' ? r.meta.treasure : null;   // V8 «Сокровища»: its own reasons
    // (merge pass: a lost Ставка reads «Наша Ставка пала», not «Вражеская Ставка разрушена»)
    if (trm && trm.reason) reason = 'tr.reason.' + (trm.reason === 'wipe' && !won && !draw ? 'wipeLost' : trm.reason === 'hq' && !won && !draw ? 'hqLost' : trm.reason === 'points' && r.meta.aib ? 'pointsCmd' : trm.reason);   // COMMANDER: a hard stop, no overtime   // ADDENDUM 19: your army wiped out
    var info = h('div.res-info',
      h('div.res-reason', { 'data-testid': 'res-reason' }, T(reason)),
      !won && !draw && !hot && over.reason === 'regicide' ? h('div.res-coach.stroke-sm', T(sgm ? 'sg.res.kingTip' : 'res.guardKing')) : null,   // Siege: no «!» marks there; the tip names the royal guard
      won && !hot && A().progress.wins === 2 && !(A().progress.lastSetup || {}).picked ? h('div.res-coach.stroke-sm', T('res.nextNormal')) : null);
    var rtm = r.meta && r.meta.rt && r.meta.rt.stats;
    if (rtm && !hot) info.appendChild(h('div.res-auto.res-rt', { 'data-testid': 'res-rt' },     // V5 real time: the reason, the eaten score and your card play
      h('div.res-auto-t', '♛ ' + T('rt.reason.' + (r.meta.rt.reason || 'time')) + (r.meta.rt.score ? ' · ' + T('rt.score') + ' ' + r.meta.rt.score.p1 + ' : ' + r.meta.rt.score.p2 : '')),
      h('div.res-auto-k', T('rt.res.cards') + ' ' + (rtm.cards || 0) + ' · ' + T('rt.res.orders') + ' ' + (rtm.orders || 0) + ' · ' + T('rt.res.best') + ' ' + (rtm.best || 0) +
        ' · ' + T('rt.res.wasted') + ' ' + Math.round(rtm.wasted || 0))));
    if (sgm && !hot) info.appendChild(siegeBlock(sgm, s));                // V7 «Осада»: King ❤, material eaten; deploys, turns, King blows
    if (trm) root.classList.add('res-trm');                     // V8: the title row clears the top-bar buttons
    if (trm && !hot) info.appendChild(treasureBlock(trm, r.meta && r.meta.v6));
    root.appendChild(info);
    root.appendChild(podium);
    var col = h('div.res-col');
    root.appendChild(col);
    var T0 = BC.data.TIERS[s.cfg.tier] || {};
    if (sgm || over.score || over.reason === 'time' || (T0.material && ['regicide', 'surrender'].indexOf(over.reason) >= 0)) col.appendChild(breakdownCard(s, meSide, hot, sgm));
    if (!won && !draw && !hot && r.lossStreak >= 1 && oppWas !== 'rookie') {
      col.appendChild(h('button.chip.try-easy', { type: 'button', onClick: function () {
        A().sound('tap'); var st = setup(); st.opponent = 'rookie'; st.picked = true; startMatch(st);
      } }, T('res.tryEasy')));
    }
    if ((r.rankUps || []).length && !hot) {
      var strip = h('div.ko-strip');
      r.rankUps.forEach(function (ru) {
        var nm = charOfQ(pieceById(ru.id)).name;
        // V2 (docs/V2-mechanics.md §4): «→ VETERAN!» read like the in-match named veteran — say it is the career rank
        var v2r = !!(BC.engine && BC.engine.mech && BC.engine.mech(s) === 'v2');
        strip.appendChild(h('span.chip.rankup', T(v2r ? 'res.careerUp' : 'res.rankUp', { name: nm, rank: T('rank.' + ru.rank).toUpperCase() })));
      });
      col.appendChild(strip);
    }
    col.appendChild(ui().btn('orange', T('btn.playAgain'), function () {
      var st = setup();
      startMatch(st, hot ? 'friend' : 'quick');
    }, { class: 'big', 'data-testid': 'play-again' }));
    col.appendChild(h('button.textbtn.home', { type: 'button', onClick: function () { A().sound('tap'); A().go('hub', {}, { replace: true }); } }, T('btn.home')));
    // V5:board — the general has the last word: yours after an AI battle, the winner's after a friend battle (no line on a trade)
    try {
      var rk = r.kind || 'quick';
      if (!draw && A().settings.advisor !== false && BC.lines && BC.hud && BC.hud.advisorNode && (rk === 'quick' || rk === 'friend')) {
        var gSide = hot ? winSide : meSide, gArmy = s.players[gSide].army, gEv = hot || won ? 'victory' : 'defeat';
        var gTxt = BC.lines.say(gArmy, gEv, (s.cfg.seed || 0) + ':' + s.ply + ':' + gEv, ui().lang());
        var gK = finalKing(gSide), gArt = BC.lines.general(gArmy).src ? null : (gK ? charOfQ(gK).art : kingArt(gArmy));
        var gN = gTxt ? BC.hud.advisorNode(gArmy, gSide, gTxt, ui().team(gSide, s), { cls: 'adv-res', testid: 'res-advisor', art: gArt }) : null;
        if (gN) { gN.dataset.event = gEv; col.appendChild(gN); requestAnimationFrame(function () { gN.classList.add('on'); }); }
      }
    } catch (e) { console.warn(e); }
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
    // V2 (docs/V2-mechanics.md): the rules row — label + V1 · V2 on one line, what it means under it; in a running match a
    // note that the new rules start with the next match (the match being played keeps its own)
    var mechD = h('small.mech-d', { 'data-testid': 'mech-d' }, T('mech.' + A().settings.mech + '.d'));
    var mm = M(), mRun = !!(mm && mm.view && mm.state && !mm.state.over && !mm.lesson && BC.engine && BC.engine.mech);
    var mechN = mRun ? h('small.mech-n', { 'data-testid': 'mech-next' }) : null;
    var mechNote = function () {
      mechD.textContent = T('mech.' + A().settings.mech + '.d');
      if (mechN) { var cur = BC.engine.mech(mm.state); mechN.textContent = T('mech.now', { v: cur.toUpperCase() }) + (cur !== A().settings.mech ? ' · ' + T('mech.next') : ''); }
    };
    mechNote();
    ui().live(mechD, 'bc:mech', mechNote);
    // GAME MODE (Classic / Auto Battle) above the rules; Auto Battle is the V5 real-time mode (the old hybrid's pace and view rows are gone)
    var playD = h('small.play-d', { 'data-testid': 'set-play-d' });
    var rulesN = h('small.auto-rules', { 'data-testid': 'auto-rules' }, T('auto.rules'));
    // owner: the mode cards show ONE «COMMANDER»; its version (I..IV, IV the latest and the default) is picked here, in a dropdown
    var ROMAN = { aibattle: 'I', aibattle2: 'II', aibattle3: 'III', aibattle4: 'IV' };
    var cmdSel = h('select.set-select', { 'data-testid': 'set-cmd-ver', 'aria-label': T('set.cmdVer') },
      A().CMD_VERS.map(function (v) { return h('option', { value: v }, v === 'aibattle4' ? T('set.cmdVer.latest', { v: ROMAN[v] }) : ROMAN[v]); }));
    cmdSel.value = A().cmdVer();
    cmdSel.addEventListener('change', function () { A().sound('tap'); A().setCmdVer(cmdSel.value); });
    ui().live(cmdSel, 'bc:play', function () { cmdSel.value = A().cmdVer(); });
    var playNote = function () {
      var au = A().normPlay(A().settings.play) === 'auto';
      playD.textContent = T('play.' + A().normPlay(A().settings.play) + '.d');
      rulesN.style.display = au ? '' : 'none';
    };
    playNote();
    ui().live(playD, 'bc:play', playNote);
    // V5:field — Battles: on board / in window (Auto Battle always fights on the board: the row is disabled there, with a note)
    var bvSeg = ui().seg(A().BATTLE_VIEWS.map(function (v) { return { v: v, label: T('ff.set.' + v) }; }), A().normBattleView(S.battleView),
      function (v) { A().setBattleView(v); }, 'set-bview');
    bvSeg.setAttribute('data-testid', 'set-bview');
    var bvD = h('small.bview-d', { 'data-testid': 'set-bview-d' });
    var bvNote = function () {
      var pl = A().normPlay(A().settings.play), au = pl !== 'classic', cur = A().normBattleView(A().settings.battleView);
      bvD.textContent = au ? T(pl === 'siege' ? 'ff.set.siege' : 'ff.set.auto') : T('ff.set.' + cur + '.d');
      bvSeg.classList.toggle('off', au);
      Array.prototype.forEach.call(bvSeg.children, function (b) { b.disabled = au; b.setAttribute('aria-pressed', String(b.dataset.v === cur)); });
    };
    bvNote();
    ui().live(bvD, 'bc:play', bvNote);
    ui().live(bvD, 'bc:battleview', bvNote);
    var bvRow = h('div.set-bview-row', { 'data-testid': 'set-bview-row' }, row(T('ff.set'), bvSeg, 'wrap bview'), bvD);
    return h('div.set-panel',
      row(T('set.volume'), vol),
      h('div.set-play-row', { 'data-testid': 'set-play-row' }, row(T('play.set'), ui().playSeg('set-play'), 'play'), playD, rulesN),
      row(T('set.cmdVer'), cmdSel, 'cmd-ver'),
      bvRow,
      h('div.set-mech-row', row(T('mech.set'), ui().mechSeg('set-mech'), 'mech'), mechD, mechN),   // V2 (docs/V2-mechanics.md): MECHANICS V1 · V2
      row(T('set.view'), view, 'wrap'),
      row(T('bm.set'), ui().boardSeg('set-bm'), 'wrap'),
      row(T('adv.set'), onOff(S.advisor !== false, function (v) { A().setAdvisor(v); })),
      row(T('set.cries'), onOff(S.cries !== false, function (v) { A().setCries(v); })),
      row(T('set.speed'), ui().seg([{ v: 'normal', label: T('set.speedNormal') }, { v: 'fast', label: T('set.speedFast') }], S.speed === 'fast' ? 'fast' : 'normal',
        function (v) { S.speed = v; A().saveSettings(); })),
      // V52:speed — the battle screen closes by itself, quick (default) or slow, or waits for a tap (BC.timing tapAuto)
      row(T('set.battleAuto'), ui().seg([{ v: 2, label: T('set.battleAuto.quick') }, { v: 4, label: T('set.battleAuto.slow') }, { v: 0, label: T('set.battleAuto.tapShort') }], S.battleAuto || 0,
        function (v) { S.battleAuto = v; A().saveSettings(); }, 'set-auto'), 'wrap'),
      // owner «расстановку делаю вручную, в бою командую»: COMMANDER's starting army is placed by hand; «Авто» places it itself
      row(T('set.cmdDeploy'), ui().seg([{ v: 'manual', label: T('set.cmdDeploy.manual') }, { v: 'auto', label: T('set.cmdDeploy.auto') }], S.cmdDep === 'auto' ? 'auto' : 'manual',
        function (v) { S.cmdDep = v; A().saveSettings(); }, 'set-cmd-deploy'), 'wrap'),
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
    if (!m.lesson && BC.m3ui && BC.m3ui.on(m.state)) { BC.m3ui.topBar(top, wrap); return; }   // V3 "Brawl" §11: phase chip · progress · view icon · menu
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
    breakdownCard: breakdownCard, scoreOf: scoreOf, siegeTally: siegeTally, siegeBlock: siegeBlock, treasureBlock: treasureBlock, scoreTable: scoreTable } };
});
