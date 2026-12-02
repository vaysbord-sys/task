"""Natural Earth lowres -> simplified SVG outlines for the History Board (docs/V3.md §4.10). Dev-only, never loaded.

Usage:  venv/bin/python -I tools/make_maps.py --out js/maps.js        (run from game/)
Needs:  python3 -m venv v && v/bin/pip install 'geopandas<1'
Writes a classic UMD script that sets BC.maps = { regions, project(region, lat, lon), svg(region, pins, opts) }.
Each region stores its projection (proj), so pins for new places are projected at runtime with no Python run.
Map data: Natural Earth (public domain).
"""
import sys, json, math, warnings, argparse
warnings.filterwarnings('ignore')
import geopandas as gpd
from shapely.ops import unary_union
from shapely.geometry import MultiPolygon, box

ap = argparse.ArgumentParser()
ap.add_argument('--out', default='js/maps.js')
args = ap.parse_args()
world = gpd.read_file(gpd.datasets.get_path('naturalearth_lowres'))

MAPS = {
  'japan': {'countries': ['Japan'], 'W': 300, 'tol': 0.04, 'minArea': 0.3, 'clip': (129.3, 30.8, 142.2, 41.6)},
  'india': {'countries': ['India', 'Pakistan', 'Bangladesh', 'Nepal', 'Bhutan', 'Sri Lanka', 'Afghanistan'], 'W': 300, 'tol': 0.12, 'minArea': 0.5},
  'china': {'countries': ['China'], 'W': 300, 'tol': 0.10, 'minArea': 0.5, 'clip': (97, 20, 124, 42.5)},
}
res = {}
for key, m in MAPS.items():
    g = unary_union(list(world[world['name'].isin(m['countries'])].geometry))
    if m.get('clip'):
        g = g.intersection(box(*m['clip']))
    polys = list(g.geoms) if isinstance(g, MultiPolygon) else [g]
    polys = [p for p in polys if p.area >= m['minArea']]
    g = MultiPolygon(polys).simplify(m['tol'], preserve_topology=True)
    minx, miny, maxx, maxy = g.bounds
    kx = math.cos(math.radians((miny + maxy) / 2))
    pad = 8
    sx = (m['W'] - 2 * pad) / ((maxx - minx) * kx)
    H = round((maxy - miny) * sx + 2 * pad)
    proj = lambda lon, lat: (round(pad + (lon - minx) * kx * sx, 1), round(pad + (maxy - lat) * sx, 1))
    d = []
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        pts = [proj(x, y) for x, y in p.exterior.coords]
        d.append('M' + ' '.join('%g %g' % pt for pt in pts[:-1]) + 'Z')
    res[key] = {'viewBox': '0 0 %d %d' % (m['W'], H), 'w': m['W'], 'h': H, 'd': ''.join(d),
                'proj': {'minLon': round(minx, 5), 'maxLat': round(maxy, 5), 'kx': round(kx, 6), 'sx': round(sx, 6), 'pad': pad},
                'bounds': [round(minx, 3), round(miny, 3), round(maxx, 3), round(maxy, 3)]}
    print(key, 'polys', len(polys), 'chars', len(res[key]['d']), 'viewBox', res[key]['viewBox'])

