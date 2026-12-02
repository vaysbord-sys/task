"""Natural Earth lowres -> simplified SVG outlines + pin coords for the History Board.
Usage: venv/bin/python -I make_maps.py OUTDIR"""
import sys, json, math, warnings
warnings.filterwarnings('ignore')
import geopandas as gpd
from shapely.ops import unary_union
from shapely.geometry import Polygon, MultiPolygon

OUT = sys.argv[1]
world = gpd.read_file(gpd.datasets.get_path('naturalearth_lowres'))

MAPS = {
  'japan': { 'countries': ['Japan'], 'W': 300, 'tol': 0.04, 'minArea': 0.3, 'clip': (129.3, 30.8, 142.2, 41.6),
    'pins': { 'okazaki':(34.954,137.174), 'sekigahara':(35.365,136.467), 'edo':(35.685,139.753), 'fushimi':(34.933,135.763),
              'numata':(36.646,139.044), 'sunpu':(34.977,138.383), 'hikone':(35.276,136.252), 'osaka':(34.687,135.526),
              'nagashino':(34.922,137.560), 'kuwana':(35.066,136.684) } },
  'india': { 'countries': ['India','Pakistan','Bangladesh','Nepal','Bhutan','Sri Lanka'], 'W': 300, 'tol': 0.12, 'minArea': 0.5,
    'pins': { 'pataliputra':(25.611,85.144), 'dhauli':(20.192,85.839), 'ujjain':(23.179,75.785), 'taxila':(33.746,72.787),
              'sanchi':(23.479,77.740), 'girnar':(21.525,70.457), 'sarnath':(25.381,83.022), 'bodhgaya':(24.695,84.991),
              'anuradhapura':(8.311,80.403), 'shravanabelagola':(12.859,76.488) } },
}
res = {}
for key, m in MAPS.items():
    g = unary_union(list(world[world['name'].isin(m['countries'])].geometry))
    polys = list(g.geoms) if isinstance(g, MultiPolygon) else [g]
    if m.get('clip'):
        from shapely.geometry import box
        g = g.intersection(box(*m['clip']))
        polys = list(g.geoms) if isinstance(g, MultiPolygon) else [g]
    polys = [p for p in polys if p.area >= m['minArea']]
    g = MultiPolygon(polys).simplify(m['tol'], preserve_topology=True)
    minx, miny, maxx, maxy = g.bounds
    lat0 = math.radians((miny + maxy) / 2); kx = math.cos(lat0)
    pad = 8
    sx = (m['W'] - 2 * pad) / ((maxx - minx) * kx)
    H = round((maxy - miny) * sx + 2 * pad)
    proj = lambda lon, lat: (round(pad + (lon - minx) * kx * sx, 1), round(pad + (maxy - lat) * sx, 1))
    d = []
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        pts = [proj(x, y) for x, y in p.exterior.coords]
        d.append('M' + ' '.join('%g %g' % pt for pt in pts[:-1]) + 'Z')
    pins = { k: proj(lon, lat) for k, (lat, lon) in m['pins'].items() }
    res[key] = { 'viewBox': '0 0 %d %d' % (m['W'], H), 'd': ''.join(d), 'pins': pins,
                 'proj': { 'minLon': minx, 'maxLat': maxy, 'kx': kx, 'sx': sx, 'pad': pad } }
    print(key, 'polys', len(polys), 'chars', len(res[key]['d']), 'viewBox', res[key]['viewBox'])
json.dump(res, open(OUT + '/maps.json', 'w'), indent=1)
