/* ui-m3.js — the V3 "Brawl" match UI (docs/V3-mechanics.md §11–§12): the phase chip + progress bar, the King widgets
   (gold, elixir drops, Spell · Skill · Reserve), the reserve tray and drop flow, the commander's spell aim (3×3 ghost) and
   its VFX, the action fan (Attack / Rob / Recruit), the compact Rob / Recruit roll, the class-promotion picker, the unit
   status badges, the weather layer (.b-wx: zones, telegraph, crack, zone pills), the phase banner and the event band, the
   Kings' bubble lines and the desktop "Events" list. Everything is keyed on BC.engine.m3.on(state): V1 / V2 never see it.

   Hooks (all optional, guarded by `BC.m3ui && BC.m3ui.on(state)`):
     ui-hud.js     mount / unmount / layout (sizes) / refresh (deco + refresh) / bannerBody (banner) / genSay (withKing)
     ui-board.js   the .b-wx layer, unit badges (badgeKey / badgesEl)
     ui-input.js   tap (modes, fan) / extendSel (Rob / Recruit-only targets)
     ui-screens.js topBar (phase chip, view icon, menu)
     ui-fx.js      BC.fx.play is wrapped (m3 events around the original choreography) */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  if (!BC.engine && typeof global !== 'undefined' && global.BC) BC = global.BC;     // node tests: the shared namespace
  function E() { return BC.engine; }
  function M() { return BC.match; }
  function A() { return BC.app; }
  function ui() { return BC.ui; }
  function V3() { return BC.v3 || {}; }
  function T(k, v) { return BC.ui.T(k, v); }
  function h() { return BC.ui.h.apply(null, arguments); }
  function lang() { try { return BC.ui.lang(); } catch (e) { return 'en'; } }
  function Lp(pair) { return pair ? (lang() === 'ru' ? pair[1] : pair[0]) || pair[0] : ''; }
  function k() { var x = 1; try { x = A().speedK(); } catch (e) { x = 1; } return x == null ? 1 : x; }
  function reduced() { try { return !!A().reducedMotion(); } catch (e) { return false; } }
  function sound(c, o) { try { A().sound(c, o); } catch (e) { /* audio is optional */ } }
  function toast(t) { try { A().toast(t); } catch (e) { /* no toasts */ } }
  function other(side) { return side === 'p1' ? 'p2' : 'p1'; }
  function signed(n) { n = Math.round(n || 0); return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n); }

  /** is this a V3 "Brawl" state? */
  function on(s) { try { return !!(s && s.m3 && E() && E().m3 && E().m3.on(s)); } catch (e) { return false; } }

  // ================================================================== pure parts (node-testable)
  var PHASE_COLOR = { chess: '#6C7BD9', brawl: 'var(--orange)', mayhem: '#E5484D' };
  var WX_ICON = { rain: '🌧', storm: '⛈', quake: '💥', gale: '🌪', tsunami: '🌊', fog: '🌫', warn: '⚠' };
  var WX_CLASS = { rain: 'wx-rain', storm: 'wx-storm', tsunami: 'wx-flood', fog: 'wx-fog', gale: 'wx-gale', quake: 'wx-quake' };
  var WX_SOUND = { rain: 'wxRain', storm: 'wxThunder', quake: 'wxQuake', gale: 'wxWind', tsunami: 'wxWave', fog: 'wxFog' };
  var SPELL_ICON = { kamikaze: '🌪', nagapasha: '⛓', zhugeVolley: '🏹', warCurse: '💀' };
  var ACT_ICON = { attack: '⚔', recruit: '🤝' };
  // round 4: 💫 = dazed (wounded: sits out its side's next turn; never the King); the Kamikaze stun is 🌀
  var ST_ORDER = ['daze', 'bounty', 'bound', 'stun', 'mired', 'curse', 'recover'];   // round 5: 🎯 = a named veteran (bounty), no Robbed
  var ST_ICON = { bounty: '🎯', daze: '💫', bound: '⛓', stun: '🌀', mired: '🟫', curse: '💀', recover: '🔄' };
  function BUDGET1() { var U = BC.data && BC.data.COMBAT_M3 && BC.data.COMBAT_M3.UI; return !U || U.badges1 !== false; }   // panel round: one board mark per piece
  var ST_KEY = { bounty: 'm3.st.bounty', daze: 'm3.st.daze', bound: 'm3.st.bound', stun: 'm3.st.stunned', mired: 'm3.st.mired', curse: 'm3.st.cursed', recover: 'm3.st.recover' };

  /** round 3: the schedule of a match of totalMs (no clock: the 3:00 table) — E.m3.sched / schedFor scale CM.SCHED */
  function schedOf(totalMs) {
    var e = BC.engine && BC.engine.m3;
    if (e && e.schedFor) return e.schedFor(totalMs || null);
    var T = totalMs || 240000, f = (T - 30000) / 150000, ms = { total: T, brawl: 30000, recruit: 30000 + 10000 * f, mayhem: 30000 + 20000 * f, slot: 13000 * f, tick: 30000 * f };
    var P = function (x) { return Math.max(1, Math.round(x / 1500)); };
    return { T: T, ms: ms, plyOf: P, ply: { brawl: P(ms.brawl), recruit: P(ms.recruit), mayhem: P(ms.mayhem), end: P(T) },
      slotMs: function (k) { return ms.mayhem + ms.slot * k; }, tickMs: function (k) { return k <= 1 ? ms.brawl : ms.mayhem + ms.tick * (k - 2); } };
  }
  function fmt(ms) { ms = Math.max(0, Math.ceil((ms || 0) / 1000)); var m = Math.floor(ms / 60), s = ms % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  /** "BRAWL · 3:12" (no clock: the phase name alone) */
  function chipText(phase, leftMs) {
    if (BC.data.COMBAT_M3.UI && BC.data.COMBAT_M3.UI.phaseText === false) return leftMs == null ? '' : fmt(leftMs);   // round 5: the clock only
    var P = (V3().PHASES || {})[phase], name = P && P.chip ? Lp(P.chip) : String(phase || '').toUpperCase();
    return leftMs == null ? name : name + ' · ' + fmt(leftMs);
  }
  /** the progress bar's ticks over a match of totalMs (no clock: plies of the 3:00 table): phase ticks at Brawl, Recruit and
      Mayhem (0:30 / 0:44 / 0:58 on the 4:00 clock), then one white event tick per slot from Mayhem (round 4: no Earthquake).
      v = the mark in ms (or plies when byPly) */
  function ticks(totalMs, byPly) {
    var SC = schedOf(byPly ? null : totalMs), out = [], N = byPly ? SC.ply.end : SC.T, at = function (ms) { return byPly ? SC.plyOf(ms) : ms; };
    if (BC.data.COMBAT_M3.WX.off) {          // panel round: no event / grant ticks while WX.off — only the NPC marks (tick() shows the next)
      var NP = BC.data.COMBAT_M3.NPC;
      if (NP && NP.on && SC.npcAt) for (var q = 0; SC.npcAt(q) < Infinity && at(SC.npcAt(q)) < N; q++) out.push({ at: at(SC.npcAt(q)) / N, kind: 'npc', v: at(SC.npcAt(q)) });
      return out;
    }
    ['brawl', 'recruit', 'mayhem'].forEach(function (ph) { out.push({ at: at(SC.ms[ph]) / N, kind: 'phase', v: at(SC.ms[ph]), phase: ph }); });
    if (!BC.data.COMBAT_M3.WX.off) for (var k = 0; at(SC.slotMs(k)) < N; k++) out.push({ at: at(SC.slotMs(k)) / N, kind: 'weather', v: at(SC.slotMs(k)) });
    return out;
  }
  /** §11 size table → {bs, top, opp, you, gap, w, bp, portrait sizes}; desk: the right column 340 */
  function sizes(W, H, desk) {
    if (desk) {
      var bsD = Math.max(240, Math.min(720, H - 150, W - 312 - 340 - 48));
      return { desk: true, bp: 'd', bs: bsD, top: 56, opp: 188, you: 220, gap: 24, w: 340, btn: 64, chip: 36 };
    }
    var bp = H <= 700 ? 's' : (H <= 760 ? 'm' : 'l');
    var t = { s: { top: 40, opp: 92, you: 124, gap: 6, btn: 44, chip: 28 }, m: { top: 44, opp: 112, you: 146, gap: 8, btn: 48, chip: 30 }, l: { top: 48, opp: 136, you: 168, gap: 10, btn: 52, chip: 32 } }[bp];
    var bs = Math.max(240, Math.min(W - 8, H - (t.top + t.opp + t.you + 12)));
    return { desk: false, bp: bp, bs: bs, top: t.top, opp: t.opp, you: t.you, gap: t.gap, w: Math.max(bs, Math.min(W - 8, 420)), btn: t.btn, chip: t.chip };
  }
  /** a piece's V3 status kinds, in the §11 priority order (at most `max`), then its rank stars and missing hearts */
  function badgeKinds(p, st, max) {
    if (p && p.npc) return [['npc', p.npc.kind]];                  // panel round: an NPC shows its kind emoji and nothing else
    if (!p || !p.m3) return [];
    if (BUDGET1()) {                                                   // round 7 (owner): one delicate row at the piece's feet —
      var o1 = [];                                                     // wheel round (owner): NO hearts — 💫 skips a turn, 🩸 only
      if (st && st.daze) o1.push(['daze', 1]);                          // when wounded, gold chevrons = rank, ⭐ = the veteran (rank ≥ 3,
      var miss1 = p.maxHp && p.hp > 0 ? p.maxHp - p.hp : 0;             // the bounty piece), 🛡 = a defence bonus; 🎯 stays a glow ring
      if (miss1 > 0) o1.push(['blood', miss1]);
      if (p.m3.rank) o1.push(['chev', p.m3.rank]);
      else if ((p.m3.promoted || p.promoted) && p.cls !== 'K' && p.cls !== 'P') o1.push(['cls', p.cls]);
      if (p.cls !== 'K' && (p.fame || p.m3.rank >= 3)) o1.push(['vet', 1]);
      if (p.m3.banner || p.m3.rank >= 5 || p.armour || (st && st.spear)) o1.push(['shield', 1]);
      return o1;
    }
    var out = [], m = p.m3, s3 = m.st || {};
    var flags = { bounty: !!p.fame, daze: !!(st && st.daze), bound: !!s3.bound, stun: !!s3.stun, mired: !!(st && st.mired), curse: !!s3.curse, recover: !!(st && st.recover) || p.recov != null };
    ST_ORDER.forEach(function (kd) { if (flags[kd] && out.length < (max || 2)) out.push([kd, 1]); });
    if (m.rank) out.push(['stars', m.rank]);
    var miss = p.maxHp && p.hp > 0 ? p.maxHp - p.hp : 0;
    if (miss > 0) out.push(['blood', miss]);
    if ((m.promoted || p.promoted) && p.cls !== 'K' && p.cls !== 'P') out.push(['cls', p.cls]);   // QA #17: the art keeps its old class — a badge names the new one
    return out;
  }
  /** a phase banner's rule line with this match's times: {n} Recruit (Brawl) / the grant period (Mayhem), {s} the event period */
  function phaseSub(P) {
    var s = S(), SC = schedOf(s && s.cfg && s.cfg.clock ? s.cfg.clock.ms : null), txt = Lp(P.sub) || '';
    var n = txt.indexOf('{s}') >= 0 ? String(Math.round(SC.ms.tick / 1000)) : fmt(SC.ms.recruit);
    return txt.replace(/\{n\}/g, n).replace(/\{s\}/g, String(Math.round(SC.ms.slot / 1000)));
  }
  /** V3 round 3 (owner: V2's rank emblems): ⭐ per rank, «⭐4» beyond 3 — the same marks as V2 (BC.v2ui.starsText) */
  function chevText(n) { var sp = h('span.v2f-chev', { 'data-n': String(n) }); sp.innerHTML = chevSvg(n) + (n > 3 ? '<b>' + n + '</b>' : ''); return sp; }
  function starsText(n) { return n <= 0 ? '' : (n <= 3 ? new Array(n + 1).join('⭐') : '⭐' + n); }
  /** the rank-up floater: «⭐⭐ Seasoned · attack +2» (the title of V2, the attack the rank adds) */
  function rankUpText(r) {
    var C = (BC.data && BC.data.COMBAT_M3) || {};
    return T('m3.rank.up', { stars: starsText(r), title: T('rank.t' + Math.min(5, r)), n: Math.min(r, C.RANK_ATK_MAX || 5) });
  }
  function badgeKey(p, st, max) { return p && p.m3 ? badgeKinds(p, st, max).map(function (x) { return x[0] + x[1]; }).join(',') + (m3Legend(p) ? '|L' : '') + (p.m3.hist != null ? '|H' : '') + (BUDGET1() ? '|hp' + p.hp + '/' + p.maxHp : '') : ''; }
  /** round 7 (owner): V2's rank chevrons (^ stacked like a military rank), 1–3; beyond 3 the three chevrons + the number */
  function chevSvg(n) {
    var k = Math.min(3, Math.max(1, n)), ys = k === 1 ? [8] : k === 2 ? [4.5, 11.5] : [1.5, 8, 14.5], d = '';
    ys.forEach(function (y) { d += 'M2.5 ' + (y + 6.5) + 'L12 ' + y + 'l9.5 6.5v3.6L12 ' + (y + 3.6) + 'l-9.5 6.5z'; });
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="ch" d="' + d + '"/></svg>';
  }
  var HEART_D = 'M12 21.2s-7.6-4.6-9.6-9.3C1.1 8.7 3.1 4.8 6.7 4.8c2 0 3.4 1.1 4.3 2.6h2c.9-1.5 2.3-2.6 4.3-2.6 3.6 0 5.6 3.9 4.3 7.1-2 4.7-9.6 9.3-9.6 9.3z';
  /** round 7 (owner): tiny hearts, one per heart LEFT (a lost life removes one) — replaces the wide HP bar in V3 */
  function heartsEl(hp) {
    var w = h('span.m3hs', { 'data-testid': 'm3-hearts', 'data-hp': String(hp) });
    for (var i = 0; i < hp; i++) { var sp = h('i.m3h'); sp.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + HEART_D + '"/></svg>'; w.appendChild(sp); }
    return w;
  }
  function m3Legend(p) { return !!(p && p.m3 && p.m3.rank >= 4 && p.cls !== 'K'); }
  /** the fan's chip centres (board px) above the target square, clamped inside the board */
  function fanPlace(x, y, sq, n, bs, chip) {
    chip = chip || 40;
    var gap = 6, w = n * chip + (n - 1) * gap, cx = x + sq / 2, top = y - chip - 6;
    if (top < 2) top = y + sq + 6;
    if (top + chip > bs - 2) top = Math.max(2, y - chip / 2);
    var left = Math.max(2, Math.min(bs - 2 - w, cx - w / 2)), out = [];
    for (var i = 0; i < n; i++) out.push({ x: left + i * (chip + gap), y: top });
    return out;
  }
  /** who speaks in his big bubble this beat (§12): a phase change → the top King; an event landing → the King of the side
      worse affected (ties: the top King); a spell → the caster's King shouts its cry. → {side, key, mood} | null */
  function kingBeat(prev, events, bottom) {
    var top = other(bottom), ev = events || [];
    var ph = ev.filter(function (e) { return e.t === 'm3phase' && (e.phase === 'brawl' || e.phase === 'mayhem'); }).pop();
    if (ph) return { side: top, key: ph.phase, mood: 'heroic' };
    var sp = ev.filter(function (e) { return e.t === 'm3spell'; }).pop();
    if (sp) return { side: sp.side, key: 'cry', mood: 'heroic' };
    var wx = ev.filter(function (e) { return e.t === 'm3wx'; }).pop();
    if (wx) {
      var cnt = { p1: 0, p2: 0 }, sideOf = {};
      ((prev && prev.board) || []).forEach(function (p) { if (p) sideOf[p.id] = p.side; });
      (wx.hits || []).forEach(function (x) { var sd = sideOf[x.id]; if (sd) cnt[sd] += 1 + (x.dmg || 0); });
      var worse = cnt[bottom] > cnt[top] ? bottom : top;
      return { side: worse, key: wx.kind, mood: 'deadpan' };
    }
    return null;
  }
  /** the King's line for a beat → {en, ru} | null */
  function kingText(army, key) {
    var D = V3();
    if (key === 'cry') { var sp = D.spellOf ? D.spellOf(army) : null; return sp && sp.cry ? { en: sp.cry[0], ru: sp.cry[1] } : null; }
    var l = D.kingLine ? D.kingLine(army, key) : null;
    return l ? { en: l[0], ru: l[1] } : null;
  }
  /** genSay hook: the King's bubble line first, the generals' exchange ~1.8 s later */
  function withKing(prev, events, out, bottom, state) {
    if (!on(state)) return out;
    var b = kingBeat(prev, events, bottom);
    if (!b) return out;
    var army = state.players[b.side].army, text = kingText(army, b.key);
    if (!text) return out;
    var king = { side: b.side, army: army, mood: b.mood, role: 'king', text: text, ttlMs: 2600, delayMs: 0, scenario: 'king.' + b.key };
    var shift = (out || []).length ? 1800 : 0;
    return [king].concat((out || []).map(function (x) { return Object.assign({}, x, { delayMs: (x.delayMs || 0) + shift }); }));
  }
  /** panel round: the generals speak only at match start, bounty / hunt, rank 3 and match end — one general at a time, at most
   *  once every GEN_GAP ms. → {item (a genBubble item), pri} | null. Pure but for the clock (now) and the lines data. */
  var GEN_GAP = 12000, genAt = -1e9;
  function genOk(now) { now = now == null ? Date.now() : now; if (now - genAt < GEN_GAP) return false; genAt = now; return true; }
  function genLine(prev, events, state, bottom, now) {
    if (!on(state)) return null;
    var ev = events || [], L = BC.lines, pick = function (arr, salt) { return arr && arr.length ? arr[((state.cfg.seed || 0) + state.ply + salt) % arr.length] : null; };
    var say = function (side, key, mood) {
      var army = state.players[side].army, en = '', ru = '';
      try { en = L.say(army, key, (state.cfg.seed || 0) + ':' + state.ply + ':' + key, 'en'); ru = L.say(army, key, (state.cfg.seed || 0) + ':' + state.ply + ':' + key, 'ru'); } catch (e) { en = ''; }
      return en ? { side: side, army: army, mood: mood, role: 'line', text: { en: en, ru: ru || en }, ttlMs: MSG_MS.bubble, scenario: 'm3.' + key } : null;
    };
    var it = null, pri = 'quip';
    var hunt = ev.filter(function (e) { return e.t === 'm3hunt'; })[0];
    var star = ev.filter(function (e) { return e.t === 'm3bounty' || (e.t === 'm3rank' && e.rank === 3 && e.delta > 0); })[0];
    if (state.over) {
      var won = state.over.winner === bottom;
      it = say(bottom, won ? 'victory' : 'defeat', won ? 'gloat' : 'despair');
    } else if (hunt && (hunt.side === 'p1' || hunt.side === 'p2')) { it = say(hunt.side, 'bigCapture', 'gloat'); pri = 'bounty'; }
    else if (star && (star.side === 'p1' || star.side === 'p2')) {
      var army = state.players[star.side].army, Q = (V3().QUIPS || {})[army] || (V3().QUIPS || {})._default || {}, row = pick(Q.rankUp, 7);
      if (row) it = { side: star.side, army: army, mood: row[0], role: 'line', text: { en: row[1], ru: row[2] }, ttlMs: MSG_MS.bubble, scenario: 'm3.rank3' };
      pri = 'bounty';
    }
    if (!it || !it.text.en || !genOk(now)) return null;
    return { item: it, pri: pri };
  }
  /** a spell's / event's rule line with its placeholders filled */
  function eventRule(kind, dir) {
    var ev = (V3().EVENTS || {})[kind]; if (!ev) return '';
    var r = Lp(ev.rule);
    if (dir && ev.dir && ev.dir[dir]) r = r.replace('{dir}', Lp(ev.dir[dir]));
    return r.replace('{dir}', '');
  }

  // ================================================================== live state (one match screen at a time)
  var X = null;          // {ctx, mode, fan, tray, picker, log, seen, top}
  function S() { return M() && M().state; }
  function B() { return X && X.ctx && X.ctx.board; }
  function mySide() { var m = M(); return m.hotseat && m.hotseat() ? m.state.turn : m.bottomSide(); }
  function myTurn() { var m = M(); return !!(m && m.myTurn && m.myTurn()); }

  function mount(ctx) {
    unmount();
    X = { ctx: ctx, mode: null, fan: null, tray: null, picker: null, log: [], seen: {}, wxKey: '', clockFn: null };
    wrapPlay();
    ctx.root.classList.add('m3');
    X.clockFn = function (e) { tick(e && e.detail); };
    document.addEventListener('bc:clock', X.clockFn);
    X.events = h('div.m3-events', { 'data-testid': 'm3-events' });
    ctx.root.appendChild(X.events);
    renderLog();
    /* QA #12 (§1): the CHESS MINUTE banner at 0:00 — once the Kings' roll (prelude) and any screen over the match are gone */
    var s0 = S(), myX = X;
    if (on(s0) && s0.ply <= 1 && s0.m3.phase === 'chess' && !s0.m3.t) {
      var tries = 0, waitStart = function () {
        if (X !== myX) return;
        var m = M(), s1 = m.state;
        if (!on(s1) || s1.m3.phase !== 'chess' || s1.ply > 2) return;
        if ((m.prelude || document.querySelector('.cine:not(.out), .layer:not(.out)')) && ++tries < 80) { setTimeout(waitStart, 250); return; }
        phaseBanner('chess');
      };
      setTimeout(waitStart, 400);
    }
  }
  function unmount() {
    if (!X) return;
    if (X.clockFn) document.removeEventListener('bc:clock', X.clockFn);
    closeFan(); closeTray(); if (X.picker) { try { X.picker.close(); } catch (e) { /* gone */ } }
    if (X.ctx && X.ctx.root) X.ctx.root.classList.remove('m3');
    document.documentElement.classList.remove('m3-desk');
    X = null;
  }

  // ---------------------------------------------------------------- top bar: phase chip · progress · view icon · menu
  function totalMs(s) { return (s && s.cfg && s.cfg.clock && s.cfg.clock.ms) || 0; }
  function liveClock() { var c = M().clock; return !!(c && c.live && c.live()); }
  function leftMs() { var c = M().clock; try { return c && c.live() ? c.left() : null; } catch (e) { return null; } }
  function elapsed(s) { var l = leftMs(); return l == null ? null : Math.max(0, totalMs(s) - l); }
  function topBar(top, menuWrap) {
    var s = S();
    top.classList.add('m3-top');
    var chip = h('div.m3-chip.stroke-sm', { 'data-testid': 'phase-chip', role: 'timer' }, h('i.m3-dot'), h('b.m3-ct'));
    var view = h('button.m3-view', { type: 'button', 'data-testid': 'm3-view', 'aria-label': T('view.title'), title: T('view.title') });
    view.addEventListener('click', function (e) {
      e.stopPropagation(); sound('tap');
      var Vs = A().VIEWS || ['cinematic', 'hybrid', 'classic'], cur = A().settings.view, nx = Vs[(Vs.indexOf(cur) + 1) % Vs.length];
      A().setView(nx); paintView(view);
      toast(T('view.' + nx));
    });
    paintView(view);
    var prog = h('div.m3-prog', { 'data-testid': 'phase-progress', 'aria-hidden': 'true' }, h('i.m3-fill'));
    var byPly = !totalMs(s);
    ticks(totalMs(s), byPly).forEach(function (t) { var el = h('i.m3-tick.k-' + t.kind); el.style.left = (t.at * 100).toFixed(2) + '%'; el.dataset.v = String(t.v); prog.appendChild(el); });
    var score = h('div.m3-score.stroke-sm', { 'data-testid': 'score-chip', 'aria-live': 'off' }, h('b.sc-you'), h('i', ':'), h('b.sc-foe'));
    top.appendChild(chip);
    top.appendChild(score);
    top.appendChild(view);
    top.appendChild(menuWrap);
    top.appendChild(prog);
    if (X) X.top = { chip: chip, prog: prog, view: view, score: score };
    tick();
  }
  function paintView(btn) {
    var v = A().settings.view; btn.innerHTML = '';
    btn.appendChild(v === 'classic' ? ui().icon('pawn') : v === 'hybrid' ? h('span.vs-two', ui().icon('hero'), ui().icon('pawn', 'vs-small')) : ui().icon('hero'));
    btn.dataset.v = v;
  }
  /** the chip, the progress fill, the blinking next tick, the spell rings — every clock tick */
  function tick(d) {
    if (!X || !X.top) return;
    var s = S(); if (!on(s)) return;
    var ph = s.m3.phase, l = d && d.left != null ? d.left : leftMs();
    var chip = X.top.chip, txt = chipText(ph, liveClock() ? l : null);
    var ct = chip.querySelector('.m3-ct'); if (ct.textContent !== txt) ct.textContent = txt;
    chip.dataset.phase = ph;
    chip.style.setProperty('--ph', PHASE_COLOR[ph] || PHASE_COLOR.chess);
    chip.classList.toggle('urgent', l != null && l <= 30000);
    chip.setAttribute('aria-label', txt);
    var T0 = totalMs(s), frac, el = null;
    if (T0 && l != null) { el = Math.max(0, T0 - l); frac = el / T0; } else frac = Math.min(1, s.ply / schedOf(null).ply.end);
    X.top.prog.querySelector('.m3-fill').style.width = (Math.max(0, Math.min(1, frac)) * 100).toFixed(2) + '%';
    X.top.prog.querySelector('.m3-fill').style.background = PHASE_COLOR[ph] || PHASE_COLOR.chess;
    var next = null;
    Array.prototype.forEach.call(X.top.prog.querySelectorAll('.m3-tick'), function (t) {
      var v = +t.dataset.v, past = el != null ? v <= el : v <= s.ply;
      t.classList.toggle('past', past);
      if (!past && next == null) next = t;
      t.classList.remove('soon');
    });
    if (next && el != null && +next.dataset.v - el <= 6000) next.classList.add('soon');
    Array.prototype.forEach.call(X.top.prog.querySelectorAll('.m3-tick.k-npc'), function (t) { t.classList.toggle('next', t === next); });   // panel round: only the next NPC mark
    paintScore(s, l);
    // your Spell ring fills toward the next charge (minute marks)
    var ring = X.ctx.root && X.ctx.root.querySelector('.banner .m3-spell');
    if (ring) ring.style.setProperty('--pct', String(spellPct(s, ring.dataset.side)));
  }
  /** panel round: the live score chip «3 : 2» = enemy pieces eaten (yours first) — the side behind pulses red in the last 30 s */
  function scoreOf(s) { try { return E().m3.score(s); } catch (e) { return null; } }
  function paintScore(s, l) {
    var el = X && X.top && X.top.score; if (!el) return;
    var sc = scoreOf(s); if (!sc) return;
    var me = mySide(), fo = other(me), a = sc[me].total, b = sc[fo].total;
    var you = el.querySelector('.sc-you'), foe = el.querySelector('.sc-foe');
    if (you.textContent !== String(a)) you.textContent = String(a);
    if (foe.textContent !== String(b)) foe.textContent = String(b);
    you.dataset.team = ui().team(me, s); foe.dataset.team = ui().team(fo, s);
    var late = l != null && l <= 30000 && !s.over;
    you.classList.toggle('behind', late && a < b); foe.classList.toggle('behind', late && b < a);
    el.setAttribute('aria-label', T('m3.score.a11y', { a: a, b: b }));
  }
  function spellPct(s, side) {
    var info = E().m3.spell(s, side || mySide());
    if (info.ready) return 1;
    var ph = E().m3.phase(s), el = elapsed(s);
    var nt = ph.nextTick || ph.nextMinute, per = nt.per || { ms: 30000, ply: 20 };     // round 3: a charge every 30 s from Mayhem
    if (el == null) return Math.max(0, Math.min(1, 1 - (nt.ply - s.ply) / Math.max(1, per.ply)));
    return Math.max(0, Math.min(1, 1 - (nt.ms - el) / Math.max(1, per.ms)));
  }
  function spellSecs(s) {
    var ph = E().m3.phase(s), el = elapsed(s);
    if (el == null) return null;
    return Math.max(0, Math.ceil(((ph.nextTick || ph.nextMinute).ms - el) / 1000));
  }

  // ---------------------------------------------------------------- the King widgets (inside .banner, built by ui-hud bannerBody)
  function btn(cls, label, icon, onTap, extra) {
    var b = h('button.m3-btn.' + cls, { type: 'button', 'aria-label': label, title: label, 'data-testid': cls.split('.')[0] }, h('span.m3-ring'), h('span.m3-ic', icon));
    if (extra) b.appendChild(extra);
    b.addEventListener('click', function (e) { e.stopPropagation(); onTap(b); });
    return b;
  }
  function goldPill(n, side) { return h('span.m3-gold.stroke-sm', { 'data-testid': 'gold-' + side, 'data-value': String(n), 'aria-label': T('m3.gold', { n: n }), title: T('m3.gold', { n: n }) }, h('i.m3-coin'), h('b', String(n))); }
  function banner(el, side, isYou) {
    var m = M(), s = m.state; if (!on(s)) return;
    var P = E().m3.player(s, side), sp = E().m3.spell(s, side), locked = s.m3.phase === 'chess';
    var C = (BC.data && BC.data.COMBAT_M3) || { ELIXIR: { max: 5, cost: 5 } }, max = C.ELIXIR.max || 5, full = P.elixir >= (C.ELIXIR.cost || 5);
    var mid = el.querySelector('.b-mid');
    var sub = mid && mid.querySelector('.b-sub');
    if (!sub && mid) { sub = h('div.b-sub'); mid.appendChild(sub); }
    /* QA #3: in vs Friend the side to move gets the live widget wherever its banner is (p2 plays from the top banner) */
    var live = m.hotseat() ? s.turn === side : isYou;
    if (sub && !live) sub.appendChild(goldPill(P.gold, side));    // owner round 2: your coins are counted at the foot of your widget
    var spellInfo = (V3().spellOf ? V3().spellOf(P.army) : null);
    var spName = spellInfo ? Lp(spellInfo.short) : '';
    if (!live) {
      // the enemy's indicators: the spell ring (read-only), 5 elixir dots
      var ind = h('div.m3-ind');
      var ring = h('button.m3-ering' + (sp.used ? '.used' : (sp.ready ? '.ready' : '')), { type: 'button', 'data-testid': 'm3-ering-' + side, 'aria-label': T('m3.spell.foe', { name: spName }), title: T('m3.spell.foe', { name: spName }) },
        h('span.m3-ic', SPELL_ICON[sp.id] || '✨'));
      ring.addEventListener('click', function (e) { e.stopPropagation(); sound('tap'); toast(T('m3.spell.foe', { name: spName }) + (spellInfo ? ' · ' + Lp(spellInfo.rule) : '') + ' · ' + T('m3.spell.random')); });
      if (!BC.data.COMBAT_M3.SPELL.off) ind.appendChild(ring);
      if (BC.data.COMBAT_M3.SPELL.off) return;            // panel round: no enemy elixir pips (and no spell ring) — nothing to read there
      var dots = h('div.b-pips.m3-dots' + (full ? '.full' : '') + (locked ? '.locked' : ''), { 'data-testid': 'pips-' + side, 'data-value': String(P.elixir), 'aria-label': T('elixir.a11y', { n: P.elixir }) });
      for (var i = 0; i < max; i++) dots.appendChild(h('i.pip' + (i < P.elixir ? '.on' : '')));
      ind.appendChild(dots);
      el.appendChild(ind);
      return;
    }
    // your widget: elixir drops (tap when full = how to arm the super) + Spell · Skill · Reserve
    var drops = h('button.m3-drops' + (full ? '.full' : '') + (locked ? '.locked' : ''), { type: 'button', 'data-testid': 'elixir', 'data-value': String(P.elixir), 'aria-label': T('elixir.a11y', { n: P.elixir }) });
    for (var j = 0; j < max; j++) drops.appendChild(h('i.m3-drop' + (j < P.elixir ? '.on' : '')));
    drops.addEventListener('click', function (e) { e.stopPropagation(); sound('tap'); toast(locked ? T('m3.elixir.locked') : (full ? T('m3.elixir.ready') : T('elixir.need', { n: P.elixir }))); });
    var row = h('div.m3-row');
    var spB = btn('m3-spell.sp-' + (sp.id || 'warCurse') + (sp.used ? '.used' : (sp.ready && !sp.castThisTurn ? '.ready' : '')), T('m3.act.spell') + ': ' + spName + ' · ' + (sp.used ? T('m3.spell.used') : T('m3.spell.random')), sp.used ? '✔' : (SPELL_ICON[sp.id] || '✨'), function () { tapSpell(); });
    spB.dataset.side = side; spB.dataset.used = sp.used ? '1' : '0';   // round 5: one spell per match — the button shows it is spent
    spB.style.setProperty('--pct', String(spellPct(s, side)));
    if (X && X.mode && X.mode.kind === 'spell') spB.classList.add('armed');
    var sk = skillOf(s, side);
    var skB = btn('m3-skill' + (sk.state === 'ready' ? '.ready' : sk.state === 'passive' ? '.passive' : '.off'), T('m3.act.skill') + (sk.name ? ': ' + sk.name : ''), sk.icon, function () { tapSkill(); });
    if (!BC.data.COMBAT_M3.SPELL.off) row.appendChild(spB);   // round 5 (owner): spells switched off → no button
    row.appendChild(skB);
    row.appendChild(shopEl(s, side, P));
    var box = h('div.m3-you', drops, row);
    el.appendChild(box);
  }
  /** round 5: the army's cinematic portrait of the reserve unit you would call (the roster's first of that class) → {art, name} */
  function resUnit(army, cls) {
    var ros = BC.data && BC.data.ROSTER && BC.data.ROSTER[army], re = ros ? (ros[cls + '1'] || ros[cls]) : null;
    var art = re && re.art ? 'assets/cut/' + String(re.art).replace(/\.webp$/, '') + '.webp' : null;
    var nm = re && re.name ? (typeof re.name === 'string' ? re.name : (lang() === 'ru' ? re.name.ru : re.name.en) || re.name.en) : T('cls.' + cls);
    return { art: art, name: nm || T('cls.' + cls) };
  }
  /** owner round 5: the reserve strip at the foot of the King widget shows the cinematic portraits of the actual units you can
   *  buy (the army's art), the price on each; unaffordable = grey + 🔒, affordable = full colour + glow (tap = pick a square) */
  function shopEl(s, side, P) {
    var res = E().m3.reserves(s, side), armed = X && X.mode && X.mode.kind === 'drop' ? X.mode.cls : null, army = s.players[side].army;
    var shop = h('div.m3-shop' + (res.locked ? '.locked' : '') + (!res.slots ? '.spent' : ''), { 'data-testid': 'reserve-strip', role: 'group', 'aria-label': T('m3.res.strip') + ' · ' + T('m3.res.slots', { n: res.slots }) });
    var head = h('div.m3-shop-h');
    head.appendChild(h('span.m3-shop-c.stroke-sm', { 'data-testid': 'coins', 'data-value': String(P.gold), 'aria-label': T('m3.coins', { n: P.gold }), title: T('m3.coins', { n: P.gold }) },
      h('i.m3-coin'), h('b', String(P.gold))));
    head.appendChild(h('span.m3-shop-n.stroke-sm', { 'data-testid': 'res-slots', title: T('m3.res.slots', { n: res.slots }) }, '⚑' + res.slots));
    shop.appendChild(head);
    affordCheck(s, side, res, army);
    var row = h('div.m3-shop-r');
    res.options.forEach(function (o) {
      var lit = o.affordable && myTurn(), u = resUnit(army, o.cls);
      var b = h('button.m3-ri' + (o.affordable ? '.can' : '') + (lit ? '.lit' : '.lock') + (armed === o.cls ? '.armed' : ''), { type: 'button', 'data-testid': 'res-' + o.cls, 'data-cls': o.cls, 'data-price': String(o.price),
        'aria-label': u.name + ' (' + T('cls.' + o.cls) + ') · ' + (o.affordable ? T('m3.gold', { n: o.price }) : T('m3.res.lock', { n: o.price })), title: u.name + ' · ' + T('m3.res.lock', { n: o.price }) });
      if (u.art) {
        var im = h('img.m3-ri-img', { 'data-testid': 'shop-portrait', alt: '', draggable: 'false', decoding: 'async', src: u.art });
        im.onerror = function () { im.remove(); var g0 = h('span.m3-ri-g', { 'aria-hidden': 'true' }); if (BC.glyphs) BC.glyphs.put(g0, BC.glyphs.svg(o.cls, ui().team(side, s))); b.insertBefore(g0, b.firstChild); };
        b.appendChild(im);
      } else { var g = h('span.m3-ri-g', { 'aria-hidden': 'true' }); if (BC.glyphs) BC.glyphs.put(g, BC.glyphs.svg(o.cls, ui().team(side, s))); else g.textContent = o.cls; b.appendChild(g); }
      if (!o.affordable) b.appendChild(h('i.m3-ri-l', { 'aria-hidden': 'true' }, '🔒'));
      var pa = pingOf(side, o.cls);
      if (pa >= 0 && !reduced()) { b.classList.add('ping'); b.style.animationDelay = (-pa) + 'ms'; }
      b.appendChild(h('b.m3-ri-p.stroke-sm', String(o.price)));
      b.addEventListener('click', function (e) { e.stopPropagation(); tapReserveCls(o.cls, side); });
      row.appendChild(b);
    });
    shop.appendChild(row);
    return shop;
  }
  /** owner round 5: each time a reserve unit BECOMES affordable, a short card with its portrait: «Можно нанять: <name> — <price> 🪙» */
  /** owner round 5 → panel round: each time a reserve unit BECOMES affordable its shop portrait pulses gold 3× over 1.2 s with a
   *  coin ding (no card over the board). X.ping survives a widget rebuild inside those 1.2 s (negative animation delay). */
  function affordCheck(s, side, res, army) {
    if (!X) return;
    var seen = X.afford || (X.afford = {}), key = side, was = seen[key] || {}, now = {}, fresh = [];
    res.options.forEach(function (o) { if (o.affordable) { now[o.cls] = true; if (!was[o.cls]) fresh.push(o); } });
    seen[key] = now;
    if (!fresh.length || !X.affordInit) { X.affordInit = true; if (!fresh.length) return; }
    var o = fresh.sort(function (a, b) { return b.price - a.price; })[0];
    X.ping = { side: side, cls: o.cls, t0: Date.now() };
    sound('gold');
    void army;
  }
  function pingOf(side, cls) {
    var pg = X && X.ping; if (!pg || pg.side !== side || pg.cls !== cls) return -1;
    var age = Date.now() - pg.t0; return age < 1200 ? age : -1;
  }
  function tapReserveCls(cls, side) {
    var s = S(); if (!on(s)) return;
    if (X.mode && X.mode.kind === 'drop' && X.mode.cls === cls) { sound('tap'); exitMode(); return; }
    var r = E().m3.reserves(s, side), o = r.options.filter(function (x) { return x.cls === cls; })[0];
    if (r.locked) { sound('illegal'); toast(T('m3.lockedBrawl')); return; }
    if (!r.slots) { sound('illegal'); toast(T('m3.res.none')); return; }
    if (!o || !o.affordable) { sound('illegal'); toast(T('cls.' + cls) + ' · ' + T('m3.res.lock', { n: o ? o.price : '?' })); return; }
    if (!myTurn()) { sound('illegal'); return; }
    var sqs = E().m3.dropSquares(s, cls, side) || [];
    if (!sqs.length) { sound('illegal'); toast(T('m3.res.nowhere')); return; }
    sound('select');
    closeTray();
    enterMode({ kind: 'drop', cls: cls, squares: sqs });
    if (X.ctx.hint) X.ctx.hint(T('m3.res.pick'), 2200, side === M().bottomSide() ? 'top' : null);
  }
  /** the banner holding the live Spell · Skill · Reserve row (vs Friend: the side to move; else yours) */
  function liveBanner() { var m = M(), o = X.ctx.oppBanner; return o && m.hotseat() && o.dataset.side === m.state.turn ? o : X.ctx.youBanner; }
  function skillOf(s, side) {
    var m = M(), sel = m.ui && m.ui.sel ? BC.input.pieceAt(s, m.ui.sel) : null;
    if (!sel || sel.side !== side) return { state: 'none', icon: '✦', name: '' };
    var sk = BC.data && BC.data.SKILLS_V2 ? BC.data.SKILLS_V2[sel.cls] : null;
    if (!sk || sel.cls === 'Q') return { state: 'none', icon: '✦', name: '', cls: sel.cls };
    var name = ui().TX(sk.name), icon = { P: '🛡', N: '🐎', B: '🏹', R: '🐏', K: '👑' }[sel.cls] || '✦';
    if (sk.passive) return { state: 'passive', icon: icon, name: name, cls: sel.cls, desc: ui().TX(sk.desc) };
    var P = E().m3.player(s, side), used = P.skills && P.skills[sel.cls] === false;
    return { state: used ? 'used' : 'ready', icon: icon, name: name, cls: sel.cls, desc: ui().TX(sk.desc) };
  }
  function tapSkill() {
    sound('tap');
    var s = S(), sk = skillOf(s, mySide());
    if (sk.state === 'none') { toast(sk.cls ? T('m3.skill.none') : T('m3.skill.pick')); return; }
    if (sk.state === 'passive') { toast(sk.name + ' · ' + T('m3.skill.passive')); return; }
    if (sk.state === 'used') { toast(T('m3.skill.none')); return; }
    toast(T('m3.skill.ready', { name: sk.name }));
  }

  // ---------------------------------------------------------------- spell aim
  function tapSpell() {
    var s = S(); if (!on(s)) return;
    sound('tap');
    if (X && X.mode && X.mode.kind === 'spell') { exitMode(); return; }
    var m0 = M();
    if (m0.autoOn && m0.autoOn() && (!m0.isHuman(s.turn) || !myTurn())) {   // Hybrid Auto: tapped in the enemy's ply (or while your own ply animates) → it waits for your ply
      var qv = BC.autoui.queueVerdict(E().m3.spell(s, mySide()), m0.meta.auto.spellQ);   // (.ready needs your turn: a banked charge is charges > 0)
      if (qv === 'used') { toast(T('m3.spell.used')); return; }
      if (qv === 'empty') { var sec0 = spellSecs(s); toast(sec0 != null ? T('m3.spell.next', { s: sec0 }) : T('m3.spell.empty')); return; }
      m0.autoQueueSpell(); if (X && X.ctx.refreshChrome) X.ctx.refreshChrome(); return;
    }
    if (!myTurn()) return;
    var sp = E().m3.spell(s, s.turn);
    if (sp.castThisTurn || sp.used) { toast(T('m3.spell.used')); return; }
    if (!sp.ready) { var sec = spellSecs(s); toast(sec != null ? T('m3.spell.next', { s: sec }) : T('m3.spell.empty')); return; }
    if (s.m3.promo) return;
    /* round 4 (owner): no aiming, no "Cast" — one tap casts; the engine drops it on a seeded random 3×3 over the enemy army */
    if (!M().act({ type: 'spell' })) { toast(T('m3.spell.none')); M().refresh(); }
  }
  /** round 7 (owner): the first time your commander spell is ready — a one-time hint bubble pointing at the (pulsing) button */
  function spellHint() {
    if (!X || X.spellHinted || typeof document === 'undefined') return;
    var s = S(); if (!on(s) || M().hotseat()) return;
    var b = X.ctx.youBanner && X.ctx.youBanner.querySelector('.m3-spell'); if (!b) return;
    X.spellHinted = true;
    var tries = 0;
    (function wait() {                                       // never over a battle window: wait for the board, your turn
      if (!X) return;
      if ((document.querySelector('.cine') || !myTurn()) && tries++ < 60) { setTimeout(wait, 400); return; }
      var b2 = X && X.ctx.youBanner && X.ctx.youBanner.querySelector('.m3-spell'); if (!b2) return;
      var r = b2.getBoundingClientRect(); if (!r.width) return;
      var el = h('div.m3-spellhint.stroke-sm', { 'data-testid': 'spell-hint', role: 'status' }, T('m3.spell.hint'));
      document.body.appendChild(el);
      var W = window.innerWidth, w = Math.min(260, W - 24);
      el.style.width = w + 'px';
      var left = Math.max(12, Math.min(W - w - 12, r.left + r.width / 2 - w / 2));
      el.style.left = left + 'px'; el.style.top = Math.max(8, r.top - el.offsetHeight - 12) + 'px';
      el.style.setProperty('--ax', Math.round(r.left + r.width / 2 - left) + 'px');
      try { A().announce(T('m3.spell.hint')); } catch (e) { /* no live region */ }
      var kill = function () { if (el.parentNode) el.parentNode.removeChild(el); document.removeEventListener('pointerdown', kill, true); };
      document.addEventListener('pointerdown', kill, true);
      setTimeout(kill, 4500);
    })();
  }
  function snapCenter(s, sq) {
    var cr = BC.util.sqToCR(sq), N = s.size;
    return BC.util.crToSq(Math.max(1, Math.min(N - 2, cr.c)), Math.max(1, Math.min(N - 2, cr.r)));
  }
  function castAt(at) {
    var s = S(); exitMode(true);
    if (!M().act({ type: 'spell', at: at })) { toast(T('m3.spell.none')); M().refresh(); }
  }

  // ---------------------------------------------------------------- reserve tray + drop
  function tapReserve() {
    var s = S(); if (!on(s)) return;
    sound('tap');
    if (X.tray) { closeTray(); return; }
    if (X.mode && X.mode.kind === 'drop') { exitMode(); return; }
    var side = mySide(), r = E().m3.reserves(s, side);
    if (r.locked) { toast(T('m3.lockedBrawl')); return; }
    if (!r.slots) { toast(T('m3.res.none')); return; }
    openTray(r, side);
  }
  function openTray(r, side) {
    closeFan(); exitMode(true);
    var s = S(), tm = ui().team(side, s);
    var tray = h('div.m3-tray', { 'data-testid': 'reserve-tray', role: 'dialog', 'aria-label': T('m3.res.title') });
    tray.appendChild(h('div.m3-tray-t.stroke-sm', T('m3.res.title')));
    var row = h('div.m3-tray-r');
    r.options.forEach(function (o) {
      var b = h('button.m3-opt' + (o.affordable && myTurn() ? '' : '.off'), { type: 'button', 'data-testid': 'res-' + o.cls, 'data-cls': o.cls, 'aria-label': T('cls.' + o.cls) + ' · ' + T('m3.gold', { n: o.price }) });
      var g = h('span.m3-gly'); if (BC.glyphs) BC.glyphs.put(g, BC.glyphs.svg(o.cls, tm)); else g.textContent = o.cls;
      b.appendChild(g);
      b.appendChild(h('b.m3-price.stroke-sm', h('i.m3-coin'), String(o.price)));
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!myTurn()) return;
        if (!o.affordable) { sound('illegal'); toast(T('m3.res.poor')); return; }
        var sqs = E().m3.dropSquares(S(), o.cls, side) || [];
        if (!sqs.length) { sound('illegal'); toast(T('m3.res.nowhere')); return; }
        sound('select');
        closeTray();
        enterMode({ kind: 'drop', cls: o.cls, squares: sqs });
        if (X.ctx.hint) X.ctx.hint(T('m3.res.pick'), 2200, side === M().bottomSide() ? 'top' : null);   // QA #14: off your own half (the drop squares)
      });
      row.appendChild(b);
    });
    tray.appendChild(row);
    tray.appendChild(h('div.m3-tray-n', T('m3.res.slots', { n: r.slots })));
    tray.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    X.ctx.root.appendChild(tray);
    var host = liveBanner(), yb = host.getBoundingClientRect(), rr = X.ctx.root.getBoundingClientRect();
    tray.style.left = Math.round(yb.left - rr.left + yb.width / 2) + 'px';
    if (host === X.ctx.oppBanner) { tray.classList.add('below'); tray.style.top = Math.round(yb.bottom - rr.top + 8) + 'px'; }   // vs Friend, p2: under the top widget
    else tray.style.top = Math.round(yb.top - rr.top - 8) + 'px';
    X.tray = tray;
    X.trayOff = function (e) { if (X && X.tray && !X.tray.contains(e.target) && !(e.target.closest && e.target.closest('.m3-res'))) closeTray(); };
    setTimeout(function () { if (X && X.trayOff) document.addEventListener('pointerdown', X.trayOff, true); }, 0);
    if (X.ctx.refreshChrome) X.ctx.refreshChrome();
  }
  function closeTray() {
    if (!X || !X.tray) return;
    if (X.trayOff) document.removeEventListener('pointerdown', X.trayOff, true);
    X.trayOff = null;
    var t = X.tray; X.tray = null;
    if (t.parentNode) t.parentNode.removeChild(t);
    if (X.ctx.refreshChrome) X.ctx.refreshChrome();
  }

  // ---------------------------------------------------------------- modes (spell aim / drop): a bar over the board
  function enterMode(md) {
    var m = M();
    if (m.ui) m.ui.sel = null;
    if (B()) B().hideTag();
    X.mode = md;
    var bar = h('div.m3-mode', { 'data-testid': 'm3-mode', 'data-kind': md.kind });
    var label = md.kind === 'spell' ? T('m3.act.spell') : T('m3.act.reserve') + ' · ' + T('cls.' + md.cls);
    bar.appendChild(h('b.stroke-sm', label));
    if (md.kind === 'spell') {
      var cast = h('button.m3-cast', { type: 'button', 'data-testid': 'm3-cast', disabled: 'disabled' }, T('m3.cast'));
      cast.addEventListener('click', function (e) { e.stopPropagation(); if (X && X.mode && X.mode.at && X.mode.legal) castAt(X.mode.at); });
      bar.appendChild(cast);
    }
    var x = h('button.m3-x', { type: 'button', 'data-testid': 'm3-cancel', 'aria-label': T('m3.cancel'), title: T('m3.cancel') }, '✕');
    x.addEventListener('click', function (e) { e.stopPropagation(); sound('tap'); exitMode(); });
    bar.appendChild(x);
    bar.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    /* QA #15: the bar sits by the live widget (its name row), not over the enemy's indicators; vs Friend p2 → above the board */
    if (liveBanner() === X.ctx.oppBanner) bar.classList.add('at-top');
    X.ctx.boardWrap.appendChild(bar);
    X.modeBar = bar;
    if (X.ctx.refresh) X.ctx.refresh();
  }
  function exitMode(quiet) {
    if (!X || !X.mode) return;
    X.mode = null;
    if (X.modeBar && X.modeBar.parentNode) X.modeBar.parentNode.removeChild(X.modeBar);
    X.modeBar = null;
    if (!quiet && X.ctx.refresh) X.ctx.refresh();
    else if (X.ctx.refresh) X.ctx.refresh();
  }
  /** ui-hud refresh hook: the mode's decorations replace the selection's */
  function deco(d) {
    if (!X) return d;
    var s = S(); if (!on(s)) return d;
    if (X.mode && !myTurn()) { var md0 = X.mode; X.mode = null; if (X.modeBar && X.modeBar.parentNode) X.modeBar.parentNode.removeChild(X.modeBar); X.modeBar = null; void md0; }
    if (!X.mode) return d;
    d.sel = null; d.dots = []; d.targets = []; d.selId = null; d.recov = null;
    if (X.mode.kind === 'drop') d.picks = X.mode.squares.slice();
    if (X.mode.kind === 'spell') {
      var legal = E().m3.spellCenters(s) || [];
      if (X.mode.at) {
        var pv = E().m3.spellPreview(s, X.mode.at, s.turn);
        X.mode.legal = !!pv.legal;
        d.hint = pv.tiles.slice();
        d.picks = (pv.targets || []).map(function (t) { return typeof t === 'string' ? t : t.sq; });
        var cast = X.modeBar && X.modeBar.querySelector('.m3-cast'); if (cast) { if (pv.legal) cast.removeAttribute('disabled'); else cast.setAttribute('disabled', 'disabled'); }
      } else d.picks = legal.slice();
    }
    return d;
  }

  // ---------------------------------------------------------------- the action fan
  function closeFan() {
    if (!X || !X.fan) return;
    var f = X.fan; X.fan = null;
    f.els.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
  }
  function openFan(from, to, opts) {
    closeFan();
    var Bd = B(), r = Bd.xy(to), chip = Bd.sq >= 70 ? 48 : 40;
    var pos = fanPlace(r.x, r.y, Bd.sq, opts.length, Bd.N * Bd.sq, chip), els = [];
    opts.forEach(function (o, i) {
      var pct = o.type === 'attack' ? (o.odds && o.odds.headline ? o.odds.headline.value : Math.round((o.p || 0) * 100)) : Math.round((o.p || 0) * 100);
      var lab = '';
      var c = h('button.m3-fan.t-' + o.type, { type: 'button', 'data-testid': 'fan-' + o.type, 'aria-label': T('m3.act.' + o.type) + ' ' + pct + '%', title: T('m3.act.' + o.type) },
        h('span.m3-fi', ACT_ICON[o.type] || '?'), h('b.m3-fp.stroke-sm', pct + '%'), lab ? h('i.m3-fg.stroke-sm', lab) : null);
      c.style.left = pos[i].x + 'px'; c.style.top = pos[i].y + 'px'; c.style.width = c.style.height = chip + 'px';
      c.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      c.addEventListener('pointerup', function (e) { e.stopPropagation(); });
      c.addEventListener('click', function (e) {
        e.stopPropagation(); closeFan(); sound('tap');
        var act = Object.assign({}, o.action || { type: o.type, from: from, to: to });
        if (!M().act(act)) { if (X && X.ctx.nudge) X.ctx.nudge(to); }
      });
      Bd.overlay.appendChild(c);
      if (!reduced() && c.animate) c.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 160, delay: i * 40, fill: 'backwards', easing: 'cubic-bezier(.34,1.56,.64,1)' });
      els.push(c);
    });
    X.fan = { from: from, to: to, els: els };
  }

  // ---------------------------------------------------------------- input hooks (ui-input.js)
  /** tapAt hook → true when the tap is consumed */
  function tap(sq) {
    if (!X) return false;
    var m = M(), s = m.state; if (!on(s) || s.over) return false;
    if (X.tray) { closeTray(); return true; }
    if (X.fan) { closeFan(); return true; }
    if (s.m3.promo && s.m3.promo.side === s.turn && myTurn()) { openPicker(); return true; }
    if (X.mode) {
      if (!myTurn()) { exitMode(); return true; }
      if (X.mode.kind === 'drop') {
        if (sq && X.mode.squares.indexOf(sq) >= 0) { var cls = X.mode.cls; exitMode(true); if (!m.act({ type: 'drop', cls: cls, to: sq })) { sound('illegal'); m.refresh(); } return true; }
        exitMode(); return true;
      }
      if (X.mode.kind === 'spell') {
        if (!sq) { exitMode(); return true; }
        var c = snapCenter(s, sq);
        if (X.mode.at === c && X.mode.legal) { castAt(c); return true; }
        X.mode.at = c; sound('select');
        if (X.ctx.refresh) X.ctx.refresh();
        return true;
      }
    }
    if (!myTurn() || !m.ui.sel || !sq) return false;
    var p = BC.input.pieceAt(s, sq), me = BC.input.pieceAt(s, m.ui.sel);
    if (!p || !me || p.side === me.side) return false;
    var opts = [];
    try { opts = E().m3.optionsAt(s, m.ui.sel, sq) || []; } catch (e) { opts = []; }
    /* owner round 2: no fan — Strike, the hero's special and Recruit are all chosen in the battle window (STRIKE and DECEPTION
       sections). Round 5: every option needs a square the piece could capture, so a target always goes the usual way (ui-input →
       M.attack); this hook only stays for safety. */
    if (!opts.length || opts.some(function (o) { return o.type === 'attack'; })) return false;
    if (!m.attack) return false;
    var from = m.ui.sel; m.ui.sel = null;
    sound('select');
    m.attack(from, sq, {});
    return true;
  }
  /** selection hook: Recruit-only targets get a target ring + their % (round 5: Recruit follows chess capture geometry, so these are
   *  already attack targets — kept for safety) */
  function extendSel(s, sq, out) {
    if (!on(s)) return out;
    var mt = null;
    try { mt = E().m3.minorTargets(s, sq); } catch (e) { mt = null; }
    if (!mt) return out;
    var have = {}; out.targets.forEach(function (t) { have[t.sq] = 1; });
    (mt.recruit || []).forEach(function (to) {
      if (have[to]) return; have[to] = 1;
      var o = null; try { o = (E().m3.optionsAt(s, sq, to) || []).filter(function (x) { return x.type !== 'attack'; })[0]; } catch (e) { o = null; }
      out.targets.push({ sq: to, pct: o ? Math.round((o.p || 0) * 100) : 50, ko: false });
    });
    return out;
  }

  // ---------------------------------------------------------------- promotion picker (§5)
  function openPicker() {
    var s = S(), pr = E().m3.promo(s);
    if (!pr || !X || X.picker || !myTurn()) return;
    var p = s.board.filter(function (q) { return q && q.id === pr.id; })[0]; if (!p) return;
    var tm = ui().team(pr.side, s), queen = pr.options.indexOf('Q') >= 0;
    try { M().clock.pause('promo'); } catch (e) { /* no clock */ }
    var sh = ui().sheet({ cls: 'm3-promo', testid: 'promo-picker', dismiss: false, onClose: function () { if (X) X.picker = null; try { M().clock.resume('promo'); } catch (e) { /* no clock */ } } });
    X.picker = sh;
    var ch = ui().charOf(p, s);
    sh.body.appendChild(h('div.m3-pk-h', h('b.stroke', queen ? T('m3.promo.queen') : T('m3.promo.title')), h('small', ch.name + (pr.free ? ' · ' + T('m3.promo.free') : ''))));
    var row = h('div.m3-pk-r');
    pr.options.forEach(function (c) {
      var b = h('button.m3-pk' + (c ? '' : '.keep'), { type: 'button', 'data-testid': 'promo-' + (c || 'keep') });
      var g = h('span.m3-pk-g');
      if (c && BC.glyphs) BC.glyphs.put(g, BC.glyphs.svg(c, tm)); else if (c) g.textContent = c; else g.textContent = '✋';
      b.appendChild(g);
      b.appendChild(h('b.stroke-sm', c ? T('cls.' + c) : T('m3.promo.keep')));
      b.addEventListener('click', function () {
        sound(c ? 'promote' : 'tap');
        sh.close();
        if (!M().act({ type: 'promo3', id: pr.id, cls: c })) M().refresh();
      });
      row.appendChild(b);
    });
    sh.body.appendChild(row);
  }

  // ---------------------------------------------------------------- the weather layer (.b-wx) + zone pills + telegraph
  function wxLayer() { var Bd = B(); return Bd && Bd.el ? Bd.el.querySelector('.b-wx') : null; }
  function drawWx(s) {
    var L = wxLayer(), Bd = B(); if (!L || !Bd) return;
    var zs = E().m3.zones(s) || [], pd = E().m3.pending(s), cr = E().m3.crack(s);
    var key = JSON.stringify([zs, pd, cr, Bd.sq, Bd.flipped, lang()]);
    if (key === X.wxKey) return;
    X.wxKey = key;
    L.innerHTML = '';
    var st = Bd.el.querySelector('.b-status');
    Array.prototype.forEach.call(Bd.el.querySelectorAll('.m3-zpill'), function (x) { x.remove(); });
    var tile = function (sq, cls) { var r = Bd.xy(sq), t = h('i.wx-t.' + cls); t.style.left = r.x + 'px'; t.style.top = r.y + 'px'; t.style.width = t.style.height = Bd.sq + 'px'; t.dataset.sq = sq; L.appendChild(t); return t; };
    zs.forEach(function (z) {
      var cls = WX_CLASS[z.kind] || 'wx-rain';
      (z.tiles || []).forEach(function (sq) { tile(sq, cls); });
      var mid = (z.tiles || [])[Math.floor((z.tiles || []).length / 2)];
      if (mid && st) {
        var turns = Math.max(1, Math.ceil((z.left || z.turns || 1) / 2)), r = Bd.xy(mid);
        var pill = h('button.m3-zpill', { type: 'button', 'data-testid': 'zone-pill', 'data-kind': z.kind, 'aria-label': Lp(((V3().EVENTS || {})[z.kind] || {}).name) + ' · ' + T('m3.turns', { n: turns }) },
          h('span', WX_ICON[z.kind] || '•'), h('b.stroke-sm', String(turns)));
        pill.style.left = (r.x + Bd.sq / 2) + 'px'; pill.style.top = (r.y + Bd.sq * 0.08) + 'px';
        /* QA #4: the pill sits on the zone's centre tile — a tap that means the board there (a troop on the tile, a selected
           troop, spell aim or a drop) falls through to the board; only an idle tap on it opens the rule */
        var pass = function () { var m = M(), s0 = m.state; return !!(s0 && (X && X.mode || (m.myTurn() && m.ui && m.ui.sel) || BC.input.pieceAt(s0, mid))); };
        pill.addEventListener('pointerdown', function (e) { pill._pass = pass(); if (!pill._pass) e.stopPropagation(); });
        pill.addEventListener('pointerup', function (e) { if (!pill._pass) e.stopPropagation(); });
        pill.addEventListener('click', function (e) { e.stopPropagation(); if (pill._pass) { pill._pass = false; return; } sound('tap'); if (X && X.ctx.hint) X.ctx.hint(Lp(((V3().EVENTS || {})[z.kind] || {}).name) + ': ' + eventRule(z.kind, z.dir), 2500); });
        st.appendChild(pill);
      }
    });
    if (pd) (pd.tiles || []).forEach(function (sq) { tile(sq, 'wx-tele'); });
    if (cr) (cr.tiles || cr || []).forEach(function (sq) { if (typeof sq === 'string') tile(sq, 'wx-crack'); });
  }

  // ---------------------------------------------------------------- ui-hud refresh hook
  function refresh() {
    if (!X) return;
    var s = S(); if (!on(s)) return;
    drawWx(s);
    tick();
    document.documentElement.classList.toggle('m3-desk', !!(X.ctx.root && X.ctx.root.classList.contains('desk')));
    if (X.tray && !myTurn()) closeTray();
    if (X.fan && !myTurn()) closeFan();
    var pr = s.m3.promo;
    if (pr && myTurn() && pr.side === s.turn && !X.picker) setTimeout(function () { if (X && !X.picker && S() === s && myTurn()) openPicker(); }, 120);
  }

  // ---------------------------------------------------------------- the events log (desktop: under the left card)
  function logEvent(icon, text) {
    if (!X) return;
    X.log.unshift({ icon: icon, text: text });
    X.log = X.log.slice(0, 3);
    renderLog();
  }
  function renderLog() {
    if (!X || !X.events) return;
    X.events.innerHTML = '';
    if (!X.log.length) { X.events.classList.add('empty'); return; }
    X.events.classList.remove('empty');
    X.events.appendChild(h('div.m3-ev-t.stroke-sm', T('m3.events')));
    X.log.forEach(function (x) { X.events.appendChild(h('div.m3-ev', h('span.m3-ev-i', x.icon), h('span.m3-ev-l', x.text))); });
  }

  // ---------------------------------------------------------------- banners: phase (.twist) and event band (.wx-band)
  function phaseBanner(ph) {
    if (!X) return;
    var P = (V3().PHASES || {})[ph]; if (!P) return;
    if (BC.data.COMBAT_M3.UI && BC.data.COMBAT_M3.UI.phaseText === false) { sound({ brawl: 'phaseBrawl', mayhem: 'phaseMayhem' }[ph] || 'tap'); return; }   // round 5 (owner): no phase overlay
    if (P.toast) { toast(Lp(P.name)); logEvent('🤝', Lp(P.name)); return; }
    sound({ chess: 'phaseChess', brawl: 'phaseBrawl', mayhem: 'phaseMayhem' }[ph] || 'stamp');
    logEvent(ph === 'mayhem' ? '🌩' : '⚔', Lp(P.name));
    var go = function () {
      if (!X) return;
      Array.prototype.forEach.call(X.ctx.root.querySelectorAll('.twist.m3-ph'), function (x) { x.remove(); });
      var tw = h('div.twist.m3-ph', { 'data-testid': 'phase-banner', 'data-phase': ph }, h('div.tw-chip.stroke', Lp(P.name)), h('div.tw-rule', phaseSub(P)));
      tw.style.setProperty('--ph', P.color || PHASE_COLOR[ph]);
      X.ctx.root.appendChild(tw);
      var D = 1800 * (k() || 0.01);
      setTimeout(function () { tw.classList.add('out'); }, D);
      setTimeout(function () { if (tw.parentNode) tw.parentNode.removeChild(tw); }, D + 400);
    };
    // queues behind a battle screen (never blocks input, never pauses the clock)
    var wait = function (n) { if (document.querySelector('.cine:not(.out)') && n < 40) setTimeout(function () { wait(n + 1); }, 200); else go(); };
    wait(0);
  }
  function band(kind, warn, dir) {
    if (!X) return;
    var ev = (V3().EVENTS || {})[warn ? 'warn' : kind] || {};
    Array.prototype.forEach.call(X.ctx.boardWrap.querySelectorAll('.wx-band'), function (x) { x.remove(); });
    var b = h('div.wx-band' + (warn ? '.warn' : ''), { 'data-testid': 'wx-band', 'data-kind': kind },
      h('span.wx-bi', WX_ICON[warn ? 'warn' : kind] || '•'),
      h('div.wx-bt', h('b.stroke-sm', Lp(ev.name)), warn ? h('small', (WX_ICON[kind] || '') + ' ' + Lp(((V3().EVENTS || {})[kind] || {}).name)) : h('small', eventRule(kind, dir))));
    X.ctx.boardWrap.appendChild(b);
    var D = (warn ? 1100 : 1400) * (k() || 0.01);
    setTimeout(function () { b.classList.add('out'); }, D);
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, D + 350);
  }
  function firstSeen(kind) {
    var seen = {};
    try { seen = JSON.parse(localStorage.getItem('bc3.seenWx') || '{}') || {}; } catch (e) { seen = {}; }
    try { var mt = M().meta; if (mt) { mt.seenWx = mt.seenWx || {}; if (mt.seenWx[kind]) return false; mt.seenWx[kind] = 1; } } catch (e) { /* no meta */ }
    if (seen[kind]) return false;
    seen[kind] = 1;
    try { localStorage.setItem('bc3.seenWx', JSON.stringify(seen)); } catch (e) { /* private mode */ }
    return true;
  }

  // ---------------------------------------------------------------- board VFX helpers
  function fxAt(sq, txt, cls, ms) {
    var Bd = B(); if (!Bd || !sq || !Bd.squares[sq]) return null;
    var r = Bd.xy(sq), el = h('div.m3-fx' + (cls ? '.' + cls : ''), txt);
    el.style.left = (r.x + Bd.sq / 2) + 'px'; el.style.top = (r.y + Bd.sq / 2) + 'px'; el.style.fontSize = Math.round(Bd.sq * 0.6) + 'px';
    Bd.fxLayer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, (ms || 900) * (k() || 1) + 100);
    return el;
  }
  function floatOn(id, text, cls) { var V = X && X.ctx; if (V && V.floatText) V.floatText(id, text, cls); }
  function idAt(sq) { var Bd = B(), f = null; if (!Bd) return null; Object.keys(Bd.units).forEach(function (id) { if (Bd.units[id].sqName === sq) f = id; }); return f; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); }); }

  /** round 4 (owner): a short cast banner — the spell's picture on its coloured disc and «Камикадзе!» (~1.3 s, no input block) */
  function castBanner(ev, spI, kk) {
    if (!X || !X.ctx.boardWrap) return;
    var name = Lp(spI.short) || T('m3.act.spell');
    var el = h('div.m3-castban.sp-' + (ev.spell || 'warCurse') + (ev.side === mySide() ? '.mine' : '.foe'), { 'data-testid': 'spell-banner', 'data-spell': ev.spell || '', role: 'status' },
      h('span.m3-cb-ic', SPELL_ICON[ev.spell] || '✨'),
      h('span.m3-cb-tx', h('b.stroke', name + '!'), h('small', ui().armyLabel(ev.army))));
    X.ctx.boardWrap.appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260); }, Math.max(700, 1300 * kk));
  }
  /** the commander's spell: the 3×3 lights up in the spell's colour, its glyph swells over the centre, the hits flash */
  function spellFx(ev, ctx) {
    var Bd = B(); if (!Bd) return Promise.resolve();
    var kk = k(); if (!kk) return Promise.resolve();
    sound('spellCast', { army: ev.army });
    var spI = (V3().spellOf ? V3().spellOf(ev.army) : null) || {};
    logEvent(SPELL_ICON[ev.spell] || '✨', ui().armyLabel(ev.army) + ': ' + Lp(spI.short));
    castBanner(ev, spI, kk);
    var L = wxLayer(), tiles = [];
    (ev.tiles || []).forEach(function (sq, i) {
      if (!L) return;
      var r = Bd.xy(sq), t = h('i.wx-t.sp-' + (ev.spell || 'warCurse'));
      t.style.left = r.x + 'px'; t.style.top = r.y + 'px'; t.style.width = t.style.height = Bd.sq + 'px';
      t.style.animationDelay = (i * 25) + 'ms';
      L.appendChild(t); tiles.push(t);
    });
    var c = ev.at || (ev.tiles || [])[4];
    var big = fxAt(c, SPELL_ICON[ev.spell] || '✨', 'm3-spellfx', 1000);
    if (big) big.style.fontSize = Math.round(Bd.sq * 2) + 'px';
    if (BC.fx && BC.fx.shake && !reduced()) BC.fx.shake(Bd.el, 3, 260);
    var hits = (ev.hits || []);
    return wait(520 * kk).then(function () {
      hits.forEach(function (x) {
        if (x.id) Bd.flash(x.id);
        var lab = { bind: '⛓', curse: '💀', ko: '💥', wound: '−1', slam: '−1', push: '' }[x.effect];
        if (lab && x.effect !== 'wound' && x.effect !== 'slam') fxAt(x.sq, lab, 'm3-hitfx', 700);
      });
      var pushes = (ctx.events || []).filter(function (e) { return e.t === 'push' && e.source === 'spell' && !e.blocked; });
      return Promise.all(pushes.map(function (p) { return Bd.hop(p.id, p.from, p.to, { sound: false }); }));
    }).then(function () { return wait(260 * kk); }).then(function () { tiles.forEach(function (t) { if (t.parentNode) t.parentNode.removeChild(t); }); });
  }
  /** the compact Rob / Recruit roll over the board: both dice, the totals, the need line and the result (~1.3 s, tap skips) */
  function minorFx(ev) {
    var kk = k(); if (!X || !kk) return Promise.resolve();
    sound('dice');
    var faces = ev.faces || [], tot = ev.totals || [];
    var res = ev.band === 'backfire' ? T('m3.backfire') : (ev.ok ? T('m3.rec.ok') : T('m3.rec.fail'));
    var card = h('div.m3-roll' + (ev.ok ? '.ok' : (ev.band === 'backfire' ? '.bf' : '.no')), { 'data-testid': 'minor-roll', 'data-kind': 'recruit' },
      h('div.m3-rl-t.stroke-sm', ACT_ICON.recruit + ' ' + T('m3.act.recruit')),
      h('div.m3-rl-d', h('span.m3-die.a', h('b', '?')), h('i.vs', T('res.vsShort')), h('span.m3-die.d', h('b', '?'))),
      h('div.m3-rl-n', ev.need != null ? T('m3.need', { n: signed(ev.need) }) : ''),
      h('div.m3-rl-r.stroke'));
    X.ctx.boardWrap.appendChild(card);
    var done = false, fin;
    var p = new Promise(function (r) { fin = r; });
    var close = function () { if (done) return; done = true; card.classList.add('out'); setTimeout(function () { if (card.parentNode) card.parentNode.removeChild(card); }, 220); fin(); };
    card.addEventListener('pointerdown', function (e) { e.stopPropagation(); close(); });
    var dA = card.querySelector('.m3-die.a b'), dD = card.querySelector('.m3-die.d b'), n = 0;
    var spin = reduced() ? null : setInterval(function () { n++; dA.textContent = String(1 + ((n * 7) % 20)); dD.textContent = String(1 + ((n * 13) % 20)); }, 60);
    setTimeout(function () {
      if (spin) clearInterval(spin);
      dA.textContent = String(tot[0] != null ? tot[0] : (faces[0] != null ? faces[0] : '–'));
      dD.textContent = String(tot[1] != null ? tot[1] : (faces[1] != null ? faces[1] : '–'));
      if (faces[0] != null && tot[0] != null && tot[0] !== faces[0]) dA.parentNode.setAttribute('title', faces[0] + ' → ' + tot[0]);
      var nl = card.querySelector('.m3-rl-n'); if (ev.margin != null) nl.textContent = T('m3.margin', { n: signed(ev.margin) }) + (ev.need != null ? ' · ' + T('m3.need', { n: signed(ev.need) }) : '');
      card.querySelector('.m3-rl-r').textContent = res;
      card.classList.add('shown');
      sound(ev.ok ? 'crown' : (ev.band === 'backfire' ? 'hurt' : 'miss'));
      if (ev.ok) logEvent(ACT_ICON.recruit, res);
    }, 520 * kk);
    setTimeout(close, 1400 * kk);
    return p;
  }

  // ---------------------------------------------------------------- BC.fx.play wrapper
  function wrapPlay() {
    if (!BC.fx || !BC.fx.play || BC.fx.play._m3) return;
    var orig = BC.fx.play;
    var w = function (events, ctx) {
      if (!ctx || !on(ctx.state) || !X) return orig(events, ctx);
      return playM3(orig, events || [], ctx);
    };
    w._m3 = true; w._orig = orig;
    BC.fx.play = w;
  }
  // ---------------------------------------------------------------- panel round: ONE message channel on the board
  /* Owner: «слишком много всего, не понять, что происходит». One slot, by priority: battle result 5 > bounty / hunt 4 >
     NPC appear / hire 3 > afford 2 > quip 1. A banner holds it 1.6 s, a bubble 2.2 s. A higher message replaces the current
     one; a lower one waits (a quip at most 1 s, anything else 2.5 s) or is dropped. o = {pri, type:'banner'|'bubble', ms,
     show() → element | null (holds the slot) | false (nothing shown), kill(el)} */
  var MSG = { result: 5, bounty: 4, npc: 3, afford: 2, quip: 1 }, MSG_MS = { banner: 1600, bubble: 2200 };
  function msg(o) {
    if (!X) return false;
    o.p = typeof o.pri === 'number' ? o.pri : (MSG[o.pri] || 1);
    o.at = Date.now(); o.ms = o.ms != null ? o.ms : MSG_MS[o.type || 'banner'];
    var cur = X.slot;
    if (cur && Date.now() < cur.until) {
      if (cur.p >= o.p) { (X.mq = X.mq || []).push(o); X.mq.sort(function (a, b) { return b.p - a.p; }); return false; }
      msgDrop();
    }
    return msgShow(o);
  }
  function msgShow(o) {
    var el = null;
    try { el = o.show ? o.show() : null; } catch (e) { console.warn(e); el = false; }
    if (el === false) return false;
    X.slot = { p: o.p, until: Date.now() + o.ms, el: el, kill: o.kill };
    clearTimeout(X.slotT);
    X.slotT = setTimeout(function () { if (!X) return; msgDrop(); msgNext(); }, o.ms);
    return true;
  }
  function msgDrop() {
    var c = X.slot; X.slot = null; clearTimeout(X.slotT);
    if (c && c.el && c.kill) { try { c.kill(c.el); } catch (e) { /* gone */ } }
  }
  function msgNext() {
    if (!X || !X.mq || !X.mq.length) return;
    var now = Date.now();
    X.mq = X.mq.filter(function (q) { return now - q.at <= (q.p <= 1 ? 1000 : 2500); });   // a stale quip (> 1 s) is dropped
    while (X.mq.length) { var q = X.mq.shift(); if (msgShow(q)) return; }
  }
  /** a result on the board (an AI-vs-NPC fight) holds the slot for ms: nothing talks over it */
  function claim(pri, ms) { return msg({ pri: pri, ms: ms, show: function () { return null; } }); }
  function killEl(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }   // a replaced message leaves at once (one text on screen)
  /** a banner over the board through the slot (the V2 notice element) */
  function bannerMsg(pri, text) {
    if (!text || !X || !X.ctx.notice) return;
    msg({ pri: pri, type: 'banner', show: function () {
      X.ctx.notice(text, MSG_MS.banner);
      return X.ctx.boardWrap ? X.ctx.boardWrap.querySelector('.v2-notice:last-of-type') : null;
    }, kill: killEl });
  }
  /** round 5 → panel round: an NPC's line in a speech bubble beside its square, always inside the board rect: it flips left on
   *  the right files (f–h), max-width 45 % of the board, and goes under the square when there is no room above */
  function npcBubble(text, sq) {
    var Bd = B(); if (!Bd || !Bd.xy || !text || !sq || !Bd.squares[sq]) return null;
    var p = Bd.xy(sq), W = Bd.sq * ((S() && S().size) || 8), flip = p.x + Bd.sq / 2 > W * 0.6;
    var host = Bd.fxLayer || X.ctx.boardWrap;
    Array.prototype.forEach.call(host.querySelectorAll('.npc-say'), function (x) { x.remove(); });
    var b = h('div.npc-say.stroke-sm' + (flip ? '.flip' : ''), { 'data-testid': 'npc-say' }, text);
    b.style.maxWidth = Math.round(W * 0.45) + 'px';
    host.appendChild(b);
    var bw = b.offsetWidth || 100, bh = b.offsetHeight || 30;
    var left = flip ? p.x + Bd.sq * 0.3 - bw : p.x + Bd.sq * 0.7, top = p.y - bh + Bd.sq * 0.1;
    if (top < 2) { top = p.y + Bd.sq * 0.9; b.classList.add('below'); }
    left = Math.max(2, Math.min(W - bw - 2, left)); top = Math.max(2, Math.min(W - bh - 2, top));
    b.style.left = Math.round(left) + 'px'; b.style.top = Math.round(top) + 'px';
    return b;
  }
  function npcSay(ev, sq, pri, lead) {
    if (!ev || !sq || !X) return;
    var line = ev.say ? (lang() === 'ru' ? ev.say.ru : ev.say.en) : '';
    var txt = lead ? (line ? lead + ': ' + line : lead) : line;
    if (!txt) return;
    msg({ pri: pri || 'quip', type: 'bubble', show: function () {
      var pid = idAt(sq);                                    // V5:field — on-board fights: the line joins the board's bubble budget (≤ 2)
      if (pid && fieldBoard()) return BC.field.quip(pid, txt, { pri: 3, kind: 'npc' }) ? null : false;
      return npcBubble(txt, sq) || false;
    }, kill: killEl });
  }
  /** panel round: the AI's (and an on-board NPC fight's) preview — a 3 px red arrow from the actor to the target. → remove() */
  var ARW = 0;
  function arrow(from, to) {
    var Bd = B(); if (!Bd || !Bd.xy || !Bd.fxLayer || !Bd.squares[from] || !Bd.squares[to] || typeof document === 'undefined') return function () {};
    var a = Bd.xy(from), b = Bd.xy(to), c = Bd.sq / 2, W = Bd.sq * ((S() && S().size) || 8);
    var x1 = a.x + c, y1 = a.y + c, x2 = b.x + c, y2 = b.y + c, dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1, sh = Bd.sq * 0.28;
    x1 += dx / L * sh; y1 += dy / L * sh; x2 -= dx / L * sh; y2 -= dy / L * sh;
    var id = 'm3ah' + (++ARW), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'm3-arrow'); svg.setAttribute('data-testid', 'ai-arrow');
    svg.setAttribute('width', String(W)); svg.setAttribute('height', String(W)); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + W);
    svg.innerHTML = '<defs><marker id="' + id + '" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#ff2a2a"/></marker></defs>' +
      '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#ff2a2a" stroke-width="3" stroke-linecap="round" marker-end="url(#' + id + ')"/>';
    Bd.fxLayer.appendChild(svg);
    return function () { if (svg.parentNode) svg.parentNode.removeChild(svg); };
  }
  /** the attacker's name on the board edge nearest to it (top for the AI), above / below its file. → remove() */
  function edgeName(sq, text) {
    var Bd = B(); if (!Bd || !Bd.xy || !Bd.fxLayer || !text || !Bd.squares[sq]) return function () {};
    var a = Bd.xy(sq), W = Bd.sq * ((S() && S().size) || 8), el = h('div.m3-edge-name.stroke-sm', { 'data-testid': 'ai-name' }, text);
    Bd.fxLayer.appendChild(el);
    var w = el.offsetWidth || 80, hh = el.offsetHeight || 20;
    el.style.left = Math.round(Math.max(2, Math.min(W - w - 2, a.x + Bd.sq / 2 - w / 2))) + 'px';
    el.style.top = Math.round(a.y < W / 2 ? 2 : W - hh - 2) + 'px';
    return function () { if (el.parentNode) el.parentNode.removeChild(el); };
  }
  function playM3(orig, events, ctx) {
    var c2 = Object.assign({}, ctx, { events: events }), pre = Promise.resolve();
    events.forEach(function (ev) {
      if (ev.t === 'm3spell') pre = pre.then(function () { return spellFx(ev, c2); });
      if (ev.t === 'm3recruit') pre = pre.then(function () {
        if (fieldBoard(ctx)) return BC.field.recruit(ev, { state: ctx.state });   // V5:field — the two dice over the recruiter and the target, on the board
        return BC.fx && BC.fx.minorBattle && !ctx.minorQuick ? BC.fx.minorBattle(ev, c2) : minorFx(ev);   // Hybrid Auto: not by hand → the board roll
      });
      if (ev.t === 'm3hire' && BC.fx && BC.fx.closeAll) pre = pre.then(function () { BC.fx.closeAll(); });   // round 5: a hire needs no roll
    });
    return pre.then(function () { return orig(events, ctx); }).then(function (r) {
      try { post(events, ctx); } catch (e) { console.warn(e); }
      return r;
    });
  }
  /** after the ply's choreography: drops pop in, gold flies, ranks / statuses float, phases and events announce themselves */
  function post(events, ctx) {
    var Bd = B(); if (!Bd || !X) return;
    var s = ctx.state, bottom = M().bottomSide(), sk = k(), nKill = 0;
    events.forEach(function (ev) {
      switch (ev.t) {
        case 'm3drop': {
          if (ev.id) { Bd.pop(ev.id); var r = Bd.xy(ev.to); if (BC.fx && BC.fx.burst) BC.fx.burst(Bd.fxLayer, r.x + Bd.sq / 2, r.y + Bd.sq / 2, 10, 'gold'); }
          sound('land');
          if (ev.side !== bottom || M().hotseat()) logEvent('⚑', T('m3.drop.who', { army: ui().armyLabel(s.players[ev.side].army) }));
          break;
        }
        case 'm3gold':
          if (ev.delta > 0) { var gp = goldEl(ev.side); if (gp) pulse(gp); }
          break;
        case 'm3bounty': {                                       // round 5: V2's bounty hunt — a named veteran
          var bq = s.board.filter(function (q) { return q && q.id === ev.id; })[0], bn = bq ? ui().charOf(bq, s).name : (ev.name || '');
          bannerMsg('bounty', T('m3.bounty.ann', { name: bn, n: ev.gold || 0 }));     // panel round: the slot; the 🎯 is the glow ring
          logEvent('🎯', T('m3.bounty.ann', { name: bn, n: ev.gold || 0 }));
          sound('crown');
          break;
        }
        case 'm3hunt': logEvent('🎯', T('m3.hunt.log', { name: ev.name || '', n: ev.gold })); bannerMsg('bounty', T('m3.hunt.log', { name: ev.name || '', n: ev.gold })); break;
        case 'm3npc': {                                          // round 5: a neutral NPC drops in
          if (ev.id) { Bd.pop(ev.id); var nr = Bd.xy(ev.sq); if (BC.fx && BC.fx.burst) BC.fx.burst(Bd.fxLayer, nr.x + Bd.sq / 2, nr.y + Bd.sq / 2, 10, 'dust'); }
          var nn = ev.name ? (lang() === 'ru' ? ev.name.ru : ev.name.en) : '';
          logEvent((BC.data.COMBAT_M3.NPC[ev.kind] || {}).icon || '🌀', T('m3.npc.ann', { name: nn, title: T('m3.npc.' + ev.kind) }));
          sound('land'); npcSay(ev, ev.sq, 'npc', nn);              // panel round: one bubble (name + line) instead of banner + bubble
          break;
        }
        case 'm3npcGone': logEvent('💰', T('m3.npc.gone', { name: ev.name || '' })); npcSay(ev, ev.sq, 'quip'); break;
        case 'm3npcLeave': logEvent('👋', T('m3.npc.leave', { name: ev.name ? (lang() === 'ru' ? ev.name.ru : ev.name.en) : '' })); break;
        case 'm3hire': {                                         // round 5: an NPC hired for coins joins that side
          var hn = ev.name ? (lang() === 'ru' ? ev.name.ru : ev.name.en) : '';
          logEvent('🪙', T('m3.hire.log', { name: hn, n: ev.gold }));
          if (ev.id) Bd.pop(ev.id);
          npcSay(ev, ev.to, 'npc'); sound('gold');
          break;
        }
        case 'm3npcAct': if (ev.act === 'attack') npcSay(ev, ev.from, 'quip'); break;
        case 'm3charge':
          if (ev.side === bottom && !ev.lost) { var sb = X.ctx.youBanner.querySelector('.m3-spell'); if (sb) pulse(sb); spellHint(); }
          break;
        case 'm3rank':
          if (ev.delta > 0) floatOn(ev.id, chevText(ev.rank || 1), 'v2f v2f-rank');   // wheel round: chevrons, not ⭐   // panel round: the stars only (round 3: «⭐⭐ Бывалый · атака +2»)
          break;
        case 'm3hist': {
          var nm = V3().histName ? V3().histName(ev.army, ev.idx) : null;
          if (nm) { bannerMsg('npc', T('m3.hist', { name: Lp(nm) })); logEvent('📜', T('m3.hist', { name: Lp(nm) })); }
          sound('crown');
          break;
        }
        case 'm3legend': {
          var pc = s.board.filter(function (q) { return q && q.id === ev.id; })[0], nm2 = pc ? ui().charOf(pc, s).name : (ev.name || '');
          floatOn(ev.id, '+❤', 'heal'); bannerMsg('npc', T('m3.legend', { name: nm2 }));
          break;
        }
        case 'm3promo': Bd.pop(ev.id); break;                   // announced (sound, banner, new figure) by BC.fx.promoAnnounce
        case 'm3loot': {                                         // owner round 2: every wounding blow loots
          if (ev.gold > 0 && ev.by) floatOn(ev.by, '+' + ev.gold + ' 💰', 'heal m3-lootf');
          var gl = goldEl(ev.side); if (gl) pulse(gl);
          var sh = X.ctx.youBanner && X.ctx.youBanner.querySelector('.m3-shop-c'); if (sh && ev.side === bottom) pulse(sh);
          logEvent('💰', T('m3.loot', { n: ev.gold }));
          break;
        }
        case 'm3status':
          if (ev.on && ev.source !== 'kamikaze' && ev.source !== 'nagapasha' && ev.source !== 'warCurse') floatOn(ev.id, ST_ICON[ev.st === 'stun' ? 'stun' : ev.st] || '•', 'dmg');
          break;
        case 'm3lift': bannerMsg('npc', T('m3.lift')); break;
        case 'm3phase': phaseBanner(ev.phase); break;
        case 'm3wxWarn': {
          sound('wxWarn');
          band(ev.kind, true, ev.dir);
          if (firstSeen('warn') && X.ctx.hint) X.ctx.hint(T('m3.st.telegraph'), 2500);
          break;
        }
        case 'm3wx': wxLand(ev, ctx); break;
        case 'death':                                            // V3/V4: a kill scores one — «+1 taken» flies to the chip
          if ((ev.by === 'p1' || ev.by === 'p2') && ev.by !== ev.side && ev.cls !== 'K' && !ev.npc) killFly(ev, nKill++);
          break;
        default: break;
      }
    });
    drawWx(s);
  }
  /** V4 debug round 2: «+1 taken» flies from the square where the piece fell to its captor's score chip — after the battle
      window has closed (inside it the chip was hidden under the stage and the flyer crossed the result word) */
  function killFly(ev, i) {
    var Bd = B(), chip = scoreElOf(ev.by); if (!Bd || !Bd.sqClientRect || !chip || !BC.fx || !BC.fx.flyer || k() === 0) return;
    var ms = Math.max(600, Math.round(1000 * Math.min(1, k() || 1)));
    setTimeout(function () {
      var r = Bd.sqClientRect(ev.sq), c = chip.getBoundingClientRect();
      if (!r.width || !c.width) return;
      BC.fx.flyer(T('m3.kill.plus'), { x: r.left + r.width / 2, y: r.top + r.height / 2 }, { x: c.left + c.width / 2, y: c.top + c.height / 2 }, ms, 'pts')
        .then(function () { pulse(chip); });
      sound('crown');
    }, 120 + 260 * (i || 0));
  }
  function scoreElOf(side) { var el = X && X.top && X.top.score; if (!el) return null; var me = mySide(); return el.querySelector(side === me ? '.sc-you' : '.sc-foe') || el; }
  function goldEl(side) { var bn = X.ctx.oppBanner.dataset.side === side ? X.ctx.oppBanner : X.ctx.youBanner; return bn.querySelector('.m3-gold') || bn.querySelector('.m3-shop-c'); }
  function pulse(el) { if (!reduced() && el && el.animate) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' }); }
  function wxLand(ev, ctx) {
    var Bd = B(); if (!Bd) return;
    sound(WX_SOUND[ev.kind] || 'wxRain');
    band(ev.kind, false, ev.dir);
    var nm = Lp(((V3().EVENTS || {})[ev.kind] || {}).name);
    logEvent(WX_ICON[ev.kind] || '•', nm);
    if (firstSeen(ev.kind) && X.ctx.hint) setTimeout(function () { if (X && X.ctx.hint) X.ctx.hint(nm + ': ' + eventRule(ev.kind, ev.dir), 2500); }, 1500 * (k() || 0.01));
    var L = wxLayer();
    if (ev.kind === 'quake') {
      if (BC.fx && BC.fx.shake && !reduced()) BC.fx.shake(Bd.el, 6, 500);
      (ev.tiles || []).forEach(function (sq) { var r = Bd.xy(sq); if (BC.fx && BC.fx.burst) BC.fx.burst(Bd.fxLayer, r.x + Bd.sq / 2, r.y + Bd.sq / 2, 5, 'dust'); });
    }
    if (ev.kind === 'storm') (ev.hits || []).filter(function (x) { return x.effect === 'bolt'; }).forEach(function (x, i) {
      setTimeout(function () { fxAt(x.sq, '⚡', 'm3-bolt', 600); var u = Bd.unitEl(x.id); if (u && BC.fx && BC.fx.shake) BC.fx.shake(u, 3, 250); }, 200 + i * 260);
    });
    if (ev.kind === 'fog') (ev.tiles || []).forEach(function (sq, i) { if (i % 3 === 0) fxAt(sq, '☁', 'm3-smoke', 900); });
    if (ev.kind === 'gale' && L) {
      (ev.tiles || []).forEach(function (sq) { var r = Bd.xy(sq), t = h('i.wx-t.wx-gale' + (ev.dir === 'w' ? '.w' : '')); t.style.left = r.x + 'px'; t.style.top = r.y + 'px'; t.style.width = t.style.height = Bd.sq + 'px'; L.appendChild(t); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 1400 * (k() || 0.01)); });
      (ctx.events || []).filter(function (e) { return e.t === 'push' && e.source === 'gale' && !e.blocked; }).forEach(function (p) { Bd.hop(p.id, p.from, p.to, { sound: false }); });
    }
    if (ev.kind === 'tsunami') (ev.tiles || []).forEach(function (sq, i) { if (i % 2 === 0) fxAt(sq, '🌊', 'm3-wave', 900); });
  }

  // ================================================================== V5:field — Classic attacks with fights on the board
  /** does this match fight on the board? (attaches BC.field to this board when it does) */
  function fieldBoard(ctx) {
    var Bd = (ctx && ctx.view && ctx.view.board) || B();
    if (!Bd || !BC.field || !BC.fx || !BC.fx.fieldOn) return false;
    if (!BC.fx.fieldOn(ctx || S())) return false;
    if (BC.field.attached() !== Bd) BC.field.attach(Bd, { mode: 'classic', hud: (ctx && ctx.view) || (X && X.ctx) });
    return true;
  }
  /** the options of a human attack from → to, read from the same engine calls the battle window uses (E.supersFor →
      E.m3.superRows, E.m3.deceitRows; odds = E.odds): [{slot, id, name, cost, pct, enabled, why, ch}] where ch is what
      BC.fx.preRoll resolves for M.attack ({} plain · {super:true} · {skill2:id} · {deceit:'recruit', action}) */
  function chipRows(s, from, to) {
    var out = [], sups = null, dr = null;
    try { sups = E().supersFor ? E().supersFor(s, from, to, {}) : null; } catch (e) { sups = null; }
    try { dr = E().m3 && E().m3.deceitRows ? E().m3.deceitRows(s, from, to) : null; } catch (e) { dr = null; }
    if (!sups) { var o0 = null; try { o0 = E().odds(s, from, to, {}); } catch (e) { o0 = null; } if (o0) sups = [{ slot: 'plain', available: true, affordable: true, cost: 0, odds: o0 }]; }
    (sups || []).forEach(function (op) {
      if (op.slot !== 'plain' && op.slot !== 'super' && op.slot !== 'skill') return;
      if (op.why === 'reach' || (op.slot === 'plain' && op.available === false)) return;   // a Recruit-only target: no blow chips
      var ok = op.available !== false && op.affordable !== false;
      if (op.slot === 'skill' && op.available === false) return;          // a class skill the piece cannot use here is not offered
      var ch = op.slot === 'plain' ? {} : (op.slot === 'super' ? { super: true } : { skill2: op.id || true });
      out.push({ slot: op.slot, id: op.id || null, name: op.name || null, cost: op.cost || 0, pct: Math.round(((op.odds && op.odds.ko) || 0) * 100), enabled: ok, why: op.why || null, ch: ch });
    });
    (dr || []).forEach(function (r) {
      if (!r.available) return;
      out.push({ slot: r.slot, id: r.slot, name: null, cost: r.cost || 0, pct: Math.round((r.p || 0) * 100), enabled: r.affordable !== false, why: r.why || null,
        ch: { deceit: r.slot, action: Object.assign({}, r.action) } });
    });
    return out;
  }
  var CHIP_ICON = { plain: '⚔', super: '⚡', skill: '✦', recruit: '🎭', hire: '🪙' };
  function chipLabel(r) {
    if (r.slot === 'plain') return [CHIP_ICON.plain + ' ' + T('ff.chip.strike'), T('ff.chip.ko', { p: r.pct })];
    if (r.slot === 'recruit') return [CHIP_ICON.recruit + ' ' + T('m3.opt.recruit'), T('ff.chip.pct', { p: r.pct })];
    if (r.slot === 'hire') return [CHIP_ICON.hire + ' ' + T('m3.opt.hire'), T('ff.chip.pct', { p: r.pct }), r.cost ? '🪙 ' + r.cost : null];
    var nm = r.name ? (lang() === 'ru' ? r.name.ru : r.name.en) || r.name.en : T(r.slot === 'super' ? 'ff.b.super' : 'm3.opt.plain', { name: '' }).trim();
    return [(CHIP_ICON[r.slot] || '•') + ' ' + nm, T('ff.chip.pct', { p: r.pct }), r.cost ? T('ff.chip.cost', { n: r.cost }) : null];
  }
  /** BC.fx.preRoll's board version: Strike alone → a 250 ms aim beat; else a chip row beside the defender. Tap a chip to
      confirm, the target again for a plain Strike, anywhere else to cancel. → Promise of M.attack's choice */
  function chipRow(ctx) {
    var s = ctx.state, from = ctx.from, to = ctx.to, Bd = (ctx.view && ctx.view.board) || B();
    var rows = chipRows(s, from, to), live = rows.filter(function (r) { return r.enabled; }), strike = live.filter(function (r) { return r.slot === 'plain'; })[0];
    if (!Bd || typeof document === 'undefined' || !Bd.overlay) return Promise.resolve(strike ? {} : (live[0] ? live[0].ch : { cancel: true }));
    var att = BC.input && BC.input.pieceAt ? BC.input.pieceAt(s, from) : null, aimSq = Bd.squares[to];
    if (att && Bd.lift) Bd.lift(att.id, true);
    if (aimSq) aimSq.classList.add('ff-aim');
    var unaim = function () { if (aimSq) aimSq.classList.remove('ff-aim'); };
    if (strike && live.length === 1) {
      sound('select');
      return new Promise(function (r) { setTimeout(function () { unaim(); r({}); }, 250); });
    }
    if (!live.length) { unaim(); if (att && Bd.lift) Bd.lift(att.id, false); return Promise.resolve({ cancel: true }); }
    return new Promise(function (resolve) {
      var done = false;
      var box = h('div.ff-chips', { 'data-testid': 'ff-chips', role: 'group', 'aria-label': T('ff.a11y.chips') });
      rows.forEach(function (r) {
        var L = chipLabel(r);
        var b = h('button.ff-chip.' + (r.slot === 'plain' ? 'strike' : r.slot), { type: 'button', 'data-slot': r.slot, 'data-testid': 'ff-chip-' + r.slot },
          h('span', L[0]), L[2] ? h('small', L[2]) : null, h('b', L[1]));
        if (!r.enabled) b.disabled = true;
        b.addEventListener('click', function (e) { e.stopPropagation(); if (r.enabled) finish(r.ch, true); });
        box.appendChild(b);
      });
      box.appendChild(h('div.ff-chips-hint', T('ff.chip.hint')));
      Bd.overlay.appendChild(box);
      var p = Bd.xy(to), W = Bd.sq * Bd.N, bw = box.offsetWidth || 180, bh = box.offsetHeight || 120;
      var left = p.x + Bd.sq + 6; if (left + bw > W - 2) left = p.x - bw - 6;
      left = Math.max(2, Math.min(W - bw - 2, left));
      var top = Math.max(2, Math.min(W - bh - 2, p.y + Bd.sq / 2 - bh / 2));
      box.style.left = Math.round(left) + 'px'; box.style.top = Math.round(top) + 'px';
      sound('cardLift');
      var first = box.querySelector('button:not([disabled])'); if (first) { try { first.focus({ preventScroll: true }); } catch (e) { /* fine */ } }
      function finish(ch, tapped) {
        if (done) return; done = true;
        document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key, true);
        if (box.parentNode) box.parentNode.removeChild(box);
        unaim();
        if (ch.cancel && att && Bd.lift) Bd.lift(att.id, false);
        if (tapped) sound('tap');
        resolve(ch);
      }
      function outside(e) {
        if (box.contains(e.target)) return;
        var sq = Bd.sqFromPoint ? Bd.sqFromPoint(e.clientX, e.clientY) : null;
        e.stopPropagation(); if (e.cancelable) e.preventDefault();
        finish(sq === to && strike ? {} : { cancel: true }, true);
      }
      function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish({ cancel: true }, true); } }
      setTimeout(function () { if (!done) { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', key, true); } }, 0);
    });
  }

  // ---------------------------------------------------------------- ui-board unit badges (in the .u-v2 strip)
  function statusAt(s, sq) { try { return E().m3.statusOf(s, sq); } catch (e) { return null; } }
  /* round 4 (owner): every badge stays inside its own square — at most 2 compact badges (⭐N, 🩸N) and a "+N" overflow */
  function badgesEl(p, st, max) {
    var kinds = badgeKinds(p, st, max), hearts = false;                // wheel round (owner): no hearts on the board at all
    if (BUDGET1()) max = 0;                                            // the tiny marks all share the one row (no "+N" fold)
    if (!kinds.length && !hearts) return null;
    if (max && kinds.length > 2) kinds = kinds.slice(0, 1).concat([['more', kinds.length - 1]]);
    var row = h('span.v2bs.m3bs', { 'data-testid': 'm3-badges' });
    kinds.forEach(function (x) {
      var kd = x[0], n = x[1], el;
      if (kd === 'chev') { el = h('span.v2b.k-chev.m3b', { 'data-kind': 'chev', 'data-n': String(n), title: T('rank.t' + Math.min(5, n)) }); el.innerHTML = chevSvg(n) + (n > 3 ? '<b>' + n + '</b>' : ''); }
      else if (kd === 'stars') el = h('span.v2b.k-stars.m3b', { 'data-kind': 'stars', 'data-n': String(n), title: T('rank.t' + Math.min(5, n)) }, h('b', max ? (n > 1 ? '⭐' + n : '⭐') : starsText(n)));
      else if (kd === 'npc') el = h('span.v2b.k-npc.m3b', { 'data-kind': 'npc', 'data-n': '1', title: T('m3.npc.' + n) }, (BC.data.COMBAT_M3.NPC[n] || {}).icon || '🌀');
      else if (kd === 'vet') el = h('span.v2b.k-vet.m3b', { 'data-kind': 'vet', 'data-n': '1', title: T('m3.st.bounty') }, '⭐');
      else if (kd === 'shield') el = h('span.v2b.k-shield.m3b', { 'data-kind': 'shield', 'data-n': '1', title: T('wh.block') }, '🛡');
      else if (kd === 'more') el = h('span.v2b.k-more.m3b', { 'data-kind': 'more', 'data-n': String(n) }, '+' + n);
      else if (kd === 'cls') el = h('span.v2b.k-cls.m3b', { 'data-kind': 'cls', 'data-n': n, title: T('cls.' + n) }, { Q: '♛', R: '♜', B: '♝', N: '♞' }[n] || n);
      else if (kd === 'blood') el = h('span.v2b.k-blood.m3b', { 'data-kind': 'blood', 'data-n': String(n) }, max ? (n > 1 ? '🩸' + n : '🩸') : (n > 2 ? '🩸' + n : '🩸'.repeat(n)));
      else el = h('span.v2b.k-' + kd + '.m3b.st', { 'data-kind': kd, 'data-n': '1', title: T(ST_KEY[kd]) }, ST_ICON[kd]);
      row.appendChild(el);
    });
    if (hearts) row.appendChild(heartsEl(p.hp));
    row.setAttribute('aria-label', kinds.map(function (x) { return x[0] + (x[1] > 1 ? ' ' + x[1] : ''); }).join(', '));
    return row;
  }

  return { m3ui: {
    on: on, mount: mount, unmount: unmount, sizes: sizes, banner: banner, topBar: topBar, refresh: refresh, deco: deco, tap: tap, extendSel: extendSel,
    msg: msg, claim: claim, genLine: genLine, genOk: genOk, GEN_GAP: GEN_GAP, arrow: arrow, edgeName: edgeName, chevSvg: chevSvg, heartsEl: heartsEl, MSG: MSG, MSG_MS: MSG_MS,
    chipRow: chipRow, chipRows: chipRows, fieldBoard: fieldBoard,      // V5:field
    withKing: withKing, badgesEl: badgesEl, badgeKey: badgeKey, badgeKinds: badgeKinds, statusAt: statusAt, openPicker: openPicker, wrapPlay: wrapPlay,
    // pure parts (tests)
    chipText: chipText, ticks: ticks, fmt: fmt, starsText: starsText, rankUpText: rankUpText, schedOf: schedOf, fanPlace: fanPlace, kingBeat: kingBeat, kingText: kingText, eventRule: eventRule,
    PHASE_COLOR: PHASE_COLOR, WX_CLASS: WX_CLASS, WX_ICON: WX_ICON, SPELL_ICON: SPELL_ICON, ST_ORDER: ST_ORDER,
    active: function () { return !!X; }, mode: function () { return X && X.mode ? X.mode.kind : null; },
    // Hybrid Auto: the tray holds the autopilot's countdown; an idle hold closes it and any drop mode; the autopilot's promotion pick
    trayOpen: function () { return !!(X && X.tray); }, cancelModes: function () { if (!X) return; closeTray(); closeFan(); exitMode(true); },
    closePicker: function () { if (X && X.picker) { try { X.picker.close(); } catch (e) { /* gone */ } } }, pickerOpen: function () { return !!(X && X.picker); },
    /** the score chip's number for a side (the battle window's «+1» flies there), or the chip itself */
    scoreEl: scoreElOf
  } };
});
