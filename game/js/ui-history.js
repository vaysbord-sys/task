/* ui-history.js — the HISTORY BOARD (docs/V3.md §4.9, U §9): a pop-up with the person's story and a map of Japan /
   India / China with numbered pins, for the educational side of the game (owner point 20).
   BC.historyBoard.open(army, slot) · .openPersona(persona) · .close() · root `.hist`.
   Opening it pauses the match and the clock; ✕ (top-right) or Esc closes it. Data: BC.data.ROSTER (name, title, dates,
   src, history, places, note) and BC.maps (generated outlines). */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  function ui() { return BC.ui; }
  function A() { return BC.app; }
  function T(k, v) { return BC.ui.T(k, v); }
  function h() { return BC.ui.h.apply(null, arguments); }
  function L(o) { if (o == null) return ''; if (typeof o === 'string') return o; return o[ui().lang()] || o.en || ''; }
  function isDesk() { return typeof window !== 'undefined' && window.innerWidth >= 1000 && window.innerHeight >= 600; }

  var cur = null;   // {el, onKey, paused}

  function regionFor(army) {
    var A0 = BC.data && BC.data.ARMIES && BC.data.ARMIES[army];
    return (A0 && A0.mapRegion) || (army === 'maurya' ? 'india' : army === 'china' ? 'china' : 'japan');
  }
  function teamFor(army) {
    var A0 = BC.data && BC.data.ARMIES && BC.data.ARMIES[army];
    return (A0 && A0.team) || (army === 'maurya' ? 'mr' : army === 'china' ? 'cn' : 'tk');
  }
  function holdMatch(on) {
    var M = BC.match;
    if (!M || !M.state) return false;
    try {
      if (on) { if (M.clock) M.clock.pause('history'); if (!M.paused && M.view) { M.pause(); return true; } }
      else if (M.clock) M.clock.resume('history');
    } catch (e) { /* no clock */ }
    return false;
  }

  /** p = {army, name, title, dates, src, cls, art, mirror, history[], places[{name, lat, lon, line}], note, fact, region} */
  function render(p) {
    close(true);
    var region = p.region || regionFor(p.army), team = teamFor(p.army);
    var el = h('div.hist', { role: 'dialog', 'aria-modal': 'true', 'aria-label': p.name, 'data-testid': 'history', 'data-team': team });
    var scrim = h('div.hist-scrim');
    var panel = h('div.hist-panel');
    var x = h('button.hist-x', { type: 'button', 'data-testid': 'hist-close', 'aria-label': T('hist.close'), title: T('hist.close') }, ui().icon('close'));
    x.addEventListener('click', function () { A().sound('tap'); close(); });
    scrim.addEventListener('click', function () { close(); });
    // header: bust · name · chips
    var bust = h('div.hist-bust', { 'data-team': team });
    if (p.art) { var b = h('div.bust.hb-img' + (p.mirror ? '.mirror' : '')); b.style.backgroundImage = 'url("' + p.art + '")'; var m = /([a-z-]+)\.webp/.exec(String(p.art)); if (m) b.dataset.art = m[1]; bust.appendChild(b); }
    var chips = h('div.hist-chips');
    if (p.cls) { var g = h('span.hc.role'); if (BC.glyphs) g.innerHTML = BC.glyphs.svg(p.cls, team, 16); g.appendChild(h('span', T('cls.' + p.cls))); chips.appendChild(g); }
    if (p.dates) chips.appendChild(h('span.hc', p.dates));
    if (p.army) chips.appendChild(h('span.hc', ui().armyLabel(p.army)));
    if (p.src) chips.appendChild(h('span.hc.src.s-' + p.src, T('hist.src.' + p.src)));
    var head = h('div.hist-head', bust, h('div.hist-hd',
      h('div.hist-name.stroke', p.name),
      p.title ? h('div.hist-title', p.title) : null,
      chips));
    // map card
    var pins = (p.places || []).filter(function (q) { return q && isFinite(q.lat) && isFinite(q.lon) && (!BC.maps || !BC.maps.inside || BC.maps.inside(region, q.lat, q.lon)); });
    var mapCard = h('div.hist-map', { 'data-region': region });
    var legend = h('ol.hist-legend');
    if (BC.maps && BC.maps.regions && BC.maps.regions[region]) {
      var mapBox = h('div.hm-box');
      var span = region === 'japan' ? 190 : 300;     // mainland China / India: the whole country, or the land fills the frame (QA minor)
      mapBox.innerHTML = BC.maps.svg(region, pins.map(function (q) { return { lat: q.lat, lon: q.lon, label: q.name }; }), { minSpan: span });
      var inset = h('div.hm-inset');
      inset.innerHTML = BC.maps.inset(region, pins, { minSpan: span });
      var bubble = h('div.hm-bubble.stroke-sm');
      mapCard.appendChild(h('div.hm-title', h('span.cc-h', T('hist.map')), h('span.hm-region', T('hist.' + region))));
      mapCard.appendChild(mapBox);
      var camW = BC.maps.fit ? BC.maps.fit(region, pins.map(function (q) { return BC.maps.project(region, q.lat, q.lon); }).filter(Boolean), span) : null;
      if (pins.length && !(camW && camW.whole)) mapCard.appendChild(inset);   // no inset when the map already shows the whole country
      mapCard.appendChild(bubble);
      var pick = function (i) {
        Array.prototype.forEach.call(legend.children, function (li, j) { li.classList.toggle('on', j === i); });
        Array.prototype.forEach.call(mapBox.querySelectorAll('.map-pin'), function (g, j) { g.classList.toggle('on', j === i); });
        var g = mapBox.querySelectorAll('.map-pin')[i];
        if (!g) { bubble.classList.remove('on'); return; }
        var r = g.getBoundingClientRect(), cr = mapCard.getBoundingClientRect();
        bubble.textContent = pins[i].name;
        bubble.style.left = (r.left - cr.left + r.width / 2) + 'px';
        bubble.style.top = (r.top - cr.top - 6) + 'px';
        bubble.classList.add('on');
        A().sound('tap');
      };
      Array.prototype.forEach.call(mapBox.querySelectorAll('.map-pin'), function (g, i) { g.addEventListener('click', function (e) { e.stopPropagation(); pick(i); }); });
      pins.forEach(function (q, i) {
        var li = h('li', { tabindex: '0' }, h('b.hl-n', String(i + 1)), h('span', h('b', q.name), q.line ? ' — ' + q.line : ''));
        li.addEventListener('click', function () { pick(i); });
        li.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } });
        legend.appendChild(li);
      });
    }
    // story
    var story = h('div.hist-story');
    story.appendChild(h('div.cc-h', T('hist.story')));
    (p.history || []).forEach(function (para) { story.appendChild(h('p', para)); });
    var fact = p.fact || p.note;
    if (fact) story.appendChild(h('div.hist-fact', h('div.hf-t.stroke-sm', T('hist.fact')), h('p', fact)));
    var closeBtn = ui().btn('orange', T('hist.close'), function () { close(); }, { class: 'wide hist-closebtn' });
    story.appendChild(closeBtn);
    story.appendChild(h('div.hist-credit', T('hist.mapCredit')));
    var left = h('div.hist-left', mapCard, legend), right = h('div.hist-right', head, story);
    if (isDesk()) panel.appendChild(h('div.hist-cols', left, right));
    else { panel.appendChild(head); panel.appendChild(mapCard); panel.appendChild(legend); panel.appendChild(story); }
    el.appendChild(scrim); el.appendChild(panel); el.appendChild(x);
    document.body.appendChild(el);
    var paused = holdMatch(true);
    var onKey = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    var onLang = function () { if (cur && cur.src) { var s = cur.src; render(s.army && s.slot ? fromRoster(s.army, s.slot) : s.persona ? fromPersona(s.persona) : s); cur.src = s; } };
    document.addEventListener('bc:lang', onLang);
    cur = { el: el, onKey: onKey, onLang: onLang, paused: paused, src: null };
    requestAnimationFrame(function () { el.classList.add('on'); try { x.focus({ preventScroll: true }); } catch (e) { /* old browser */ } });
    A().sound('cardLift');
    return el;
  }
  function close(quiet) {
    if (!cur) return;
    var c = cur; cur = null;
    document.removeEventListener('keydown', c.onKey, true);
    document.removeEventListener('bc:lang', c.onLang);
    c.el.classList.remove('on'); c.el.classList.add('out');
    setTimeout(function () { if (c.el.parentNode) c.el.parentNode.removeChild(c.el); }, quiet ? 0 : 200);
    if (quiet) { if (c.el.parentNode) c.el.parentNode.removeChild(c.el); }
    holdMatch(false);
    if (c.paused && BC.match && BC.match.paused) BC.match.unpause();
  }
  function places(list) {
    var lg = ui().lang();
    return (list || []).map(function (q) {
      if (Array.isArray(q)) return { name: lg === 'ru' ? q[1] : q[0], lat: q[2], lon: q[3], line: lg === 'ru' ? q[5] : q[4] };
      return { name: L(q.name), lat: q.lat, lon: q.lon, line: L(q.line) };
    });
  }
  function fromRoster(army, slot) {
    var R = BC.data && BC.data.ROSTER && BC.data.ROSTER[army] && BC.data.ROSTER[army][slot];
    if (!R) return null;
    var hist = R.history ? (R.history[ui().lang()] || R.history.en || []) : [];
    return { army: army, slot: slot, name: L(R.name), title: L(R.title), dates: L(R.dates), src: R.src, cls: R.cls || String(slot).charAt(0),
      art: ui().cut(R.art), mirror: !!R.mirror, history: hist, places: places(R.places), note: L(R.note), fact: L(R.fact) };
  }
  function fromPersona(p) {
    if (!p) return null;
    var hist = p.history ? (Array.isArray(p.history) ? p.history : (p.history[ui().lang()] || p.history.en || [])) : [];
    if (!hist.length && (p.note || p.bio)) hist = [L(p.note || p.bio)];
    var army = p.army || (String(p.art || p.skin || '').indexOf('in-') === 0 ? 'maurya' : 'tokugawa');
    return { army: army, name: L(p.name), title: L(p.title || p.tag), dates: L(p.dates), src: p.src || null, cls: p.cls,
      art: p.art || p.skin ? ui().cut(p.art || p.skin) : null, mirror: !!p.mirror, history: hist, places: places(p.places), note: L(p.note || p.bio), fact: L(p.fact),
      region: p.region || null };
  }
  function open(army, slot) {
    var d = fromRoster(army, slot);
    if (!d) return null;
    var el = render(d);
    cur.src = { army: army, slot: slot };
    return el;
  }
  function openPersona(persona) {
    if (typeof persona === 'string') {
      var a = persona.split('.');
      if (BC.data && BC.data.ROSTER && BC.data.ROSTER[a[0]] && BC.data.ROSTER[a[0]][a[1]]) return open(a[0], a[1]);
      var E = BC.campData && BC.campData.ENEMIES && BC.campData.ENEMIES[persona];
      persona = E || null;
    }
    var d = fromPersona(persona);
    if (!d) return null;
    var el = render(d);
    cur.src = { persona: persona };
    return el;
  }
  return { historyBoard: { open: open, openPersona: openPersona, close: function () { close(); }, isOpen: function () { return !!cur; } } };
});
