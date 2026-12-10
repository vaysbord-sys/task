/* V8 «BASH BATTLE» art (js/art-treasure.js, BC.art8 v3 — OWNER-FIX-2 ADDENDUM 5/6: a single manual mode; only cannon (one
 * gunner) · archer · cavalry · infantry; castles/forts FLUSH on grass; no NPC guards / carts in the field lineup; team identity
 * = a small back-banner flag over the head (no visible pole); no ground plate under generals; status icons = chevrons / red
 * droplet / shield; price-split buy tiles). Every builder returns well-formed SVG — balanced tags, quoted attributes, escaped
 * text, no NaN / undefined, unique ids inside each string, and every url(#id) resolves inside the same string. Field fragments
 * are wrapped by overlay() and checked as a whole svg. No DOM. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require(path.join(__dirname, '..', 'js', 'art-treasure.js')).art8;

/* a tiny XML well-formedness checker: enough for the builders' output (no CDATA, no comments, no doctype).
   It tolerates nested <svg> (the buy tile embeds a figure svg). */
function wellFormed(str, label) {
  assert.equal(typeof str, 'string', label + ' returns a string');
  assert.ok(!/NaN|undefined|Infinity|\[object /.test(str), label + ': no NaN / undefined / Infinity / [object]');
  const re = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;
  const stack = [];
  let last = 0, m, first = null;
  while ((m = re.exec(str))) {
    const between = str.slice(last, m.index);
    assert.ok(!/[<>]/.test(between), label + ': stray angle bracket near …' + between.slice(-40));
    assert.ok(!/&(?!amp;|lt;|gt;|quot;|#\d+;)/.test(between), label + ': unescaped & in text');
    last = re.lastIndex;
    const [, close, name, attrs, self] = m;
    if (!first) first = name;
    const names = []; attrs.replace(/([\w:-]+)="/g, (_, n) => { names.push(n); return ''; });
    assert.equal(new Set(names).size, names.length, label + ': duplicate attribute on <' + name + '>');
    if (close) { assert.equal(stack.pop(), name, label + ': mismatched </' + name + '>'); }
    else if (!self) stack.push(name);
  }
  assert.ok(!/[<>]/.test(str.slice(last)), label + ': trailing garbage');
  assert.equal(stack.length, 0, label + ': unclosed ' + stack.join(','));
  const ids = []; str.replace(/\sid="([^"]+)"/g, (_, i) => { ids.push(i); return ''; });
  assert.equal(new Set(ids).size, ids.length, label + ': ids unique');
  str.replace(/url\(#([^)]+)\)/g, (_, i) => { assert.ok(ids.indexOf(i) >= 0, label + ': url(#' + i + ') defined in the same svg'); return ''; });
  return first;
}
function isSvg(str, label) {
  const root = wellFormed(str, label);
  assert.equal(root, 'svg', label + ' root is <svg>');
  assert.ok(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(str), label + ' carries the svg namespace');
  assert.ok(/viewBox="[-\d.]+ [-\d.]+ [\d.]+ [\d.]+"/.test(str), label + ' has a viewBox');
}
const RING = /<circle[^>]*fill="none"[^>]*stroke=/;

test('V8 art 1: field() is one valid svg (0 0 600 1000), 3 islands, 2 camps, both themes — no moat, no dashes, no island mound', () => {
  [{}, { theme: 'dusk' }, { grid: false }, { camps: { p1: { cracked: true }, p2: {} } }, { camps: false, islands: [] }].forEach((o, i) => {
    const s = A.field(o); isSvg(s, 'field#' + i);
    assert.ok(s.indexOf('viewBox="0 0 600 1000"') > 0);
  });
  const s = A.field();
  assert.equal((s.match(/class="tr8-island /g) || []).length, 3, 'three islands by default');
  assert.equal((s.match(/class="tr8-castle"/g) || []).length, 1, 'one big castle');
  assert.equal((s.match(/class="tr8-fort"/g) || []).length, 2, 'two small forts');
  assert.equal((s.match(/class="tr8-camp /g) || []).length, 2, 'two Camps');
  assert.ok(A.field({ theme: 'dusk' }).indexOf('tr8-dusk') > 0);
  assert.ok(A.field().indexOf('tr8-tiles') > 0 && A.field({ grid: false }).indexOf('tr8-tiles') < 0, 'faint tiles on by default, off on request');
  assert.ok(!/stroke-dasharray/.test(s), 'no dashed lines on the field');
  assert.ok(!/tr8-water|tr8-ripple|tr8-bank|tr8-band-edge/.test(s), 'no moat, no band edge');
  assert.ok(!/tr8-cliff/.test(s), 'ADDENDUM 5: castles/forts are flush — no island mound / earth rim');
  assert.ok(!RING.test(s), 'no stroked rings');
});

test('V8 art 2: unit tokens (cannon · archer · cavalry · infantry + general) × side × army are valid svg; full figures, no rings, no men badges', () => {
  const types = ['foot', 'archer', 'horse', 'cannon', 'general'];
  const armies = ['tokugawa', 'maurya', 'china'];
  types.forEach(type => ['p1', 'p2'].forEach(side => armies.forEach(army => {
    const o = { type, side, army, slot: type === 'general' ? 'K' : type === 'horse' ? 'N1' : type === 'cannon' ? 'B1' : 'P1',
      hp: 1, hpMax: 2, fight: true, gold: 2, rank: 3, wounded: true, defend: true, sel: true, free: true, fresh: true, dim: true,
      reload: true, angle: 20, label: 'A & B <hero>' };
    const s = A.token(o); isSvg(s, 'token ' + type + '/' + side + '/' + army);
    assert.ok(s.indexOf('data-type="' + type + '"') > 0);
    assert.ok(s.indexOf('aria-label="A &amp; B &lt;hero&gt;"') > 0, 'label escaped');
    assert.ok(/<image /.test(s), type + ': draws cutout art');
    assert.ok(!RING.test(s), type + ': no rings around the figure');
    assert.ok(!/stroke-dasharray/.test(s), type + ': no dashed rings');
    assert.ok(!/tr8-men|tr8-nb|tr8-sel-ring|tr8-free-ring|tr8-pbg/.test(s), type + ': no men badge, no portrait disc, no ring');
  })));
  types.forEach(t => assert.ok(A.token({ type: t }).indexOf('width="' + A.SIZE[t] + '"') > 0, t + ' default size'));
  isSvg(A.token(), 'token()');
  isSvg(A.token({ type: 'foot', hp: 99, hpMax: 40, fight: true }), 'token hp clamp');
  isSvg(A.token({ type: 'foot', hp: -3, hpMax: 0, fight: true }), 'token hp 0');
  // legacy builders (cart / guard) still produce valid svg for a clean partial merge, though the single mode no longer deploys them
  isSvg(A.token({ type: 'cart', side: 'p2', army: 'tokugawa' }), 'legacy cart');
  isSvg(A.guard({ island: 'big', n: 2 }), 'legacy guard');
});

test('V8 art 3: figures — riders mounted, p2 mirrored, ONE gunner, back-banner over the head, status icons, HP bar fight-only', () => {
  const prev = A.getBase();
  try {
    A.setBase('../');
    assert.ok(A.token({ army: 'china', slot: 'Q' }).indexOf('href="../assets/cut/china-queen.webp"') > 0);
    assert.ok(A.token({ type: 'archer', army: 'tokugawa' }).indexOf('href="../assets/cut/jp-archer.webp"') > 0, 'JP archer cutout');
    assert.ok(A.token({ type: 'archer', army: 'maurya' }).indexOf('href="../assets/cut/in-archer.webp"') > 0, 'IN archer cutout');
  } finally { A.setBase(prev); }
  ['N1', 'N2', 'Q', 'P4'].forEach(slot => {
    assert.ok(/jp-rider|jp-cavalry-shingen/.test(A.unitArt({ type: 'horse', army: 'tokugawa', slot })), 'JP horse rider for ' + slot);
    assert.ok(/in-elephant-rider|in-elephant\.webp/.test(A.unitArt({ type: 'horse', army: 'maurya', slot })), 'IN elephant rider for ' + slot);
  });
  assert.ok(!/rider|elephant|knight/.test(A.unitArt({ type: 'foot', army: 'maurya', slot: 'N1' })), 'foot never mounted');
  assert.ok(/scale\(-1 1\)/.test(A.token({ type: 'foot', side: 'p2', army: 'maurya', slot: 'P1' })), 'p2 figure mirrored');
  assert.ok(!/scale\(-1 1\)/.test(A.token({ type: 'foot', side: 'p1', army: 'tokugawa', slot: 'P1' })), 'p1 figure not mirrored');
  // ADDENDUM 6 back-banner: a small team flag over the head on every team unit (you blue / enemy red); none on NPC guards; the
  // pole is never drawn as a line rising above the figure
  ['foot', 'archer', 'horse', 'cannon', 'general'].forEach(t => {
    assert.ok(/tr8-headflag tr8-p1/.test(A.token({ type: t, side: 'p1', army: 'tokugawa', slot: t === 'general' ? 'K' : 'P1' })), t + ' p1 head flag');
    assert.ok(/tr8-headflag tr8-p2/.test(A.token({ type: t, side: 'p2', army: 'maurya', slot: t === 'general' ? 'K' : 'P1' })), t + ' p2 head flag');
  });
  assert.ok(!/tr8-headflag/.test(A.guard({ island: 'big', n: 2 })), 'NPC guards carry no head flag');
  // ONE gunner beside the barrel (ADDENDUM 2 §8), 0 when silenced
  assert.equal((A.token({ type: 'cannon', army: 'tokugawa', slot: 'B1' }).match(/<image /g) || []).length, 1, 'a crewed cannon shows ONE gunner');
  assert.equal((A.token({ type: 'cannon', gunner: false }).match(/<image /g) || []).length, 0, 'silenced: no gunner');
  // the TOKEN's own segment bar is fight-only (wounded at rest = a red droplet); ADDENDUM 27 C: the field screen adds its own
  // always-on thin HTML bar under every figure (tests/v8-treasure-life.test.js), so the token never draws a second one at rest
  assert.ok(A.token({ type: 'horse', hp: 2, hpMax: 2, fight: true }).indexOf('tr8-hp') < 0, 'no bar at full hp even in a fight');
  assert.ok(A.token({ type: 'horse', hp: 1, hpMax: 2, fight: true }).indexOf('tr8-hp') > 0, 'bar when wounded AND fighting');
  assert.ok(A.token({ type: 'horse', hp: 1, hpMax: 2 }).indexOf('tr8-hp') < 0, 'OWNER-FIX-2 #3: no HP bar at rest');
  assert.ok(A.token({ type: 'horse', hp: 1, hpMax: 2 }).indexOf('tr8-wound') > 0, 'wounded at rest = red droplet');
  assert.ok(A.token({ type: 'foot', wounded: true }).indexOf('tr8-wound') > 0, 'explicit wounded flag → droplet');
  assert.ok(A.token({ type: 'foot', rank: 3 }).indexOf('tr8-chev') > 0, 'rank → chevrons');
  assert.ok(A.token({ type: 'foot', rank: 0 }).indexOf('tr8-chev') < 0, 'no chevrons at rank 0');
  assert.ok(A.token({ type: 'foot', defend: true }).indexOf('tr8-def') > 0, 'defending → shield');
  const sel = A.token({ type: 'foot', sel: true });
  assert.ok(/is-sel/.test(sel) && /tr8-glow[^>]*opacity="1"/.test(sel), 'selection = lift class + light pool');
  Object.keys(A.CROP).forEach(k => assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', 'cut', k + '.webp')), k + '.webp exists'));
  [].concat(...Object.values(A.RIDER), Object.values(A.ARCHER), ...Object.values(A.CREW)).forEach(k => assert.ok(A.CROP[k], k + ' has a crop row'));
  assert.equal(A.artFor('tokugawa', 'N1'), 'assets/cut/jp-rider.webp');
  assert.equal(A.culture('tokugawa'), 'jp'); assert.equal(A.culture('maurya'), 'in'); assert.equal(A.culture('china'), 'cn');
  const c1 = A.campSpot('p1'), c2 = A.campSpot('p2'); assert.ok(c1.y < 100 && c2.y > 900 && c1.x === 300);
});

test('V8 art 4: field-space FX (paths, ticks, aim, reticle, impacts, flags, flush islands, camps) are valid inside overlay()', () => {
  const frags = {
    path: A.path({ points: [{ x: 300, y: 170 }, { x: 300, y: 400 }, { x: 200, y: 600 }], reach: 110, side: 'p1' }),
    pathAttack: A.path({ points: [{ x: 300, y: 170 }, { x: 300, y: 395 }], reach: 70, attack: true }),
    pathCarry: A.path({ points: [{ x: 150, y: 300 }, { x: 150, y: 150 }], reach: 150, carry: true }),
    pathGhost: A.path({ points: [{ x: 300, y: 760 }, { x: 300, y: 610 }], side: 'p2', ghost: true }),
    pathShort: A.path({ points: [{ x: 1, y: 1 }] }),
    pathZero: A.path({ points: [{ x: 5, y: 5 }, { x: 5, y: 5 }], reach: 70 }),
    rings: A.rings({ at: { x: 520, y: 85 }, side: 'p1', aim: { x: 360, y: 640 } }),
    ringsP2: A.rings({ at: { x: 80, y: 915 }, side: 'p2' }),
    aim: A.aim({ from: { x: 300, y: 85 }, to: { x: 300, y: 410 }, p: 65, locked: true }),
    aimSame: A.aim({ from: { x: 300, y: 85 }, to: { x: 300, y: 85 }, p: 10 }),
    reticle: A.reticle({ at: { x: 100, y: 500 }, p: 40 }),
    hit: A.impact({ at: { x: 1, y: 2 }, kind: 'hit' }), miss: A.impact({ kind: 'miss' }), splash: A.impact({ kind: 'splash' }), smoke: A.impact({ kind: 'smoke' }),
    ball: A.ball({ at: { x: 300, y: 300 } }), flag: A.flag({ at: { x: 300, y: 500 }, side: 'p2' }), white: A.flag({ white: true }),
    big: A.island({ id: 'big', x: 300, y: 500, r: 80, gold: 3, max: 14, owner: 'p1' }), small: A.island({ id: 'e', x: 510, y: 500, r: 55, gold: 0, max: 8, owner: 'p2' }),
    camp: A.camp('p2', { cracked: true })
  };
  Object.keys(frags).forEach(k => {
    assert.equal(wellFormed(frags[k], k), 'g', k + ' is a <g> fragment');
    isSvg(A.overlay([frags[k]]), 'overlay(' + k + ')');
  });
  isSvg(A.overlay(Object.keys(frags).map(k => frags[k])), 'overlay(all)');
  assert.ok(!/tr8-cliff/.test(frags.big + frags.small), 'islands are flush — no mound');
  assert.ok(!/tr8-stone|tr8-nobori/.test(frags.camp), 'camp has no stone dais and no banner pole');
  assert.ok(frags.pathAttack.indexOf('tr8-swords') > 0 && frags.pathCarry.indexOf('tr8-sackmark') > 0);
  assert.equal((frags.aim.match(/%/g) || []).length, 1, 'a single % on the reticle');
  assert.ok(frags.aim.indexOf('65%') > 0, 'the reticle shows the live %');
  assert.equal((frags.rings.match(/tr8-tick /g) || []).length, 3, 'three faint ticks');
  assert.ok(!/tr8-ring-label|<text|<circle/.test(frags.rings), 'no labels, no big circles');
  // a CSS-animated class never sits on an element that carries a transform attribute (CSS would override it)
  const all = Object.keys(frags).map(k => frags[k]).join('') + A.token({ type: 'foot', free: true, fresh: true, gold: 2 }) + A.token({ type: 'cannon', reload: true });
  ['tr8-swords', 'tr8-fresh-mark', 'tr8-big-flag', 'tr8-castle-flag', 'tr8-fort-flag', 'tr8-sackmark', 'tr8-flag-cloth', 'tr8-pennant-cloth', 'tr8-smoke', 'tr8-fx-in', 'tr8-fig', 'tr8-coin', 'tr8-headflag'].forEach(c => {
    const re = new RegExp('<g[^>]*class="[^"]*\\b' + c + '\\b[^"]*"[^>]*>', 'g');
    (all.match(re) || []).forEach(tag => assert.ok(!/transform=/.test(tag), c + ' has no transform attribute: ' + tag));
  });
});

test('V8 art 5: pixel pieces (riders, cannons, buy tiles, gold, light pools, badges, cursors, flyers, stamps, banners, shop) are valid svg', () => {
  const list = [];
  ['p1', 'p2'].forEach(side => ['tokugawa', 'maurya', 'china'].forEach(army => {
    ['foot', 'archer', 'horse', 'cannon'].forEach(t => list.push(['shop ' + t + side + army, A.shopIcon(t, { side, army })], ['figure ' + t + side + army, A.figure({ type: t, side, army })]));
    list.push(['buy foot ' + side + army, A.buyTile({ type: 'foot', side, army, name: 'Пехота', gold: 1, elixir: 1 })],
      ['buy archer ' + side + army, A.buyTile({ type: 'archer', side, army, name: 'Лучник', gold: 3 })],
      ['buy horse ' + side + army, A.buyTile({ type: 'horse', side, army, name: 'Конница', gold: 5, locked: true })],
      ['buy cannon ' + side + army, A.buyTile({ type: 'cannon', side, army, name: 'Пушка', gold: 9, elixir: 4 })]);
  }));
  list.push(['cannon', A.cannon({ side: 'p2', reload: true, angle: 200 })], ['horse', A.horse({ side: 'p1' })],
    ['goldChip', A.goldChip(6)], ['goldChip0', A.goldChip(null)], ['sack', A.sack({ gold: 3 })], ['sack0', A.sack()], ['chest', A.chest()], ['chestOpen', A.chest({ open: true })]);
  [0, 1, 2, 3].forEach(l => list.push(['pile' + l, A.pile({ level: l })]));
  ['select', 'free', 'target', 'join', 'lift'].forEach(k => { const r = A.ring(k); list.push(['ring ' + k, r]); assert.ok(!/stroke=/.test(r), 'ring ' + k + ' is a soft pool, not a stroked ring'); });
  ['sword', 'shield', 'spear', 'cover', 'terrain', 'castle', 'other'].forEach(k => list.push(['badge ' + k, A.badge(k, 2)], ['badge0 ' + k, A.badge(k)]));
  ['swords', 'sack', 'move'].forEach(k => list.push(['cursor ' + k, A.cursor(k)]));
  list.push(['coinFly', A.coinFly({ n: 6 })], ['stampHit', A.stamp('hit', 'ПОПАЛ')], ['stampMiss', A.stamp('miss', 'MISS & <x>')]);
  ['walls', 'drums', 'overtime', 'gold', 'castle', 'x'].forEach(k => list.push(['banner ' + k, A.banner(k, 'Стены «трещат»')]));
  list.forEach(([label, s]) => isSvg(s, label));
  // buy tile: gold band carries the price, team-tint top, greys when locked
  const bt = A.buyTile({ type: 'archer', side: 'p1', army: 'tokugawa', name: 'Лучник', gold: 3, elixir: 2 });
  assert.ok(/tr8-buytile/.test(bt) && /tr8-coin/.test(bt) && bt.indexOf('>3<') > 0, 'buy tile shows a gold price in a coin band');
  assert.ok(A.buyTile({ type: 'foot', gold: 1, locked: true }).indexOf('is-locked') > 0, 'locked buy tile');
});

test('V8 art 6: helpers — goldLevel bands, toPx letterbox mapping, accuracy colours, el() is null without a DOM', () => {
  assert.equal(A.goldLevel(0, 14), 0); assert.equal(A.goldLevel(14, 14), 3); assert.equal(A.goldLevel(9, 14), 2); assert.equal(A.goldLevel(4, 14), 1);
  const box = { left: 0, top: 44, width: 390, height: 680 };
  const bl = A.toPx(0, 0, box), tr = A.toPx(600, 1000, box);
  assert.equal(bl.s, 6.5); assert.equal(bl.x, 0); assert.equal(tr.x, 390);
  assert.equal(Math.round(bl.y - tr.y), 650, 'field height = 100 units × s');
  assert.ok(tr.y > 44 && bl.y < 44 + 680, 'letterboxed inside the box');
  assert.notEqual(A.accColor(80), A.accColor(60)); assert.notEqual(A.accColor(60), A.accColor(40));
  assert.equal(A.el('<svg></svg>'), null);
  assert.equal(A.Y(0), 1000); assert.equal(A.Y(1000), 0);
});

test('V8 art 7: the art module and its CSS stay cheap and original — no filters, no external URLs, scoped classes', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'js', 'art-treasure.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'treasure-art.css'), 'utf8');
  assert.ok(!/<filter|feGaussianBlur|feTurbulence/.test(js), 'no SVG filters (phones)');
  assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(js), 'no external URLs');
  assert.ok(!/filter\s*:|backdrop-filter/.test(css), 'no CSS filters');
  css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[{}])\s*([^{}@]+)\{/g, (_, __, sel) => {
    sel.split(',').forEach(x => { x = x.trim(); if (x && !/^(from|to|\d+%)/.test(x)) assert.ok(/\.tr8-|\[data-theme/.test(x), 'scoped selector: ' + x); });
    return '';
  });
  assert.ok(/prefers-reduced-motion/.test(css), 'reduced motion honoured');
});

test('V8 art HUD r4: buy tiles place the figure by its head (head inside the top, face centred) at any aspect; the General portrait', () => {
  [[70, 100], [62, 80], [150, 128], [116, 150]].forEach(([w, h]) => ['foot', 'archer', 'horse'].forEach(type => ['tokugawa', 'maurya', 'china'].forEach(army => {
    const s = A.buyTile({ type, side: 'p1', army, name: 'X', gold: 2, elixir: 3, w, h });
    isSvg(s, 'tile ' + type + army + w);
    assert.ok(s.indexOf('viewBox="0 0 ' + w + ' ' + h + '"') > 0, 'drawn at its real size');
    const m = /<image href="[^"]*\/([\w-]+)\.webp" x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(s);
    assert.ok(m, 'figure image ' + type + army);
    const c = A.CROP[m[1]] || [300, 370, 0.48, 0.19, 0.40], x = +m[2], y = +m[3], W = +m[4], H = +m[5];
    const headTop = y + (c[3] - c[4] * 0.62) * H, headCx = x + c[2] * W;
    assert.ok(headTop >= 0, 'head never cut by the top edge: ' + type + army + ' ' + headTop.toFixed(1));
    assert.ok(Math.abs(headCx - w / 2) <= w * 0.12, 'face roughly centred: ' + type + army);
    assert.ok(!/tr8-headflag/.test(s), 'no team flag inside the tile');
  })));
  ['tokugawa', 'maurya', 'china'].forEach(army => ['p1', 'p2'].forEach(side => {
    const p = A.portrait({ army, side, size: 40 });
    isSvg(p, 'portrait ' + army + side);
    assert.ok(/tr8-portrait/.test(p) && /<clipPath/.test(p) && /<image /.test(p), 'a round face medallion');
  }));
});

// owner V10 set5: for Japan the shield / skirmisher now draw the sent clan cutouts (sohei monk, yumi bow); mortar keeps its
// drawn device, and the other cultures keep the code-drawn figures until their cutouts are sent.
const CLAN_CUT = (type, army) => army === 'tokugawa' && (type === 'shield' || type === 'skirmisher');
test('V8 art V10 (ADDENDUM 30 §2): shield / mortar / skirmisher — clan cutouts for Japan, code-drawn elsewhere; per army, facing, breathing, sprite keys', () => {
  A.setAspect(1); A.setBase('');   // the one-process suite shares state — start clean (see v9-art fresh())
  const types = ['shield', 'mortar', 'skirmisher'], armies = ['tokugawa', 'maurya', 'china'];
  types.forEach(type => ['p1', 'p2'].forEach(side => armies.forEach(army => {
    const o = { type, side, army, hp: 1, hpMax: 2, fight: true, rank: 2, wounded: true, defend: true, reload: true, sel: true, fresh: true, gold: 2, label: 'A & B <x>' };
    const s = A.token(o); isSvg(s, 'token ' + type + '/' + side + '/' + army);
    assert.ok(s.indexOf('data-type="' + type + '"') > 0, type + ' data-type');
    if (CLAN_CUT(type, army)) assert.ok(/<image /.test(s), type + '/' + army + ': draws the sent clan cutout');
    else assert.ok(!/<image /.test(s), type + '/' + army + ': pure SVG, no image cutout');
    assert.ok(s.indexOf('data-sprite="' + A.spriteKey(type, army) + '"') > 0, type + ' carries its sprite key');
    assert.ok(/<g class="tr8-fig">/.test(s), type + ' sits in the breathing figure group');
    assert.ok(s.indexOf('aria-label="A &amp; B &lt;x&gt;"') > 0, 'label escaped');
  })));
  // default token sizes (ADDENDUM 30 tokenPx)
  assert.equal(A.SIZE.shield, 48); assert.equal(A.SIZE.mortar, 42); assert.equal(A.SIZE.skirmisher, 44);
  types.forEach(t => assert.ok(A.token({ type: t }).indexOf('width="' + A.SIZE[t] + '"') > 0, t + ' default size ' + A.SIZE[t]));
  // facing: p2 mirrors the whole body, p1 does not — a unit always faces the field centre
  types.forEach(t => {
    assert.ok(/scale\(-1 1\)/.test(A.token({ type: t, side: 'p2', army: 'maurya' })), t + ' p2 mirrored');
    assert.ok(!/scale\(-1 1\)/.test(A.token({ type: t, side: 'p1', army: 'maurya' })), t + ' p1 not mirrored');
  });
  // team identity = the head back-banner (blue you / red enemy), like every other figure
  types.forEach(t => {
    assert.ok(/tr8-headflag tr8-p1/.test(A.token({ type: t, side: 'p1', army: 'tokugawa' })), t + ' p1 head flag');
    assert.ok(/tr8-headflag tr8-p2/.test(A.token({ type: t, side: 'p2', army: 'china' })), t + ' p2 head flag');
  });
  // each army reads differently (its own palette)
  types.forEach(t => {
    const j = A.token({ type: t, army: 'tokugawa' }).replace(/tr8\w+/g, ''), i = A.token({ type: t, army: 'maurya' }).replace(/tr8\w+/g, ''), c = A.token({ type: t, army: 'china' }).replace(/tr8\w+/g, '');
    assert.ok(j !== i && i !== c && j !== c, t + ' differs across the three armies');
  });
  // mortar: a crew figure + a reload puff, distinct from the wheeled cannon
  assert.ok(/tr8-mortar-crew/.test(A.token({ type: 'mortar', army: 'china' })), 'mortar has a crew figure');
  assert.ok(/tr8-smoke/.test(A.token({ type: 'mortar', army: 'china', reload: true })) && !/tr8-smoke/.test(A.token({ type: 'mortar', army: 'china' })), 'reload = a muzzle puff, none at rest');
  // sprite keys follow jp-/in-/china- + type
  assert.equal(A.spriteKey('shield', 'tokugawa'), 'jp-shield');
  assert.equal(A.spriteKey('mortar', 'maurya'), 'in-mortar');
  assert.equal(A.spriteKey('skirmisher', 'china'), 'china-skirmisher');
  assert.deepEqual(A.NEW_TYPES, ['shield', 'mortar', 'skirmisher']);
  // the UI can request them by type through every entry point
  ['p1', 'p2'].forEach(side => armies.forEach(army => types.forEach(t => {
    isSvg(A.shopIcon(t, { side, army }), 'shopIcon ' + t + army);
    isSvg(A.figure({ type: t, side, army }), 'figure ' + t + army);
    const bt = A.buyTile({ type: t, side, army, name: 'X', gold: 4, elixir: 3 });
    isSvg(bt, 'buyTile ' + t + army);
    if (CLAN_CUT(t, army)) assert.ok(/<image /.test(bt), t + ' ' + army + ' buy tile shows the clan cutout');
    else assert.ok(!/<image /.test(bt), t + ' buy tile picture is code-drawn too');
  })));
  // blastRing: an expanding cannon / mortar shock-ring svg at the asked size
  [48, 64, 96].forEach(sz => { const b = A.blastRing(sz); isSvg(b, 'blastRing ' + sz); assert.ok(b.indexOf('width="' + sz + '"') > 0 && /tr8-blast-ring/.test(b)); });
  isSvg(A.blastRing(), 'blastRing default');
});
