/* maps.js (docs/V3.md §4.10): generated outlines, runtime projection, every roster place lands on its army's map. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const BC = require('./load.js');
const M = require('../js/maps.js').maps;

test('three regions with a non-empty path and a projection', () => {
  ['japan', 'india', 'china'].forEach((r) => {
    const R = M.regions[r];
    assert.ok(R, r);
    assert.match(R.d, /^M[\d. ]+/);
    assert.ok(R.d.length > 200, r + ' path too short');
    assert.ok(R.proj && R.proj.sx > 0 && R.proj.kx > 0, r + ' proj');
    assert.match(R.viewBox, /^0 0 300 \d+$/);
  });
});

test('project() puts known cities in the right part of the map', () => {
  const edo = M.project('japan', 35.685, 139.753), osaka = M.project('japan', 34.687, 135.526);
  assert.ok(edo[0] > osaka[0], 'Edo is east of Osaka');
  const taxila = M.project('india', 33.746, 72.787), dhauli = M.project('india', 20.192, 85.839);
  assert.ok(taxila[0] < dhauli[0] && taxila[1] < dhauli[1], 'Taxila is north-west of Dhauli');
  ['japan', 'india', 'china'].forEach((r) => {
    const R = M.regions[r], b = R.bounds, c = M.project(r, (b[1] + b[3]) / 2, (b[0] + b[2]) / 2);
    assert.ok(c[0] > 0 && c[0] < R.w && c[1] > 0 && c[1] < R.h, r + ' centre inside');
  });
});

test('every roster place is inside its army map region', () => {
  const D = BC.data;
  Object.keys(D.ROSTER).forEach((army) => {
    const reg = D.ARMIES[army].mapRegion;
    assert.ok(M.regions[reg], army + ' region ' + reg);
    Object.keys(D.ROSTER[army]).forEach((slot) => {
      (D.ROSTER[army][slot].places || []).forEach((p) => {
        assert.ok(M.inside(reg, p[2], p[3]), army + '.' + slot + ' ' + p[0] + ' outside ' + reg);
      });
    });
  });
});

test('svg() draws land, slab and one numbered pin per place; the camera fits the pins', () => {
  const pins = [{ lat: 34.9561, lon: 137.1589 }, { lat: 35.369, lon: 136.463 }, { lat: 35.6852, lon: 139.7528 }];
  const s = M.svg('japan', pins);
  assert.match(s, /class="map-land"/);
  assert.match(s, /class="map-slab"/);
  assert.strictEqual((s.match(/class="map-pin/g) || []).length, 3);
  const vb = /viewBox="([\d. ]+)"/.exec(s)[1].split(' ').map(Number);
  assert.ok(vb[2] >= 140 && vb[2] <= 300, 'min span 140');
  pins.forEach((p) => { const q = M.project('japan', p.lat, p.lon); assert.ok(q[0] >= vb[0] && q[0] <= vb[0] + vb[2] && q[1] >= vb[1] && q[1] <= vb[1] + vb[3]); });
  assert.strictEqual(M.svg('nowhere', pins), '');
  assert.match(M.inset('japan', pins), /<rect/);
});
