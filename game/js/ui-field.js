/* ui-field.js — V5 fights on the board (BC.field). No popup window: two d20 roll right above the attacker's and the
   defender's squares, the totals with their bonuses float above each die so the winner is obvious, the attacker lunges,
   hit-stop, flash, a light board shake, «−1 ❤» floats; a K.O. is a dust puff, the piece tips over and fades, "+1" flies to
   the killer's crown. Quip bubbles are tiny and few (≤ 2 on the board), big moments get a 1 s banner over the board.
   Who attacks whom is never a line (V5b): the attacker's square gets a thin outline in its army colour, the squares it
   crosses (laneSquares) a quiet tint in that colour with a chevron toward the target, the attacked square goes dark red — all
   under the troops (V.laneLayer); the lane fades at the result, the dark red with the dice.
   Used by every V3-rule match: Classic (turn-based; js/ui-fx.js play() awaits fight()) and the real-time Auto Battle
   (js/ui-rt.js, fire-and-forget; several fights at once, each its own timeline).

   API (every call is a no-op without a DOM, so node tests run):
     attach(view, {mode:'rt'|'classic', lang, reduced, hud, crown(side) → el, bottom}) · detach()
     fight(ev, {lateMs, speedK, mode, state, plates, figs, quips}) → Promise   ev = an rtFight event or a raw engine 'combat' event;
       plates = {att, def} (V6 Siege only, BC.techniques.plate): the technique plates over the dice, the dice turn small;
       figs:false (V6 Siege) — no sprite motion of its own (lift, squash, lunge nudge, K.O. tip-over, recoils, the move-in hop:
       BC.anim moves the figures); quips:false (V6 Siege) — no pre / win / lose / King bubbles. Without them nothing changes.
     cast(ev) → Promise · drop(ev) · float(idOrSq, text, cls) · scoreFly(fromSq, side)
     quip(pieceId, text, {pri, kind}) → bool · banner(key, vars, {pri}) → Promise · countdown(n) → Promise · tick(n)
     emote(side, key, anchorId) · kingHit(side, hp, graceMs) · threat(targetId, attId, on) · shake(px, ms) · streak(side, n)
     recruit(ev, o) → Promise · duel(duelEv, o) → Promise          (Classic: Recruit and the King's Duel on the board)
     busyIds() → string[] · clear()
     _: { timeline(mode, reduced, compact, lock), laneSquares(from, to, cls), placeDice(rects, active, o), quipGate(now, st, req),
          bannerQueue(), shakeGate(), soundGate(), norm(ev), quipPri(piece, bottom), streakRate(n), BANNER_PRI, lockMs() }   (pure)

   Real time: call fight(ev) BEFORE V.setState(state, {hold: BC.field.busyIds()}) — fight() registers its two ids at once;
   the sprites stay put until the fight releases them (the lock: ev.lockMs = D.RT_V5.FIGHT.ms; the beats scale to it), then
   the board snaps to the true state.
   UI settings (speed, reduced motion) change visuals only; the real-time lock never scales. */