RUNTIME = r'''
  function project(region, lat, lon) {
    var R = REGIONS[region]; if (!R) return null;
    var p = R.proj;
    return [Math.round((p.pad + (lon - p.minLon) * p.kx * p.sx) * 10) / 10, Math.round((p.pad + (p.maxLat - lat) * p.sx) * 10) / 10];
  }
  /** is (lat, lon) inside the region's lon/lat box (with a small margin)? */
  function inside(region, lat, lon) {
    var R = REGIONS[region]; if (!R) return false;
    var b = R.bounds, m = 1.5;
    return lon >= b[0] - m && lon <= b[2] + m && lat >= b[1] - m && lat <= b[3] + m;
  }
  /** the camera: fits the pins (min span 140 units, padded), clamped to the map; whole map without pins */
  function fit(region, pts, minSpan) {
    var R = REGIONS[region]; if (!R) return null;
    if (!pts || !pts.length) return { x: 0, y: 0, w: R.w, h: R.h, whole: true };
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    pts.forEach(function (q) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
    var span = Math.max(minSpan || 140, (x1 - x0) * 1.35 + 40, (y1 - y0) * 1.35 + 40);
    var w = Math.min(R.w, span), h = Math.min(R.h, span);
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    var x = Math.max(0, Math.min(R.w - w, cx - w / 2)), y = Math.max(0, Math.min(R.h - h, cy - h / 2));
    return { x: x, y: y, w: w, h: h, whole: w >= R.w && h >= R.h };
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /** svg(region, pins [{lat, lon, label?}], opts {inset:true, minSpan, cls}) → '<svg …>' string.
      Land = --purple with a --purple-lo slab offset y+5; pins = orange teardrops, ink outline, white numbers. */
  function svg(region, pins, opts) {
    var R = REGIONS[region]; if (!R) return '';
    opts = opts || {};
    var pts = (pins || []).map(function (p) { return project(region, p.lat, p.lon); }).filter(Boolean);
    var cam = opts.whole ? { x: 0, y: 0, w: R.w, h: R.h, whole: true } : fit(region, pts, opts.minSpan);
    var k = cam.w / 300, s = '';
    s += '<svg class="map-svg' + (opts.cls ? ' ' + opts.cls : '') + '" viewBox="' + [cam.x, cam.y, cam.w, cam.h].map(function (v) { return Math.round(v * 10) / 10; }).join(' ') +
      '" preserveAspectRatio="xMidYMid meet" role="img" aria-hidden="true" focusable="false" data-region="' + region + '">';
    s += '<path class="map-slab" d="' + R.d + '" transform="translate(0 ' + (5 * k).toFixed(2) + ')" fill="var(--purple-lo, #4C1D95)"/>';
    s += '<path class="map-land" d="' + R.d + '" fill="var(--purple, #7C3AED)"/>';
    pts.forEach(function (q, i) {
      var r = 9 * k, x = q[0], y = q[1];
      s += '<g transform="translate(' + x + ' ' + y + ')"><g class="map-pin' + (i === 0 ? ' first' : '') + '" data-i="' + (i + 1) + '">' +
        '<path d="M0 0 C' + (-r * 0.4) + ' ' + (-r * 0.9) + ' ' + (-r) + ' ' + (-r * 1.3) + ' ' + (-r) + ' ' + (-r * 2) + ' A' + r + ' ' + r + ' 0 1 1 ' + r + ' ' + (-r * 2) +
        ' C' + r + ' ' + (-r * 1.3) + ' ' + (r * 0.4) + ' ' + (-r * 0.9) + ' 0 0 Z" fill="var(--orange, #FF7A1A)" stroke="var(--ink, #150630)" stroke-width="' + (2.5 * k).toFixed(2) + '" stroke-linejoin="round" paint-order="stroke"/>' +
        '<text x="0" y="' + (-r * 1.62).toFixed(2) + '" text-anchor="middle" font-family="Rubik,Arial Black,sans-serif" font-weight="900" font-size="' + (11 * k).toFixed(2) +
        '" fill="#fff" stroke="var(--ink, #150630)" stroke-width="' + (2.2 * k).toFixed(2) + '" paint-order="stroke">' + (i + 1) + '</text>' +
        (pins[i] && pins[i].label ? '<title>' + esc(pins[i].label) + '</title>' : '') + '</g></g>';
    });
    s += '</svg>';
    return s;
  }
  /** the whole-country inset with the camera box drawn as a filled translucent rect */
  function inset(region, pins, opts) {
    var R = REGIONS[region]; if (!R) return '';
    var pts = (pins || []).map(function (p) { return project(region, p.lat, p.lon); }).filter(Boolean);
    var cam = fit(region, pts, (opts && opts.minSpan) || 140);
    return '<svg class="map-inset" viewBox="0 0 ' + R.w + ' ' + R.h + '" aria-hidden="true" focusable="false">' +
      '<path d="' + R.d + '" fill="var(--purple-hi, #A78BFA)"/>' +
      (cam.whole ? '' : '<rect x="' + cam.x + '" y="' + cam.y + '" width="' + cam.w + '" height="' + cam.h + '" rx="10" fill="rgba(255,122,26,.45)"/>') + '</svg>';
  }
  return { maps: { regions: REGIONS, project: project, inside: inside, fit: fit, svg: svg, inset: inset, credit: 'Natural Earth' } };
'''

js = ('/* maps.js — GENERATED by tools/make_maps.py from Natural Earth lowres (public domain). Do not edit by hand.\n'
      ' * BC.maps.regions[japan|india|china] = {viewBox, w, h, d, proj, bounds}; project(region, lat, lon) → [x, y];\n'
      ' * svg(region, pins, opts) → SVG string (camera auto-fits the pins); inset(region, pins) → whole-country inset. */\n'
      '(function (root, factory) {\n'
      '  var api = factory();\n'
      "  if (typeof module === 'object' && module.exports) module.exports = api;\n"
      '  else { root.BC = root.BC || {}; root.BC.maps = api.maps; }\n'
      "})(typeof self !== 'undefined' ? self : this, function () {\n"
      "  'use strict';\n"
      '  var REGIONS = ' + json.dumps(res, separators=(',', ':')) + ';\n' + RUNTIME + '});\n')
open(args.out, 'w').write(js)
print('wrote', args.out, len(js), 'bytes')
