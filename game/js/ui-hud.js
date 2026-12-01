/* ui-hud.js — top bar, strips, hand, Next card, Commander, strike sheet, inspect sheet, card targeting, table-dice keypad,
   Chronicle log, captured trays, rails (desktop), menu, pass curtain, toasts hooks and the small fx the event player calls
   (turn banner, pip pops, played-card flip). One DOM for phone and desktop: CSS grid areas move the panels. */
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
  function D() { return BC.data; }
  function E() { return BC.engine; }
  function M() { return BC.match; }
  function A() { return BC.app; }
  function I() { return BC.input; }
  function icon(id, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pct(x) { return Math.round((x || 0) * 100); }
  function other(s) { return s === 'p1' ? 'p2' : 'p1'; }
  var LEVEL_NAMES = { rookie: { tokugawa: 'Ashigaru', maurya: 'Padāti' }, veteran: { tokugawa: 'Samurai', maurya: 'Senāpati' }, warlord: { tokugawa: 'Shogun', maurya: 'Samrāṭ' } };
  var TYPE_ICON = { strike: 'i-swords', tactic: 'g-P', spell: 'i-cloud', rally: 'i-rest' };
  var BAND_LABEL = { riposte: 'Riposte', repelled: 'Repelled', clash: 'Clash', hit: 'Hit', cut: "Heaven's Cut" };

  // ------------------------------------------------------------------ shared pieces (also used by ui-screens)
  function spiritIcon(army) { return army === 'maurya' ? 'i-lotus' : 'i-flame'; }
  function fateIcon(army) { return army === 'maurya' ? 'i-bead' : 'i-omamori'; }
  function pips(n, max, ic, cls) {
    var s = '<span class="pips ' + (cls || '') + '" aria-label="' + n + ' of ' + max + '">';
    for (var k = 0; k < max; k++) s += '<i class="pp' + (k < n ? ' on' : '') + '">' + icon(ic) + '</i>';
    return s + '</span>';
  }
  /** compact counter (icon + number) used where six pips do not fit */
  function cnt(ic, n, max, cls, label) {
    return '<span class="cnt ' + (cls || '') + '" aria-label="' + esc(label || '') + ' ' + n + ' of ' + max + '">' + icon(ic) + '<b>' + n + '</b></span>';
  }
  function cardHTML(id, opts) {
    opts = opts || {};
    var c = D().card(id) || D().COMMANDERS[id];
    if (!c) return '';
    var isCmd = !!D().COMMANDERS[id];
    var army = c.army, type = isCmd ? 'commander' : c.type;
    var art = c.art || (army === 'maurya' ? 'units/in-king.webp' : 'units/jp-young-samurai.webp');
    var text = opts.full ? c.text : opts.plain ? (c.plain || c.short || c.text) : (c.short || c.text);
    var cls = 'card t-' + type + (opts.cls ? ' ' + opts.cls : '');
    var tag = opts.button ? 'button' : 'div';
    var attrs = opts.button ? ' type="button" data-act="' + (opts.act || 'card') + '" data-id="' + id + '"' : '';
    var label = c.name + ', cost ' + c.cost + ', ' + type + ': ' + c.text;
    return '<' + tag + ' class="' + cls + '" data-army="' + army + '"' + attrs + ' aria-label="' + esc(label) + '"' + (opts.style ? ' style="' + opts.style + '"' : '') + '>' +
      '<span class="cd-top"><b class="cd-cost">' + icon(spiritIcon(army)) + '<span>' + c.cost + '</span></b>' +
      '<i class="cd-type" title="' + type + '">' + icon(isCmd ? 'i-crown' : TYPE_ICON[type]) + '</i></span>' +
      '<span class="cd-art">' + BC.board.portraitHTML(art, { alt: '' }) + '</span>' +
      '<b class="cd-name">' + esc(c.name) + '</b>' +
      '<span class="cd-text">' + esc(text) + '</span>' +
      (opts.lock ? '<span class="cd-lock">' + icon('i-lock') + '<small>' + esc(opts.lock) + '</small></span>' : '') +
      '</' + tag + '>';
  }
  function miniToken(p, cls) {
    var n = BC.board.tokenNode(p, { mini: true });
    if (cls) n.className += ' ' + cls;
    return n.outerHTML;
  }
  function levelName(level, army) { var l = LEVEL_NAMES[level]; return l ? (l[army] || level) : 'Hot-seat'; }
  function kingOf(s, side) { var sq = E().kingSq(s, side); return sq ? s.board[BC.util.sqToIdx(sq, s.size)] : null; }
  function wpTarget(s) { return D().BOARDS[s.cfg.board].wpTarget || 0; }

  // ------------------------------------------------------------------ build
  function Hud(rootEl, view) {
    this.root = rootEl; this.view = view; this.memo = {};
    var html =
      '<header class="topbar" data-area="top">' +
        '<button class="ib tb-menu" data-act="menu" aria-label="Menu">' + icon('i-menu') + '</button>' +
        '<button class="ib tb-back" data-act="leave" aria-label="Back to the hub">' + icon('i-back') + '<span>Hub</span></button>' +
        '<div class="tb-title"></div>' +
        '<div class="tb-sun"></div>' +
        '<button class="ib tb-mute" data-act="mute" aria-label="Sound"></button>' +
        '<button class="ib tb-gear" data-act="settings" aria-label="Settings">' + icon('i-gear') + '</button>' +
      '</header>' +
      '<section class="strip opp" data-area="opp" aria-label="Opponent"></section>' +
      '<div class="lasthour" data-area="lasthour" hidden></div>' +
      '<div class="board-wrap" data-area="board"><div class="slip" hidden></div>' +
        '<div class="cap-strip top" aria-label="Pieces you have lost"></div><div class="cap-strip bot" aria-label="Pieces you have captured"></div></div>' +
      '<section class="ctx" data-area="ctx" aria-label="Turn"></section>' +
      '<section class="strip me" data-area="me" aria-label="Your army"></section>' +
      '<section class="thumb" data-area="thumb"></section>' +
      '<section class="panel sheet-strike" data-area="panel" hidden aria-label="Strike sheet"></section>' +
      '<section class="panel sheet-inspect" data-area="panel" hidden aria-label="Inspect"></section>' +
      '<section class="panel sheet-target" data-area="panel" hidden aria-label="Card targeting"></section>' +
      '<section class="panel sheet-keypad" data-area="panel" hidden aria-label="Roll your d20"></section>' +
      '<aside class="rail rail-l" data-area="raill"></aside>' +
      '<aside class="rail rail-r" data-area="railr"></aside>' +
      '<div class="log-sheet" hidden></div>' +
      '<div class="menu-sheet" hidden></div>' +
      '<div class="shortcuts" hidden></div>' +
      '<div class="curtain" hidden></div>' +
      '<div class="played-card" aria-hidden="true"></div>' +
      '<div class="skip-catcher" hidden></div>';
    rootEl.insertAdjacentHTML('beforeend', html);
    var q = this.q = function (sel) { return rootEl.querySelector(sel); };
    this.el = {
      top: q('.topbar'), title: q('.tb-title'), sun: q('.tb-sun'), mute: q('.tb-mute'), opp: q('.strip.opp'), lasthour: q('.lasthour'),
      boardWrap: q('.board-wrap'), played: q('.played-card'), ctx: q('.ctx'), me: q('.strip.me'), thumb: q('.thumb'),
      strike: q('.sheet-strike'), inspect: q('.sheet-inspect'), target: q('.sheet-target'), keypad: q('.sheet-keypad'),
      railL: q('.rail-l'), railR: q('.rail-r'), log: q('.log-sheet'), menu: q('.menu-sheet'), shortcuts: q('.shortcuts'),
      curtain: q('.curtain'), skip: q('.skip-catcher'), capTop: q('.cap-strip.top'), capBot: q('.cap-strip.bot'), slip: q('.slip')
    };
    this.bind();
  }
  Hud.prototype.bind = function () {
    var self = this;
    this.root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b || !self.root.contains(b)) return;
      if (b.disabled || b.getAttribute('aria-disabled') === 'true') {
        var why = b.getAttribute('data-why'); if (why) A().toast(why);
        shakeEl(b); return;
      }
      self.action(b.getAttribute('data-act'), b, e);
    });
    this.el.skip.addEventListener('pointerdown', function (e) { e.preventDefault(); if (BC.fx) BC.fx.skip(); });
    // long-press a hand card → full English text
    var lpT = null;
    this.el.thumb.addEventListener('pointerdown', function (e) {
      var c = e.target.closest('.card[data-id]'); if (!c) return;
      lpT = setTimeout(function () { var d = D().card(c.getAttribute('data-id')); if (d) A().toast(d.name + ': ' + d.text, { ms: 3800 }); lpT = 'fired'; }, 450);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) {
      self.el.thumb.addEventListener(n, function (e) { if (lpT && lpT !== 'fired') clearTimeout(lpT); if (n !== 'pointerup') lpT = null; });
    });
    this.el.thumb.addEventListener('click', function (e) { if (lpT === 'fired') { e.stopPropagation(); e.preventDefault(); lpT = null; } }, true);
    // curtain hold
    var hold = null;
    this.el.curtain.addEventListener('pointerdown', function () {
      self.el.curtain.classList.add('holding');
      hold = setTimeout(function () { if (self._curtainDone) self._curtainDone(); }, 400);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) {
      self.el.curtain.addEventListener(n, function () { clearTimeout(hold); self.el.curtain.classList.remove('holding'); });
    });
    this.el.curtain.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && self._curtainDone) self._curtainDone(); });
  };
  Hud.prototype.action = function (act, b) {
    var u = M().ui, id = b.getAttribute('data-id');
    switch (act) {
      case 'menu': u.menu = !u.menu; u.surrenderArm = false; break;
      case 'close-menu': u.menu = false; break;
      case 'mute': A().toggleMute(); return;
      case 'settings': M().save(); A().go('settings', { from: 'match' }); return;
      case 'rules': M().save(); A().go('rules', { from: 'match' }); return;
      case 'leave': M().leave(); return;
      case 'surrender':
        if (!u.surrenderArm) { u.surrenderArm = true; break; }
        u.menu = false; u.surrenderArm = false; M().surrender(); return;
      case 'undo': M().doUndo(); return;
      case 'threat': u.threat = !u.threat; u.threatAuto = false; A().sound('tap'); break;
      case 'info': {
        var q = u.sel || u.target || u.cursor;
        if (u.inspect) u.inspect = null; else if (q) u.inspect = q;
        else A().toast('Select a piece to inspect it · long-press works too');
        break;
      }
      case 'rest': if (I().restTap() === 'shake') shakeEl(b); return;
      case 'pass': I().passTap(); return;
      case 'card': if (I().cardTap(id) === 'shake') shakeEl(b); return;
      case 'commander': if (I().commanderTap() === 'shake') shakeEl(b); return;
      case 'strike': I().strikePick(id); return;
      case 'fate': if (I().fateToggle() === 'shake') shakeEl(b); return;
      case 'attack': I().commitAttack(); return;
      case 'cancel-target': I().clearTarget(); break;
      case 'play-card': I().commitCard(); return;
      case 'cancel-card': I().endMode(); return;
      case 'face': I().keypadFace(+id); return;
      case 'close-inspect': u.inspect = null; break;
      case 'hint-x': u.hint = null; break;
      case 'promo-pick': u.promoPick = id === 'N' ? 'N' : 'Q'; A().sound('tap'); break;
      case 'odds-from': {           // inspect → "attack odds from your pieces" row
        var from = b.getAttribute('data-from'), to = b.getAttribute('data-to');
        u.inspect = null; I().select(from); I().openStrike(to); return;
      }
      case 'select': { var sq = b.getAttribute('data-sq'); if (sq) { I().select(sq); } return; }
      case 'codex': M().save(); A().go('codex', { open: id, from: 'match' }); return;
      case 'log': u.log = !u.log; u.menu = false; break;
      case 'close-log': u.log = false; break;
      case 'shortcuts': u.shortcuts = !u.shortcuts; u.menu = false; break;
      case 'tier1-tip': A().toast('Cards, Spirit and Fate arrive at Tier 2 · Command'); return;
    }
    M().refresh();
  };

  // ------------------------------------------------------------------ render (called after every state/ui change)
  Hud.prototype.render = function (s, u) {
    if (!s) return;
    var me = M().bottomSide(), foe = other(me);
    var hot = s.cfg.mode === 'hotseat';
    this.root.setAttribute('data-tier', s.cfg.tier);
    this.root.setAttribute('data-turn', M().isHuman(s.turn) ? 'me' : 'them');
    this.root.style.setProperty('--n', s.size);
    this.renderTop(s);
    this.renderOpp(s, foe, hot);
    this.renderLastHour(s, me);
    this.renderCtx(s, u, me);
    this.renderMe(s, u, me);
    this.renderThumb(s, u, me);
    this.renderStrike(s, u);
    this.renderInspect(s, u);
    this.renderTargeting(s, u);
    this.renderKeypad(s, u);
    this.renderRails(s, u, me, foe);
    this.renderCaps(s, me, foe);
    this.renderLog(s, u);
    this.renderMenu(s, u);
    this.renderShortcuts(u);
    // which panel owns the thumb zone (phone) / right rail (desktop)
    var panel = u.mode === 'keypad' ? 'keypad' : (u.mode === 'card' || u.mode === 'commander' || u.mode === 'rest') ? 'target' : u.target ? 'strike' : u.inspect ? 'inspect' : '';
    this.root.setAttribute('data-panel', panel || 'none');
    this.refreshMute();
  };
  Hud.prototype.set = function (key, node, html) {
    if (this.memo[key] === html) return false;
    this.memo[key] = html; node.innerHTML = html; return true;
  };
  Hud.prototype.refreshMute = function () {
    var m = A().settings.muted;
    this.set('mute', this.el.mute, icon(m ? 'i-mute' : 'i-sound'));
    this.el.mute.setAttribute('aria-label', m ? 'Sound off · press M to unmute' : 'Sound on · press M to mute');
  };
  Hud.prototype.renderTop = function (s) {
    var B = D().BOARDS[s.cfg.board];
    var opp = s.cfg.mode === 'hotseat' ? 'Hot-seat' : 'vs ' + cap(M().meta.opponent || 'veteran');
    var title = '<b class="tb-field">' + esc(B.name.replace(/^Field of /, '')) + '</b><span class="tb-sub">' + B.size + '×' + B.size + ' · ' + esc(opp) + '</span>' +
      '<span class="tb-round" aria-label="Round ' + s.round + ' of ' + B.dusk + '">R' + s.round + '<small>/' + B.dusk + '</small></span>';
    this.set('title', this.el.title, title);
    var p = Math.min(1, (s.round - 1) / Math.max(1, B.dusk - 1));
    this.set('sun', this.el.sun, '<span class="sun-track"><i class="sun-fill" style="--p:' + p.toFixed(3) + '"></i>' +
      '<b class="sun-dot" style="--p:' + p.toFixed(3) + '">' + icon('i-sun') + '</b></span>');
  };
  Hud.prototype.renderOpp = function (s, side, hot) {
    var P = s.players[side], A_ = D().ARMIES[P.army], K = kingOf(s, side), T = D().TIERS[s.cfg.tier] || {};
    var level = s.cfg.ai[side];
    var name = A_.short + ' · ' + (hot ? 'Player' : levelName(level, P.army));
    var kh = '';
    if (K) { for (var k = 0; k < K.maxHp; k++) kh += '<i class="kh' + (k < K.hp ? ' on' : '') + '">' + icon('i-heart') + '</i>'; }
    else kh = '<span class="dead">slain</span>';
    var html = '<button class="ib o-menu" data-act="menu" aria-label="Menu">' + icon('i-menu') + '</button>' +
      '<span class="avatar" data-army="' + P.army + '">' + (K ? miniToken(K, 'av') : '') + '</span>' +
      '<span class="o-id"><b class="o-name">' + nameSpans(BC.board.displayName(K || { cls: 'K', army: P.army, char: A_.pieces6.K }), P.army) + ' <small>· ' + esc(hot ? 'Player' : levelName(level, P.army)) + '</small></b><small>' + esc(name) + '</small></span>' +
      '<span class="o-king" aria-label="King hearts">' + kh + (K && K.armour ? '<i class="armour-chip">' + icon('i-shield') + '</i>' : '') + '</span>' +
      wpChip(s, side) + '<span class="o-res">' +
      (T.cards ? '<span class="o-spirit" title="' + esc(A_.spiritName) + '">' + pips(P.spirit, D().SPIRIT_CAP, spiritIcon(P.army), 'sp') + '</span>' +
        cnt(spiritIcon(P.army), P.spirit, D().SPIRIT_CAP, 'sp o-cnt', A_.spiritName) +
        '<span class="o-hand" aria-label="' + P.hand.length + ' cards in hand">' + P.hand.map(function () { return '<i class="cback" data-army="' + P.army + '"></i>'; }).join('') + '</span>' : '') +
      (T.fate ? '<span class="o-fate" title="' + esc(A_.fateName) + '">' + pips(P.fate, D().FATE_CAP, fateIcon(P.army), 'fp') + '</span>' : '') +
      spellChips(s, side) + '<span class="thinking" aria-hidden="true"><i></i><i></i><i></i></span></span>' +
      '<span class="o-round">R' + s.round + '<small>/' + (D().BOARDS[s.cfg.board].dusk || '') + '</small></span>';
    this.el.opp.setAttribute('data-army', P.army);
    this.set('opp', this.el.opp, html);
  };
  /** phones show the name a soldier would shout (Ieyasu, Chandragupta); desktop shows the full name */
  function nameSpans(full, army) {
    var w = String(full).split(/\s+/), short = w.length > 1 && full.length > 12 ? (army === 'tokugawa' ? w[w.length - 1] : w[0]) : full;
    return short === full ? esc(full) : '<span class="nm-full">' + esc(full) + '</span><span class="nm-short">' + esc(short) + '</span>';
  }
  function wpChip(s, side) {
    var P = s.players[side], tgt = wpTarget(s);
    var near = tgt && P.wp >= tgt - 2;
    return '<span class="wp' + (near ? ' near' : '') + '" data-side="' + side + '" aria-label="War Points ' + P.wp + (tgt ? ' of ' + tgt : '') + '"><small>WP</small><b>' + P.wp + '</b>' + (tgt ? '<small>/' + tgt + '</small>' : '') + '</span>';
  }
  function spellChips(s, side) {
    var out = '';
    (s.effects || []).forEach(function (e) {
      if (e.owner !== side) return;
      var name = e.card ? (D().card(e.card) || D().COMMANDERS[e.card] || { name: e.card }).name : (e.strat || e.kind);
      var v = e.data && e.data.v ? ((e.kind === 'guard') ? ' +' + e.data.v + ' GRD' : ' ' + (e.data.v > 0 ? '+' : '−') + Math.abs(e.data.v)) : '';
      var until = e.expires === 'twoOpponentTurns' ? '2 turns' : 'until their turn';
      out += '<span class="spell" title="' + esc(name + v + ' · ' + until) + '">' + icon('i-cloud') + '<b>' + esc(name) + '</b><small>' + esc(v) + '</small></span>';
    });
    return out ? '<span class="spells">' + out + '</span>' : '';
  }
  Hud.prototype.renderLastHour = function (s, me) {
    var B = D().BOARDS[s.cfg.board];
    var left = B.dusk ? B.dusk - s.round + 1 : 99;
    var show = B.dusk && left <= 3 && !s.over;
    this.el.lasthour.hidden = !show;
    if (show) this.set('lh', this.el.lasthour, '<b>LAST HOUR</b> · WP ' + s.players[me].wp + '–' + s.players[other(me)].wp + ' · ' + left + ' round' + (left > 1 ? 's' : '') + ' to Dusk');
  };
  Hud.prototype.renderCtx = function (s, u, me) {
    var mine = M().isHuman(s.turn), P = s.players[s.turn], army = P.army, A_ = D().ARMIES[army];
    var hot = s.cfg.mode === 'hotseat';
    var label = s.over ? 'BATTLE OVER' : !mine ? 'THINKING' : (hot ? A_.short.toUpperCase() + ' MOVE' : 'YOUR MOVE');
    if (mine && s.pending) label = s.pending.kind === 'smoke' ? 'SIGNAL SMOKE' : 'SECOND STRIKE';
    // alert (hint, else King in peril) and base (selected unit, else the nudge). Phones show the alert in the slip above the
    // context line (two lines, never truncated); compact phones show the base there too. Desktop/tablet keep both in ctx-mid.
    var alert = '', alertKind = '', base = '', baseKind = '';
    var peril = E().perilFor(s, s.turn);
    if (u.hint) { alert = '<span class="hint">' + icon('i-info') + '<span>' + esc(u.hint) + '</span></span>'; alertKind = 'hint'; }
    else if (mine && peril.length) { alert = '<span class="perilmsg">' + icon('i-skull') + '<span>' + esc(A_.perilText) + ' · ' + esc(shortName(peril[0])) + ' ' + pct(peril[0].kill || peril[0].hit) + '%</span></span>'; alertKind = 'peril'; }
    var selP = u.sel && BC.board.pieceAt(s, u.sel);
    if (selP) {
      base = '<span class="unit"><svg class="ic g"><use href="#g-' + selP.cls + '"/></svg><b>' + esc(BC.board.displayName(selP)) + '</b>' +
        '<small>' + icon('i-heart') + selP.hp + (selP.stars ? ' ' + icon('i-star') + selP.stars : '') + '</small></span>'; baseKind = 'unit';
    } else if (mine && !s.over) { base = '<span class="nudge">' + (u.armedStrike ? esc(D().card(u.armedStrike).name) + ' ready · tap a target' : 'Tap a soldier') + '</span>'; baseKind = 'nudge'; }
    var mid = (alert ? '<span class="cm-alert">' + alert + '</span>' : '') + (base ? '<span class="cm-base">' + base + '</span>' : '');
    this.renderSlip(alert, alertKind, base, baseKind, selP);
    var ust = M().undoStatus();
    var undoLabel = ust === 'rolled' ? 'Rolls are final' : 'Undo';
    var shortLbl = { 'YOUR MOVE': 'MOVE', 'THINKING': 'AI', 'BATTLE OVER': 'OVER', 'SECOND STRIKE': 'STRIKE', 'SIGNAL SMOKE': 'SMOKE', "KING'S DUEL": 'DUEL' }[label] || label.split(' ')[0];
    var html = '<span class="turn-chip" data-army="' + army + '">' + (label === 'THINKING' ? '<span class="tc-full">THINKING</span><span class="tc-short">AI</span><span class="dots"><i></i><i></i><i></i></span>' : '<span class="tc-full">' + esc(label) + '</span><span class="tc-short">' + esc(shortLbl) + '</span>') + '<i class="wipe"></i></span>' +
      '<span class="ctx-mid">' + mid + '</span>' + this.compactMe(s, u, me) +
      '<button class="ib ctx-info" data-act="info" aria-label="Inspect">' + icon('i-info') + '</button>' +
      '<button class="ib ctx-undo' + (ust === 'rolled' ? ' rolled' : '') + '" data-act="undo" aria-label="' + undoLabel + '"' +
        (ust !== 'ok' ? ' aria-disabled="true" data-why="' + (ust === 'rolled' ? 'Rolls are final' : 'Nothing to undo') + '"' : '') + ' title="' + undoLabel + '">' + icon('i-undo') +
        (ust === 'rolled' ? '<small class="final">Rolls are final</small>' : '') + '</button>' +
      '<button class="ib ctx-threat' + (u.threat ? ' on' : '') + '" data-act="threat" aria-pressed="' + !!u.threat + '" aria-label="Threat view">' + icon('i-eye') + '</button>';
    this.el.ctx.setAttribute('data-army', army);
    this.set('ctx', this.el.ctx, html);
  };
  /** phone slip in the band between the board and the context line: hints / peril (and, on compact phones, the unit line) */
  Hud.prototype.renderSlip = function (alert, alertKind, base, baseKind, selP) {
    var node = this.el.slip, kind = alertKind || baseKind;
    var html = alertKind === 'hint' ? '<button class="slip-in k-hint" data-act="hint-x" aria-label="Hint: ' + esc(M().ui.hint || '') + ' · tap to dismiss">' + alert + '<i class="slip-close">' + icon('i-close') + '</i></button>'
      : alertKind ? '<div class="slip-in k-' + alertKind + '">' + alert + '</div>'
      : baseKind ? '<div class="slip-in k-' + baseKind + '">' + base + (selP ? '<button class="ib slip-x" data-act="info" aria-label="Inspect">' + icon('i-info') + '</button>' : '') + '</div>' : '';
    node.hidden = !html;
    node.setAttribute('data-kind', kind || 'none');
    this.el.boardWrap.setAttribute('data-slip', kind || 'none');
    this.set('slip', node, html);
  };
  /** compact phones merge the player strip into the context line */
  Hud.prototype.compactMe = function (s, u, me) {
    var side = M().isHuman(s.turn) && s.cfg.mode === 'hotseat' ? s.turn : me;
    var P = s.players[side], T = D().TIERS[s.cfg.tier] || {};
    var mine = M().isHuman(s.turn);
    var wounded = mine && s.board.some(function (p) { return p && p.side === s.turn && p.hp < p.maxHp; });
    var A_ = D().ARMIES[P.army];
    return '<span class="c-me" data-army="' + P.army + '">' + (cardsShown(s) ? cnt(spiritIcon(P.army), P.spirit, D().SPIRIT_CAP, 'sp', A_.spiritName) : '') +
      (T.fate ? cnt(fateIcon(P.army), P.fate, D().FATE_CAP, 'fp', A_.fateName) : '') + wpChip(s, side) +
      '<button class="btn sm rest' + (u.mode === 'rest' ? ' on' : '') + '" data-act="rest" aria-label="Rest"' + (!wounded ? ' aria-disabled="true" data-why="Rest heals a wounded piece · none are wounded"' : '') + '>' + icon('i-rest') + '<span>Rest</span></button></span>';
  };
  function shortName(t) { return t.name || (D().CLASSES[t.cls] || {}).name || ''; }
  Hud.prototype.renderMe = function (s, u, me) {
    var side = M().isHuman(s.turn) && s.cfg.mode === 'hotseat' ? s.turn : me;
    var P = s.players[side], A_ = D().ARMIES[P.army], T = D().TIERS[s.cfg.tier] || {};
    var mine = M().isHuman(s.turn);
    var wounded = mine && s.board.some(function (p) { return p && p.side === s.turn && p.hp < p.maxHp; });
    var canPass = mine && !s.over && E().legalActions(s, { cards: false, strikes: false, fate: false, skills: false }).some(function (a) { return a.type === 'pass'; });
    var html = (cardsShown(s) ? '<span class="m-spirit"><small>' + esc(A_.spiritName) + '</small>' + pips(P.spirit, D().SPIRIT_CAP, spiritIcon(P.army), 'sp') + '</span>' : '<span class="m-tier"><small>Tier 1 · Clash</small></span>') +
      (T.fate ? '<span class="m-fate" title="' + esc(A_.fateName) + ': +3 MOD on any roll">' + pips(P.fate, D().FATE_CAP, fateIcon(P.army), 'fp') + '</span>' : '') +
      wpChip(s, side) +
      spellChips(s, side) +
      (canPass ? '<button class="btn sm pass" data-act="pass">Pass</button>' :
        '<button class="btn sm rest' + (u.mode === 'rest' ? ' on' : '') + '" data-act="rest"' + (!wounded ? ' aria-disabled="true" data-why="Rest heals a wounded piece · none are wounded"' : '') + '>' + icon('i-rest') + '<span>Rest</span></button>');
    this.el.me.setAttribute('data-army', P.army);
    this.set('me', this.el.me, html);
  };
  Hud.prototype.renderThumb = function (s, u, me) {
    var side = M().isHuman(s.turn) && s.cfg.mode === 'hotseat' ? s.turn : me;
    var P = s.players[side], T = D().TIERS[s.cfg.tier] || {}, A_ = D().ARMIES[P.army];
    var html;
    if (!cardsShown(s)) {
      html = '<div class="t1-panel"><b>Clash rules</b><span>Move like chess. Every capture rolls a d20: <em>need 7+</em> to hit at even odds. Slay the King or take ' + wpTarget(s) + ' War Points.</span>' +
        '<span class="t1-strip">' + stripHTML({ riposte: [1], repelled: [2, 3, 4, 5, 6].slice(0, 5).filter(function (f) { return f <= 4; }), clash: [5, 6], hit: range(7, 19), cut: [20] }, 7, true) + '</span></div>';
    } else {
      var mine = M().isHuman(s.turn) && P === s.players[s.turn];
      var firstMatches = (A().progress.firstMatchCards || 0) > 0 || s.cfg.mode === 'tutorial';
      var prev = (this.prevHand && this.prevHand.side === side) ? this.prevHand.ids : null, fresh = 0;
      var cards = P.hand.map(function (id, i) {
        var c = D().card(id), afford = mine && !P.cardPlayed && c.cost <= P.spirit && !s.pending;
        var cls = (afford ? '' : 'dim') + (u.armedStrike === id || u.card === id ? ' armed' : '') + (u.strike === id ? ' armed' : '');
        var deal = !prev || prev.indexOf(id) < 0;          // only newly drawn cards are dealt in (90 ms apart)
        return cardHTML(id, { button: true, plain: firstMatches, cls: cls + (deal ? ' deal' : '') + (firstMatches ? ' plain' : ''), style: '--i:' + (deal ? fresh++ : 0) });
      }).join('');
      this.prevHand = { side: side, ids: P.hand.slice() };
      for (var k = P.hand.length; k < D().HAND_SIZE; k++) cards += '<span class="card slot" aria-hidden="true"></span>';
      var cmdId = A_.commander, cmd = D().COMMANDERS[cmdId];
      var cmdOk = T.commander && !P.cpUsed && P.spirit >= cmd.cost && !P.cardPlayed;
      var K = kingOf(s, side);
      var col = '<div class="thumb-col">' +
        (T.commander ? '<button class="cmd' + (P.cpUsed ? ' used' : cmdOk ? ' ready' : '') + '" data-act="commander" data-army="' + P.army + '" aria-label="Commander Power: ' + esc(cmd.name) + ', cost ' + cmd.cost + (P.cpUsed ? ', used' : '') + '">' +
          '<span class="cmd-face">' + (K ? BC.board.portraitHTML(BC.board.artFor(K), { alt: '' }) : '') + '</span><b class="cmd-cost">' + cmd.cost + '</b><small>' + (P.cpUsed ? 'used' : 'CMD') + '</small></button>' : '') +
        '<div class="next" aria-label="Next card: ' + esc(P.deck[0] ? D().card(P.deck[0]).name : 'none') + '"><small>NEXT</small>' +
          (P.deck[0] ? cardHTML(P.deck[0], { cls: 'mini' }) : '') + '<b class="deckn">' + icon('i-deck') + P.deck.length + '</b></div>' +
        '</div>';
      html = '<div class="hand' + (mine ? '' : ' waiting') + '" data-army="' + P.army + '">' + cards + '</div>' + col;
    }
    this.set('thumb', this.el.thumb, html);
  };
  function cardsShown(s) {
    var T = D().TIERS[s.cfg.tier] || {};
    if (s.cfg.mode === 'tutorial') return !!(M().script ? M().script.showCards && M().script.showCards() : true);
    return !!T.cards;
  }
  function range(a, b) { var o = []; for (var i = a; i <= b; i++) o.push(i); return o; }

  // ------------------------------------------------------------------ strike sheet (odds first)
  function stripHTML(faces, need, compact) {
    var band = {};
    Object.keys(faces).forEach(function (b) { (faces[b] || []).forEach(function (f) { band[f] = b; }); });
    var s = '<span class="d20strip' + (compact ? ' compact' : '') + '" role="img" aria-label="d20 bands">';
    for (var f = 1; f <= 20; f++) {
      var b = band[f] || 'repelled';
      s += '<i class="cell b-' + b + (f === need ? ' need' : '') + '" title="' + f + ': ' + BAND_LABEL[b] + '"><span>' + (b === 'riposte' ? '☠' : b === 'cut' ? '✦' : f) + '</span></i>';
    }
    return s + '</span>';
  }
  Hud.prototype.renderStrike = function (s, u) {
    var node = this.el.strike;
    if (!u.target || !u.sel) { node.hidden = true; this.memo.strike = ''; return; }
    var att = BC.board.pieceAt(s, u.sel), def = BC.board.pieceAt(s, u.target);
    if (!att || !def) { node.hidden = true; return; }
    var o, base;
    try { o = E().odds(s, u.sel, u.target, { strike: u.strike || undefined, fate: !!u.fate }); base = E().odds(s, u.sel, u.target, { strike: u.strike || undefined }); }
    catch (e) { node.hidden = true; return; }
    if (!o) { node.hidden = true; return; }
    var P = s.players[s.turn], T = D().TIERS[s.cfg.tier] || {};
    var hl = o.headline, hit = pct(o.hit), kill = pct(o.kill), bleed = pct(o.bleed);
    var risky = hit < 55;
    var strikes = '';
    if (T.cards || s.cfg.mode === 'tutorial') {
      P.hand.forEach(function (id) {
        var c = D().card(id); if (c.type !== 'strike') return;
        if (c.target.attackerCls && c.target.attackerCls.indexOf(att.cls) < 0) return;
        var afford = c.cost <= P.spirit && !P.cardPlayed;
        var prev = null;
        if (afford) { try { prev = E().odds(s, u.sel, u.target, { strike: id, fate: !!u.fate }); } catch (e) { prev = null; } }
        var delta = prev ? (prev.headline.kind === hl.kind ? prev.headline.value - (u.strike === id ? 0 : hl.value) : null) : null;
        strikes += '<button class="sk' + (u.strike === id ? ' on' : '') + '" data-act="strike" data-id="' + id + '" data-army="' + c.army + '"' +
          (afford ? '' : ' aria-disabled="true" data-why="Needs ' + c.cost + ' ' + esc(D().ARMIES[P.army].spiritName) + '"') + ' aria-pressed="' + (u.strike === id) + '">' +
          '<b class="sk-cost">' + icon(spiritIcon(c.army)) + c.cost + '</b><span class="sk-name">' + esc(c.name) + '</span><small>' + esc(c.short) + '</small></button>';
      });
    }
    var fateBtn = '';
    if (T.fate) {
      var fateGain = base ? pct(o.hit) - pct(base.hit) : 15;
      var fateCap = base && base.capped && !u.fate;
      fateBtn = '<button class="fate-tg' + (u.fate ? ' on' : '') + '" data-act="fate" data-army="' + P.army + '"' + ((P.fate < 1 && !u.fate) || fateCap ? ' aria-disabled="true" data-why="' + (fateCap ? 'MOD is capped at +5' : 'No Fate yet · a melee miss earns one') + '"' : '') + ' aria-pressed="' + !!u.fate + '">' +
        icon(fateIcon(P.army)) + '<b>FATE</b><small>' + (u.fate ? '+' + Math.max(0, fateGain) + '%' : '+15%') + ' · ' + P.fate + '</small></button>';
    }
    var chips = (o.breakdown || []).map(function (b) {
      return '<i class="chip k-' + b.kind + (b.value < 0 ? ' neg' : '') + '">' + esc(b.label) + ' ' + (b.value >= 0 ? '+' : '−') + Math.abs(b.value) + '</i>';
    }).join('') + (o.capped ? '<i class="chip capped">capped ±5</i>' : '') + (o.advantage ? '<i class="chip adv">2d20 · best</i>' : '') + (o.ranged ? '<i class="chip ranged">Volley · no bleed</i>' : '') +
      (!o.breakdown || !o.breakdown.length ? '<i class="chip">MOD 0</i>' : '');
    var table = s.cfg.dice === 'table';
    var mv = (u.moves || []).find(function (m) { return m.to === u.target && m.type === 'attack'; });
    var promoRow = mv && mv.promo ? '<div class="sk-promo"><small>On a kill, promote to</small>' +
      ['Q', 'N'].map(function (c) { var on = (u.promoPick || 'Q') === c; return '<button class="chip pr' + (on ? ' on' : '') + '" data-act="promo-pick" data-id="' + c + '" aria-pressed="' + on + '">' + icon('g-' + c) + (c === 'Q' ? 'Queen' : 'Knight') + '</button>'; }).join('') + '</div>' : '';
    var html =
      '<div class="sk-head">' +
        '<span class="vs-tok">' + miniToken(att) + '</span><span class="vs-name"><b>' + esc(BC.board.displayName(att)) + '</b><small>' + D().CLASSES[att.cls].name + ' · ' + icon('i-heart') + att.hp + (att.stars ? ' ' + icon('i-star') + att.stars : '') + '</small></span>' +
        '<span class="vs-arrow">' + icon('i-swords') + '</span>' +
        '<span class="vs-name r"><b>' + esc(BC.board.displayName(def)) + '</b><small>' + D().CLASSES[def.cls].name + ' · ' + icon('i-heart') + def.hp + (def.armour ? ' ' + icon('i-shield') : '') + '</small></span><span class="vs-tok">' + miniToken(def) + '</span>' +
        '<button class="ib sk-x" data-act="cancel-target" aria-label="Close strike sheet">' + icon('i-close') + '</button>' +
      '</div>' +
      '<div class="sk-line"><b class="need">need <span class="num">' + o.need + '</span>+</b>' +
        '<span class="kv kill' + (hl.kind === 'kill' ? ' main' : '') + '">' + icon('i-skull') + 'KILL <span class="num" data-v="' + kill + '">' + kill + '</span>%</span>' +
        (kill >= hit && hl.kind === 'kill' ? '' :            // every damaging band already kills: HIT would only read as a smaller, contradictory number
          '<span class="kv hit' + (hl.kind === 'hit' ? ' main' : '') + '">' + icon('i-heart') + 'HIT <span class="num" data-v="' + hit + '">' + hit + '</span>%</span>') +
        '<span class="kv bleed">YOU BLEED <span class="num">' + bleed + '</span>%</span></div>' +
      stripHTML(o.faces, o.need) +
      '<div class="sk-chips">' + chips + '</div>' + promoRow +
      '<div class="sk-actions"><div class="sk-strikes">' + strikes + '</div>' + fateBtn +
        '<button class="attack' + (risky ? ' risky' : '') + '" data-act="attack" data-army="' + P.army + '">' +
          (table ? '<b>ROLL YOUR D20</b><small>table dice</small>' : (risky ? '<b>RISKY</b><small>' + icon('i-swords', 'atk-ic') + hl.value + '% ' + (hl.kind === 'kill' ? 'kill' : 'hit') + '</small>' :
          '<b>ATTACK</b><small>' + icon('i-swords', 'atk-ic') + hl.value + '% ' + (hl.kind === 'kill' ? 'kill' : 'hit') + '</small>')) + '</button>' +
      '</div>';
    node.hidden = false;
    if (this.set('strike', node, html)) countUp(node);
  };
  function countUp(node) {
    if (A().reducedMotion()) return;
    var nums = node.querySelectorAll('.kv .num[data-v]');
    Array.prototype.forEach.call(nums, function (n) {
      var v = +n.getAttribute('data-v'), prev = +(n._prev || 0), t0 = performance.now();
      var from = node._last && node._last[n.parentNode.className] != null ? node._last[n.parentNode.className] : 0;
      node._last = node._last || {};
      node._last[n.parentNode.className] = v;
      if (from === v) return;
      var step = function (t) {
        var k = Math.min(1, (t - t0) / 200);
        n.textContent = Math.round(from + (v - from) * k);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  // ------------------------------------------------------------------ inspect sheet
  Hud.prototype.renderInspect = function (s, u) {
    var node = this.el.inspect;
    var sq = u.inspect;
    var p = sq && BC.board.pieceAt(s, sq);
    if (!p) { node.hidden = true; this.memo.inspect = ''; return; }
    var ch = BC.board.charOf(p), C = D().CLASSES[p.cls], A_ = D().ARMIES[p.army];
    var unlocked = p.stars > 0 || (ch && A().progress.codex['char:' + p.char]);
    var atk = C.atk + p.stars, grd = C.grd + (p.guard || 0);
    var rows = '';
    if (M().isHuman(s.turn) && p.side !== s.turn && !s.over) {
      s.board.forEach(function (q, i) {
        if (!q || q.side !== s.turn) return;
        var from = BC.util.idxToSq(i, s.size);
        var ms; try { ms = E().legalMoves(s, from); } catch (e) { ms = []; }
        if (!ms.some(function (m) { return m.to === sq && m.type === 'attack'; })) return;
        var o = E().odds(s, from, sq); if (!o) return;
        rows += '<button class="odds-row" data-act="odds-from" data-from="' + from + '" data-to="' + sq + '">' + miniToken(q) +
          '<b>' + esc(BC.board.displayName(q)) + '</b><small>' + from + '</small><span class="kv">' + (o.headline.kind === 'kill' ? icon('i-skull') : icon('i-heart')) + o.headline.value + '%</span><small>need ' + o.need + '+</small></button>';
      });
    }
    var portrait = ch && ch.portrait ? ch.portrait : BC.board.artFor(p);
    var html = '<div class="in-head">' +
        '<span class="in-art" data-army="' + p.army + '">' + BC.board.portraitHTML(portrait, { alt: BC.board.displayName(p), mirror: ch && ch.mirror }) + '</span>' +
        '<span class="in-id"><b>' + esc(BC.board.displayName(p)) + '</b>' + (ch && ch.epithet ? '<em>' + esc(ch.epithet) + '</em>' : '') +
        '<small>' + esc(A_.short) + ' · ' + C.name + (ch && ch.dates ? ' · ' + esc(ch.dates) : '') + '</small></span>' +
        '<button class="ib in-x" data-act="close-inspect" aria-label="Close">' + icon('i-close') + '</button></div>' +
      '<div class="in-stats">' +
        '<span>' + icon('i-heart') + '<b>' + p.hp + '/' + p.maxHp + '</b></span><span>STR <b>' + C.str + '</b></span>' +
        '<span>ATK <b>+' + atk + '</b></span><span>GRD <b>' + (grd >= 0 ? '+' : '') + grd + '</b></span>' +
        '<span>' + icon('i-star') + '<b>' + p.stars + '</b></span>' + (p.armour ? '<span class="arm">' + icon('i-shield') + 'Royal Armour</span>' : '') +
        (p.status.stun ? '<span class="st">Stunned</span>' : '') + (p.status.pacified ? '<span class="st">Pacified</span>' : '') + (p.turncoat ? '<span class="st">Turncoat</span>' : '') +
      '</div>' +
      (ch && ch.hook ? '<p class="in-hook">' + esc(ch.hook) + '</p>' : '') +
      (ch && ch.facts ? (unlocked ? '<ul class="in-facts">' + ch.facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' +
          '<button class="link" data-act="codex" data-id="char:' + p.char + '">' + icon('i-scroll') + 'Codex page</button>'
        : '<p class="in-lock">' + icon('i-scroll') + 'Full lore unlocks at ' + icon('i-star') + '1</p>') : '') +
      (p.fieldName ? '<p class="in-name">Field Name: <b>' + esc(p.fieldName) + '</b></p>' : '') +
      (rows ? '<div class="in-odds"><small>Attack odds from your pieces</small>' + rows + '</div>' : '');
    node.hidden = false;
    node.setAttribute('data-army', p.army);
    this.set('inspect', node, html);
  };

  // ------------------------------------------------------------------ card targeting bar
  Hud.prototype.renderTargeting = function (s, u) {
    var node = this.el.target;
    if (u.mode !== 'card' && u.mode !== 'commander' && u.mode !== 'rest') { node.hidden = true; this.memo.target = ''; return; }
    var html;
    if (u.mode === 'rest') {
      html = '<div class="tg-line">' + icon('i-rest') + '<b>Rest</b><span>Choose a wounded piece · it heals 1♥ and your turn ends.</span></div>' +
        '<div class="tg-actions"><button class="btn ghost" data-act="cancel-card">Cancel</button></div>';
    } else {
      var c = u.mode === 'commander' ? D().COMMANDERS[u.card] : D().card(u.card);
      var none = u.sets && u.sets.length === 1 && u.sets[0].length === 0;
      var prompt = none ? 'Play it now? It takes your card slot this turn.' : promptFor(u.card, u.picks.length, u.complete);
      html = '<div class="tg-card">' + cardHTML(u.card, { cls: 'mini' }) + '</div>' +
        '<div class="tg-line"><b>' + esc(c.name) + '</b><span class="tg-text">' + esc(c.text) + '</span><span class="tg-prompt">' + esc(prompt) + '</span></div>' +
        '<div class="tg-actions"><button class="btn ghost" data-act="cancel-card">Cancel</button>' +
        '<button class="btn primary" data-act="play-card"' + (u.complete ? '' : ' aria-disabled="true" data-why="Choose a target on the board"') + '>Play</button></div>';
    }
    node.hidden = false;
    this.set('target', node, html);
  };
  function promptFor(id, n, complete) {
    var P = {
      arrowStorm: 'Tap the lower-left square of a 2×2 block near your Bishop.', teaCeremony: n ? 'Pick a second wounded piece, or Play.' : 'Pick one or two wounded pieces.',
      igaShinobi: n ? 'Pick the piece to swap with.' : 'Pick two of your pieces within 3 squares.', royalRoad: 'Pick a Pawn to step forward.',
      teppoVolley: 'Pick an enemy touching your Pawns.', koanGale: 'Pick an enemy within 2 squares of your pieces.',
      fushimiLastStand: 'Pick a piece to hold its ground.', dhammaShield: 'Pick a piece to shield.', gurusBlessing: 'Pick a wounded piece.',
      kobayakawaDefects: 'Pick the enemy who will turn his coat.', dhammaVijaya: 'Play to heal and pacify.'
    };
    return complete && !P[id] ? 'Ready · Play' : (P[id] || 'Choose a target on the board.');
  }

  // ------------------------------------------------------------------ table dice keypad
  Hud.prototype.renderKeypad = function (s, u) {
    var node = this.el.keypad;
    if (u.mode !== 'keypad' || !u.keypad) { node.hidden = true; this.memo.keypad = ''; return; }
    var kp = u.keypad, band = {};
    if (kp.odds) Object.keys(kp.odds.faces).forEach(function (b) { kp.odds.faces[b].forEach(function (f) { band[f] = b; }); });
    var keys = '';
    for (var f = 1; f <= 20; f++) keys += '<button class="key b-' + (band[f] || (kp.card ? (f >= 11 ? 'hit' : 'repelled') : 'repelled')) + '" data-act="face" data-id="' + f + '" aria-label="Rolled ' + f + '"><span>' + f + '</span></button>';
    var title = kp.card ? 'Roll a d20 for ' + (D().card(kp.card) || {}).name + (kp.need > 1 ? ' (' + (kp.faces.length + 1) + ' of ' + kp.need + ')' : '') :
      'Roll your d20' + (kp.need > 1 ? ' · die ' + (kp.faces.length + 1) + ' of 2 (keep the higher)' : '') + (kp.odds ? ' · need ' + kp.odds.need + '+' : '');
    var html = '<div class="kp-head"><b>' + esc(title) + '</b><button class="ib" data-act="cancel-target" aria-label="Cancel">' + icon('i-close') + '</button></div><div class="kp-grid">' + keys + '</div>';
    node.hidden = false;
    this.set('keypad', node, html);
  };

  // ------------------------------------------------------------------ rails (desktop) — left: Chronicle, captured, sun; right: your army
  Hud.prototype.renderRails = function (s, u, me, foe) {
    var B = D().BOARDS[s.cfg.board];
    var logHTML = logLines(s, 60);
    var cap = function (side) {
      var P = s.players[side];
      return P.captured.map(function (c) { return '<i class="cap" data-army="' + s.players[other(side)].army + '" title="' + D().CLASSES[c.cls].name + (c.stars ? ' ★' + c.stars : '') + ' · ' + c.wp + ' WP">' + icon('g-' + c.cls) + (c.stars ? '<sup>★' + c.stars + '</sup>' : '') + '</i>'; }).join('') || '<span class="none">none yet</span>';
    };
    var tgt = wpTarget(s);
    var battle = D().CODEX.battles.find(function (x) { return x.board === s.cfg.board; }) || D().CODEX.battles[0];
    var empty = !(s.log || []).length ? '<div class="log-empty"><b>' + esc(B.name) + '</b><small>' + esc(B.date || '') + '</small><em>' + esc(battle.text) + '</em>' +
      '<small>Every move, blow and card is written here as it happens.</small></div>' : '';
    var left = '<section class="rl-log"><h3>' + icon('i-scroll') + 'Chronicle</h3>' + empty + '<ol class="log">' + logHTML + '</ol></section>' +
      '<section class="rl-cap"><h3>Captured</h3>' +
        '<div class="cap-row"><small>by you</small><span class="caps">' + cap(me) + '</span><b>' + s.players[me].wp + ' WP</b></div>' +
        '<div class="cap-row"><small>by them</small><span class="caps">' + cap(foe) + '</span><b>' + s.players[foe].wp + ' WP</b></div></section>' +
      '<section class="rl-sun"><h3>' + icon('i-sun') + 'Sun track</h3><div class="sun-line"><b>R' + s.round + '</b> of ' + B.dusk + (tgt ? ' · WP race <b>' + s.players[me].wp + '–' + s.players[foe].wp + '</b> to ' + tgt : '') + '</div>' +
        '<div class="race"><i class="r-me" style="--w:' + Math.min(1, s.players[me].wp / (tgt || 10)).toFixed(3) + '" data-army="' + s.players[me].army + '"></i><i class="r-them" style="--w:' + Math.min(1, s.players[foe].wp / (tgt || 10)).toFixed(3) + '" data-army="' + s.players[foe].army + '"></i></div></section>' +
      '<div class="rl-btns"><button class="btn ghost" data-act="menu">' + icon('i-flag') + 'Surrender…</button><button class="btn ghost" data-act="rules">' + icon('i-scroll') + 'Rules</button><button class="btn ghost" data-act="shortcuts">Keys ?</button></div>';
    if (this.set('railL', this.el.railL, left)) { var ol = this.el.railL.querySelector('.log'); if (ol) ol.scrollTop = ol.scrollHeight; }
    // right rail: unit card for the selected piece + your army grid
    var side = M().isHuman(s.turn) ? s.turn : me;
    var army = '';
    s.board.forEach(function (p, i) {
      if (!p || p.side !== side) return;
      var sq = BC.util.idxToSq(i, s.size);
      army += '<button class="ag' + (u.sel === sq ? ' on' : '') + (p.hp < p.maxHp ? ' hurt' : '') + '" data-act="select" data-sq="' + sq + '" aria-label="' + esc(BC.board.displayName(p)) + ' on ' + sq + '">' + miniToken(p) +
        '<small>' + sq + '</small></button>';
    });
    var selP = u.sel && BC.board.pieceAt(s, u.sel);
    var unit = selP ? unitCard(selP) : '<div class="unit-empty">' + icon('i-hand') + '<span>Select a piece to see its story. Hover a ringed enemy for the odds.</span></div>';
    var right = '<section class="rr-unit">' + unit + '</section><section class="rr-army"><h3>Your army</h3><div class="army-grid">' + army + '</div></section>';
    this.set('railR', this.el.railR, right);
  };
  /** phone: captured trays above/below the board (the space a real table would hold them in) */
  Hud.prototype.renderCaps = function (s, me, foe) {
    var row = function (side, label) {
      var P = s.players[side], victimArmy = s.players[other(side)].army;
      var icons = P.captured.map(function (c) {
        return '<i class="cap" data-army="' + victimArmy + '">' + icon('g-' + c.cls) + (c.stars ? '<sup>★' + c.stars + '</sup>' : '') + '</i>';
      }).join('');
      return '<small>' + label + '</small><span class="caps">' + (icons || '<span class="none">—</span>') + '</span>';
    };
    this.set('capTop', this.el.capTop, row(foe, 'They took'));
    this.set('capBot', this.el.capBot, row(me, 'You took'));
  };
  function unitCard(p) {
    var ch = BC.board.charOf(p), C = D().CLASSES[p.cls];
    var portrait = ch && ch.portrait ? ch.portrait : BC.board.artFor(p);
    return '<div class="plinth" data-army="' + p.army + '">' + BC.board.portraitHTML(portrait, { full: true, alt: BC.board.displayName(p), mirror: ch && ch.mirror }) + '</div>' +
      '<b class="u-name">' + esc(BC.board.displayName(p)) + '</b>' +
      '<small class="u-line">' + icon('g-' + p.cls) + C.name + ' · ' + icon('i-heart') + p.hp + '/' + p.maxHp + ' · STR ' + C.str + ' · ATK +' + (C.atk + p.stars) + ' · GRD +' + (C.grd + (p.guard || 0)) + (p.stars ? ' · ' + icon('i-star') + p.stars : '') + '</small>' +
      (ch && ch.hook ? '<p class="u-hook">' + esc(ch.hook) + '</p>' : '');
  }
  function logLines(s, n) {
    var lines = (s.log || []).slice(-n);
    return lines.map(function (l) {
      var ic = { combat: 'i-swords', card: 'i-deck', move: 'g-P', rest: 'i-rest', win: 'i-crown', pass: 'i-play' }[l.kind] || 'i-scroll';
      return '<li class="lg-' + (l.kind || 'x') + '" data-army="' + (s.players[l.side] ? s.players[l.side].army : '') + '"><span class="lg-r">R' + l.round + '</span>' + icon(ic) + '<span class="lg-t">' + esc(l.text) + '</span></li>';
    }).join('');
  }
  Hud.prototype.renderLog = function (s, u) {
    var node = this.el.log;
    node.hidden = !u.log;
    if (!u.log) return;
    var B = D().BOARDS[s.cfg.board], battle = D().CODEX.battles.find(function (x) { return x.board === s.cfg.board; }) || D().CODEX.battles[0];
    var empty = !(s.log || []).length ? '<div class="log-empty"><b>' + esc(B.name) + '</b><small>' + esc(B.date || '') + '</small><em>' + esc(battle.text) + '</em><small>Every move, blow and card is written here as it happens.</small></div>' : '';
    if (this.set('log', node, '<div class="ls-head"><b>' + icon('i-scroll') + 'Chronicle</b><button class="ib" data-act="close-log" aria-label="Close log">' + icon('i-close') + '</button></div>' + empty + '<ol class="log">' + logLines(s, 120) + '</ol>')) {
      var ol = node.querySelector('.log'); ol.scrollTop = ol.scrollHeight;
    }
  };
  Hud.prototype.renderMenu = function (s, u) {
    var node = this.el.menu;
    node.hidden = !u.menu;
    if (!u.menu) return;
    var html = '<div class="mn-card" role="group" aria-label="Match menu">' +
      '<div class="mn-head"><b>Battle menu</b><button class="ib" data-act="close-menu" aria-label="Close menu">' + icon('i-close') + '</button></div>' +
      '<button class="mn-item" data-act="close-menu">' + icon('i-play') + 'Resume</button>' +
      '<button class="mn-item" data-act="log">' + icon('i-scroll') + 'Chronicle log</button>' +
      '<button class="mn-item" data-act="threat">' + icon('i-eye') + 'Threat view · ' + (u.threat ? 'on' : 'off') + '</button>' +
      '<button class="mn-item" data-act="rules">' + icon('i-scroll') + 'Rules &amp; print</button>' +
      '<button class="mn-item" data-act="settings">' + icon('i-gear') + 'Settings</button>' +
      '<button class="mn-item" data-act="shortcuts">' + icon('i-info') + 'Keyboard shortcuts</button>' +
      '<button class="mn-item danger' + (u.surrenderArm ? ' armed' : '') + '" data-act="surrender">' + icon('i-flag') + (u.surrenderArm ? 'Tap again to surrender' : 'Surrender') + '</button>' +
      '<button class="mn-item" data-act="leave">' + icon('i-back') + 'Leave · progress is autosaved</button></div>';
    this.set('menu', node, html);
  };
  Hud.prototype.renderShortcuts = function (u) {
    var node = this.el.shortcuts; node.hidden = !u.shortcuts;
    if (!u.shortcuts) return;
    var K = [['Arrows', 'move the cursor'], ['Enter / Space', 'select · move · attack'], ['e2 then e4', 'type a move'], ['1–4', 'play a card'], ['F', 'Fate'], ['R', 'Rest'],
      ['C', 'Commander'], ['I', 'inspect'], ['T', 'threat view'], ['L', 'log'], ['Z', 'undo'], ['M', 'mute'], ['Esc', 'close / cancel'], ['?', 'this list']];
    this.set('sc', node, '<div class="mn-card"><div class="mn-head"><b>Keyboard</b><button class="ib" data-act="shortcuts" aria-label="Close">' + icon('i-close') + '</button></div><dl>' +
      K.map(function (k) { return '<dt><kbd>' + k[0] + '</kbd></dt><dd>' + k[1] + '</dd>'; }).join('') + '</dl></div>');
  };

  // ------------------------------------------------------------------ fx hooks used by ui-fx
  Hud.prototype.turnBanner = function (side, k) {
    var chip = this.el.ctx.querySelector('.turn-chip .wipe'); if (!chip || !k) return;
    var s = M().state, army = s && s.players[side] ? s.players[side].army : 'tokugawa';
    chip.setAttribute('data-army', army);
    if (chip.animate && !A().reducedMotion()) chip.animate([{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.6 }, { transform: 'scaleX(1)', opacity: 0 }],
      { duration: 360 * k / Math.max(k, 0.5) * (k < 1 ? 0.55 : 1), easing: 'cubic-bezier(.65,0,.35,1)' });
  };
  Hud.prototype.pulse = function (kind, side, ev) {
    var strip = side === M().bottomSide() || (M().state.cfg.mode === 'hotseat' && side === M().state.turn) ? this.el.me : this.el.opp;
    var n = strip.querySelector(kind === 'spirit' ? '.sp' : '.fp');
    if (!n || !n.animate || A().reducedMotion()) return;
    n.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  };
  Hud.prototype.refreshStrips = function () { /* effects show after the final render */ };
  Hud.prototype.peril = function () { /* the ctx line shows peril after the final render */ };
  Hud.prototype.combatStart = function () { };
  Hud.prototype.logPulse = function () { };
  Hud.prototype.captureFx = function (ev) {
    var side = ev.by; if (!side) return;
    var strip = side === M().bottomSide() ? this.el.me : this.el.opp;
    var w = strip.querySelector('.wp b');
    if (w && w.animate && !A().reducedMotion()) w.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)', color: 'var(--brass-hi)' }, { transform: 'scale(1)' }], { duration: 420, delay: 200 });
  };
  Hud.prototype.bigBanner = function (title, sub) {
    var host = this.el.boardWrap, b = document.createElement('div');
    b.className = 'big-banner'; b.innerHTML = '<b>' + esc(title) + '</b><small>' + esc(sub || '') + '</small>';
    host.appendChild(b);
    setTimeout(function () { b.remove(); }, 1600);
  };
  /** AI card plays flip face-up as a slip just under the opponent strip (700 ms, 450 ms when an attack follows); the player's own
      card flies from the hand along a bezier to its target, where ui-fx scatters the ink dots. */
  Hud.prototype.cardPlayed = function (ev, k, opts) {
    opts = opts || {};
    var mine = M().isHuman(ev.side);
    if (!k) return null;
    if (mine) return this.flyCard(ev, k, opts.to);
    var host = this.el.played, c = D().card(ev.id) || D().COMMANDERS[ev.id] || { name: ev.id, text: '' };
    var bw = this.el.boardWrap.getBoundingClientRect(), r0 = this.root.getBoundingClientRect();
    if (!this.view.isDesktop()) host.style.top = Math.round(bw.top - r0.top + 2) + 'px'; else host.style.top = '';
    host.innerHTML = '<div class="pc-slip" data-army="' + c.army + '">' + cardHTML(ev.id, { cls: 'mini' }) +
      '<span class="pc-text"><small>' + esc(D().ARMIES[c.army] ? D().ARMIES[c.army].short : '') + ' play</small><b>' + esc(c.name) + '</b><em>' + esc(c.plain || c.short || c.text) + '</em></span></div>';
    host.classList.remove('show'); void host.offsetWidth; host.classList.add('show');
    var hold = (opts.quick ? 450 : 700) * Math.max(k, 0.5);
    return new Promise(function (r) {
      setTimeout(function () { host.classList.remove('show'); r(); }, hold);
      setTimeout(function () { if (!host.classList.contains('show')) host.innerHTML = ''; }, hold + 320);
    });
  };
  Hud.prototype.flyCard = function (ev, k, toSq) {
    var src = this.el.thumb.querySelector('.card[data-id="' + ev.id + '"]') || this.el.thumb.querySelector('.cmd');
    var board = this.view.board, br = board.board.getBoundingClientRect();
    if (!src || !br.width || A().reducedMotion()) return Promise.resolve();
    var sr = src.getBoundingClientRect();
    var sq = toSq || (ev.targets && ev.targets.length ? ev.targets[ev.kind === 'strike' ? 1 : 0] : null);
    var c = sq && BC.util.sqToIdx(sq, board.N) >= 0 ? board.center(sq) : { x: br.width / 2, y: br.height / 2 };
    var tx = br.left + c.x, ty = br.top + c.y;
    var g = src.cloneNode(true);
    g.classList.remove('armed', 'deal', 'dim'); g.classList.add('fly-card');
    g.style.left = sr.left + 'px'; g.style.top = sr.top + 'px'; g.style.width = sr.width + 'px'; g.style.height = sr.height + 'px';
    document.body.appendChild(g);
    src.style.visibility = 'hidden';
    var dx = tx - (sr.left + sr.width / 2), dy = ty - (sr.top + sr.height / 2);
    var mx = dx * 0.35 - 30, my = dy * 0.5 - 60;                       // a bezier-ish arc: out and up, then down onto the square
    var dur = 380 * Math.max(k, 0.5);
    var a = g.animate([
      { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 },
      { transform: 'translate(' + mx.toFixed(0) + 'px,' + my.toFixed(0) + 'px) rotate(-8deg) scale(.8)', opacity: 1, offset: 0.45 },
      { transform: 'translate(' + dx.toFixed(0) + 'px,' + dy.toFixed(0) + 'px) rotate(6deg) scale(.32)', opacity: 0.2 }
    ], { duration: dur, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'forwards' });
    var done = function () { if (g.parentNode) g.parentNode.removeChild(g); };
    return a.finished.then(done, done);
  };
  Hud.prototype.thinking = function (on) { this.root.classList.toggle('ai-thinking', !!on); };
  Hud.prototype.curtain = function (side) {
    var self = this, s = M().state, army = s.players[side].army, A_ = D().ARMIES[army];
    var node = this.el.curtain;
    node.hidden = false; node.setAttribute('data-army', army); node.setAttribute('tabindex', '0');
    node.innerHTML = '<div class="cu-inner"><span class="cu-crest">' + icon(spiritIcon(army)) + '</span><b>PASS TO THE ' + esc(A_.short.toUpperCase()) + ' COMMANDER</b>' +
      '<small>' + esc(A_.name) + ' · hold to reveal</small><span class="cu-hold"><i></i></span><span class="cu-hand">' + icon('i-hand') + '</span></div>';
    try { node.focus(); } catch (e) { /* ok */ }
    return new Promise(function (resolve) {
      self._curtainDone = function () { self._curtainDone = null; node.hidden = true; node.innerHTML = ''; A().sound('turn'); resolve(); };
    });
  };
  Hud.prototype.skipCatcher = function (on) { this.el.skip.hidden = !on; };

  function shakeEl(b) { if (!b || !b.animate || A().reducedMotion()) return; b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 300 }); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  return { hud: { create: function (root, view) { return new Hud(root, view); }, cardHTML: cardHTML, stripHTML: stripHTML, pips: pips, spiritIcon: spiritIcon,
    fateIcon: fateIcon, levelName: levelName, icon: icon, esc: esc, miniToken: miniToken, logLines: logLines, shakeEl: shakeEl, LEVEL_NAMES: LEVEL_NAMES } };
});
