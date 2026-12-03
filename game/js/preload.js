/* TIMURAJI · Battle Chess — preload.js (BC.preload)
 * Battles used to fetch and decode hero art and VFX sprites on demand, mid-animation: on a slow phone network the
 * first battles opened with empty frames and stuttered while images arrived and decoded on the main thread.
 * After the page has loaded and gone idle, this warms every runtime image listed in BC.ASSETS (js/asset-manifest.js):
 * 4 at a time, low priority, decoded off-thread via img.decode(), and kept referenced so the decoded bitmaps stay cached.
 * BC.preload.first(urls) moves given images to the front of the queue (e.g. the armies of the match being started). */
(function (root) {
  'use strict';
  var BC = root.BC = root.BC || {};
  var queue = [], seen = {}, keep = [], active = 0, MAX = 4, started = false, done = 0;
  function pump() {
    while (active < MAX && queue.length) {
      var url = queue.shift();
      active++;
      load(url, function () { active--; done++; pump(); });
    }
  }
  function load(url, cb) {
    var img = new root.Image(), fin = false;
    function end() { if (fin) return; fin = true; cb(); }
    try { img.decoding = 'async'; img.fetchPriority = 'low'; } catch (e) { /* old browser */ }
    img.onload = function () { keep.push(img); if (img.decode) img.decode().then(end, end); else end(); };
    img.onerror = end;
    img.src = url;
    setTimeout(end, 15000);                   // never let one slow image stall the queue
  }
  function add(urls, front) {
    var fresh = [];
    (urls || []).forEach(function (u) { if (u && !seen[u]) { seen[u] = 1; fresh.push(u); } });
    queue = front ? fresh.concat(queue) : queue.concat(fresh);
    if (started) pump();
  }
  function start() {
    if (started) return; started = true;
    add(BC.ASSETS || []);
    pump();
  }
  function whenIdle(fn) {
    var go = function () { (root.requestIdleCallback || function (f) { return setTimeout(f, 200); })(fn, { timeout: 2500 }); };
    if (root.document && root.document.readyState !== 'complete') root.addEventListener('load', go, { once: true }); else go();
  }
  BC.preload = {
    first: function (urls) { add(urls, true); },
    start: start,
    stats: function () { return { done: done, queued: queue.length, active: active, total: Object.keys(seen).length }; }
  };
  if (root.document && root.Image) whenIdle(start);
})(typeof window !== 'undefined' ? window : globalThis);
