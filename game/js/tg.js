/* TIMURAJI · Telegram Mini App glue. Runs only inside Telegram (window.Telegram.WebApp.initData present); a no-op elsewhere.
 * ready + expand, no swipe-to-close, dark-purple header/background, Telegram BackButton = the game's Escape / back to hub,
 * light haptic on piece select and medium on a KO (wraps BC.app.sound), viewport height + safe-area insets as CSS vars. */
(function (root) {
  'use strict';
  var BC = root.BC = root.BC || {};
  BC.tg = { active: false };
  if (typeof document === 'undefined') return;
  // The SDK is loaded only when Telegram opened us (init data in the URL hash), so the web/artifact build never fetches it.
  if (!(root.Telegram && root.Telegram.WebApp)) {
    if (!/tgWebApp(Data|Version|Platform)=/.test(String(root.location && root.location.hash))) return;
    var sdk = document.createElement('script');
    sdk.src = 'https://telegram.org/js/telegram-web-app.js';
    sdk.onload = function () { boot(root.Telegram && root.Telegram.WebApp); };
    document.head.appendChild(sdk);
    return;
  }
  boot(root.Telegram.WebApp);
  function boot(tg) {
  if (!tg || !tg.initData) return;
  BC.tg = { active: true, webApp: tg };
  var BG = '#0F0424';
  function safe(fn) { try { fn(); } catch (e) { /* older Telegram client: feature missing */ } }

  safe(function () { tg.ready(); });
  safe(function () { tg.expand(); });
  safe(function () { if (typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes(); });
  safe(function () { tg.setHeaderColor(BG); });
  safe(function () { tg.setBackgroundColor(BG); });
  safe(function () { if (typeof tg.setBottomBarColor === 'function') tg.setBottomBarColor(BG); });

  // viewport + safe areas → CSS vars (Telegram also sets --tg-safe-area-inset-* itself on newer clients)
  var html = document.documentElement;
  html.classList.add('tg');
  function px(v) { return (v | 0) + 'px'; }
  function vars() {
    safe(function () { if (tg.viewportStableHeight) html.style.setProperty('--tg-vh', px(tg.viewportStableHeight)); });
    safe(function () {
      var s = tg.safeAreaInset || {}, c = tg.contentSafeAreaInset || {};
      ['top', 'bottom', 'left', 'right'].forEach(function (k) { html.style.setProperty('--tg-inset-' + k, px((s[k] || 0) + (c[k] || 0))); });
    });
  }
  vars();
  safe(function () { ['viewportChanged', 'safeAreaChanged', 'contentSafeAreaChanged'].forEach(function (ev) { tg.onEvent(ev, vars); }); });
  var st = document.createElement('style');
  st.textContent = 'html.tg,html.tg body{overscroll-behavior:none;background-color:' + BG + '}' +
    'html.tg body{padding:var(--tg-inset-top,0) var(--tg-inset-right,0) var(--tg-inset-bottom,0) var(--tg-inset-left,0);box-sizing:border-box}' +
    'html.tg .app{min-height:calc(var(--tg-vh,100dvh) - var(--tg-inset-top,0px) - var(--tg-inset-bottom,0px))}';
  document.head.appendChild(st);

  // BackButton: visible off the hub; press = Escape (closes the top sheet, pauses a match…), else back to the hub
  function app() { return BC.app; }
  function route() { var a = app(); return a && a.current ? a.current() : null; }
  safe(function () {
    var bb = tg.BackButton; if (!bb) return;
    bb.onClick(function () {
      var ev; try { ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); } catch (e) { ev = null; }
      if (ev) root.dispatchEvent(ev);
      var r = route();
      if ((!ev || !ev.defaultPrevented) && r && r !== 'hub' && r !== 'match' && app()) app().go('hub', {}, { replace: true });
    });
    var shown = null;
    setInterval(function () {
      var want = !!(route() && route() !== 'hub') || !!document.querySelector('.layer:not(.out)');
      if (want !== shown) { shown = want; safe(function () { if (want) bb.show(); else bb.hide(); }); }
    }, 250);
  });

  // haptics: hook the game's sound cues (BC.app.sound is looked up on every call by the board/fx code)
  function hookSound() {
    var a = app(); if (!a || typeof a.sound !== 'function' || a.sound._tg) return !!(a && a.sound && a.sound._tg);
    var orig = a.sound;
    a.sound = function (cue) {
      var hf = tg.HapticFeedback;
      if (hf) safe(function () { if (cue === 'select') hf.impactOccurred('light'); else if (cue === 'ko') hf.impactOccurred('medium'); });
      return orig.apply(this, arguments);
    };
    a.sound._tg = true;
    return true;
  }
  if (!hookSound()) document.addEventListener('DOMContentLoaded', hookSound);
  }
})(typeof window !== 'undefined' ? window : globalThis);
