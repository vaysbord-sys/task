/* V8 «Сокровища» art (js/art-treasure.js, BC.art8 v2 — owner correction #1: minimal look, full-body figures, no rings): every
 * builder returns well-formed SVG — balanced tags, quoted attributes, escaped text, no NaN / undefined, unique ids inside each
 * string, and every url(#id) resolves inside the same string (no cross-svg gradient leaks). Field fragments are wrapped by
 * overlay() and checked as a whole svg. Plus the owner's rules: no portrait circles / coloured rings / outlines / dashes / men
 * badges, riders mounted, carts with 4 different faces, a cannon gunner, minimal aiming. No DOM. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require(path.join(__dirname, '..', 'js', 'art-treasure.js')).art8;

/* a tiny XML well-formedness checker: enough for the builders' output (no CDATA, no comments, no doctype) */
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

test('V8 art 1: field() is one valid svg with the 0 0 600 1000 viewBox, islands, camps, both themes — no moat, no dashes', () => {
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
  assert.ok(!RING.test(s), 'no stroked rings');
});

test('V8 art 2: every unit token type × side × state is valid svg; full figures, no rings, no men badges', () => {
  const types = ['foot', 'horse', 'cart', 'cannon', 'guard', 'general'];
  const armies = ['tokugawa', 'maurya', 'china'];
  types.forEach(type => ['p1', 'p2', 'npc'].forEach(side => armies.forEach(army => {
    const o = { type, side, army, slot: type === 'general' ? 'K' : 'P1', hp: 1, hpMax: 2, men: 3, gold: 2, sel: true, free: true, fresh: true, dim: true,
      reload: true, captured: 'p1', angle: 30, label: 'A & B <hero>' };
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
  isSvg(A.token({ type: 'foot', hp: 99, hpMax: 40 }), 'token hp clamp');
  isSvg(A.token({ type: 'foot', hp: -3, hpMax: 0 }), 'token hp 0');
  isSvg(A.token({ type: 'cart', wrecked: true, side: 'p2' }), 'wreck');
  isSvg(A.guard({ island: 'big', n: 4, facing: 'p2' }), 'guard');
  assert.ok(A.guard({ island: 'w' }).indexOf('npc-robber') > 0, 'guard skin by island');
  [1, 2, 3, 4].forEach(n => assert.equal((A.guard({ island: 'big', n }).match(/<image /g) || []).length, n, 'guards ×' + n + ' = ' + n + ' figures'));
});

test('V8 art 3: figures — riders mounted, p2 mirrored, HP only when wounded, team pennant, cart faces, cannon gunner', () => {
  const prev = A.getBase();
  try {
    A.setBase('../');
    assert.ok(A.token({ army: 'china', slot: 'Q' }).indexOf('href="../assets/cut/china-queen.webp"') > 0);
    assert.ok(A.token({ type: 'guard', skin: 'npc-monk' }).indexOf('href="../assets/cut/npc-monk.webp"') > 0);
  } finally { A.setBase(prev); }
  ['N1', 'N2', 'Q', 'P4'].forEach(slot => {
    assert.ok(/jp-rider|jp-cavalry-shingen/.test(A.unitArt({ type: 'horse', army: 'tokugawa', slot })), 'JP horse rider for ' + slot);
    assert.ok(/in-elephant-rider|in-elephant\.webp/.test(A.unitArt({ type: 'horse', army: 'maurya', slot })), 'IN elephant rider for ' + slot);
  });
  assert.ok(!/rider|elephant|knight/.test(A.unitArt({ type: 'foot', army: 'maurya', slot: 'N1' })), 'foot never mounted');
  assert.ok(/scale\(-1 1\)/.test(A.token({ type: 'foot', side: 'p2', army: 'maurya', slot: 'P1' })), 'p2 figure mirrored');
  assert.ok(!/scale\(-1 1\)/.test(A.token({ type: 'foot', side: 'p1', army: 'tokugawa', slot: 'P1' })), 'p1 figure not mirrored');
  assert.ok(/tr8-pennant tr8-p1/.test(A.token({ type: 'cart', side: 'p1' })) && /tr8-pennant tr8-p2/.test(A.token({ type: 'cannon', side: 'p2', gunner: false })), 'team pennant on the back units (cart, the field cannon)');
  assert.ok(!/tr8-pennant/.test(A.token({ type: 'foot', side: 'p1' }) + A.token({ type: 'horse', side: 'p2' }) + A.token({ type: 'guard', side: 'npc' })), 'no pennant on foot, riders or guards (a team-tinted ground shadow instead)');
  assert.ok(A.token({ type: 'horse', hp: 2, hpMax: 2 }).indexOf('tr8-hp') < 0, 'no bar at full hp');
  assert.ok(A.token({ type: 'horse', hp: 1, hpMax: 2 }).indexOf('tr8-hp') > 0, 'bar when wounded');
  assert.ok(A.token({ type: 'horse', hp: 1, hpMax: 2 }).indexOf('is-hurt') > 0);
  const faces = s => (s.match(/clip-path="url\(#/g) || []).length;
  const jp = A.token({ type: 'cart', army: 'tokugawa' }), hrefs = jp.match(/href="[^"]+"/g) || [];
  assert.equal(faces(jp), 4, 'four faces'); assert.equal(new Set(hrefs).size, 4, 'four different infantry');
  assert.equal(faces(A.token({ type: 'cart', army: 'maurya', men: 2 })), 2, 'two left');
  assert.ok(/tr8-ox/.test(jp) && /tr8-elephant/.test(A.token({ type: 'cart', army: 'maurya' })), 'ox (JP) / elephant (IN)');
  assert.ok(!/boat|sail/i.test(A.token({ type: 'cart' })), 'no boats');
  assert.equal((A.token({ type: 'cannon', army: 'tokugawa', slot: 'B1' }).match(/<image /g) || []).length, 2, 'r2: a crewed gun shows both gunners, one each side');
  assert.equal((A.token({ type: 'cannon', gunner: false }).match(/<image /g) || []).length, 0, 'silenced: no gunner');
  const sel = A.token({ type: 'foot', sel: true });
  assert.ok(/is-sel/.test(sel) && /tr8-glow[^>]*opacity="1"/.test(sel), 'selection = lift class + light pool');
  Object.keys(A.CROP).forEach(k => assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', 'cut', k + '.webp')), k + '.webp exists'));
  [].concat(...Object.values(A.RIDER), ...Object.values(A.CREW)).forEach(k => assert.ok(A.CROP[k], k + ' has a crop row'));
  assert.equal(A.artFor('tokugawa', 'N1'), 'assets/cut/jp-rider.webp');
  assert.equal(A.artFor('maurya', 'K'), 'assets/cut/in-king.webp');
  assert.equal(A.culture('tokugawa'), 'jp'); assert.equal(A.culture('maurya'), 'in'); assert.equal(A.culture('china'), 'cn');
  const c1 = A.campSpot('p1'), c2 = A.campSpot('p2'); assert.ok(c1.y < 100 && c2.y > 900 && c1.x === 300);
});

test('V8 art 4: field-space FX (paths, ticks, aim, reticle, impacts, flags, islands, camps) are valid inside overlay()', () => {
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
  assert.ok(frags.pathAttack.indexOf('tr8-swords') > 0 && frags.pathCarry.indexOf('tr8-sackmark') > 0);
  assert.equal((frags.aim.match(/%/g) || []).length, 1, 'a single % on the reticle');
  assert.ok(frags.aim.indexOf('65%') > 0, 'the reticle shows the live %');
  assert.equal((frags.rings.match(/tr8-tick /g) || []).length, 3, 'three faint ticks');
  assert.ok(!/tr8-ring-label|<text|<circle/.test(frags.rings), 'no labels, no big circles');
  // a CSS-animated class never sits on an element that carries a transform attribute (CSS would override it)
  const all = Object.keys(frags).map(k => frags[k]).join('') + A.token({ type: 'foot', free: true, fresh: true, gold: 2 }) + A.token({ type: 'cannon', reload: true });
  ['tr8-swords', 'tr8-fresh-mark', 'tr8-big-flag', 'tr8-castle-flag', 'tr8-fort-flag', 'tr8-sackmark', 'tr8-flag-cloth', 'tr8-pennant-cloth', 'tr8-smoke', 'tr8-fx-in', 'tr8-fig', 'tr8-coin'].forEach(c => {
    const re = new RegExp('<g[^>]*class="[^"]*\\b' + c + '\\b[^"]*"[^>]*>', 'g');
    (all.match(re) || []).forEach(tag => assert.ok(!/transform=/.test(tag), c + ' has no transform attribute: ' + tag));
  });
});

test('V8 art 5: pixel-space pieces (carts, cannons, riders, gold, light pools, badges, cursors, flyers, stamps, banners, shop) are valid svg', () => {
  const list = [];
  ['p1', 'p2'].forEach(side => ['tokugawa', 'maurya', 'china'].forEach(army => {
    list.push(['cart ' + side + army, A.cart({ side, army })], ['wreck ' + side + army, A.cart({ side, army, wrecked: true })]);
    ['foot', 'horse', 'cart', 'cannon'].forEach(t => list.push(['shop ' + t + side + army, A.shopIcon(t, { side, army })], ['figure ' + t + side + army, A.figure({ type: t, side, army })]));
  }));
  list.push(['cannon', A.cannon({ side: 'p2', reload: true, captured: 'p1', angle: 200 })], ['horse', A.horse({ side: 'p1' })],
    ['goldChip', A.goldChip(6)], ['goldChip0', A.goldChip(null)], ['sack', A.sack({ gold: 3 })], ['sack0', A.sack()], ['chest', A.chest()], ['chestOpen', A.chest({ open: true })]);
  [0, 1, 2, 3].forEach(l => list.push(['pile' + l, A.pile({ level: l })]));
  ['select', 'free', 'target', 'join', 'lift'].forEach(k => { const r = A.ring(k); list.push(['ring ' + k, r]); assert.ok(!/stroke=/.test(r), 'ring ' + k + ' is a soft pool, not a stroked ring'); });
  ['sword', 'shield', 'spear', 'cover', 'terrain', 'castle', 'other'].forEach(k => list.push(['badge ' + k, A.badge(k, 2)], ['badge0 ' + k, A.badge(k)]));
  ['swords', 'sack', 'move'].forEach(k => list.push(['cursor ' + k, A.cursor(k)]));
  list.push(['coinFly', A.coinFly({ n: 6 })], ['stampHit', A.stamp('hit', 'ПОПАЛ')], ['stampMiss', A.stamp('miss', 'MISS & <x>')]);
  ['walls', 'drums', 'overtime', 'gold', 'castle', 'x'].forEach(k => list.push(['banner ' + k, A.banner(k, 'Стены «трещат»')]));
  list.forEach(([label, s]) => isSvg(s, label));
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
