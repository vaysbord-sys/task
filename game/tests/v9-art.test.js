/* V9 «Экономика и командование» art (js/art-treasure.js, BC.art8 — OWNER-FIX-2 ADDENDUM 29 §2–3, 6–7): forest / village /
 * rice field (FIELD '<g>'), resIcon / starBadge / whoosh (PIXEL '<svg>'), laneLines, the tower's gunner and the Ставка's one
 * cannon. Every builder returns well-formed markup (balanced tags, quoted attributes, no NaN / undefined, unique ids, every
 * url(#id) resolves in the same string); owner / capture options change the output; no SVG filters; sizes are respected. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require(path.join(__dirname, '..', 'js', 'art-treasure.js')).art8;
/* the whole suite runs in one process (tests/index.js): other files leave the module's stretch / asset base set — start clean */
function fresh() { A.setAspect(1); A.setBase(''); }

function wellFormed(str, label) {
  assert.equal(typeof str, 'string', label + ' returns a string');
  assert.ok(str.length > 0, label + ' is not empty');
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
    if (close) assert.equal(stack.pop(), name, label + ': mismatched </' + name + '>');
    else if (!self) stack.push(name);
  }
  assert.ok(!/[<>]/.test(str.slice(last)), label + ': trailing garbage');
  assert.equal(stack.length, 0, label + ': unclosed ' + stack.join(','));
  const ids = []; str.replace(/\sid="([^"]+)"/g, (_, i) => { ids.push(i); return ''; });
  assert.equal(new Set(ids).size, ids.length, label + ': ids unique');
  str.replace(/url\(#([^)]+)\)/g, (_, i) => { assert.ok(ids.indexOf(i) >= 0, label + ': url(#' + i + ') defined in the same string'); return ''; });
  assert.ok(!/filter=|<filter/.test(str), label + ': no SVG filters');
  return first;
}
function isG(str, label) { assert.equal(wellFormed(str, label), 'g', label + ' root is <g>'); assert.ok(/<\/g>$/.test(str), label + ' ends with </g>'); }
function isSvg(str, label, size) {
  assert.equal(wellFormed(str, label), 'svg', label + ' root is <svg>');
  assert.ok(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(str), label + ' carries the svg namespace');
  assert.ok(/viewBox="[-\d.]+ [-\d.]+ [\d.]+ [\d.]+"/.test(str), label + ' has a viewBox');
  if (size != null) {
    assert.ok(str.indexOf('width="' + size + '"') > 0 && str.indexOf('height="' + size + '"') > 0, label + ' is ' + size + ' px');
  }
}
/* the x / y span of every circle centre / rect corner in a FIELD fragment (svg units). Shapes drawn in a translated group's
   local box (the pennant: its knob at cx="0") are left out — the fragments under test sit away from the origin. */
function span(str) {
  const xs = [], ys = [];
  const add = (x, y) => { if (+x !== 0) { xs.push(+x); ys.push(+y); } };
  str.replace(/<circle cx="([-\d.]+)" cy="([-\d.]+)"/g, (_, x, y) => { add(x, y); return ''; });
  str.replace(/<rect x="([-\d.]+)" y="([-\d.]+)"/g, (_, x, y) => { add(x, y); return ''; });
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

test('V9 art 1: the map areas are well-formed FIELD <g> fragments and valid inside overlay()', () => {
  fresh();
  const frags = {
    forest: A.forest({ id: 'forest:p1', x: 300, y: 270, r: 62 }),
    forestWH: A.forest({ id: 'forest:p2', x: 300, y: 730, w: 140, h: 100 }),
    canopy: A.forest({ id: 'forest:p1', x: 300, y: 270, r: 62, canopy: 0.5 }),
    village: A.village({ id: 'village:p1', x: 480, y: 270 }),
    villageIn: A.village({ id: 'v2', x: 120, y: 730, army: 'maurya', owner: 'p2', capture: 0.5, capSide: 'p1' }),
    villageCn: A.village({ id: 'v3', x: 120, y: 730, army: 'cn', owner: 'p1', huts: 4 }),
    rice: A.rice({ id: 'rice:p1', x: 120, y: 270 }),
    riceCap: A.rice({ id: 'rice:p2', x: 480, y: 730, w: 130, h: 90, owner: 'p2', capture: 0.3, capSide: 'p2', beds: 3 }),
    lanes: A.laneLines(),
    empty: A.forest(), emptyV: A.village(), emptyR: A.rice()
  };
  Object.keys(frags).forEach(k => isG(frags[k], k));
  const all = A.overlay(Object.keys(frags).map(k => frags[k]));
  isSvg(all, 'overlay(all V9 areas)');
});

test('V9 art 2: forest — 8–14 crowns seeded by id, sized by r / w×h, a canopy-only layer with the asked opacity', () => {
  fresh();
  const ids = ['a', 'b', 'c', 'forest:p1', 'forest:p2', 'x', 'yy', 'zzz', 'q1', 'q2', 'q3', 'q4'];
  const counts = new Set();
  ids.forEach(id => {
    const P = A.forestParts({ id, x: 300, y: 500, r: 60 });
    assert.ok(P.crowns >= 8 && P.crowns <= 14, id + ': 8–14 crowns (' + P.crowns + ')');
    counts.add(P.crowns);
    // three circles per crown on the ground layer
    const g = P.ground, cr = (g.match(/class="tr8-tree[012]"/g) || []).length;
    assert.equal(cr, P.crowns, id + ': one crown per tree');
    assert.ok(new Set((g.match(/class="tr8-tree([012])"/g) || [])).size >= 2, id + ': at least 2 greens');
  });
  assert.ok(counts.size >= 3, 'the crown count varies by id');
  assert.equal(A.forest({ id: 'same', x: 300, y: 500 }).replace(/tr8s\w+/g, ''), A.forest({ id: 'same', x: 300, y: 500 }).replace(/tr8s\w+/g, ''), 'the same id draws the same forest');
  assert.notEqual(A.forest({ id: 'one', x: 300, y: 500 }).replace(/tr8s\w+/g, ''), A.forest({ id: 'two', x: 300, y: 500 }).replace(/tr8s\w+/g, ''), 'another id varies');
  // sized by o.r and by o.w × o.h
  const small = span(A.forest({ id: 'k', x: 300, y: 500, r: 40 })), big = span(A.forest({ id: 'k', x: 300, y: 500, r: 100 }));
  assert.ok(big.w > small.w * 1.8 && big.h > small.h * 1.8, 'r scales the clump');
  const wide = span(A.forest({ id: 'k', x: 300, y: 500, w: 240, h: 60 }));
  assert.ok(wide.w > wide.h * 1.8, 'w × h shapes the clump');
  const at = span(A.forest({ id: 'k', x: 150, y: 800, r: 50 }));
  assert.ok(at.x0 > 80 && at.x1 < 220 && at.y0 > 120 && at.y1 < 280, 'centred on (x, y) with y flipped');
  // the canopy layer: no trunks / floor / shadow, its own opacity, never catches pointers
  const c = A.forest({ id: 'k', x: 300, y: 500, canopy: 0.4 });
  assert.ok(/^<g class="tr8-forest-canopy"/.test(c) && /opacity="0.4"/.test(c) && /pointer-events="none"/.test(c));
  assert.ok(!/tr8-forest-floor|tr8-wood-sh|<radialGradient/.test(c), 'canopy = crowns only');
  assert.ok(/opacity="1"/.test(A.forest({ id: 'k', canopy: 5 })) && /opacity="0"/.test(A.forest({ id: 'k', canopy: -1 })), 'canopy clamps to 0..1');
  assert.ok(/^<g class="tr8-forest"/.test(A.forest({ id: 'k' })) && /tr8-forest-floor/.test(A.forest({ id: 'k' })), 'no canopy → the ground layer');
  assert.equal((c.match(/class="tr8-tree[012]"/g) || []).length, A.forestParts({ id: 'k', x: 300, y: 500 }).crowns, 'canopy draws the same crowns');
});

test('V9 art 3: village — 3–4 huts + a well, army flavours, owner pennant, capture ring', () => {
  fresh();
  const huts = s => (s.match(/class="tr8-hut /g) || []).length;
  assert.equal(huts(A.village({ huts: 3 })), 3); assert.equal(huts(A.village({ huts: 4 })), 4);
  const seen = new Set(); ['a', 'b', 'c', 'd', 'e', 'f'].forEach(id => { const n = huts(A.village({ id })); assert.ok(n === 3 || n === 4); seen.add(n); });
  assert.equal(seen.size, 2, 'the hut count varies by id');
  assert.equal((A.village({}).match(/class="tr8-well"/g) || []).length, 1, 'one well');
  assert.ok(/tr8-hut-jp/.test(A.village({ army: 'tokugawa' })) && /tr8-hut-in/.test(A.village({ army: 'maurya' })) && /tr8-hut-cn/.test(A.village({ army: 'china' })), 'roster ids map to flavours');
  assert.ok(/tr8-hut-in/.test(A.village({ army: 'in' })) && /tr8-hut-jp/.test(A.village({})), 'short ids too; jp by default');
  // owner
  const v0 = A.village({ id: 'v', owner: null }), v1 = A.village({ id: 'v', owner: 'p1' }), v2 = A.village({ id: 'v', owner: 'p2' });
  assert.ok(/data-owner=""/.test(v0) && /tr8-flag-none/.test(v0) && !/tr8-team-fill/.test(v0), 'nobody holds it: a bare pole');
  assert.ok(/data-owner="p1"/.test(v1) && /tr8-flag tr8-p1/.test(v1) && v1.indexOf(A.PAL.p1.c) > 0);
  assert.ok(/data-owner="p2"/.test(v2) && /tr8-flag tr8-p2/.test(v2) && v2.indexOf(A.PAL.p2.c) > 0);
  assert.notEqual(v1.replace(/tr8s\w+/g, ''), v2.replace(/tr8s\w+/g, ''), 'owner changes the output');
  // capture ring
  assert.ok(!/tr8-cap/.test(A.village({ capture: 0 })) && !/tr8-cap/.test(A.village({})), 'no ring at rest');
  const c1 = A.village({ id: 'v', capture: 0.25, capSide: 'p1' }), c2 = A.village({ id: 'v', capture: 0.75, capSide: 'p2' });
  assert.ok(/data-cap="25"/.test(c1) && /data-cap-side="p1"/.test(c1) && /stroke-dasharray="25 100"/.test(c1) && /pathLength="100"/.test(c1));
  assert.ok(/data-cap="75"/.test(c2) && /data-cap-side="p2"/.test(c2) && /stroke-dasharray="75 100"/.test(c2) && c2.indexOf('stroke="' + A.PAL.p2.c + '"') > 0);
  assert.ok(/data-cap="100"/.test(A.village({ capture: 7 })), 'capture clamps to 1');
  // sized by r
  const a = span(A.village({ id: 'v', huts: 4, r: 40 })), b = span(A.village({ id: 'v', huts: 4, r: 90 }));
  assert.ok(b.w > a.w * 1.6, 'r scales the village');
});

test('V9 art 4: rice field — 3–4 terraced beds with sprouts, a scarecrow, owner + capture like the village', () => {
  fresh();
  const beds = s => (s.match(/class="tr8-paddy"/g) || []).length;
  assert.equal(beds(A.rice({ beds: 3 })), 3); assert.equal(beds(A.rice({ beds: 4 })), 4);
  const seen = new Set(); ['a', 'b', 'c', 'd', 'e', 'f'].forEach(id => { const n = beds(A.rice({ id })); assert.ok(n === 3 || n === 4); seen.add(n); });
  assert.equal(seen.size, 2, 'the bed count varies by id');
  const r = A.rice({ id: 'r' });
  assert.equal((r.match(/class="tr8-scarecrow"/g) || []).length, 1, 'one tiny scarecrow');
  assert.ok((r.match(/class="tr8-sprout"/g) || []).length === beds(r) && /M[\d.]+ [\d.]+l-/.test(r), 'rows of sprouts in every bed');
  const r1 = A.rice({ id: 'r', owner: 'p1' }), r2 = A.rice({ id: 'r', owner: 'p2' }), r0 = A.rice({ id: 'r' });
  assert.ok(/data-owner="p1"/.test(r1) && /tr8-flag tr8-p1/.test(r1) && /data-owner="p2"/.test(r2) && /tr8-flag-none/.test(r0));
  assert.notEqual(r1.replace(/tr8s\w+/g, ''), r2.replace(/tr8s\w+/g, ''), 'owner changes the output');
  const c = A.rice({ id: 'r', capture: 0.5, capSide: 'p2' });
  assert.ok(/data-cap="50"/.test(c) && /stroke-dasharray="50 100"/.test(c) && !/tr8-cap/.test(r0));
  // sized by w × h (default 120 × 90) and by r
  const s0 = span(A.rice({ id: 'r', beds: 3 })), sW = span(A.rice({ id: 'r', beds: 3, w: 240, h: 90 })), sR = span(A.rice({ id: 'r', beds: 3, r: 30 }));
  assert.ok(Math.abs(s0.w - 120) < 30, 'default about 120 wide: ' + s0.w);
  assert.ok(sW.w > s0.w * 1.7, 'w widens it'); assert.ok(sR.w < s0.w * 0.7, 'r = 30 → about 60 wide');
});

test('V9 art 5: laneLines — two faint dashed verticals at the thirds', () => {
  fresh();
  const s = A.laneLines();
  assert.equal((s.match(/class="tr8-lane-line"/g) || []).length, 2);
  assert.ok(/data-x="200"/.test(s) && /data-x="400"/.test(s) && /M200 1000V0/.test(s) && /M400 1000V0/.test(s));
  assert.ok(/stroke-dasharray=/.test(s) && /stroke-opacity="0.26"/.test(s) && /pointer-events="none"/.test(s));
  A.setAspect(1.2);
  try { assert.ok(/M240 1000V0/.test(A.laneLines()) && /M480 /.test(A.laneLines()), 'follows the horizontal stretch'); } finally { A.setAspect(1); }
  assert.ok(/stroke-opacity="0.3"/.test(A.laneLines({ opacity: 0.3 })));
});

test('V9 art 6: PIXEL resIcon / starBadge / whoosh — standalone svgs at the asked size', () => {
  fresh();
  ['gold', 'bread', 'rice'].forEach(k => [16, 20, 24, 48].forEach(sz => {
    const s = A.resIcon(k, sz); isSvg(s, 'resIcon ' + k + sz, sz);
    assert.ok(s.indexOf('tr8-res--' + k) > 0 && s.indexOf('data-res="' + k + '"') > 0);
  }));
  isSvg(A.resIcon('gold'), 'resIcon default', 20);
  assert.ok(/tr8-res--gold/.test(A.resIcon('nope', 18)), 'unknown kind → gold');
  const icons = ['gold', 'bread', 'rice'].map(k => A.resIcon(k, 20));
  assert.equal(new Set(icons).size, 3, 'three different drawings');
  [12, 18, 24].forEach(sz => isSvg(A.starBadge(sz), 'starBadge ' + sz, sz));
  isSvg(A.starBadge(), 'starBadge default', 18);
  assert.ok(A.starBadge(20).indexOf('#FFC93C') > 0 && /tr8-star/.test(A.starBadge(20)), 'a gold star');
  [48, 64, 96].forEach(sz => isSvg(A.whoosh(sz), 'whoosh ' + sz, sz));
  isSvg(A.whoosh(), 'whoosh default', 64);
  const w = A.whoosh(64);
  assert.ok((w.match(/class="tr8-dust/g) || []).length >= 12 && /tr8-whoosh-ring/.test(w), 'a ring of dust puffs');
});

test('V9 art 7: the tower shows a gunner on its platform behind the gun; the Ставка has ONE cannon at the General', () => {
  fresh();
  ['p1', 'p2'].forEach(sd => [60, 540].forEach(x => {
    const y = sd === 'p2' ? 975 : 25, t = A.tower(sd, x, y, { army: 'tokugawa' });
    isG(t, 'tower ' + sd + x);
    assert.equal((t.match(/class="tr8-st-gunner"/g) || []).length, 1, 'one gunner');
    const img = /<image class="tr8-figimg tr8-st-gunner-img" href="([^"]+)" x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(t);
    assert.ok(img, 'the gunner is a cutout figure');
    assert.ok(/assets\/cut\/jp-/.test(img[1]), 'the culture\'s infantry art');
    // he stands on the platform (feet at its top), behind the gun: drawn before it
    assert.ok(t.indexOf('tr8-st-gunner') < t.indexOf('tr8-st-gun"'), 'the gun is drawn over him');
    const d = x < 300 ? 1 : -1, foot = +img[3] + +img[5];
    assert.ok(Math.abs(foot - (A.Y(y) + (sd === 'p2' ? 55 : -13) - 30)) < 0.2, 'feet on the platform top');
    if (d < 0) assert.ok(/scale\(-1 1\)/.test(t.slice(t.indexOf('tr8-st-gunner-img'))), 'faces the way the gun fires');
  }));
  assert.ok(/assets\/cut\/in-/.test(A.tower('p1', 60, 25, { army: 'maurya' })) && /assets\/cut\/china-/.test(A.tower('p1', 60, 25, { army: 'china' })));
  assert.ok(!/tr8-st-gunner/.test(A.tower('p1', 60, 25, { gunner: false })), 'gunner: false hides him');
  assert.ok(!/tr8-st-gunner/.test(A.tower('p1', 60, 25, { down: true })), 'no gunner on the rubble');
  assert.ok(/href="assets\/x\.webp"/.test(A.tower('p1', 60, 25, { gunnerArt: 'assets/x.webp' })), 'gunnerArt overrides');
  // structs passes the army through (per side or one for both) and the gunner switch
  const st = A.structs([{ id: 't1', kind: 'tower', side: 'p1', x: 60, y: 25 }, { id: 't2', kind: 'tower', side: 'p2', x: 60, y: 975 }], { army: { p1: 'maurya', p2: 'china' } });
  isSvg(st, 'structs');
  assert.ok(/assets\/cut\/in-/.test(st) && /assets\/cut\/china-/.test(st));
  assert.ok(!/tr8-st-gunner/.test(A.structs([{ id: 't1', kind: 'tower', side: 'p1', x: 60, y: 25 }], { gunner: false })));

  ['p1', 'p2'].forEach(sd => {
    const y = sd === 'p2' ? 975 : 25, h = A.hq(sd, 300, y, {});
    isG(h, 'hq ' + sd);
    assert.equal((h.match(/class="tr8-hq-gun"/g) || []).length, 1, 'ONE cannon');
    assert.equal((h.match(/fill="#3A3F47"/g) || []).length >= 1, true);
    // the split parts: the gun goes with the back half (the General stands between back and front)
    const back = A.hq(sd, 300, y, { part: 'back' }), front = A.hq(sd, 300, y, { part: 'front' });
    assert.ok(/tr8-hq-gun/.test(back) && !/tr8-hq-gun/.test(front));
    // at the General: the muzzle near his spot, on the field, and the gun points toward the enemy
    const m = A.hqGunAt(sd, 300, y), gy = A.hqGeneral(sd, y);
    assert.ok(Math.abs(m.x - 300) < 110 && Math.abs(m.y - gy) < 90 && m.y > 0 && m.y < 1000, 'muzzle near the General: ' + JSON.stringify(m));
    const t = A.towerGunAt(sd, 60, y);
    assert.ok(t.x > 60 && t.y > 0 && t.y < 1000, 'tower muzzle points to the centre');
  });
  assert.ok(A.hqGunAt('p1', 300, 25).y < A.hqGeneral('p1', 25), 'p1 gun aims up-screen (toward p2)');
  assert.ok(!/tr8-hq-gun/.test(A.hq('p1', 300, 25, { gun: false })) && !/tr8-hq-gun/.test(A.hq('p1', 300, 25, { down: true })), 'gun: false / destroyed → no gun');
  assert.ok(!/tr8-hq-gun/.test(A.structs([{ id: 'hq:p1', kind: 'hq', side: 'p1', x: 300, y: 25 }], { gun: false })));
});

test('V9 art 8: the module stays cheap — no filters anywhere, V9 CSS classes scoped and re-themed at dusk', () => {
  fresh();
  const js = fs.readFileSync(path.join(__dirname, '..', 'js', 'art-treasure.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'treasure-art.css'), 'utf8');
  assert.ok(!/<filter|filter=|feGaussianBlur/.test(js), 'no SVG filters in the module');
  ['forest', 'forestParts', 'village', 'rice', 'resIcon', 'starBadge', 'laneLines', 'whoosh', 'hqGunAt', 'towerGunAt'].forEach(k => assert.equal(typeof A[k], 'function', k + ' exported'));
  ['tr8-tree0', 'tr8-thatch', 'tr8-paddy-water', 'tr8-lane-line', 'tr8-team-stroke', 'tr8-whoosh'].forEach(c => assert.ok(css.indexOf('.' + c) >= 0, c + ' styled'));
  assert.ok(/\.tr8-dusk \.tr8-tree0/.test(css), 'forest greens re-themed at dusk');
});

test('V10 art (ADDENDUM 30 §1): the mortar arc / muzzle helpers and the blast ring, exported and cheap', () => {
  fresh();
  // mortarArc = a FIELD <g> lobbed parabola, valid inside overlay(), both sides, any from / to
  ['p1', 'p2'].forEach(side => {
    const g = A.mortarArc({ from: { x: 120, y: 160 }, to: { x: 460, y: 780 }, side });
    isG(g, 'mortarArc ' + side);
    assert.ok(new RegExp('tr8-mortar-arc tr8-' + side).test(g), side + ' class');
    assert.ok(/tr8-arc-dots/.test(g) && /stroke-dasharray=/.test(g), 'the shell path marches as dots');
  });
  isG(A.mortarArc(), 'mortarArc default');
  isSvg(A.overlay([A.mortarArc({ from: { x: 100, y: 150 }, to: { x: 500, y: 800 }, side: 'p1' })]), 'overlay(mortarArc)');
  assert.ok(A.mortarArc({ from: { x: 300, y: 120 }, to: { x: 300, y: 620 }, attack: false }).indexOf('#FFFFFF') > 0, 'attack:false = a neutral white preview');
  // the arc rises well above its ends (a high lob, not the cannon's flat line): the apex y is above both endpoints
  const hi = /Q([-\d.]+) ([-\d.]+) /.exec(A.mortarArc({ from: { x: 300, y: 300 }, to: { x: 500, y: 300 } }));
  assert.ok(hi && +hi[2] < A.Y(300) - 20, 'the control point lobs high above the shot');
  // mortarMuzzle = engine-space tube mouth, raised toward the enemy (p1 fires up-field = higher engine y, p2 down-field), nudged forward
  const m1 = A.mortarMuzzle({ x: 300, y: 200, side: 'p1' }), m2 = A.mortarMuzzle({ x: 300, y: 800, side: 'p2' });
  assert.ok(m1.y > 200 && m2.y < 800, 'the muzzle sits toward the enemy per side');
  assert.ok(m1.x !== 300 && m2.x !== 300 && m1.y > 0 && m1.y < 1000, 'and is nudged forward, on the field');
  assert.equal(A.mortarMuzzle({ x: 150, y: 500, dir: -1 }).x, 144, 'an explicit dir wins');
  // blastRing = a standalone expanding shock-ring svg at the asked size
  [48, 64, 96].forEach(sz => { const b = A.blastRing(sz); isSvg(b, 'blastRing ' + sz, sz); });
  const b = A.blastRing(64);
  assert.ok((b.match(/class="tr8-blast-ring/g) || []).length >= 1 && /tr8-blast-flash/.test(b) && /tr8-blast-debris/.test(b), 'two rings, a hot flash, flung debris');
  isSvg(A.blastRing(), 'blastRing default', 64);
  // cheap: no SVG filters, and the new CSS is styled + scoped
  const js = fs.readFileSync(path.join(__dirname, '..', 'js', 'art-treasure.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'treasure-art.css'), 'utf8');
  ['shield', 'mortar', 'skirmisher'].forEach(t => assert.ok(!/<filter|filter=/.test(A.token({ type: t })), t + ' has no filters'));
  ['tr8-blast', 'tr8-blast-ring', 'tr8-mortar-arc', 'tr8-arc-dots'].forEach(c => assert.ok(css.indexOf('.' + c) >= 0, c + ' styled'));
  assert.ok(/@keyframes tr8-blastring/.test(css) && /@keyframes tr8-blastflash/.test(css), 'the blast keyframes exist');
  ['blastRing', 'mortarArc', 'mortarMuzzle', 'spriteKey'].forEach(k => assert.equal(typeof A[k], 'function', k + ' exported'));
  assert.ok(Array.isArray(A.NEW_TYPES) && A.NEW_TYPES.length === 3, 'NEW_TYPES exported');
  assert.ok(/function shieldG\b/.test(js) && /function mortarG\b/.test(js) && /function skirmisherG\b/.test(js), 'the three figures are code-drawn builders');
});