(function (root, factory) {
  var api = factory(root.BC || {});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BC = Object.assign(root.BC || {}, api);
})(typeof self !== 'undefined' ? self : this, function (BC) {
  'use strict';
  if (!BC.engine && typeof global !== 'undefined' && global.BC) BC = global.BC;     // node tests: the shared namespace

  // ================================================================== pure parts
  /** the real-time fight lock (ms): D.RT_V5.FIGHT.ms when the real-time table is loaded, else 1200 */
  function lockMs() { var R = BC.data && BC.data.RT_V5; return (R && R.FIGHT && R.FIGHT.ms) || 1200; }
  /* one fight's beats (ms from its start).
     rt: written for a 2400 ms lock (RT_BASE) and scaled to the live lock (D.RT_V5.FIGHT.ms, or the rtFight's own lockMs), so the
     whole show always ends inside the sim lock; never scaled by the speed setting. V5b (owner: «кубики чуть медленнее, чтобы
     успевать следить»): at the doubled lock the dice tumble 1.5× longer than V5 (520 → 780 ms), the settle → totals gap is 1.5×
     (80 → 120 ms), and every later beat follows.
     classic: × the speed setting; a tap skips to the result. V5b: the whole sheet 1.5× slower (tumble 900 → 1350 ms, the end
     2060 → 3090 ms at Normal; the hit-stop stays 60 ms). */
  var RT_BASE = 2400;
  var RT_T = { lift: 0, dice: 0, tumble: 780, faces: 780, mods: 780, totals: 900, lunge: 1060, impact: 1240, stop: 60, result: 1320,
    fly: 1380, hop: 1560, fade: 2150, end: 2400 };
  var CLASSIC_T = { lift: 0, dice: 0, tumble: 1350, faces: 1350, mods: 1350, totals: 1500, chips: 1500, chipsMs: 1800, lunge: 1650, impact: 1800,
    stop: 60, result: 1890, fly: 1950, fade: 2620, hop: 2850, end: 3090 };
  var DUEL_T = { faces: 900, totals: 1150, end: 1700 };
  /** a die's face flicker while it tumbles (ms per face; V5 60 → V5b 90, so the eye can follow it) */
  var SPIN_MS = 90;
  /* durations, not moments: never scaled to the lock, never shifted */
  var NOT_BEAT = { stop: 1, chipsMs: 1, lock: 1, scale: 1 };
  /** timeline(mode, reduced, compact, lock) → a fresh copy of the beat table. Reduced motion: faces at 0, the totals and the
      result soon after, no tumble / lunge / shake / hit-stop (the rt end is unchanged). Compact (> 3 fight visuals live): no
      tumble, faces at 0, the totals soon after. rt: every beat × lock / RT_BASE (lock = the live real-time lock, default
      lockMs()), so the show fits the lock whatever the engine sets. */
  function timeline(mode, reduced, compact, lock) {
    var src = mode === 'rt' ? RT_T : CLASSIC_T, t = {};
    Object.keys(src).forEach(function (k) { t[k] = src[k]; });
    t.mode = mode === 'rt' ? 'rt' : 'classic';
    if (reduced) {
      if (t.mode === 'rt') { t.totals = 220; t.impact = 380; t.result = 380; t.fly = 440; t.hop = 900; }
      else { t.totals = 150; t.impact = 250; t.result = 250; t.fly = 300; t.chips = 150; t.hop = 900; t.fade = 1200; t.end = 1350; }
      t.tumble = 0; t.faces = 0; t.mods = 0; t.lunge = null; t.stop = 0;
      t.reduced = true;
    } else if (compact) {
      t.tumble = 0; t.faces = 0; t.mods = 0; t.totals = t.mode === 'rt' ? 300 : 200; t.compact = true;
    }
    if (t.mode === 'rt') {
      var L = lock > 0 ? lock : lockMs(), sc = L / RT_BASE;
      if (sc !== 1) Object.keys(t).forEach(function (k) { if (typeof t[k] === 'number' && !NOT_BEAT[k]) t[k] = Math.round(t[k] * sc); });
      t.end = Math.min(t.end, L); t.lock = L; t.scale = sc;
    }
    return t;
  }
  /* "e4" → {c, r} (0-based) and back */
  function crOf(sq) {
    if (typeof sq !== 'string' || sq.length < 2) return null;
    var c = sq.charCodeAt(0) - 97, r = parseInt(sq.slice(1), 10) - 1;
    return c >= 0 && c < 26 && r >= 0 ? { c: c, r: r } : null;
  }
  function sqOf(c, r) { return String.fromCharCode(97 + c) + (r + 1); }
  function sgn(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  /** laneSquares(from, to, cls) → the squares an attacker crosses from `from` to `to` (both excluded), in travel order.
      Rook / bishop / queen / pawn / King: every square strictly between on the line (adjacent → []). Knight: the two squares of
      its long leg, the second being the turn of the L — the same reading as the Classic AI preview (ui-hud.js attackPath).
      Anything off a line (a shot from an odd angle): the King's walk — diagonal steps first, then straight. */
  function laneSquares(from, to, cls) {
    var a = crOf(from), b = crOf(to); if (!a || !b) return [];
    var dc = b.c - a.c, dr = b.r - a.r, out = [];
    if (!dc && !dr) return out;
    if (cls === 'N' && Math.abs(dc) * Math.abs(dr) === 2) {
      if (Math.abs(dr) === 2) out.push(sqOf(a.c, a.r + sgn(dr)), sqOf(a.c, a.r + 2 * sgn(dr)));
      else out.push(sqOf(a.c + sgn(dc), a.r), sqOf(a.c + 2 * sgn(dc), a.r));
      return out;
    }
    var c = a.c, r = a.r;
    for (var g = 0; g < 64; g++) {
      c += sgn(b.c - c); r += sgn(b.r - r);
      if (c === b.c && r === b.r) break;
      out.push(sqOf(c, r));
    }
    return out;
  }
  /** placeDice(rects, active, o): rects = [{x, y, top}] wanted die centres (board px; top: the square is on the top row, so
      the die sits under the feet instead); active = [{x, y}] dice already on the board. A die that would overlap shifts
      sideways ±0.3 sq, then stacks 26 px (up; down on the top row). o = {sq, size, W} → [{x, y}] */
  function placeDice(rects, active, o) {
    o = o || {};
    var sq = o.sq || 48, size = o.size || Math.round(sq * 0.62), W = o.W || sq * 8, H = o.H || W, out = [], taken = (active || []).slice();
    function hits(p) { for (var i = 0; i < taken.length; i++) if (Math.abs(taken[i].x - p.x) < size && Math.abs(taken[i].y - p.y) < size) return true; return false; }
    (rects || []).forEach(function (r) {
      var dir = r.top ? 1 : -1, cands = [{ x: r.x, y: r.y }, { x: r.x - sq * 0.3, y: r.y }, { x: r.x + sq * 0.3, y: r.y }];
      for (var k = 1; k <= 6; k++) cands.push({ x: r.x, y: r.y + dir * 26 * k }, { x: r.x - sq * 0.3, y: r.y + dir * 26 * k }, { x: r.x + sq * 0.3, y: r.y + dir * 26 * k });
      var pick = null;
      for (var j = 0; j < cands.length && !pick; j++) {
        var cy = cands[j].y;
        if (cy < size / 2) cy = r.y + (r.y - cy);                 // a stack that would leave the board's top edge goes down instead
        var c = { x: Math.max(size / 2, Math.min(W - size / 2, cands[j].x)), y: Math.min(H - size / 2, cy) };
        if (!hits(c)) pick = c;
      }
      if (!pick) pick = { x: r.x, y: r.y };
      pick.x = Math.round(pick.x); pick.y = Math.round(pick.y);
      out.push(pick); taken.push(pick);
    });
    return out;
  }
  /* quip priority: King 4 > Queen / named hero 3 > your pieces 2 > enemy 1 */
  function quipPri(p, bottom) {
    if (!p) return 1;
    if (p.cls === 'K') return 4;
    if (p.cls === 'Q' || p.fame || (p.m3 && p.m3.hist != null)) return 3;
    return p.side === (bottom || 'p1') ? 2 : 1;
  }
  var QUIP = { cap: 2, gap: 700, cool: 6000, stale: 1000, maxLen: 30 };
  /** rectsHit(a, list) → true when rect a {x, y, w, h} (left/top/size, board px) overlaps any rect of list (2 px slack) */
  function rectsHit(a, list) {
    for (var i = 0; i < (list || []).length; i++) { var b = list[i]; if (a.x < b.x + b.w - 2 && a.x + a.w > b.x + 2 && a.y < b.y + b.h - 2 && a.y + a.h > b.y + 2) return true; }
    return false;
  }
  /** bubblePlace(c, bw, bh, W, busy) → {left, top, below} | null: the first spot round the piece (above, below, left, right;
      c = {x, y, s, dice}: the square's centre-x, top-y and size) that stays on the board and clears every rect in busy (live
      dice, fight squares, other bubbles); null = nowhere free */
  function bubblePlace(c, bw, bh, W, busy) {
    var s = c.s, up = c.y - s * (c.dice ? 1.05 : 0.6) - bh, cands = [
      { left: c.x - bw / 2, top: up, below: false },
      { left: c.x - bw / 2, top: c.y + s * (c.dice ? 1.5 : 1.02), below: true },
      { left: c.x - s * 0.55 - bw, top: c.y + s * 0.1, below: false, side: true },
      { left: c.x + s * 0.55, top: c.y + s * 0.1, below: false, side: true },
      { left: c.x - bw / 2, top: up - s * 0.7, below: false }
    ];
    for (var k = 0; k < cands.length; k++) {
      var q = cands[k], left = Math.max(2, Math.min(W - bw - 2, q.left)), top = q.top;
      if (top < 2 || top + bh > W - 2) continue;
      if (Math.abs(left - q.left) > bw * 0.5) continue;                 // pushed too far from its speaker
      if (!rectsHit({ x: left, y: top, w: bw, h: bh }, busy)) return { left: left, top: top, below: q.below, side: !!q.side };
    }
    return null;
  }
  /* ---- V7 talk (owner: «верни комментарии, общение в облачках персонажей друг с другом»): the characters answer each other in
     speech bubbles — the attacker's taunt and the defender's retort, the winner's line and the loser's, the King's cry after a
     blow (always) and the striker's brag, a newcomer's call and the nearest enemy's answer. Not every fight (TALK.p); one pair on
     the board at a time; each line ~2 s (the answer TALK.replyAt after the opener); a bubble never covers a face, a die, a
     technique plate, the result word or another bubble. */
  var TALK = { p: 0.45, pPre: 0.4, pDeploy: 0.35, lineMs: 2000, replyAt: 1100, gap: 500, pad: 5, guard: 3, far: 3, farKing: 6, near: 3 };
  /** talkPlan(f) → null | {kind: 'pre'|'post'|'king', pri, first: {who: 'att'|'def', line}, reply: {who, line}} (pure: the same
      fight always plans the same). line ∈ pre / preDef / win / lose / king / reply. A K.O.: the victor speaks and a comrade of the
      fallen (the nearest, ≤ TALK.near squares) answers — reply.who 'ally', reply.of = whose comrade. */
  function talkPlan(f) {
    if (!f || f.npc) return null;
    if (f.kingBlowDef) return { kind: 'king', pri: 4, first: { who: 'att', line: 'win' }, reply: { who: 'def', line: 'king' } };
    if (f.kingBlowAtt) return { kind: 'king', pri: 4, first: { who: 'def', line: 'win' }, reply: { who: 'att', line: 'king' } };
    if (!talkChance(f, 'talk', TALK.p)) return null;
    if (talkChance(f, 'talkPre', TALK.pPre)) return { kind: 'pre', pri: 2, first: { who: 'att', line: 'pre' }, reply: { who: 'def', line: 'preDef' } };
    var win = f.winner === 'def' ? 'def' : 'att', lose = win === 'att' ? 'def' : 'att';
    if (f.kind === 'ko' || (f.kind === 'backfire' && f.killedAtt)) return { kind: 'post', pri: 2, first: { who: win, line: 'win' }, reply: { who: 'ally', of: lose, line: 'reply' } };
    return { kind: 'post', pri: 2, first: { who: win, line: 'win' }, reply: { who: lose, line: 'lose' } };
  }
  function talkChance(f, salt, p) {
    var s = String(f.fightId) + ':' + (f.faces ? f.faces.join(',') : '') + ':' + salt, x = 2166136261;
    for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b) >>> 0; x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35) >>> 0; x ^= x >>> 16;   // the low bits of FNV are weak: mix
    return ((x >>> 0) % 1000) / 1000 < p;
  }
  /** talkGate(now, st, pri) → {ok, replace, why}: st = {until} (the live pair holds the board until then); a King blow (pri ≥ 4)
      always goes and replaces the pair that is up */
  function talkGate(now, st, pri) {
    st = st || {};
    if (pri >= 4) return { ok: true, replace: st.until != null && now < st.until };
    return st.until == null || now >= st.until ? { ok: true } : { ok: false, why: 'pair' };
  }
  /** talkPlace(c, bw, bh, W, o) → {left, top, below, side} | null (board px, pure). c = {x (the speaker's centre-x), top (its head
      top), bottom (its feet), s (square px)}; o = {heads: [rect], busy: [rect], pad, far}, rect = {left, top, w, h}. The spot
      nearest the speaker (above its head first, then under its feet, then beside it) that stays on the board and clears every
      face box and busy rect by pad px; null when the nearest free spot is farther than o.far squares (it would not read as its
      line). An o.far beyond TALK.far (a King blow: TALK.farKing) also searches wider. */
  function talkPlace(c, bw, bh, W, o) {
    o = o || {};
    var s = c.s || W / 8, pad = o.pad != null ? o.pad : TALK.pad, far = o.far || TALK.far, tail = 6, step = Math.max(4, Math.round(s * 0.2));
    var hard = (o.heads || []).concat(o.busy || []), best = null, H = o.H || W;   // V8: a tall field passes its height
    function free(q) {
      for (var i = 0; i < hard.length; i++) { var b = hard[i]; if (q.left < b.left + b.w + pad && q.left + q.w > b.left - pad && q.top < b.top + b.h + pad && q.top + q.h > b.top - pad) return false; }
      return true;
    }
    function tryQ(left, top, kind, extra) {
      var E = o.edge || 2, L = Math.max(E, Math.min(W - bw - E, left));   // o.edge: a mode's own inset from the board edge
      if (Math.abs(L - left) > bw * 0.5 || top < E || top + bh > H - E) return;
      var q = { left: L, top: top, w: bw, h: bh };
      if (!free(q)) return;
      var ay = kind === 'below' ? c.bottom : c.top, nx = Math.max(L, Math.min(L + bw, c.x)), ny = Math.max(top, Math.min(top + bh, ay));
      var cost = Math.sqrt((nx - c.x) * (nx - c.x) + (ny - ay) * (ny - ay)) / s + extra + Math.abs(L + bw / 2 - c.x) / (s * 4);
      if (!best || cost < best.cost) best = { left: Math.round(L), top: Math.round(top), below: kind === 'below', side: kind === 'side', cost: cost };
    }
    var wide = far > TALK.far, dxs = [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75, -1, 1].concat(wide ? [-1.5, 1.5, -2, 2, -2.5, 2.5] : []), k, j;
    for (k = 0; k <= (wide ? 14 : 8); k++) for (j = 0; j < dxs.length; j++) {
      tryQ(c.x - bw / 2 + dxs[j] * bw, c.top - tail - bh - k * step, 'above', 0);
      tryQ(c.x - bw / 2 + dxs[j] * bw, c.bottom + tail + k * step, 'below', 0.35);
    }
    for (k = 0; k <= (wide ? 8 : 3); k++) for (j = -2; j <= 3; j++) {
      tryQ(c.x - s * 0.5 - bw - k * step, c.top + j * step, 'side', 0.5);
      tryQ(c.x + s * 0.5 + k * step, c.top + j * step, 'side', 0.5);
    }
    if (!best || best.cost > far) return null;
    return { left: best.left, top: best.top, below: best.below, side: best.side };
  }
  /** quipGate(now, st, req) → {ok, wait, replace, why}. st = {live:[{pieceId, pri, until}], lastAt, cool:{pieceId: t}};
      req = {pieceId, pri, diceUp, born}. ≤ 2 on the board, 1 per piece, ≥ 700 ms between new bubbles, 6 s per piece; never
      while the speaker's dice tumble (it waits, or is dropped once older than 1 s); a lower priority is dropped, a higher one
      replaces the lowest live bubble. A King (pri 4) skips the gap and the cooldown. */
  function quipGate(now, st, req) {
    st = st || {}; req = req || {};
    var live = (st.live || []).filter(function (q) { return q.until > now; }), pri = req.pri || 1;
    if (req.diceUp) return now - (req.born == null ? now : req.born) <= QUIP.stale ? { ok: false, wait: true, why: 'dice' } : { ok: false, why: 'stale' };
    if (req.pieceId != null && live.some(function (q) { return q.pieceId === req.pieceId; })) return { ok: false, why: 'piece' };
    var cool = st.cool || {};
    if (pri < 4 && req.pieceId != null && cool[req.pieceId] != null && now - cool[req.pieceId] < QUIP.cool) return { ok: false, why: 'cool' };
    if (pri < 4 && st.lastAt != null && now - st.lastAt < QUIP.gap) return { ok: false, why: 'gap' };
    if (live.length >= QUIP.cap) {
      var low = live.slice().sort(function (a, b) { return a.pri - b.pri || a.until - b.until; })[0];
      return pri > low.pri ? { ok: true, replace: low.pieceId } : { ok: false, why: 'cap' };
    }
    return { ok: true };
  }
  var BANNER_PRI = { count: 7, kingFalls: 6, time: 5, value: 5, ot: 5, duel: 5, double: 4, wave: 4, super: 3, streak4: 2, streak3: 2, streak2: 1 };
  /** bannerQueue(): one banner at a time; a higher one waits its turn first, a lower one waits ≤ 1.5 s, then is dropped;
      King falls always shows (it cuts the current one). push(item, now) → 'show'|'preempt'|'queue'; done(now) → next | null */
  function bannerQueue() {
    var cur = null, q = [];
    return {
      push: function (it, now) {
        it.pri = it.pri != null ? it.pri : (BANNER_PRI[it.key] || 1); it.born = now;
        if (!cur) { cur = it; return 'show'; }
        if (it.key === 'kingFalls' && cur.key !== 'kingFalls') { cur = it; return 'preempt'; }
        q.push(it); q.sort(function (a, b) { return b.pri - a.pri || a.born - b.born; });
        return 'queue';
      },
      done: function (now) {
        cur = null;
        var dropped = [];
        q = q.filter(function (it) { var keep = it.key === 'kingFalls' || it.key === 'count' || now - it.born <= 1500; if (!keep) dropped.push(it); return keep; });
        cur = q.shift() || null;
        return { next: cur, dropped: dropped };
      },
      current: function () { return cur; },
      size: function () { return q.length; },
      clear: function () { var all = q.slice(); q = []; cur = null; return all; }
    };
  }
  /** shakeGate(): ≤ 1 shake per 300 ms; within that window only a stronger request wins. req(px, ms, now) → {px, ms} | null */
  function shakeGate() {
    var last = -1e9, lastPx = 0;
    return {
      req: function (px, ms, now) {
        if (!(px > 0)) return null;
        if (now - last < 300 && px <= lastPx) return null;
        last = now; lastPx = px;
        return { px: px, ms: ms };
      },
      reset: function () { last = -1e9; lastPx = 0; }
    };
  }
  /** soundGate(): the audio throttle (BC.audio.gate) — the same cue ≥ 60 ms apart, ≤ 6 cues / 250 ms, dice ≤ 1 / 300 ms,
      result priority King > K.O. > wound > miss. A permissive stand-in when audio.js is not loaded. */
  function soundGate() {
    if (BC.audio && typeof BC.audio.gate === 'function') return BC.audio.gate();
    return { ok: function () { return true; }, reset: function () {} };
  }
  /** a K.O. cue pitched +2 semitones per streak step (n = kills in the rolling window, 1 = none yet) */
  function streakRate(n) { return Math.pow(2, (2 * Math.max(0, Math.min(6, (n || 1) - 1))) / 12); }
  /** compact mode: more than 3 fight visuals live (counting the new one) → no tumble, the faces at once, the totals at 200 ms */
  var COMPACT_AT = 3;
  function isCompact(liveBefore) { return (liveBefore || 0) >= COMPACT_AT; }
  var SEQ = 0;
  /** norm(ev): an rtFight or a raw engine 'combat' event → one fight record (kind 'none' reads 'miss') */
  function norm(ev) {
    if (!ev) return null;
    var raw = ev.ev || ev, faces = ev.faces || raw.faces || null, mods = ev.mods || raw.mods || { att: 0, def: 0 };
    var totals = ev.totals || raw.totals || (faces ? { att: faces[0] + (mods.att || 0), def: faces[1] + (mods.def || 0) } : null);
    var kind = ev.kind || raw.kind || (ev.killedDef ? 'ko' : (ev.dmgDef ? 'wound' : (ev.dmgAtt ? 'backfire' : 'miss')));
    if (kind === 'none') kind = 'miss';
    var sup = ev.super != null ? ev.super : (raw.super || (raw.m3 && raw.m3.super) || null);
    var f = {
      fightId: ev.fightId || ('ff' + (++SEQ)), side: ev.side || raw.side, attId: ev.attId, defId: ev.defId, from: ev.from, to: ev.to,
      attCls: ev.attCls || raw.attCls || null, defCls: ev.defCls || raw.defCls || null, faces: faces, totals: totals, mods: mods,
      lines: ev.lines || raw.lines || { att: [], def: [] }, band: ev.band || raw.band || null, kind: kind,
      dmgDef: ev.dmgDef || 0, dmgAtt: ev.dmgAtt || 0, killedDef: !!ev.killedDef, killedAtt: !!ev.killedAtt,
      movedIn: !!(ev.movedIn != null ? ev.movedIn : raw.movedIn), ranged: !!(ev.ranged != null ? ev.ranged : raw.ranged), super: sup || null,
      npc: ev.npc || raw.npc || null
    };
    f.king = ev.king != null ? !!ev.king : f.defCls === 'K';
    f.kingFight = f.king || f.attCls === 'K' || f.defCls === 'K';
    f.kingHp = ev.kingHp != null ? ev.kingHp : null;
    f.kingBlowDef = f.defCls === 'K' && (f.dmgDef > 0 || f.killedDef);
    f.kingBlowAtt = f.attCls === 'K' && (f.dmgAtt > 0 || f.killedAtt);
    f.kingDies = (f.defCls === 'K' && f.killedDef) || (f.attCls === 'K' && f.killedAtt);
    /* the glow follows the OUTCOME, not the bigger number: whoever dealt the blow glows, whoever got hurt goes red (a wound
       landed from 1–4 behind, a Volley that needs +3, a backfire all read right at a glance); the margin chip says why */
    f.winner = f.kind === 'ko' || f.kind === 'wound' ? 'att' : 'def';
    f.hurt = f.kind === 'ko' || f.kind === 'wound' ? 'def' : (f.kind === 'backfire' ? 'att' : null);
    f.margin = totals ? totals.att - totals.def : null;
    f.tie = !!(totals && totals.att === totals.def);
    return f;
  }

  // ================================================================== DOM side
  function dom() { return typeof document !== 'undefined' && !!(F.V && F.V.fxLayer && F.V.el && F.V.el.isConnected !== false); }
  function A() { return BC.app; }
  function T(k, v) { try { return BC.ui.T(k, v); } catch (e) { return k; } }
  function now() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }
  function h(tag, attrs) {
    var parts = tag.split('.'), el = document.createElement(parts[0] || 'div');
    if (parts.length > 1) el.className = parts.slice(1).join(' ');
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null) continue; el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); }
    return el;
  }
  function rm(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
  function anim(el, kf, o) { if (!el || !el.animate) return null; try { return el.animate(kf, o); } catch (e) { return null; } }

  var F = { V: null, mode: 'classic', o: {}, fights: [], holds: [], bubbles: [], qst: { live: [], lastAt: null, cool: {} }, talk: { until: null, bubs: [] }, talkStats: { fights: 0, planned: 0, noLine: 0, gated: 0, noSpot: 0, shown: 0, replies: 0, replyNoSpot: 0 }, banners: bannerQueue(), bannerEl: null,
    shakeG: shakeGate(), sgate: null, hapAt: -1e9, ko: { p1: [], p2: [] }, lite: 0, slow: 0, threats: {}, thrLanes: {}, grace: {}, perf: null };
  function reduced() {
    if (F.o && F.o.reduced != null) return !!F.o.reduced;
    try { return !!A().reducedMotion(); } catch (e) { return false; }
  }
  function bottom() {
    if (F.o && F.o.bottom) return F.o.bottom;                       // real time: the screen says which side is mine
    try { return BC.match && BC.match.bottomSide ? BC.match.bottomSide() : 'p1'; } catch (e) { return 'p1'; }
  }
  function teamOf(side, st) {
    if (side !== 'p1' && side !== 'p2') return 'npc';
    try { return BC.ui.team(side, st || F.V.state); } catch (e) { return side === 'p1' ? 'tk' : 'mr'; }
  }
  function lang() { try { return BC.ui.lang(); } catch (e) { return 'en'; } }
  function snd(cue, o) {
    if (!F.sgate) F.sgate = soundGate();
    if (!F.sgate.ok(cue, now())) return false;
    try { A().sound(cue, o || {}); } catch (e) { /* audio is optional */ }
    return true;
  }
  function haptic(p, mine) {
    var t = now();
    if (typeof p === 'number' && t - F.hapAt < 400) return;
    F.hapAt = t;
    try { A().haptic(p); } catch (e) { /* no vibration */ }
    void mine;
  }
  function pieceOf(id, st) {
    var s = st || (F.V && F.V.state), q = null;
    if (F.V && F.V.unitPiece) q = F.V.unitPiece(id);
    if (!q && s && s.board) s.board.forEach(function (x) { if (x && x.id === id) q = x; });
    return q;
  }
  function sideOfPiece(id, fallback) { var p = pieceOf(id); return p ? p.side : fallback; }

  // ---------------------------------------------------------------- frame watch: two frames over 24 ms → no sparks / dust for 5 s
  function perfWatch() {
    if (F.perf || typeof requestAnimationFrame !== 'function') return;
    var last = 0, bad = 0;
    F.perf = true;
    (function fr(t) {
      if (!F.fights.length && !F.bubbles.length) { F.perf = null; return; }
      if (last && t - last > 40) { bad++; if (bad >= 2) { F.lite = now() + 5000; bad = 0; } }
      last = t;
      requestAnimationFrame(fr);
    })(0);
  }
  function lite() { return now() < F.lite; }

  // ---------------------------------------------------------------- pools: 8 dice, 6 words, 4 puffs (reused elements)
  var POOL = { die: [], word: [], puff: [] }, POOL_MAX = { die: 8, word: 6, puff: 4 };
  function take(kind, make) { var el = POOL[kind].pop(); if (!el) el = make(); el.className = ''; el.removeAttribute('style'); el.textContent = ''; return el; }
  function give(kind, el) { if (!el) return; rm(el); if (el.getAnimations) { try { el.getAnimations().forEach(function (a) { a.cancel(); }); } catch (e) { /* fine */ } } if (POOL[kind].length < POOL_MAX[kind]) POOL[kind].push(el); }

  // ---------------------------------------------------------------- geometry
  var DIE_K = 0.72;                                                  // a die is 0.72 of a square (css/field.css .ff-die)
  function S() { return F.V.sq || 48; }
  function W() { return (F.V.sq || 48) * (F.V.N || 8); }
  function Hgt() { return F.V.H || W(); }                             // V8: a non-square field (Treasure) sets V.H; boards are square
  function anchorOf(k) { return F.V.anchor ? F.V.anchor(k) : null; }
  /** the wanted die centre over a square: above the head (0.45 sq over the square's top), under the feet on the top row */
  function dieSpot(a, big) {
    var s = S(), top = a.r === 0;
    var y = top ? a.y + s * (1.0 + 0.36 * (big ? 1.3 : 1)) : a.y - s * 0.4;
    return { x: a.x, y: y, top: top };
  }
  function liveDice() {
    var out = [];
    F.fights.forEach(function (f) { (f.spots || []).forEach(function (p) { out.push(p); }); });
    return out;
  }

  // ---------------------------------------------------------------- the scheduler of one fight (setTimeout; skip; late start)
  function Sched(k, lateMs) {
    var items = [], timers = [], t0 = 0, done = false, endCb = null, self = {};
    self.at = function (ms, fn) { if (ms == null) return self; items.push({ t: ms, fn: fn, ran: false }); return self; };
    function exec(it, fast) { if (it.ran) return; it.ran = true; try { it.fn(!!fast); } catch (e) { if (typeof console !== 'undefined') console.error(e); } }
    self.run = function (endMs) {
      return new Promise(function (res) {
        endCb = res; t0 = now();
        items.sort(function (a, b) { return a.t - b.t; });
        var late = lateMs || 0;
        items.forEach(function (it) {
          var d = (it.t - late) * k;
          if (d <= 0) exec(it, late > 0); else timers.push(setTimeout(function () { exec(it, false); }, d));
        });
        timers.push(setTimeout(function () { fin(); }, Math.max(0, (endMs - late) * k)));
      });
    };
    function fin() { if (done) return; done = true; timers.forEach(clearTimeout); items.forEach(function (it) { if (!it.ran) exec(it, true); }); if (endCb) endCb(); }
    /** jump to beat tMs: every earlier beat runs now (fast), the later ones keep their spacing from now */
    self.skipTo = function (tMs, endMs) {
      if (done) return;
      var el = (now() - t0) / (k || 1) + (lateMs || 0);
      if (tMs <= el) return;                                         // already past it: keep the timers (the end must still fire)
      timers.forEach(clearTimeout); timers = [];
      items.forEach(function (it) { if (!it.ran && it.t < tMs) exec(it, true); });
      items.forEach(function (it) { if (!it.ran) timers.push(setTimeout(function () { exec(it, false); }, (it.t - tMs) * k)); });
      timers.push(setTimeout(fin, Math.max(0, (endMs - tMs) * k)));
    };
    self.kill = function () { fin(); };
    self.done = function () { return done; };
    return self;
  }

  // ---------------------------------------------------------------- small visuals
  function dieEl(team, big, kind) {
    var d = take('die', function () { return document.createElement('div'); });
    d.className = 'ff-die' + (big ? ' king' : '') + (kind ? ' ' + kind : '');
    d.dataset.team = team; d.setAttribute('data-testid', 'ff-die'); d.setAttribute('aria-hidden', 'true');
    var face = h('b.ff-face', {}, ''), tot = h('span.ff-total', {}, '');
    d.appendChild(face); d.appendChild(tot);
    d._face = face; d._tot = tot;
    return d;
  }
  function putAt(el, x, y) { el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; }
  function word(text, cls, x, y, ms, rise) {
    var w = take('word', function () { return document.createElement('div'); });
    w.className = 'ff-word stroke-sm' + (cls ? ' ' + cls : ''); w.textContent = text; w.setAttribute('data-testid', 'ff-word');
    putAt(w, x, y); F.V.fxLayer.appendChild(w);
    var rm0 = reduced();
    var a = anim(w, rm0 ? [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
      : [{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, offset: 0.14 },
        { transform: 'translate(-50%,calc(-50% - ' + (rise || 0) * 0.6 + 'px)) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%,calc(-50% - ' + (rise || 0) + 'px)) scale(1)', opacity: 0 }], { duration: ms || 700, easing: 'ease-out', fill: 'forwards' });
    setTimeout(function () { give('word', w); }, (ms || 700) + 40);
    void a;
    return w;
  }
  function sparks(x, y, n, cls) {
    if (reduced() || lite()) return;
    if (BC.fx && BC.fx.burst) { try { BC.fx.burst(F.V.fxLayer, x, y, n, cls || 'gold'); } catch (e) { /* fine */ } }
  }
  function puff(x, y) {
    if (reduced() || lite()) return;
    var p = take('puff', function () { return document.createElement('div'); });
    p.className = 'ff-puff'; putAt(p, x, y);
    for (var i = 0; i < 8; i++) {
      var g = document.createElement('i'), ang = (Math.PI * 2 * i) / 8, d = S() * (0.35 + (i % 3) * 0.08);
      g.style.setProperty('--dx', Math.round(Math.cos(ang) * d) + 'px'); g.style.setProperty('--dy', Math.round(Math.sin(ang) * d * 0.6 - S() * 0.1) + 'px');
      p.appendChild(g);
    }
    F.V.fxLayer.appendChild(p);
    setTimeout(function () { give('puff', p); }, 360);
  }
  /* ---- who attacks whom: the LANE of squares, never a line (V5b, owner: «не прямыми линиями, а подсветкой дорожки клеток»).
     The attacker's square: a thin outline in its army colour; the squares it crosses: a clear, quiet tint in that colour with a
     chevron toward the target; the attacked square: dark red with a strong rim. All of it under the troops (V.laneLayer), so the
     two pieces stay readable. Several fights at once: a square already lit by a live fight is never lit twice (no stacked
     tints), and a target always stays dark red on top of any lane. */
  function laneHost() { return (F.V.laneLayer && F.V.laneLayer()) || F.V.fxLayer; }
  function sqTile(sq, cls, team) {
    var a = anchorOf(sq); if (!a) return null;
    var t = h('div.' + cls, { 'data-team': team, 'data-sq': sq, 'data-testid': cls.split('.')[0] });
    t.style.left = (a.x - S() / 2) + 'px'; t.style.top = a.y + 'px'; t.style.width = t.style.height = S() + 'px';
    laneHost().appendChild(t);
    return t;
  }
  /** is this square already lit by another live fight's lane or target? */
  function laneTaken(sq, self) {
    return F.fights.some(function (f) { return f !== self && !f.released && !f.laneOff && ((f.laneSqs || []).indexOf(sq) >= 0 || f.tgtSq === sq || f.fromSq === sq); });
  }
  /** lights a lane: o = {from, to, cls, team, self, kind ('fight' | 'threat' | 'recruit'), lite} → {from, lane:[els], tgt, sqs} */
  function drawLane(o) {
    var out = { from: null, lane: [], tgt: null, sqs: [] };
    if (!o.from || !o.to) return out;
    var path = laneSquares(o.from, o.to, o.cls), all = [o.from].concat(path).concat([o.to]), kind = o.kind || 'fight';
    var x = kind === 'fight' ? '' : '.' + kind, rmo = reduced();
    if (!laneTaken(o.from, o.self)) out.from = sqTile(o.from, 'ff-from' + x, o.team);
    path.forEach(function (sq, i) {
      if (laneTaken(sq, o.self)) return;
      var el = sqTile(sq, 'ff-lane' + x + (o.lite ? '.lite' : ''), o.team); if (!el) return;
      var a = anchorOf(all[i + 1]), b = anchorOf(all[i + 2]);
      if (a && b) el.style.setProperty('--dir', (Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI).toFixed(0) + 'deg');
      if (!rmo) el.style.animationDelay = Math.round(i * 45) + 'ms';     // the lane draws itself from the attacker out
      out.lane.push(el); out.sqs.push(sq);
    });
    out.tgt = sqTile(o.to, 'ff-tgt' + x, o.team);
    return out;
  }
  function fadeOut(els, ms, fast) {
    (els || []).forEach(function (el) {
      if (!el || el._gone) return;
      el._gone = true;
      if (fast || reduced() || !el.animate) { el.style.opacity = '0'; rm(el); return; }
      anim(el, [{ opacity: getOpacity(el) }, { opacity: 0 }], { duration: ms, fill: 'forwards', easing: 'ease-in' });
      setTimeout(function () { rm(el); }, ms + 40);                  // gone from the board once faded (a later fight may light the square)
    });
  }
  function getOpacity(el) { try { var v = typeof getComputedStyle === 'function' ? getComputedStyle(el).opacity : null; return v != null && v !== '' ? +v : 1; } catch (e) { return 1; } }
  /** a ranged shot travels down the lane: each lane square flashes in turn, then the target (no line, no streak) */
  function laneShot(f, ms) {
    var tiles = (f.lane || []).slice(), n = tiles.length + 1, step = Math.max(20, Math.round(ms / Math.max(1, n)));
    tiles.forEach(function (el, i) { if (el) anim(el, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.9) saturate(1.3)', offset: 0.4 }, { filter: 'brightness(1)' }], { duration: step * 2.2, delay: i * step, easing: 'ease-out' }); });
    if (f.tgtEl) anim(f.tgtEl, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.8)', offset: 0.4 }, { filter: 'brightness(1)' }], { duration: step * 2.2, delay: tiles.length * step, easing: 'ease-out' });
    snd('attack', { cls: 'B' });
  }
  function figOf(id) { return F.V.unitFig ? F.V.unitFig(id) : null; }
  function dirTo(a, b) { var dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy) || 1; return { x: dx / L, y: dy / L }; }
  function nudge(id, dx, dy, ms, back, base) {
    var fg = figOf(id); if (!fg || reduced()) return null;
    var b0 = base || '';
    var kf = back ? [{ transform: b0 + ' translate(0,0)' }, { transform: b0 + ' translate(' + dx + 'px,' + dy + 'px)', offset: 0.45 }, { transform: b0 + ' translate(0,0)' }]
      : [{ transform: b0 + ' translate(0,0)' }, { transform: b0 + ' translate(' + dx + 'px,' + dy + 'px)' }];
    return anim(fg, kf, { duration: ms, easing: 'cubic-bezier(.22,1,.36,1)', fill: back ? 'none' : 'forwards' });
  }
  function shakeNow(px, ms) {
    if (!dom() || reduced()) return false;
    var g = F.shakeG.req(px, ms, now()); if (!g) return false;
    var el = F.V.el;
    if (F.shakeA) { try { F.shakeA.cancel(); } catch (e) { /* done */ } }
    var p = g.px;
    F.shakeA = anim(el, [{ translate: '0 0' }, { translate: p + 'px ' + (-p * 0.5) + 'px' }, { translate: (-p) + 'px ' + (p * 0.4) + 'px' },
      { translate: (p * 0.6) + 'px 0' }, { translate: '0 0' }], { duration: g.ms, easing: 'linear' });
    return true;
  }

  // ---------------------------------------------------------------- speech bubbles: quips (≤ 2) and the V7 talk (one pair at a time)
  /* V7 (owner: «верни комментарии, общение в облачках персонажей друг с другом»): a bubble never covers a face (the head box of
     every figure on the board: the middle 60 % × top 55 % of its figure box), a die, a technique plate, the result word or another
     bubble. talkRects() measures all of it from the DOM (the figures move: walks, drops, lunges); talkPlace() (pure) picks the
     spot nearest the speaker; bubbleGuard() drops a bubble at once when something reaches it later (a figure walks under it, a
     new fight's dice or plates come up). */
  function dropBubble(b, now0) {
    if (!b || b.gone) return;
    b.gone = true; clearTimeout(b.t);
    F.bubbles = F.bubbles.filter(function (x) { return x !== b; });
    F.qst.live = F.qst.live.filter(function (q) { return q.ref !== b; });
    if (b.el) {
      if (now0) { b.el.style.opacity = '0'; b.el.style.visibility = 'hidden'; }      // the guard: gone this frame, not after a fade
      b.el.classList.add('out'); setTimeout(function () { rm(b.el); }, 180);
    }
    if (b.talk && F.talk.bubs) F.talk.bubs = F.talk.bubs.filter(function (x) { return x !== b; });
  }
  /** a bubble's full-size box (its layout box, not the popping-in scaled one — a bubble born a frame ago still claims its room) */
  function bubRect(el) {
    var l = parseFloat(el.style.left), t = parseFloat(el.style.top);
    return isNaN(l) || isNaN(t) || !el.offsetWidth ? null : { left: l, top: t, w: el.offsetWidth, h: el.offsetHeight };
  }
  function boardBase() { var L = F.V && F.V.fxLayer; return L && L.getBoundingClientRect ? L.getBoundingClientRect() : { left: 0, top: 0 }; }
  function relRect(el, base) {
    var r = el.getBoundingClientRect(); if (!r || !r.width) return null;
    return { left: r.left - base.left, top: r.top - base.top, w: r.width, h: r.height };
  }
  function shown(el) { if (!el || el._gone || el.style.opacity === '0' || el.style.visibility === 'hidden') return false; return getOpacity(el) > 0.05; }
  /** headOf(figRect) → the face box of a figure box (the middle 60 %, the top 55 %; the same box the plates keep clear of) */
  function headOf(r) { return { left: r.left + r.w * 0.2, top: r.top, w: r.w * 0.6, h: r.h * 0.55 }; }
  /** {heads, busy, figs}: every figure's face box (fighters a little larger: a lift / lunge may follow), every die (with its total),
      the reserved result-word zone of every fight not resolved yet, the live result words, plates, margin chips and bubbles */
  function talkRects(o) {
    o = o || {};
    var V = F.V, s = S(), base = boardBase(), heads = [], busy = [], figs = {}, act = {};
    F.fights.forEach(function (f) { if (!f.released) { act[f.attId] = 1; act[f.defId] = 1; } });
    Object.keys(V.units || {}).forEach(function (id) {
      var u = V.units[id]; if (!u || !u.el || (u.el.classList && (u.el.classList.contains('ghost') || u.el.classList.contains('gone')))) return;
      var r = u.fig && u.fig.getBoundingClientRect ? relRect(u.fig, base) : null;
      if (!r && u.sqName && V.xy) { var xy = V.xy(u.sqName); r = figRects(xy.x, xy.y, s, 1.1, 1.2).fig; }
      if (!r) return;
      figs[id] = r;
      var hd = headOf(r);
      if (act[id]) hd = { left: hd.left - s * 0.12, top: hd.top - s * 0.22, w: hd.w + s * 0.24, h: hd.h + s * 0.3 };
      heads.push(hd);
    });
    F.fights.forEach(function (f) {
      if (f.released) return;
      if (!f.resulted) [f.attId, f.defId].forEach(function (id, i) {               // the result word (К.О. / −1 / ПРОМАХ) comes here
        var a = anchorOf(i ? (f.to || id) : (f.from || id)) || anchorOf(id); if (!a) return;
        var hw = Math.max(s * 0.85, 46);
        busy.push({ left: a.x - hw, top: a.y - s * 0.05 - 40, w: hw * 2, h: s * 0.2 + 56 });
      });
      if (!f.diceGone) (f.spots || []).forEach(function (p) { var z = s * (f.kingFight ? 1.0 : 0.85); busy.push({ left: p.x - z / 2, top: p.y - z / 2 - 10, w: z, h: z + 20 }); });
    });
    // a host may name more boxes a bubble keeps clear of (BASH BATTLE: the Ставка and the towers), in fxLayer px
    if (typeof V.busyRects === 'function') { try { (V.busyRects() || []).forEach(function (r) { if (r && r.w > 0) busy.push(r); }); } catch (e) { /* host */ } }
    var L = V.fxLayer;
    if (L && L.querySelectorAll) Array.prototype.forEach.call(L.querySelectorAll('.ff-die, .ff-word, .ff-plate, .ff-gap, .ff-bub'), function (el) {
      if (o.self && el === o.self) return;
      var bub = el.classList.contains('ff-bub');                     // a bubble popping in (opacity rising) already owns its room
      if (el.classList.contains('out') || (bub ? el.style.visibility === 'hidden' || el.style.opacity === '0' : !shown(el))) return;
      var r = bub ? bubRect(el) : relRect(el, base); if (r) busy.push(r);
    });
    return { heads: heads, busy: busy, figs: figs };
  }
  /** the speaker's anchor for talkPlace: its figure's centre-x, the top of its head and its feet (board px) */
  function speakerBox(id, R) {
    var a = anchorOf(id); if (!a) return null;
    var s = S(), r = R && R.figs[id];
    return { x: r ? r.left + r.w / 2 : a.x, top: r ? r.top : a.y - s * 0.3, bottom: a.y + s * 0.92, s: s };
  }
  /** quip(pieceId, text, {pri, kind, born, emote, side, talk, ms}) → true when it shows. Emotes and talk lines skip the quip
      gate (the talk keeps its own: one pair at a time). Nowhere free (a face, a die, a plate, a word everywhere near the speaker):
      nothing shows (V7: an emote too — never over a face or another bubble). Something reaches it later: it steps aside
      (moveBubble) or goes. */
  function quip(pieceId, text, o) {
    o = o || {};
    if (!dom() || !text || !pieceId) return false;
    var p = pieceOf(pieceId), t = now(), pri = typeof o.pri === 'number' ? o.pri : quipPri(p, bottom());
    if (!o.emote && !o.talk) {
      var diceUp = F.fights.some(function (f) { return f.tumbling && (f.attId === pieceId || f.defId === pieceId); });
      var g = quipGate(t, F.qst, { pieceId: pieceId, pri: pri, diceUp: diceUp, born: o.born != null ? o.born : t });
      if (g.wait) {                                                // the dice tumble: try again when they land (≤ 1 s old)
        var born = o.born != null ? o.born : t;
        setTimeout(function () { quip(pieceId, text, Object.assign({}, o, { born: born, pri: pri })); }, 140);
        return false;
      }
      if (!g.ok) return false;
      if (g.replace != null) F.bubbles.filter(function (b) { return b.pieceId === g.replace && !b.emote; }).forEach(function (b) { dropBubble(b); });
    }
    var R = talkRects(), sp = speakerBox(pieceId, R); if (!sp) return false;
    var side = p ? p.side : o.side;
    var el = h('div.ff-bub' + (o.emote ? '.emote' : ''), { 'data-testid': o.emote ? 'ff-emote' : 'ff-bub', 'data-team': teamOf(side), 'data-kind': o.kind || '', 'data-speaker': pieceId });
    if (o.icon) el.appendChild(h('span.ff-bub-i', {}, o.icon));
    var tx = h('span.ff-bub-t', {}, text);
    el.appendChild(tx);
    el.style.maxWidth = Math.min(132, Math.round(W() * 0.46)) + 'px';
    el.style.visibility = 'hidden';
    F.V.fxLayer.appendChild(el);
    // V7: two lines at most and never cut (the clamp would put «…»): a line that wraps to three widens the bubble, else stays quiet
    for (var mw = parseFloat(el.style.maxWidth); tx.scrollHeight > tx.clientHeight + 1 && mw < Math.min(200, W() * 0.62); ) { mw += 12; el.style.maxWidth = Math.round(mw) + 'px'; }
    if (tx.scrollHeight > tx.clientHeight + 1) { rm(el); return false; }
    var bw = el.offsetWidth || 100, bh = el.offsetHeight || 28, Wd = W();
    var pl = talkPlace(sp, bw, bh, Wd, { heads: R.heads, busy: R.busy, H: Hgt(), edge: o.edge });
    if (!pl && o.talk && pri >= 4) pl = talkPlace(sp, bw, bh, Wd, { heads: R.heads, busy: R.busy, far: TALK.farKing, H: Hgt(), edge: o.edge });   // a King blow: farther, still clear
    if (!pl) { rm(el); return false; }                             // V7: nowhere free → quiet (an emote too: never over a face or a bubble)
    var left = pl.left, top = pl.top;
    if (pl.below) el.classList.add('below'); if (pl.side) el.classList.add('side');
    el.style.left = Math.round(left) + 'px'; el.style.top = Math.round(top) + 'px';
    el.style.setProperty('--tx', Math.round(Math.max(10, Math.min(bw - 10, sp.x - left))) + 'px');
    el.style.visibility = '';
    var life = o.ms || (o.talk ? TALK.lineMs : Math.min(2000, 1600 + 20 * String(text).length));
    var b = { el: el, pieceId: pieceId, pri: pri, emote: !!o.emote, talk: !!o.talk, until: t + life, rect: { x: left, y: top, w: bw, h: bh }, edge: o.edge };
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); dropBubble(b); });
    b.t = setTimeout(function () { dropBubble(b); }, life);
    F.bubbles.push(b);
    if (!o.emote) {
      F.qst.live.push({ pieceId: pieceId, pri: pri, until: t + life, ref: b });
      F.qst.lastAt = t; F.qst.cool[pieceId] = t;
    }
    if (o.talk) (F.talk.bubs = F.talk.bubs || []).push(b);
    perfWatch();
    bubbleGuard();
    return true;
  }
  /** every frame while a bubble is up: a face (a figure that walked, dropped in or lunged), a die, a plate or a result word that
      reaches a bubble makes it go at once (emotes too) */
  function bubbleGuard() {
    if (F.guardOn || typeof requestAnimationFrame !== 'function') return;
    F.guardOn = true;
    (function tick() {
      var fading = dom() && F.V.fxLayer ? Array.prototype.filter.call(F.V.fxLayer.querySelectorAll('.ff-bub.out'), function (el) { return el.style.visibility !== 'hidden'; }) : [];
      if ((!F.bubbles.length && !fading.length) || !dom()) { F.guardOn = false; return; }
      var base = boardBase(), V = F.V, hs = [], obs = [];
      Object.keys(V.units || {}).forEach(function (id) {
        var u = V.units[id]; if (!u || !u.fig || (u.el && u.el.classList && (u.el.classList.contains('ghost') || u.el.classList.contains('gone')))) return;
        var r = relRect(u.fig, base); if (r) hs.push(headOf(r));
      });
      Array.prototype.forEach.call(V.fxLayer.querySelectorAll('.ff-die, .ff-word, .ff-plate'), function (el) { if (shown(el)) { var r = relRect(el, base); if (r) obs.push(r); } });
      F.bubbles.slice().forEach(function (b) {
        if (!b.el || b.gone) return;
        var r = bubRect(b.el) || relRect(b.el, base); if (!r) return;
        var m = TALK.guard; r = { left: r.left - m, top: r.top - m, w: r.w + 2 * m, h: r.h + 2 * m };   // a walker is caught a frame early
        if (hs.some(function (q) { return overArea(r, q) > 0; }) || obs.some(function (q) { return overArea(r, q) > 0; })) { if (!moveBubble(b)) dropBubble(b, true); }
      });
      fading.forEach(function (el) {                                  // one fading out (its time is up) is cut short the same way
        var r = bubRect(el) || relRect(el, base);
        if (r && (hs.some(function (q) { return overArea(r, q) > 0; }) || obs.some(function (q) { return overArea(r, q) > 0; }))) { el.style.opacity = '0'; el.style.visibility = 'hidden'; }
      });
      requestAnimationFrame(tick);
    })();
  }
  /** a face, a die, a plate or a word reached bubble b: it steps to the nearest free spot by its speaker this frame (≤ 4 times),
      else false (the guard drops it) */
  function moveBubble(b) {
    if ((b.moves = (b.moves || 0) + 1) > 4 || !b.el) return false;
    var R = talkRects({ self: b.el }), sp = speakerBox(b.pieceId, R); if (!sp) return false;
    var pl = talkPlace(sp, b.rect.w, b.rect.h, W(), { heads: R.heads, busy: R.busy, H: Hgt(), edge: b.edge }); if (!pl) return false;
    b.el.classList.toggle('below', !!pl.below); b.el.classList.toggle('side', !!pl.side);
    b.el.style.left = Math.round(pl.left) + 'px'; b.el.style.top = Math.round(pl.top) + 'px';
    b.el.style.setProperty('--tx', Math.round(Math.max(10, Math.min(b.rect.w - 10, sp.x - pl.left))) + 'px');
    b.rect = { x: pl.left, y: pl.top, w: b.rect.w, h: b.rect.h };
    return true;
  }
  /** drops every live bubble that overlaps the new fight's dice (or the margin chip between them) */
  function clearBubblesOver(spots, big) {
    if (!F.bubbles.length || !spots || !spots.length) return;
    var z = S() * (big ? 0.95 : 0.8), rs = spots.map(function (p) { return { x: p.x - z / 2, y: p.y - z / 2 - 8, w: z, h: z + 16 }; });
    if (spots.length === 2) rs.push({ x: (spots[0].x + spots[1].x) / 2 - 40, y: (spots[0].y + spots[1].y) / 2 - 10, w: 80, h: 20 });
    F.bubbles.slice().forEach(function (b) { if (b.rect && rectsHit(b.rect, rs)) dropBubble(b, true); });
  }
  function armySlot(p) {
    if (BC.fx && BC.fx.armySlot) return BC.fx.armySlot(p);
    var rid = p && p.rid ? String(p.rid) : '', i = rid.indexOf('.');
    return i > 0 ? { army: rid.slice(0, i), slot: rid.slice(i + 1) } : { army: (p && p.army) || '', slot: (p && p.cls) || 'P' };
  }
  function lineSeed(p, kind, salt) {
    var st = F.V && F.V.state;
    return ((st && st.cfg && st.cfg.seed) || 0) + ':' + ((st && st.ply) || 0) + ':' + p.id + ':' + kind + ':' + (salt || '');
  }
  function lineRaw(p, kind, salt) {
    if (!p || !BC.lines || !BC.lines.pick) return '';
    var as = armySlot(p);
    try { return BC.lines.pick(as.army, as.slot, kind, lineSeed(p, kind, salt), lang()) || ''; } catch (e) { return ''; }
  }
  /** a quip that fits a tiny bubble whole (≤ QUIP.maxLen characters, never cut mid-phrase): a few seeded tries, else none */
  function lineFor(p, kind, salt) {
    for (var k = 0; k < 6; k++) { var l = lineRaw(p, kind, (salt || '') + (k ? '#' + k : '')); if (l && l.length <= QUIP.maxLen) return l; }
    return '';
  }
  function kingLine(p, salt) {
    var s = lineFor(p, 'lose', 'king' + (salt || ''));
    var last = (F.kingSaid = F.kingSaid || {})[p && p.id];           // V7: a King hit again does not repeat itself: its culture answers
    if (s && s === last) s = cultureLine(p, 'reply', 'king' + (salt || '')) || s;
    if (s) { F.kingSaid[p.id] = s; return s; }
    try { var L = BC.v3 && BC.v3.KING_QUIPS, k = L && (L[(p && p.army) || ''] || L._default), q = k && k.brawl ? (lang() === 'ru' ? k.brawl[1] : k.brawl[0]) : ''; return q && q.length <= QUIP.maxLen ? q : ''; } catch (e) { return ''; }
  }
  /** a V7 talk line of the speaker's culture (BC.lines.talk: taunt / reply / deploy) */
  function cultureLine(p, kind, salt) {
    if (!p || !BC.lines || !BC.lines.talk) return '';
    try { var l = BC.lines.talk(armySlot(p).army, kind, lineSeed(p, kind, salt), lang()) || ''; return l.length <= QUIP.maxLen ? l : ''; } catch (e) { return ''; }
  }
  /** talkLine(p, kind, salt): the hero's own line when one fits the bubble, else its culture's (pre → taunt, preDef → reply) */
  function talkLine(p, kind, salt) {
    if (!p || p.side === 'npc') return '';
    if (kind === 'king') return kingLine(p, salt);
    if (kind === 'deploy' || kind === 'reply' || kind === 'taunt') return cultureLine(p, kind, salt);
    var l = lineFor(p, kind, salt);
    if (!l && kind === 'pre') l = cultureLine(p, 'taunt', salt);
    if (!l && kind === 'preDef') l = cultureLine(p, 'reply', salt);
    return l;
  }
  function chance(f, salt, p) { return talkChance(f, salt, p); }
  /** one exchange: the opener now, the answer TALK.replyAt later (if the opener showed). One pair on the board at a time; a King
      blow (pri 4) replaces the pair that is up. ids/lines = {first, reply}. → true when the opener showed. */
  function talkPair(plan, ids, lines) {
    if (!dom() || !plan || !ids.first || !lines.first) return false;
    var t = now(), g = talkGate(t, F.talk, plan.pri), TS = F.talkStats;
    if (!g.ok) { TS.gated++; return false; }
    if (g.replace) { clearTimeout(F.talk.timer); (F.talk.bubs || []).slice().forEach(function (b) { dropBubble(b); }); }
    if (!quip(ids.first, lines.first, { talk: true, kind: plan.kind, pri: plan.pri })) {
      // a King blow always speaks: no room by the striker → the King answers alone
      if (plan.kind === 'king' && ids.reply && lines.reply && quip(ids.reply, lines.reply, { talk: true, kind: 'king-reply', pri: plan.pri })) { TS.shown++; TS.replies++; F.talk.until = t + TALK.lineMs + TALK.gap; return true; }
      TS.noSpot++; return false;
    }
    TS.shown++;
    var tok = F.talk.tok = (F.talk.tok || 0) + 1;
    clearTimeout(F.talk.timer);
    F.talk.until = t + TALK.lineMs + TALK.gap;
    if (ids.reply && lines.reply) {
      F.talk.until = t + TALK.replyAt + TALK.lineMs + TALK.gap;
      F.talk.timer = setTimeout(function () {
        if (!dom() || F.talk.tok !== tok) return;
        if (quip(ids.reply, lines.reply, { talk: true, kind: plan.kind + '-reply', pri: plan.pri })) TS.replies++;
        else { TS.replyNoSpot++; F.talk.until = Math.min(F.talk.until, now() + TALK.gap); }
      }, TALK.replyAt);
    }
    return true;
  }
  /** the fight's exchange (talkPlan): resolves who says what; {first, reply} piece ids and lines, or null */
  function talkLines(plan, f, attP, defP) {
    if (!plan) return null;
    var P = { att: attP, def: defP }, I = { att: f.attId, def: f.defId };
    if (plan.reply.who === 'ally') { var fl = P[plan.reply.of], al = fl ? nearestOf(fl.side, I[plan.reply.of], [f.attId, f.defId], false) : null; P.ally = al; I.ally = al && al.id; }
    var a1 = I[plan.first.who], a2 = I[plan.reply.who];
    var l1 = talkLine(P[plan.first.who], plan.first.line, f.fightId), l2 = talkLine(P[plan.reply.who], plan.reply.line, f.fightId);
    if (!l1 && plan.kind === 'king' && l2) { a1 = a2; l1 = l2; a2 = null; l2 = ''; }   // a King blow always speaks: the King alone
    if (!l1) { F.talkStats.noLine++; return null; }
    return { ids: { first: a1, reply: l2 ? a2 : null }, lines: { first: l1, reply: l2 } };
  }
  /** nearestOf(side, nearId, skip, foe) → the piece of that side (foe: of the other side) nearest nearId's square, ≤ TALK.near squares */
  function nearestOf(side, nearId, skip, foe) {
    var a = anchorOf(nearId), st = F.V && F.V.state, best = null, bd = 99; if (!a || !st || !st.board) return null;
    st.board.forEach(function (q) {
      if (!q || q.side === 'npc' || (skip || []).indexOf(q.id) >= 0 || q.id === nearId) return;
      if (foe ? q.side === side : q.side !== side) return;
      var b = anchorOf(q.id); if (!b) return;
      var d = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / S();
      if (d <= TALK.near + 0.01 && d < bd) { bd = d; best = q; }
    });
    return best;
  }
  /** talkDeploy(id, {delay}): a piece just landed — sometimes (TALK.pDeploy) it calls out, and the nearest enemy (≤ 3 squares) answers */
  function talkDeploy(id, o) {
    o = o || {};
    if (!dom() || !id || !chance({ fightId: id, faces: null }, 'deploy', TALK.pDeploy)) return false;
    setTimeout(function () {
      if (!dom()) return;
      var p = pieceOf(id); if (!p || p.side === 'npc') return;
      var foe = nearestOf(p.side, id, [], true);
      var l1 = talkLine(p, 'deploy', id), l2 = foe ? talkLine(foe, 'reply', id) : '';
      talkPair({ kind: 'deploy', pri: 2 }, { first: id, reply: l2 ? foe.id : null }, { first: l1, reply: l2 });
    }, Math.max(0, o.delay || 0));
    return true;
  }

  // ---------------------------------------------------------------- one fight
  function release(f, snap) {
    if (f.released) return;
    f.released = true;
    F.fights = F.fights.filter(function (x) { return x !== f; });
    (f.els || []).forEach(function (el) { if (el && el.classList && el.classList.contains('ff-die')) give('die', el); else rm(el); });
    f.els = [];
    if (F.V && F.V.lift && F.V.units && F.V.units[f.attId]) { try { F.V.lift(f.attId, false); } catch (e) { /* gone */ } }
    var u = F.V && F.V.units ? F.V.units[f.attId] : null; if (u && u.el) u.el.classList.remove('ff-sup');
    if (snap && F.V && F.V.state && F.V.setState) { try { F.V.setState(F.V.state, { hold: busyIds() }); } catch (e) { /* the screen went away */ } }
  }
  function koBeat(f, victimId, victimSq, killerSide, t, figs) {
    var a = anchorOf(victimSq) || anchorOf(victimId); if (!a) return;
    var cy = a.y + S() * 0.55;
    puff(a.x, cy);
    var vu = F.V.units ? F.V.units[victimId] : null;                 // V7: the falling figure paints over the HP rows it swings across
    if (vu && vu.el) { vu.el.classList.add('ff-ko'); setTimeout(function () { if (vu.el) vu.el.classList.remove('ff-ko'); }, 1600); }
    var fg = figs === false ? null : figOf(victimId);                 // V6 Siege (figs:false): BC.anim tips the figure over
    if (fg) {
      if (reduced()) anim(fg, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 * t.k, fill: 'forwards' });
      else anim(fg, [{ transform: 'rotate(0deg) translateY(0)', opacity: 1 }, { transform: 'rotate(' + (f.side === bottom() ? -80 : 80) + 'deg) translateY(6px)', opacity: 0.9, offset: 0.55 },
        { transform: 'rotate(' + (f.side === bottom() ? -80 : 80) + 'deg) translateY(6px)', opacity: 0 }], { duration: 300 * t.k, easing: 'ease-in', fill: 'forwards' });
    }
    var hw = F.V.unitHpw ? F.V.unitHpw(victimId) : null; if (hw) anim(hw, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
    word(T('ff.ko'), 'ko', a.x, a.y + S() * 0.15, 700 * Math.max(1, t.k), 10);
    var n = noteKo(killerSide);
    snd('punch'); snd('ko', { rate: streakRate(n) });
    var mine = killerSide === bottom() || sideOfPiece(victimId) === bottom();
    haptic(killerSide === bottom() ? 30 : 15, mine);
  }
  function noteKo(side) {
    var t = now(), L = F.ko[side] || (F.ko[side] = []);
    L.push(t); F.ko[side] = L.filter(function (x) { return t - x <= 4000; });
    return F.ko[side].length;
  }
  /** fight(ev, o) → Promise: the whole beat sheet of one fight on the board */
  function fight(ev, o) {
    o = o || {};
    var f = norm(ev); if (!f) return Promise.resolve(null);
    if (!dom()) return Promise.resolve(f);
    var mode = o.mode || F.mode || 'classic', rt = mode === 'rt';
    var k = rt ? 1 : (o.speedK != null ? o.speedK : (function () { try { return A().speedK(); } catch (e) { return 1; } })());
    if (!rt && !(k > 0)) return Promise.resolve(f);                 // Instant: no show (the board just takes the result)
    var rmo = reduced(), compact = isCompact(F.fights.length);
    var figs = o.figs !== false, quips = o.quips !== false;          // V6 Siege: figs:false (BC.anim moves the figures); quips:false = no talk
    var plan = quips ? talkPlan(f) : null;                           // V7 talk: this fight's exchange (≈ 45 %, every King blow), or none
    if (quips) { F.talkStats.fights++; if (plan) { F.talkStats.planned++; F.talkStats[plan.kind] = (F.talkStats[plan.kind] || 0) + 1; } }
    var t = timeline(mode, rmo, compact, rt ? (o.lockMs || ev.lockMs || 0) : 0);
    var post = o.state || (F.V && F.V.state), V = F.V;
    var slowAt = t.totals, slowK = rt ? 1.5 : 2;                     // King falls: slow motion once the totals are up (rt 1/1.5, Classic 1/2)
    if (f.kingDies && !rmo) Object.keys(t).forEach(function (kk) { if (typeof t[kk] === 'number' && t[kk] > slowAt && !NOT_BEAT[kk]) t[kk] = Math.round(slowAt + (t[kk] - slowAt) * slowK); });
    var pre = !rt && f.super ? 250 : 0;                              // Classic: a super gets a 250 ms pre-beat
    if (pre) Object.keys(t).forEach(function (kk) { if (typeof t[kk] === 'number' && !NOT_BEAT[kk]) t[kk] += pre; });
    t.k = rt ? 1 : Math.max(0.1, k);                                 // the speed factor last: the beat shifts above must never touch it
    f.mode = mode; f.els = []; f.tumbling = !rmo && !compact; f.diceGone = false;
    F.fights.push(f);                                                // busy at once (rt: before the caller's setState)
    perfWatch();
    var aA = anchorOf(f.attId) || anchorOf(f.from), aD = anchorOf(f.defId) || anchorOf(f.to);
    if (!aA || !aD) { release(f, rt); return Promise.resolve(f); }
    var attSide = f.side, defSide = sideOfPiece(f.defId, f.side === 'p1' ? 'p2' : 'p1');
    if (f.npc && attSide !== 'p1' && attSide !== 'p2') attSide = 'npc';
    var tmA = teamOf(sideOfPiece(f.attId, attSide)), tmD = teamOf(defSide);
    var big = f.kingFight;
    var spots = placeDice([dieSpot(aA, big), dieSpot(aD, big)], liveDice(), { sq: S(), size: Math.round(S() * DIE_K * (big ? 1.28 : 1)), W: W(), H: Hgt() });
    f.spots = spots;
    clearBubblesOver(spots, big);                                    // a fight is never covered: a bubble in its way steps out
    var dA = dieEl(tmA, big, 'att'), dD = dieEl(tmD, big, 'def');
    putAt(dA, spots[0].x, spots[0].y); putAt(dD, spots[1].x, spots[1].y);
    var defP = pieceOf(f.defId, o.prev) || pieceOf(f.defId), attP = pieceOf(f.attId, o.prev) || pieceOf(f.attId);
    // who attacks whom: the attacker's outline, the lane it crosses, the target square in dark red (no line between them)
    f.fromSq = f.from || aA.sq; f.tgtSq = f.to || aD.sq;
    var ln = drawLane({ from: f.fromSq, to: f.tgtSq, cls: f.attCls || (attP && attP.cls) || null, team: tmA, self: f, kind: 'fight', lite: compact });
    f.laneSqs = ln.sqs; f.lane = ln.lane; f.tgtEl = ln.tgt; f.fromEl = ln.from;
    [ln.from].concat(ln.lane).concat([ln.tgt]).forEach(function (e) { if (e) f.els.push(e); });
    V.fxLayer.appendChild(dA); V.fxLayer.appendChild(dD); f.els.push(dA, dD);
    var faces = f.faces || [1 + (f.fightId.length * 7) % 20, 1 + (f.fightId.length * 13) % 20];
    var totals = f.totals || { att: faces[0], def: faces[1] };
    var sc = Sched(t.k, Math.max(0, o.lateMs || 0));
    var spin = null, base = 'translateY(-6px) scale(1.12)';
    // 0 ms: lift, the lane, dice pop, throw cue; the attacker's pre line (it waits until the dice land)
    sc.at(t.dice, function (fast) {
      if (V.lift && figs) V.lift(f.attId, true);
      if (V.squash && !fast && figs) V.squash(f.attId);
      if (f.super) { var u = V.units && V.units[f.attId]; if (u && u.el) u.el.classList.add('ff-sup'); }
      if (!fast && !rmo) { anim(dA, [{ transform: 'translate(-50%,-50%) scale(.4)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 135, easing: 'ease-out' });
        anim(dD, [{ transform: 'translate(-50%,-50%) scale(.4)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 135, easing: 'ease-out' }); }
      snd('dieThrow');
      if (f.tumbling && !fast) {
        var n = 0;
        dA._face.textContent = String(1 + (faces[1] * 7) % 20); dD._face.textContent = String(1 + (faces[0] * 11) % 20);
        spin = setInterval(function () { n++; dA._face.textContent = String(1 + ((faces[0] + n * 7) % 20)); dD._face.textContent = String(1 + ((faces[1] + n * 13) % 20)); }, Math.round(SPIN_MS * Math.min(1, t.k)));
        var tum = (t.tumble - t.dice) * sc_k();
        [[dA, 1], [dD, -1]].forEach(function (x) {
          anim(x[0], [{ transform: 'translate(-50%,-50%) rotate(0deg)' }, { transform: 'translate(-50%,calc(-50% - 6px)) rotate(' + 25 * x[1] + 'deg)', offset: 0.25 },
            { transform: 'translate(-50%,-50%) rotate(' + (-12 * x[1]) + 'deg)', offset: 0.45 }, { transform: 'translate(-50%,calc(-50% - 4px)) rotate(' + 8 * x[1] + 'deg)', offset: 0.65 },
            { transform: 'translate(-50%,-50%) rotate(0deg)', offset: 0.8 }, { transform: 'translate(-50%,calc(-50% - 2px)) rotate(0deg)', offset: 0.9 }, { transform: 'translate(-50%,-50%) rotate(0deg)' }],
            { duration: Math.max(60, tum), easing: 'ease-out' });
        });
      }
      if (quips && plan && plan.kind === 'pre') { var tl0 = talkLines(plan, f, attP, defP); if (tl0) talkPair(plan, tl0.ids, tl0.lines); }   // V7: the taunt, then the retort
      if (f.super && attP) {
        var nm = '';
        try { var su = BC.data.superFor(attP); nm = su && su.name ? (lang() === 'ru' ? su.name.ru : su.name.en) || su.name.en : ''; } catch (e) { nm = ''; }
        if (nm) banner('super', { name: nm }); snd('superFx');
      }
    });
    function sc_k() { return t.k; }
    // the dice land on the engine's faces
    sc.at(t.faces, function () {
      if (spin) { clearInterval(spin); spin = null; }
      f.tumbling = false;
      dA._face.textContent = String(faces[0]); dD._face.textContent = String(faces[1]);
      dA.classList.add('landed'); dD.classList.add('landed');
      snd('dieSettle');
    });
    // the bonus chips merge in, the dice become the totals; the higher total glows, ties read "="
    sc.at(t.mods, function (fast) {
      [[dA, f.mods.att], [dD, f.mods.def]].forEach(function (x) {
        if (!x[1]) return;
        var c = h('span.ff-mod' + (x[1] > 0 ? '.up' : '.dn'), {}, (x[1] > 0 ? '+' : '−') + Math.abs(x[1]));
        x[0].appendChild(c);
        if (!fast && !rmo) anim(c, [{ transform: 'translate(-50%,0) scale(1)', opacity: 1 }, { transform: 'translate(-50%,-14px) scale(1)', opacity: 1, offset: 0.4 }, { transform: 'translate(-50%,6px) scale(.5)', opacity: 0 }],
          { duration: Math.max(60, (t.totals - t.mods) * sc_k()), fill: 'forwards', easing: 'ease-in' });
        else c.style.opacity = '0';
      });
    });
    sc.at(t.totals, function (fast) {
      dA._tot.textContent = String(totals.att); dD._tot.textContent = String(totals.def);
      dA.classList.add('tot'); dD.classList.add('tot');
      var win = f.winner === 'att' ? dA : dD, lose = f.winner === 'att' ? dD : dA;
      win.classList.add('win'); lose.classList.add('lose');
      if (f.hurt) (f.hurt === 'att' ? dA : dD).classList.add('hurt');
      if (f.tie) dA.appendChild(h('i.ff-eq', {}, '='));
      if (f.margin != null && !t.compact && !o.plates && spots[0] && spots[1]) {   // «−3 · ранение» between the two dice (V6 Siege: the plates say it, one label less)
        var gp = h('div.ff-gap.stroke-sm.' + f.kind, { 'data-testid': 'ff-gap' }, (f.margin > 0 ? '+' : f.margin < 0 ? '−' : '±') + Math.abs(f.margin) + ' · ' + T('ff.gap.' + f.kind));
        putAt(gp, (spots[0].x + spots[1].x) / 2, (spots[0].y + spots[1].y) / 2);
        V.fxLayer.appendChild(gp); f.els.push(gp);
        if (!fast && !rmo) anim(gp, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 140, fill: 'forwards' });
      }
      if (!fast && !rmo) anim(win, [{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(-50%,-50%) scale(1.38)' }, { transform: 'translate(-50%,-50%) scale(1.25)' }], { duration: 160, fill: 'forwards' });
      else win.style.transform = 'translate(-50%,-50%) scale(1.25)';
      lose.style.transform = 'translate(-50%,-50%) scale(.85)';
      if (!rt && t.chips != null) modChips(f, dA, dD, t.chipsMs * sc_k());
      if (o.plates) { f.air = typeof o.air === 'function' ? (function () { try { return o.air() || []; } catch (e) { return []; } })() : []; plates(f, o.plates, dA, dD, spots, big, totals, faces, fast || rmo); }   // V6 Siege only: the technique plates
    });
    // lunge (a ranged bishop shoots instead)
    if (t.lunge != null) sc.at(t.lunge, function (fast) {
      if (fast) return;
      var dv = dirTo(aA, aD), px = S() * 0.35;
      if (f.ranged) laneShot(f, Math.max(80, (t.impact - t.lunge) * sc_k()));
      else if (figs) nudge(f.attId, Math.round(dv.x * px), Math.round(dv.y * px), Math.max(80, (t.impact - t.lunge) * sc_k() * 2.2), true, base);
    });
    // impact: hit-stop on this fight's two sprites, flash, sparks, the shake by outcome
    sc.at(t.impact, function (fast) {
      if (fast) return;
      if (!rmo && t.stop && V.hitStop) V.hitStop([f.attId, f.defId], t.stop);
      var hitId = f.kind === 'backfire' ? f.attId : f.defId;
      if (f.kind !== 'miss' && V.flash) V.flash(hitId);
      var hp = f.kind === 'backfire' ? aA : aD;
      if (f.kind !== 'miss') sparks(hp.x, hp.y + S() * 0.45, 6, f.kind === 'ko' ? 'gold' : '');
      var sh = f.kingDies ? [6, 300] : (f.kingBlowDef || f.kingBlowAtt) ? [5, 200] : f.kind === 'ko' ? [3, 120] : (f.kind === 'wound' || f.kind === 'backfire') ? [2, 100] : null;
      if (sh) shakeNow(sh[0], sh[1]);
      if (f.kingDies) banner('kingFalls');
    });
    // the result beat
    sc.at(t.result, function (fast) {
      f.resulted = true;                                             // the result word is up: its reserved zone (talkRects) is free again
      var mine = attSide === bottom() || defSide === bottom();
      // the fight resolved: its lane and the attacker's outline fade (the dark-red target holds until the dice go)
      f.laneOff = true; fadeOut([f.fromEl].concat(f.lane || []), Math.round(320 * Math.min(1, sc_k())), fast);
      // V6 Siege plates: the loser's plate goes at once as its fighter is knocked back / falls (it falls away from the winner, onto
      // the side its plate sits on); the winner's plate holds until the dice fade
      if (f.plateEls) fadeOut([f.plateEls[f.winner === 'att' ? 'def' : 'att']], 0, true);
      if (f.kind === 'ko' || (f.kind === 'backfire' && f.killedAtt)) {
        var vic = f.kind === 'ko' ? f.defId : f.attId, vsq = f.kind === 'ko' ? f.to : f.from, killer = f.kind === 'ko' ? attSide : defSide;
        koBeat(f, vic, vsq, killer, t, figs);
        if (f.kind === 'backfire') { var aa = anchorOf(f.from); if (aa) word(T('ff.dmg', { n: f.dmgAtt || 1 }), 'dmg', aa.x, aa.y - S() * 0.05, 700, 24); }
        sc_fly(vsq, killer);
        if ((f.kind === 'ko' && f.kingBlowDef) || (f.kind === 'backfire' && f.kingBlowAtt)) snd('peril');
      } else if (f.kind === 'wound') {
        var big2 = f.kingBlowDef;
        word(T('ff.dmg', { n: f.dmgDef || 1 }), 'dmg' + (big2 ? ' big' : ''), aD.x, aD.y - S() * 0.05, 700, 24);
        var dv = dirTo(aA, aD); if (figs) nudge(f.defId, Math.round(dv.x * S() * 0.12), Math.round(dv.y * S() * 0.12), 200, true);
        if (V.syncUnit) V.syncUnit(f.defId, post);
        snd('hit');
        if (big2) kingHit(defSide, f.kingHp != null ? f.kingHp : hpOf(f.defId, post), rt ? graceMs() : 0, f.defId);
      } else if (f.kind === 'miss') {
        var dv2 = dirTo(aA, aD), side0 = Math.round(S() * 0.15);
        if (figs) nudge(f.defId, Math.round(-dv2.y * side0), Math.round(dv2.x * side0), 220, true);
        word(T('ff.miss'), 'miss', aD.x, aD.y + S() * 0.05, 650, 12);
        snd('whiff');
      } else if (f.kind === 'backfire') {
        var dv3 = dirTo(aD, aA); if (figs) nudge(f.attId, Math.round(dv3.x * S() * 0.14), Math.round(dv3.y * S() * 0.14), 220, true, base);
        word(T('ff.dmg', { n: f.dmgAtt || 1 }), 'dmg', aA.x, aA.y - S() * 0.05, 700, 24);
        sparks(aA.x, aA.y + S() * 0.4, 5, '');
        if (V.syncUnit) V.syncUnit(f.attId, post);
        snd('riposte');
        if (f.kingBlowAtt) kingHit(attSide, hpOf(f.attId, post), rt ? graceMs() : 0, f.attId);
      }
      // V7 talk after the fight: the winner and the loser answer each other (a K.O.: the fallen first), a King blow always (the
      // striker brags, the King answers) — after the result word has had its moment, never over it
      if (plan && plan.kind !== 'pre') setTimeout(function () {
        if (!dom()) return;
        var tl1 = talkLines(plan, f, attP, defP); if (tl1) talkPair(plan, tl1.ids, tl1.lines);
      }, rmo ? 0 : Math.round((rt ? 570 * (t.scale || 1) : 840) * sc_k()));
      void mine;
    });
    function sc_fly(vsq, killer) { setTimeout(function () { scoreFly(vsq, killer); }, Math.max(0, (t.fly - t.result) * sc_k())); }
    // the melee move-in hop
    if (f.movedIn && f.kind === 'ko' && !f.ranged && figs) sc.at(t.hop, function () {
      if (V.hop && V.units && V.units[f.attId]) { try { V.hop(f.attId, f.from, f.to, { sound: false }); } catch (e) { /* gone */ } }
    });
    // fade the dice, totals and the dark-red target (the lane went at the result)
    sc.at(t.fade, function (fast) {
      f.diceGone = true; f.laneOff = true;
      (f.els || []).forEach(function (el) { if (el._gone) return; if (fast || rmo) { el.style.opacity = '0'; return; } anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }); });
    });
    // Classic: a tap anywhere skips to the result
    var offTap = null;
    if (!rt && typeof document !== 'undefined') {
      var onTap = function (e) { if (e.target && e.target.closest && e.target.closest('.ff-bub, .ff-chips, .layer, button')) return; sc.skipTo(t.result, t.end); };
      document.addEventListener('pointerdown', onTap, true);
      offTap = function () { document.removeEventListener('pointerdown', onTap, true); };
    }
    f.sched = sc;
    return sc.run(t.end).then(function () {
      if (spin) clearInterval(spin);
      if (offTap) offTap();
      release(f, rt);
      return f;
    });
  }
  function hpOf(id, st) { var p = pieceOf(id, st); return p ? p.hp : 0; }
  function graceMs() { var R = BC.data && BC.data.RT_V5; return (R && R.KING && R.KING.graceMs) || 1500; }
  /** Classic: the labelled modifier chips (the engine's own lines, e.g. «Rank +1») under each total for 1.2 s */
  function modChips(f, dA, dD, ms) {
    [[dA, (f.lines && f.lines.att) || []], [dD, (f.lines && f.lines.def) || []]].forEach(function (x) {
      var ls = x[1].filter(function (l) { return l && l.value; }).slice(0, 3);
      if (!ls.length) return;
      var box = h('div.ff-lines');
      ls.forEach(function (l) {
        var lab = l.label && typeof l.label === 'object' ? (lang() === 'ru' ? l.label.ru : l.label.en) || l.label.en : String(l.label || '');
        box.appendChild(h('span.ff-line' + (l.value > 0 ? '.up' : '.dn'), {}, lab + ' ' + (l.value > 0 ? '+' : '−') + Math.abs(l.value)));
      });
      x[0].appendChild(box);
      setTimeout(function () { box.classList.add('out'); }, Math.max(200, ms));
    });
  }
  /* ---- V6 «Осада» / Siege only: the technique plates. fight(ev, {plates: {att, def}}) (each from BC.techniques.plate) puts,
     at the totals beat, a plate «Название · сила N» next to each fighter — the headline — and the two dice turn small
     (.ff-die.sm: the raw faces stay visible). The plates fade with the dice. A long press on a plate shows the raw numbers and
     the band for 2.6 s. Without o.plates not one node or beat changes (Classic and Auto Battle are untouched). */
  var PLATE = { gap: 3, holdMs: 420, rawMs: 2600, far: 2.4 };
  function overArea(a, b) { var w = Math.min(a.left + a.w, b.left + b.w) - Math.max(a.left, b.left), hh = Math.min(a.top + a.h, b.top + b.h) - Math.max(a.top, b.top); return w > 0 && hh > 0 ? w * hh : 0; }
  /** figRects(sqX, sqY, s, k, kw) → {fig, head} (board px): a unit's figure box (css/board.css .u-fig: bottom 12 %, k × kw
      squares) and its head: the middle 60 % of its width, the top 55 % of its height (the art keeps a margin over the hat, so
      the face sits at ~20–50 % of the box: the box's top third alone would let a plate cover the face) */
  function figRects(x, y, s, k, kw) {
    var fh = s * (k || 1.1), fw = s * (kw || 1.2), bottom = y + s * 0.88, left = x + s / 2 - fw / 2;
    return { fig: { left: left, top: bottom - fh, w: fw, h: fh }, head: { left: left + fw * 0.2, top: bottom - fh, w: fw * 0.6, h: fh * 0.55 } };
  }
  /** platePlace(P, o) → [{left, top, w, h, compact, below, bad}] (board px, pure). Each plate goes next to ITS fighter, on the
      side away from the opponent (the upper fighter's plate above it, the lower one's below), clamped inside the board, and
      never over any fighter's head, either die, the other plate or another fight's plate still up; with no such spot close
      enough the plate takes its compact one-line form; bad = the overlap that could not be avoided (0 in practice).
      P = [{fig: rect, size: {w, h}, mini: {w, h} | null, opp: {x, y} (the opponent's figure centre), avoid: [rect] (this
      plate only: where the beaten fighter falls / is knocked to)} × 2];
      o = {W (board px), s (square px), heads: [rect], bodies: [rect], dice: [rect], avoid: [rect]}; rect = {left, top, w, h} */
  function platePlace(P, o) {
    o = o || {};
    var W = o.W || 384, H = o.H || W, s = o.s || W / 8, g = PLATE.gap, step = Math.max(3, Math.round(s * 0.12));
    var pad = o.pad != null ? o.pad : 2;                                             // sub-pixel safety: the DOM rounds, a plate never just touches
    function grow(r) { return { left: r.left - pad, top: r.top - pad, w: r.w + 2 * pad, h: r.h + 2 * pad }; }
    var raw0 = (o.heads || []).concat(o.dice || []).concat(o.avoid || []), bodies = o.bodies || [];
    function clamp(q) { q.left = Math.round(Math.max(2, Math.min(W - q.w - 2, q.left))); q.top = Math.round(Math.max(1, Math.min(H - q.h - 1, q.top))); return q; }
    function cands(F, z) {
      var out = [], cx = F.left + F.w / 2, cy = F.top + F.h / 2, k, j;
      var dxs = [0, -0.25 * z.w, 0.25 * z.w, -0.5 * z.w, 0.5 * z.w, -0.5 * s, 0.5 * s, -s, s];
      for (k = 0; k <= 14; k++) for (j = 0; j < dxs.length; j++) {
        out.push({ left: cx - z.w / 2 + dxs[j], top: F.top - g - z.h - k * step, w: z.w, h: z.h });
        out.push({ left: cx - z.w / 2 + dxs[j], top: F.top + F.h + g + k * step, w: z.w, h: z.h });
      }
      var dys = [0, -0.3 * F.h, 0.3 * F.h, -0.5 * F.h, 0.5 * F.h];
      for (k = 0; k <= 5; k++) for (j = 0; j < dys.length; j++) {
        out.push({ left: F.left - g - z.w - k * step, top: cy - z.h / 2 + dys[j], w: z.w, h: z.h });
        out.push({ left: F.left + F.w + g + k * step, top: cy - z.h / 2 + dys[j], w: z.w, h: z.h });
      }
      return out.map(clamp);
    }
    function score(q, p, hard) {                                                     // hard = the raw rects (the margin: grow())
      var F = p.fig, fc = { x: F.left + F.w / 2, y: F.top + F.h / 2 }, qc = { x: q.left + q.w / 2, y: q.top + q.h / 2 };
      var bad = 0, near = 0, k;
      for (k = 0; k < hard.length; k++) { bad += overArea(q, hard[k]); near += overArea(q, grow(hard[k])); }
      var ux = qc.x - fc.x, uy = qc.y - fc.y, d = Math.sqrt(ux * ux + uy * uy), cost = d / s;
      if (p.opp) {
        var vx = p.opp.x - fc.x, vy = p.opp.y - fc.y, vl = Math.sqrt(vx * vx + vy * vy) || 1, cos = d ? (ux * vx + uy * vy) / (d * vl) : 0;
        if (cos > 0) cost += 1.2 * cos;                                              // towards the opponent: a plate faces away
        var dOpp = Math.sqrt(Math.pow(qc.x - p.opp.x, 2) + Math.pow(qc.y - p.opp.y, 2));
        if (dOpp < d) cost += 2;                                                     // never nearer the other fighter than its own
      }
      cost += 1.5 * overArea(q, F) / Math.max(1, F.w * F.h);                         // next to its fighter, not over it
      for (k = 0; k < bodies.length; k++) cost += 0.4 * overArea(q, bodies[k]) / (s * s);
      return { q: q, bad: bad, near: near, cost: cost };
    }
    /* a real overlap is the last resort; then a plate inside the 2 px margin; then the cost (distance, side, bodies) */
    function rank(r) { return (r.bad ? 1e6 + r.bad * 100 : 0) + (r.near ? 1e3 + r.near : 0) + r.cost; }
    function best(p, z, hard) {
      var top = null;
      cands(p.fig, z).forEach(function (q) { var r = score(q, p, hard); if (!top || rank(r) < rank(top)) top = r; });
      return top;
    }
    function one(p, hard) {
      if (!p || !p.size || !p.size.w) return null;
      if (p.avoid && p.avoid.length) hard = hard.concat(p.avoid);
      var full = best(p, p.size, hard), mini = p.mini && p.mini.w ? best(p, p.mini, hard) : null, pick = full;
      var fb = full.bad * 100 + full.near, mb = mini ? mini.bad * 100 + mini.near : 0;
      if (mini && ((fb && mb < fb) || (!fb && !mb && full.cost > PLATE.far && mini.cost + 0.4 < full.cost))) pick = mini;
      return { left: Math.round(pick.q.left), top: Math.round(pick.q.top), w: pick.q.w, h: pick.q.h, compact: pick === mini,
        below: pick.q.top > p.fig.top + p.fig.h / 2, bad: Math.round(pick.bad), near: Math.round(pick.near), rank: rank(pick) };
    }
    function run(order) {
      var hard = raw0.slice(), res = [], tot = 0;
      order.forEach(function (i) { var r = one(P[i], hard); res[i] = r || null; if (r) { hard.push({ left: r.left, top: r.top, w: r.w, h: r.h }); tot += r.rank; } });
      return { res: res, tot: tot };
    }
    var A = run([0, 1]), B = (P || []).length > 1 ? run([1, 0]) : null, out = B && B.tot < A.tot ? B.res : A.res;
    return out.map(function (r) { if (r) delete r.rank; return r; });
  }
  /** the plate's laid-out size, rounded up (getBoundingClientRect: fractional px; the plate is not transformed yet) */
  function sizeOf(el) { var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null; return r && r.width ? { w: Math.ceil(r.width), h: Math.ceil(r.height) } : (el.offsetWidth ? { w: el.offsetWidth + 1, h: el.offsetHeight + 1 } : null); }
  function plates(f, P, dA, dD, spots, big, totals, faces, fast) {
    if (!P || !spots || !spots[0] || !spots[1]) return;
    var V = F.V, s = S(), Wd = W(), els = [], rows = [[P.att, dA, 'att', f.attId], [P.def, dD, 'def', f.defId]];
    dA.classList.add('sm'); dD.classList.add('sm');
    rows.forEach(function (r) {
      var pl = r[0]; if (!pl || !pl.name) { els.push(null); return; }
      var el = h('div.ff-plate.' + (pl.tier || 'common'), { 'data-testid': 'ff-plate', 'data-tier': pl.tier || 'common', 'data-who': r[2], 'data-team': r[1].dataset.team || '' },
        h('b.ff-plate-n', {}, pl.name), h('span.ff-plate-sep', {}, ' · '), h('span.ff-plate-p', {}, pl.power || T('sg.plate.power', { n: pl.n })), h('span.ff-plate-v', {}, String(pl.n)));
      el.style.maxWidth = Math.round(Math.min(Wd * 0.46, s * 2.7)) + 'px';
      V.fxLayer.appendChild(el); f.els.push(el); els.push(el);
      f.plateEls = f.plateEls || {}; f.plateEls[r[2]] = el;
      bindPlate(el, f, r[2], pl, totals, faces);
    });
    // geometry (board px): every unit's figure and head, the dice of every live fight, the plates of other fights still up
    var heads = [], bodies = [], figs = {};
    Object.keys(V.units || {}).forEach(function (id) {
      var u = V.units[id]; if (!u || !u.sqName || (u.el && u.el.classList && (u.el.classList.contains('ghost') || u.el.classList.contains('gone')))) return;
      var xy = V.xy(u.sqName), st = u.el && u.el.style, k = st ? parseFloat(st.getPropertyValue('--k')) : NaN, kw = st ? parseFloat(st.getPropertyValue('--kw')) : NaN;
      var fr = figRects(xy.x, xy.y, s, isNaN(k) ? 1.1 : k, isNaN(kw) ? 1.2 : kw);
      figs[id] = fr.fig; heads.push(fr.head); bodies.push(fr.fig);
      // a unit still dropping in (or walking) that is not in this fight: keep clear of the air above its square too
      var moving = id !== f.attId && id !== f.defId && ((f.air && f.air.indexOf(id) >= 0) || (u.fig && u.fig.getAnimations && u.fig.getAnimations().some(function (an) { return an.playState === 'running'; })));
      if (moving) heads.push({ left: fr.head.left, top: fr.head.top - s * 1.3, w: fr.head.w, h: fr.head.h + s * 1.3 });
    });
    var dz = Math.max(dA.offsetWidth || 0, Math.round(s * 0.46)) * 1.3 + 4, dice = [];
    liveDice().forEach(function (p) { if (p) dice.push({ left: p.x - dz / 2, top: p.y - dz / 2, w: dz, h: dz }); });
    var avoid = Array.prototype.filter.call(V.fxLayer.querySelectorAll('.ff-plate'), function (x) { return els.indexOf(x) < 0; }).map(function (x) {
      return { left: parseFloat(x.style.left) || 0, top: parseFloat(x.style.top) || 0, w: x.offsetWidth, h: x.offsetHeight };
    });
    F.bubbles.forEach(function (b) { if (b.rect && !b.gone) avoid.push({ left: b.rect.x, top: b.rect.y, w: b.rect.w, h: b.rect.h }); });   // V7: a speech bubble up keeps its spot
    var P2 = rows.map(function (r, i) {
      var el = els[i]; if (!el) return null;
      var fig = figs[r[3]] || (function () { var a = anchorOf(r[3]) || { x: spots[i].x, y: spots[i].y + s * 0.4 }; return figRects(a.x - s / 2, a.y, s, 1.1, 1.2).fig; })();
      var size = sizeOf(el) || { w: Math.round(s * 2), h: 30 };
      el.classList.add('compact');
      var mini = sizeOf(el) || { w: Math.round(s * 1.8), h: 18 };
      el.classList.remove('compact');
      return { fig: fig, size: size, mini: mini, opp: null };
    });
    [0, 1].forEach(function (i) { var o2 = P2[1 - i] ? P2[1 - i].fig : figs[rows[1 - i][3]]; if (P2[i] && o2) P2[i].opp = { x: o2.left + o2.w / 2, y: o2.top + o2.h / 2 }; });
    // the beaten fighter is knocked back (K.O.: it falls) away from the winner, at the result beat: its own plate fades then,
    // the winner's plate keeps clear of that zone
    var lose = f.winner === 'att' ? 1 : 0, win = 1 - lose, lf = P2[lose] ? P2[lose].fig : figs[rows[lose][3]];
    if (P2[win] && lf && P2[win].opp) {
      var dead = (f.kind === 'ko' && lose === 1) || (f.kind === 'backfire' && f.killedAtt && lose === 0);
      var wc = { x: P2[win].fig.left + P2[win].fig.w / 2, y: P2[win].fig.top + P2[win].fig.h / 2 }, lc = P2[win].opp;
      var vx = lc.x - wc.x, vy = lc.y - wc.y, vl = Math.sqrt(vx * vx + vy * vy) || 1, m = s * (dead ? 0.9 : 0.4);
      var mx = vx / vl * m, my = vy / vl * m;
      P2[win].avoid = [{ left: Math.min(lf.left, lf.left + mx) - (dead ? s * 0.3 : 0), top: Math.min(lf.top, lf.top + my), w: lf.w + Math.abs(mx) + (dead ? s * 0.6 : 0), h: lf.h + Math.abs(my) }];
    }
    var pos = platePlace(P2, { W: Wd, H: Hgt(), s: s, heads: heads, bodies: bodies, dice: dice, avoid: avoid });
    els.forEach(function (el, i) {
      if (!el || !pos[i]) return;
      el.style.left = pos[i].left + 'px'; el.style.top = pos[i].top + 'px';
      if (pos[i].compact) el.classList.add('compact');
      if (pos[i].below) el.classList.add('below');
      if (!fast) anim(el, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });   // never larger than its laid-out box
    });
    if (rows.some(function (r) { return r[0] && r[0].tier === 'legendary'; })) snd('perfect');
    plateGuard(els);
  }
  /** while a fight's plates are up, every frame: a fighter whose head reaches a plate (a recoil, a move-in, a tower's shot,
      anything the placement could not foresee; its next frame extrapolated too) makes that plate go at once */
  function plateGuard(els) {
    if (typeof requestAnimationFrame !== 'function') return;
    var live = (els || []).filter(Boolean), prev = {};
    function tick() {
      live = live.filter(function (el) { return !el._gone && el.isConnected !== false && el.getBoundingClientRect; });
      var V = F.V; if (!live.length || !V || !V.units) return;
      var hs = [];
      Object.keys(V.units).forEach(function (id) {
        var u = V.units[id], fg = u && (u.fig || (u.el && u.el.querySelector ? u.el.querySelector('.u-fig') : null));
        if (!fg || !fg.getBoundingClientRect || (u.el && u.el.classList && u.el.classList.contains('ghost'))) return;
        var r = fg.getBoundingClientRect(); if (!r.width) return;
        var hd = { left: r.left + r.width * 0.2 - 1, top: r.top - 1, w: r.width * 0.6 + 2, h: r.height * 0.55 + 2 }, p = prev[id];
        prev[id] = hd; hs.push(hd);
        if (p && (p.left !== hd.left || p.top !== hd.top)) hs.push({ left: hd.left + (hd.left - p.left) * 2, top: hd.top + (hd.top - p.top) * 2, w: hd.w, h: hd.h });
      });
      live.forEach(function (el) {
        var b = el.getBoundingClientRect(), r = { left: b.left, top: b.top, w: b.width, h: b.height };
        if (hs.some(function (hd) { return overArea(r, hd) > 0; })) fadeOut([el], 0, true);
      });
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  /** a long press on a plate: «к20 12 +2 = 14 · сильный приём (Башня)» under it for 2.6 s (it outlives the fight's fade) */
  function bindPlate(el, f, who, pl, totals, faces) {
    var tm = 0;
    function stop(e) { if (e) e.stopPropagation(); }
    el.addEventListener('pointerdown', function (e) { stop(e); clearTimeout(tm); tm = setTimeout(function () { plateRaw(el, f, who, pl, totals, faces); }, PLATE.holdMs); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { el.addEventListener(k, function (e) { if (k === 'pointerup') stop(e); clearTimeout(tm); }); });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); plateRaw(el, f, who, pl, totals, faces); });
  }
  function plateRawText(f, who, pl, totals, faces) {
    var face = faces ? faces[who === 'att' ? 0 : 1] : null, mod = (f.mods && f.mods[who]) || 0, n = totals ? totals[who] : pl.n;
    var names = ((f.lines && f.lines[who]) || []).filter(function (l) { return l && l.value; }).map(function (l) {
      var k = 'sg.line.' + (l.kind || ''), nm = (BC.i18n && BC.i18n.has && BC.i18n.has(k)) ? T(k) : '';
      return nm ? nm + ' ' + (l.value > 0 ? '+' : '−') + Math.abs(l.value) : '';
    }).filter(Boolean);
    var txt = T('sg.plate.raw', { face: face == null ? '?' : face, mod: mod ? (mod > 0 ? '+' : '−') + Math.abs(mod) : '+0', n: n, tier: T('sg.tier.' + (pl.tier || 'common')) });
    return names.length ? txt + ' · ' + names.join(', ') : txt;
  }
  function plateRaw(el, f, who, pl, totals, faces) {
    if (!dom()) return;
    rm(F.rawEl);
    var r = h('div.ff-plate-raw.stroke-sm', { 'data-testid': 'ff-plate-raw', role: 'status' }, plateRawText(f, who, pl, totals, faces));
    var x = (parseFloat(el.style.left) || 0) + (el.offsetWidth || 0) / 2, y = (parseFloat(el.style.top) || 0) + (el.classList.contains('below') ? -4 : (el.offsetHeight || 0) + 4);
    r.style.left = Math.round(Math.max(60, Math.min(W() - 60, x))) + 'px'; r.style.top = Math.round(y) + 'px';
    if (el.classList.contains('below')) r.classList.add('up');
    F.V.overlay.appendChild(r); F.rawEl = r;
    try { A().haptic && A().haptic('light'); } catch (e) { /* no vibration */ }
    setTimeout(function () { if (F.rawEl === r) { rm(r); F.rawEl = null; } }, PLATE.rawMs);
  }

  // ---------------------------------------------------------------- score fly, crowns, floats
  function crownEl(side) {
    try {
      if (F.o.crown) { var c = F.o.crown(side); if (c) return c; }
      if (F.o.hud && F.o.hud.scoreTarget) { var t = F.o.hud.scoreTarget(side); if (t) return t; }
      if (BC.match && BC.match.view && BC.match.view.scoreTarget) { var m = BC.match.view.scoreTarget(side); if (m) return m; }
    } catch (e) { /* no HUD */ }
    return typeof document !== 'undefined' ? document.querySelector('[data-ff-crown="' + side + '"]') : null;
  }
  /** "+1" flies from the square into the side's crown (500 ms, ease-in) and the crown bumps (gold yours, red theirs) */
  function scoreFly(fromSq, side) {
    if (!dom() || (side !== 'p1' && side !== 'p2')) return false;
    var sr = F.V.sqClientRect ? F.V.sqClientRect(fromSq) : null, cel = crownEl(side);
    if (!sr) return false;
    var mine = side === bottom();
    var fl = h('div.ff-fly.stroke' + (mine ? '.mine' : '.foe'), { 'data-testid': 'ff-fly', 'aria-hidden': 'true' }, '+1');
    var x0 = sr.left + sr.width / 2, y0 = sr.top + sr.height * 0.3;
    fl.style.left = x0 + 'px'; fl.style.top = y0 + 'px';
    document.body.appendChild(fl);
    var big = 1 + 0.2 * Math.max(0, ((F.ko[side] || []).length || 1) - 1);
    var done = function () {
      rm(fl);
      if (cel && cel.animate) anim(cel, [{ transform: 'scale(1)' }, { transform: 'scale(1.2)', filter: mine ? 'drop-shadow(0 0 6px #FFC93C)' : 'drop-shadow(0 0 6px #ff3b3b)' }, { transform: 'scale(1)' }], { duration: 150 * 2 });
      snd('crown');
    };
    if (!cel || reduced()) {
      anim(fl, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(' + big + ')' }, { opacity: 1, offset: 0.2 }, { opacity: 0, transform: 'translate(-50%,-90%) scale(' + big + ')' }], { duration: 500, fill: 'forwards' });
      setTimeout(done, 500);
      return true;
    }
    var cr = cel.getBoundingClientRect(), dx = cr.left + cr.width / 2 - x0, dy = cr.top + cr.height / 2 - y0;
    var a = anim(fl, [{ transform: 'translate(-50%,-50%) scale(' + big + ')', opacity: 1 },
      { transform: 'translate(calc(-50% + ' + dx * 0.35 + 'px), calc(-50% + ' + (dy * 0.35 - 30) + 'px)) scale(' + big * 1.1 + ')', opacity: 1, offset: 0.35 },
      { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(.7)', opacity: 0.9 }], { duration: 500, easing: 'ease-in', fill: 'forwards' });
    if (a) a.onfinish = done; else setTimeout(done, 500);
    setTimeout(function () { rm(fl); }, 900);
    return true;
  }
  /** a short word rising over a piece or a square (−1 ❤, +1 ❤, ⛓ …) */
  function float(k, text, cls) {
    if (!dom() || !text) return false;
    var a = anchorOf(k); if (!a) return false;
    word(text, cls || 'info', a.x, a.y + S() * 0.1, 750, 24);
    return true;
  }

  // ---------------------------------------------------------------- banners (one at a time) and the countdown
  function showBanner(it) {
    if (!dom()) { finishBanner(it); return; }
    rm(F.bannerEl);
    var el = h('div.ff-banner.stroke' + (it.cls ? '.' + it.cls : ''), { 'data-testid': 'ff-banner', 'data-key': it.key, role: 'status', 'aria-live': 'polite' }, it.text);
    F.V.overlay.appendChild(el); F.bannerEl = el;
    var ms = it.ms || 1000;
    if (reduced()) anim(el, [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
    else anim(el, [{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.15 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.85 }, { transform: 'translate(-50%,-50%) scale(1.04)', opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
    if (it.cue) snd(it.cue);
    haptic(20);
    it.timer = setTimeout(function () { if (F.bannerEl === el) { rm(el); F.bannerEl = null; } finishBanner(it); }, ms);
  }
  function finishBanner(it) {
    if (it.res) { it.res(); it.res = null; }
    var r = F.banners.done(now());
    (r.dropped || []).forEach(function (d) { if (d.res) { d.res(); d.res = null; } });
    if (r.next) showBanner(r.next);
  }
  var BANNER_CUE = { double: 'phaseMayhem', ot: 'stamp', kingFalls: 'banner', time: 'timeUp', value: 'timeUp', wave: 'dust', super: null, streak2: 'crown', streak3: 'crown', streak4: 'crown', duel: 'banner' };
  /** banner(key, vars, {pri, ms, text}) → Promise (resolves when it ends or is dropped) */
  function banner(key, vars, o) {
    o = o || {};
    if (!dom()) return Promise.resolve(false);
    var text = o.text || (key === 'count' ? String(vars && vars.n != null ? vars.n : '') : T('ff.b.' + key, vars || {}));
    return new Promise(function (res) {
      var it = { key: key, text: text, pri: o.pri, ms: o.ms, cue: o.cue !== undefined ? o.cue : BANNER_CUE[key], cls: o.cls || key, res: res };
      var r = F.banners.push(it, now());
      if (r === 'show') showBanner(it);
      else if (r === 'preempt') { if (F.bannerEl) { rm(F.bannerEl); F.bannerEl = null; } showBanner(it); }
      if (key === 'ot') snd('heat');
      if (key === 'streak4') shakeNow(3, 140);
    });
  }
  /** 3 · 2 · 1 · Fight! (≈ 1.5 s + the go word); resolves when "Fight!" is up */
  function countdown(n) {
    if (!dom()) return Promise.resolve(false);
    n = n || 3;
    var chain = Promise.resolve();
    for (var i = n; i >= 1; i--) (function (x) { chain = chain.then(function () { return banner('count', { n: x }, { ms: 500, cue: 'clockTick', cls: 'count' }); }); })(i);
    return chain.then(function () { banner('count', null, { text: T('ff.go'), ms: 700, cue: 'tapReady', cls: 'count go' }); return true; });
  }
  /** the last 10 s: a faint centre number with a tick */
  function tick(n) {
    if (!dom() || n == null) return false;
    rm(F.tickEl);
    var el = h('div.ff-tick.stroke', { 'aria-hidden': 'true' }, String(n));
    F.V.overlay.appendChild(el); F.tickEl = el;
    anim(el, [{ opacity: 0.4, transform: 'translate(-50%,-50%) scale(1.15)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 900, fill: 'forwards' });
    snd('clockTick', { last: n <= 3 });
    setTimeout(function () { if (F.tickEl === el) { rm(el); F.tickEl = null; } }, 950);
    return true;
  }
  var EMO = { gg: '👍', haha: '😂', wow: '😮', bring: '😤' };
  /** an emote bubble over the side's King (1.5 s; never counted in the quip cap) */
  function emote(side, key, anchorId) {
    if (!dom() || !EMO[key]) return false;
    var id = anchorId || kingId(side); if (!id) return false;
    snd('tap');
    return quip(id, T('ff.emote.' + key), { emote: true, icon: EMO[key], ms: 1500, side: side, kind: 'emote' });
  }
  function kingId(side) {
    var s = F.V && F.V.state, id = null;
    if (s && s.board) s.board.forEach(function (p) { if (p && p.cls === 'K' && p.side === side) id = p.id; });
    return id;
  }
  /** a King lost a ❤: the hearts crack, a gold grace shield for graceMs, the peril cue, a haptic */
  function kingHit(side, hp, ms, id) {
    if (!dom()) return false;
    id = id || kingId(side); if (!id) return false;
    var hw = F.V.unitHpw ? F.V.unitHpw(id) : null;
    if (hw) { hw.classList.add('ff-crack'); setTimeout(function () { hw.classList.remove('ff-crack'); }, 700); }
    snd('peril');
    haptic(side === bottom() ? [60, 40, 60] : 40, true);
    if (ms > 0) {
      var a = anchorOf(id);
      if (a) {
        rm(F.grace[side]);
        var g = h('div.ff-grace', { 'data-testid': 'ff-grace' });
        g.style.left = (a.x - S() / 2) + 'px'; g.style.top = a.y + 'px'; g.style.width = g.style.height = S() + 'px';
        F.V.fxLayer.appendChild(g); F.grace[side] = g;
        setTimeout(function () { if (F.grace[side] === g) { rm(g); F.grace[side] = null; } }, ms);
      }
    }
    void hp;
    return true;
  }
  /** the threat telegraph: a red «!» over the target and, from the attacker, a short light flash of the lane it would cross
      plus a light dark-red target square (THREAT_MS; no line) */
  var THREAT_MS = 700;
  function threat(targetId, attId, on) {
    if (!dom()) return false;
    var cur = F.threats[targetId];
    if (!on) { if (cur) { rm(cur); delete F.threats[targetId]; } return true; }
    var a = anchorOf(targetId); if (!a) return false;
    if (!cur) { cur = h('div.ff-threat.stroke-sm', { 'data-testid': 'ff-threat' }, '!'); F.V.fxLayer.appendChild(cur); F.threats[targetId] = cur; }
    cur.style.left = a.x + 'px'; cur.style.top = (a.y - S() * 0.2) + 'px';
    var b = attId ? anchorOf(attId) : null;
    if (b && b.sq !== a.sq) {
      var old = F.thrLanes[targetId]; if (old) { clearTimeout(old.t); old.els.forEach(rm); }
      var ap = pieceOf(attId), tgtBusy = laneTaken(a.sq, null);
      var ln = drawLane({ from: b.sq, to: a.sq, cls: ap ? ap.cls : null, team: teamOf(ap ? ap.side : null), self: null, kind: 'threat' });
      if (tgtBusy && ln.tgt) { rm(ln.tgt); ln.tgt = null; }        // a live fight's dark red already sits there
      var els = [ln.from, ln.tgt].concat(ln.lane).filter(Boolean), rec = { els: els };
      els.forEach(function (el) { el.style.animationDuration = THREAT_MS + 'ms'; });
      rec.t = setTimeout(function () { els.forEach(rm); if (F.thrLanes[targetId] === rec) delete F.thrLanes[targetId]; }, THREAT_MS + 60);
      F.thrLanes[targetId] = rec;
    }
    return true;
  }
  function shake(px, ms) { return shakeNow(px, ms || 120); }
  /** a kill streak: 2 → a small toast by your crown (none for the enemy), 3 → Triple kill!, 4+ → Rampage! (+ a 3 px shake) */
  function streak(side, n) {
    if (!dom() || n < 2) return false;
    var mine = side === bottom();
    if (n === 2) {
      if (!mine) return false;
      var cel = crownEl(side), r = cel && cel.getBoundingClientRect ? cel.getBoundingClientRect() : null;
      var t = h('div.ff-toast.stroke-sm', { 'data-testid': 'ff-streak' }, T('ff.b.streak2'));
      document.body.appendChild(t);
      // beside my crown, on the free side of the score row (never over the enemy strip under it)
      var tx = 'translate(-50%,0)', row = F.mode === 'rt' && document.querySelector('.rt-foe'), rr = row && row.getBoundingClientRect ? row.getBoundingClientRect() : null;
      if (rr && rr.width > 0) {                                      // real time: the free right end of the enemy-card row (never over a label)
        t.style.left = (rr.right - 4) + 'px'; t.style.top = (rr.top + rr.height / 2) + 'px'; tx = 'translate(-100%,-50%)';
      } else if (r) {
        var tw = t.offsetWidth || 100;
        if (r.left - 8 - tw >= 4) { t.style.left = (r.left - 8) + 'px'; t.style.top = (r.top + r.height / 2) + 'px'; tx = 'translate(-100%,-50%)'; }
        else { t.style.left = (r.left + r.width / 2) + 'px'; t.style.top = Math.max(4, r.top - 4) + 'px'; tx = 'translate(-50%,-100%)'; }
      } else { t.style.left = '50%'; t.style.top = '20%'; }
      anim(t, [{ opacity: 0, transform: tx + ' scale(.8)' }, { opacity: 1, transform: tx + ' scale(1)', offset: 0.15 }, { opacity: 1, transform: tx, offset: 0.8 }, { opacity: 0, transform: tx }], { duration: 1200, fill: 'forwards' });
      setTimeout(function () { rm(t); }, 1250);
      snd('crown');
      return true;
    }
    banner(n >= 4 ? 'streak4' : 'streak3', null, { cls: 'streak' + (mine ? ' mine' : ' foe') });
    return true;
  }

  // ---------------------------------------------------------------- cards on the board: spells and drops
  var CAST_CUE = { volley: 'spellCast', fireball: 'crit', heal: 'heal', bind: 'shield', charge: 'charge', hunt: 'select', wall: 'shield', super: 'superArm' };
  /** cast(ev): rtCast {side, card, sq (the centre), tiles, hits:[{id, sq, effect, dmg, killed, face}]} → Promise (≈ 700 ms) */
  function cast(ev) {
    if (!dom() || !ev) return Promise.resolve(false);
    var tiles = [], tm = teamOf(ev.side);
    // a spell K.O.: the victim's sprite is held (busyIds) until its own fade has played, then the board lets it go
    var held = (ev.hits || []).filter(function (x) { return x.killed && x.id; }).map(function (x) { return x.id; });
    if (held.length) {
      var hd = { ids: held }; F.holds.push(hd);
      setTimeout(function () { F.holds = F.holds.filter(function (x) { return x !== hd; }); if (F.V && F.V.state && F.V.setState) { try { F.V.setState(F.V.state, { hold: busyIds() }); } catch (e) { /* gone */ } } }, reduced() ? 420 : 760);
    }
    snd('whoosh'); if (CAST_CUE[ev.card]) snd(CAST_CUE[ev.card]);
    if (ev.card === 'hunt') setTimeout(function () { snd('select'); }, 120);
    haptic(10);
    (ev.tiles || []).forEach(function (sq, i) {
      var a = anchorOf(sq); if (!a) return;
      var t = h('div.ff-foot.' + (ev.card || 'spell'), { 'data-team': tm });
      t.style.left = (a.x - S() / 2) + 'px'; t.style.top = a.y + 'px'; t.style.width = t.style.height = S() + 'px';
      t.style.animationDelay = (reduced() ? 0 : i * 18) + 'ms';
      F.V.fxLayer.appendChild(t); tiles.push(t);
    });
    if (ev.card === 'fireball') { var c = anchorOf(ev.sq != null ? ev.sq : ev.at); if (c) sparks(c.x, c.y + S() * 0.5, 10, 'gold'); shakeNow(2, 100); }
    var hits = ev.hits || [], minis = [];
    hits.forEach(function (x) {
      if (ev.card === 'volley' && x.face != null) {                  // a mini d20 over each target for 300 ms
        var a = anchorOf(x.sq || x.id); if (!a) return;
        var d = dieEl(tm, false, 'mini'); d._face.textContent = String(x.face); d.classList.add('landed');
        putAt(d, a.x, a.y - S() * 0.25); F.V.fxLayer.appendChild(d); minis.push(d);
      }
    });
    if (minis.length) setTimeout(function () { minis.forEach(function (d) { give('die', d); }); }, 300);
    return new Promise(function (res) {
      setTimeout(function () {
        hits.forEach(function (x) {
          var a = anchorOf(x.sq || x.id); if (!a) return;
          if (x.effect === 'heal') float(x.sq || x.id, '+' + (x.dmg || 1) + ' ❤', 'heal');
          else if (x.effect === 'bind') float(x.sq || x.id, '⛓', 'bind');
          else if (x.dmg) float(x.sq || x.id, T('ff.dmg', { n: x.dmg }), 'dmg');
          if (x.killed) { puff(a.x, a.y + S() * 0.55); var fg = figOf(x.id); if (fg) anim(fg, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }); scoreFly(x.sq, ev.side); snd('ko'); haptic(30, true); }
          else if (x.dmg && F.V.syncUnit) F.V.syncUnit(x.id);
        });
        if (F.V.syncUnit) hits.forEach(function (x) { if (!x.killed) F.V.syncUnit(x.id); });
      }, reduced() ? 0 : 320);
      setTimeout(function () { tiles.forEach(rm); res(true); }, reduced() ? 400 : 720);
    });
  }
  /** drop(ev): rtDrop {side, cls, to, id, landMs} — the piece falls from above, a dust ring for 250 ms */
  function drop(ev) {
    if (!dom() || !ev) return false;
    var a = anchorOf(ev.to); if (!a) return false;
    snd('dust');
    var ring = h('div.ff-dust', { 'data-team': teamOf(ev.side) });
    putAt(ring, a.x, a.y + S() * 0.82); F.V.fxLayer.appendChild(ring);
    setTimeout(function () { rm(ring); }, 300);
    var go = function () {
      var fg = ev.id ? figOf(ev.id) : null;
      if (fg && !reduced()) anim(fg, [{ transform: 'translateY(' + (-S() * 1.2) + 'px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1, offset: 0.7 }, { transform: 'translateY(0) scale(1.08,.9)' }, { transform: 'none' }],
        { duration: 300, easing: 'ease-in' });
      if (ev.cls === 'Q') { var g = h('div.ff-grace.queen'); g.style.left = (a.x - S() / 2) + 'px'; g.style.top = a.y + 'px'; g.style.width = g.style.height = S() + 'px'; F.V.fxLayer.appendChild(g); setTimeout(function () { rm(g); }, 600); }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else go();
    return true;
  }

  // ---------------------------------------------------------------- Classic extras: Recruit and the King's Duel on the board
  /** recruit(ev): the same two dice over the recruiter and the target; «Joins!» / «Caught!» (a backfire: −1 ❤ on the recruiter) */
  function recruit(ev, o) {
    o = o || {};
    if (!dom() || !ev) return Promise.resolve(false);
    var k = o.speedK != null ? o.speedK : (function () { try { return A().speedK(); } catch (e) { return 1; } })();
    if (!(k > 0)) return Promise.resolve(false);
    var f = { fightId: 'rc' + (++SEQ), attId: ev.attId, defId: ev.defId, els: [], spots: [], tumbling: true };
    var aA = anchorOf(ev.attId) || anchorOf(ev.from), aD = anchorOf(ev.defId) || anchorOf(ev.to);
    if (!aA || !aD) return Promise.resolve(false);
    F.fights.push(f);
    var tmA = teamOf(ev.side), tmD = teamOf(sideOfPiece(ev.defId, ev.side === 'p1' ? 'p2' : 'p1'));
    var spots = placeDice([dieSpot(aA), dieSpot(aD)], liveDice(), { sq: S(), size: Math.round(S() * DIE_K), W: W(), H: Hgt() }); f.spots = spots;
    var dA = dieEl(tmA, false, 'att'), dD = dieEl(tmD, false, 'def');
    putAt(dA, spots[0].x, spots[0].y); putAt(dD, spots[1].x, spots[1].y);
    F.V.fxLayer.appendChild(dA); F.V.fxLayer.appendChild(dD); f.els.push(dA, dD);
    var rp = pieceOf(ev.attId), rl = drawLane({ from: ev.from || aA.sq, to: ev.to || aD.sq, cls: rp ? rp.cls : null, team: tmA, self: f, kind: 'recruit' });
    f.fromSq = ev.from || aA.sq; f.tgtSq = ev.to || aD.sq; f.laneSqs = rl.sqs;
    [rl.from, rl.tgt].concat(rl.lane).forEach(function (e) { if (e) f.els.push(e); });
    var rmo = reduced(), t = timeline('classic', rmo), faces = ev.faces || [10, 10], tot = ev.totals || { att: faces[0], def: faces[1] };
    var sc = Sched(Math.max(0.1, k), 0), spin = null;
    sc.at(0, function (fast) {
      snd('dieThrow');
      if (!rmo && !fast) { var n = 0; spin = setInterval(function () { n++; dA._face.textContent = String(1 + ((faces[0] + n * 7) % 20)); dD._face.textContent = String(1 + ((faces[1] + n * 13) % 20)); }, Math.round(SPIN_MS * Math.min(1, k))); }
    });
    sc.at(t.faces, function () { if (spin) clearInterval(spin); spin = null; f.tumbling = false; dA._face.textContent = String(faces[0]); dD._face.textContent = String(faces[1]); dA.classList.add('landed'); dD.classList.add('landed'); snd('dieSettle'); });
    sc.at(t.totals, function () {
      dA._tot.textContent = String(tot.att); dD._tot.textContent = String(tot.def); dA.classList.add('tot'); dD.classList.add('tot');
      (ev.ok ? dA : dD).classList.add('win'); (ev.ok ? dD : dA).classList.add('lose');
    });
    sc.at(t.result, function (fast) {
      f.laneOff = true; fadeOut([rl.from].concat(rl.lane), Math.round(320 * Math.min(1, k)), fast);
      if (ev.ok) { word(T('ff.joins'), 'joins', aD.x, aD.y + S() * 0.1, 900, 12); snd('crown'); if (F.V.flash) F.V.flash(ev.defId); }
      else if (ev.band === 'backfire') { word(T('ff.dmg', { n: ev.dmgAtt || 1 }), 'dmg', aA.x, aA.y, 800, 24); snd('riposte'); }
      else { word(T('ff.caught'), 'miss', aD.x, aD.y + S() * 0.1, 800, 12); snd('whiff'); }
    });
    sc.at(t.fade, function () { f.diceGone = true; f.els.forEach(function (el) { if (el._gone) return; anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }); }); });
    var offTap = null;
    if (typeof document !== 'undefined') { var onTap = function () { sc.skipTo(t.result, t.end); }; document.addEventListener('pointerdown', onTap, true); offTap = function () { document.removeEventListener('pointerdown', onTap, true); }; }
    return sc.run(t.end).then(function () { if (spin) clearInterval(spin); if (offTap) offTap(); release(f, false); return true; });
  }
  /** duel(du, o): the King's Duel at 0:00 — two dice over the two Kings (the deciding throw + each side's bonus). V5b: the dice
      tumble 1.5× longer (600 → 900 ms), the totals at 1150, gone at DUEL_T.end (1.7 s; the real-time screen's ending waits
      2.7 s: the 1 s «Time!» banner + this) */
  function duel(du, o) {
    o = o || {};
    if (!dom() || !du || !du.rolls || !du.rolls.length) return Promise.resolve(false);
    var st = o.state || F.V.state, k1 = null, k2 = null;
    (st && st.board || []).forEach(function (p) { if (p && p.cls === 'K') { if (p.side === 'p1') k1 = p.id; else if (p.side === 'p2') k2 = p.id; } });
    var a1 = k1 ? anchorOf(k1) : null, a2 = k2 ? anchorOf(k2) : null;
    if (!a1 || !a2) return Promise.resolve(false);
    banner('duel');
    var last = du.rolls[du.rolls.length - 1], b = du.bonus || { p1: 0, p2: 0 };
    var spots = placeDice([dieSpot(a1, true), dieSpot(a2, true)], [], { sq: S(), size: Math.round(S() * 0.8), W: W(), H: Hgt() });
    var d1 = dieEl(teamOf('p1', st), true, 'att'), d2 = dieEl(teamOf('p2', st), true, 'def'), els = [d1, d2];
    putAt(d1, spots[0].x, spots[0].y); putAt(d2, spots[1].x, spots[1].y);
    F.V.fxLayer.appendChild(d1); F.V.fxLayer.appendChild(d2);
    var rmo = reduced(), spin = null, n = 0;
    snd('dieThrow');
    if (!rmo) spin = setInterval(function () { n++; d1._face.textContent = String(1 + ((last.p1 + n * 7) % 20)); d2._face.textContent = String(1 + ((last.p2 + n * 13) % 20)); }, SPIN_MS);
    return new Promise(function (res) {
      setTimeout(function () { if (spin) clearInterval(spin); d1._face.textContent = String(last.p1); d2._face.textContent = String(last.p2); d1.classList.add('landed'); d2.classList.add('landed'); snd('dieSettle'); }, rmo ? 0 : DUEL_T.faces);
      setTimeout(function () {
        d1._tot.textContent = String(last.p1 + (b.p1 || 0)); d2._tot.textContent = String(last.p2 + (b.p2 || 0)); d1.classList.add('tot'); d2.classList.add('tot');
        (du.winner === 'p1' ? d1 : d2).classList.add('win'); (du.winner === 'p1' ? d2 : d1).classList.add('lose');
        snd('crown');
      }, rmo ? 150 : DUEL_T.totals);
      setTimeout(function () { els.forEach(function (d) { give('die', d); }); res(true); }, DUEL_T.end);
    });
  }

  // ---------------------------------------------------------------- lifecycle
  function busyIds() {
    var out = [];
    F.fights.forEach(function (f) { if (!f.released) { if (f.attId && out.indexOf(f.attId) < 0) out.push(f.attId); if (f.defId && out.indexOf(f.defId) < 0) out.push(f.defId); } });
    F.holds.forEach(function (hd) { hd.ids.forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); }); });
    return out;
  }
  /** plateDodge(id, o) (V6 Siege): a unit that lands / arrives while plates are up (a drop is not one of the fight's beats):
      a live plate over its head (o.air: or over the air it drops through) fades at once — a plate never covers a fighter's
      head. Returns how many plates went. */
  function plateDodge(id, o) {
    o = o || {};
    var V = F.V; if (!V || !V.units || !dom()) return 0;
    var u = V.units[id]; if (!u || !u.sqName) return 0;
    var s = S(), xy = V.xy(u.sqName), st = u.el && u.el.style, k = st ? parseFloat(st.getPropertyValue('--k')) : NaN, kw = st ? parseFloat(st.getPropertyValue('--kw')) : NaN;
    var hd = figRects(xy.x, xy.y, s, isNaN(k) ? 1.1 : k, isNaN(kw) ? 1.2 : kw).head, n = 0;
    if (o.air) hd = { left: hd.left, top: hd.top - s * 1.3, w: hd.w, h: hd.h + s * 1.3 };
    F.fights.forEach(function (f) {
      if (!f.plateEls) return;
      ['att', 'def'].forEach(function (w) {
        var el = f.plateEls[w]; if (!el || el._gone) return;
        var r = { left: parseFloat(el.style.left) || 0, top: parseFloat(el.style.top) || 0, w: el.offsetWidth, h: el.offsetHeight };
        if (overArea(r, hd) > 0) { fadeOut([el], 0, true); n++; }
      });
    });
    return n;
  }
  /** hush(): every live bubble goes this frame (a panel such as the Treasure duel opens over the field) */
  function hush() { F.bubbles.slice().forEach(function (b) { dropBubble(b, true); }); }
  function clear() {
    F.fights.slice().forEach(function (f) { if (f.sched) f.sched.kill(); release(f, false); });
    F.fights = []; F.holds = [];
    F.bubbles.slice().forEach(function (b) { dropBubble(b); }); F.bubbles = []; F.qst = { live: [], lastAt: null, cool: {} };
    clearTimeout(F.talk.timer); F.talk = { until: null, bubs: [] }; F.kingSaid = {};
    F.banners.clear().forEach(function (it) { if (it.res) it.res(); });
    if (F.bannerEl) { rm(F.bannerEl); F.bannerEl = null; }
    Object.keys(F.threats).forEach(function (k) { rm(F.threats[k]); }); F.threats = {};
    Object.keys(F.thrLanes).forEach(function (k) { clearTimeout(F.thrLanes[k].t); F.thrLanes[k].els.forEach(rm); }); F.thrLanes = {};
    Object.keys(F.grace).forEach(function (k) { rm(F.grace[k]); }); F.grace = {};
    if (F.tickEl) { rm(F.tickEl); F.tickEl = null; }
    if (F.rawEl) { rm(F.rawEl); F.rawEl = null; }
    F.shakeG.reset(); if (F.sgate) F.sgate.reset();
    F.ko = { p1: [], p2: [] };
  }
  function attach(view, o) {
    o = o || {};
    if (F.V && F.V !== view) clear();
    F.V = view || null; F.o = o; F.mode = o.mode === 'rt' ? 'rt' : 'classic';
    return !!F.V;
  }
  function detach() { clear(); F.V = null; F.o = {}; }
  function attached() { return F.V; }

  return { field: {
    attach: attach, detach: detach, attached: attached, fight: fight, cast: cast, drop: drop, float: float, scoreFly: scoreFly,
    quip: quip, banner: banner, countdown: countdown, tick: tick, emote: emote, kingHit: kingHit, threat: threat, shake: shake, streak: streak,
    recruit: recruit, duel: duel, busyIds: busyIds, clear: clear, hush: hush, plateDodge: plateDodge, talkDeploy: talkDeploy, EMOTES: EMO,
    _: { F: function () { return F; }, timeline: timeline, placeDice: placeDice, quipGate: quipGate, bannerQueue: bannerQueue, shakeGate: shakeGate, soundGate: soundGate,
      norm: norm, quipPri: quipPri, bubblePlace: bubblePlace, rectsHit: rectsHit, streakRate: streakRate, BANNER_PRI: BANNER_PRI, QUIP: QUIP, lockMs: lockMs, RT_T: RT_T, CLASSIC_T: CLASSIC_T, RT_BASE: RT_BASE, SPIN_MS: SPIN_MS, DUEL_T: DUEL_T, THREAT_MS: THREAT_MS, laneSquares: laneSquares, isCompact: isCompact, POOL_MAX: POOL_MAX,
      platePlace: platePlace, figRects: figRects, plateRawText: plateRawText, PLATE: PLATE,
      TALK: TALK, talkPlan: talkPlan, talkGate: talkGate, talkPlace: talkPlace, headOf: headOf }
  } };
});
