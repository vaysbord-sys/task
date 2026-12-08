/* A tiny fake DOM for mounting a screen under node --test (no jsdom here): elements with classes, attributes, data-*, style,
 * children, listeners and a small selector engine (tag, .class, [attr], [attr=v], :not(.class), descendant). innerHTML is kept
 * as a string (not parsed); getBoundingClientRect is a fixed box; animate() resolves at once. Not a test file by itself. */
'use strict';

function camel(s) { return s.replace(/-([a-z])/g, (m, c) => c.toUpperCase()); }
function kebab(s) { return s.replace(/[A-Z]/g, c => '-' + c.toLowerCase()); }

class Style {
  constructor() { this._p = {}; }
  setProperty(k, v) { this._p[k] = String(v); }
  getPropertyValue(k) { return this._p[k] || ''; }
  removeProperty(k) { delete this._p[k]; }
}
function makeStyle() {
  const st = new Style();
  return new Proxy(st, {
    get(t, k) { if (k in t) return typeof t[k] === 'function' ? t[k].bind(t) : t[k]; return typeof k === 'string' ? (t._p[kebab(k)] || '') : undefined; },
    set(t, k, v) { if (k === '_p') t._p = v; else if (k === 'cssText') t._p = {}; else t._p[kebab(k)] = String(v); return true; }
  });
}

class Node0 {
  constructor(doc) { this.ownerDocument = doc; this.parentNode = null; this.childNodes = []; this._ls = {}; }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
  get nextSibling() { const p = this.parentNode; if (!p) return null; const i = p.childNodes.indexOf(this); return p.childNodes[i + 1] || null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument.documentElement; }
  appendChild(c) { if (c.nodeType === 11) { c.childNodes.slice().forEach(x => this.appendChild(x)); return c; } if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.childNodes.push(c); return c; }
  append() { Array.from(arguments).forEach(c => this.appendChild(typeof c === 'string' ? this.ownerDocument.createTextNode(c) : c)); }
  prepend(c) { return this.insertBefore(c, this.firstChild); }
  insertBefore(c, ref) {
    if (!ref) return this.appendChild(c);
    if (c.parentNode) c.parentNode.removeChild(c);
    const i = this.childNodes.indexOf(ref); c.parentNode = this;
    if (i < 0) this.childNodes.push(c); else this.childNodes.splice(i, 0, c);
    return c;
  }
  removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; return c; }
  replaceChild(n, o) { this.insertBefore(n, o); return this.removeChild(o); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
  addEventListener(t, f) { (this._ls[t] = this._ls[t] || []).push(f); }
  removeEventListener(t, f) { this._ls[t] = (this._ls[t] || []).filter(x => x !== f); }
  dispatchEvent(e) {
    e.target = e.target || this; e.currentTarget = this;
    if (!e.preventDefault) e.preventDefault = function () { this.defaultPrevented = true; };
    if (!e.stopPropagation) e.stopPropagation = function () { this._stop = true; };
    (this._ls[e.type] || []).slice().forEach(f => f.call(this, e));
    if (!e._stop && e.bubbles !== false && this.parentNode) this.parentNode.dispatchEvent(e);
    return !e.defaultPrevented;
  }
  get textContent() { return this.nodeType === 3 ? this.data : this.childNodes.map(n => n.textContent).join('') + (this._html ? this._html.replace(/<[^>]*>/g, '') : ''); }
  set textContent(v) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; this._html = ''; if (v !== '' && v != null) this.appendChild(this.ownerDocument.createTextNode(String(v))); }
}

class Text0 extends Node0 { constructor(doc, s) { super(doc); this.nodeType = 3; this.data = s; } get nodeValue() { return this.data; } }
class Frag0 extends Node0 { constructor(doc) { super(doc); this.nodeType = 11; } }

class El extends Node0 {
  constructor(doc, tag, ns) {
    super(doc); this.nodeType = 1; this.tagName = String(tag).toUpperCase(); this.localName = String(tag).toLowerCase(); this.namespaceURI = ns || null;
    this.attributes = {}; this.style = makeStyle(); this._html = ''; this.disabled = false; this.hidden = false;
    const self = this;
    this.dataset = new Proxy({}, {
      get(t, k) { const v = self.attributes['data-' + kebab(String(k))]; return v === undefined ? undefined : v; },
      set(t, k, v) { self.attributes['data-' + kebab(String(k))] = String(v); return true; },
      deleteProperty(t, k) { delete self.attributes['data-' + kebab(String(k))]; return true; },
      has(t, k) { return ('data-' + kebab(String(k))) in self.attributes; },
      ownKeys() { return Object.keys(self.attributes).filter(a => a.indexOf('data-') === 0).map(a => camel(a.slice(5))); },
      getOwnPropertyDescriptor() { return { enumerable: true, configurable: true }; }
    });
    this.classList = {
      add() { Array.from(arguments).forEach(c => { const s = self._cls(); if (s.indexOf(c) < 0) { s.push(c); self._setCls(s); } }); },
      remove() { Array.from(arguments).forEach(c => self._setCls(self._cls().filter(x => x !== c))); },
      toggle(c, on) { const has = self._cls().indexOf(c) >= 0; const want = on === undefined ? !has : !!on; if (want) this.add(c); else this.remove(c); return want; },
      contains(c) { return self._cls().indexOf(c) >= 0; },
      replace(a, b) { if (this.contains(a)) { this.remove(a); this.add(b); } }
    };
  }
  _cls() { return (this.attributes['class'] || '').split(/\s+/).filter(Boolean); }
  _setCls(a) { this.attributes['class'] = a.join(' '); }
  get className() { return this.attributes['class'] || ''; }
  set className(v) { this.attributes['class'] = String(v); }
  get id() { return this.attributes.id || ''; }
  set id(v) { this.attributes.id = String(v); }
  get title() { return this.attributes.title || ''; }
  set title(v) { this.attributes.title = String(v); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  removeAttribute(k) { delete this.attributes[k]; }
  toggleAttribute(k, on) { const want = on === undefined ? !(k in this.attributes) : !!on; if (want) this.attributes[k] = ''; else delete this.attributes[k]; return want; }
  get innerHTML() { return this._html || ''; }
  set innerHTML(v) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; this._html = String(v == null ? '' : v); }
  get outerHTML() { return '<' + this.localName + '>' + this.innerHTML + '</' + this.localName + '>'; }
  replaceChildren() { this.innerHTML = ''; this.append.apply(this, arguments); }
  getBoundingClientRect() { const r = this.ownerDocument._rect(this); return Object.assign({ x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height }, r); }
  getClientRects() { return [this.getBoundingClientRect()]; }
  get offsetWidth() { return this.getBoundingClientRect().width; }
  get offsetHeight() { return this.getBoundingClientRect().height; }
  get clientWidth() { return this.offsetWidth; }
  get clientHeight() { return this.offsetHeight; }
  focus() { this.ownerDocument.activeElement = this; }
  blur() {}
  click() { this.dispatchEvent({ type: 'click', bubbles: true }); }
  setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return false; }
  scrollIntoView() {}
  animate() { const a = { finished: Promise.resolve(), cancel() {}, finish() {}, play() {}, pause() {}, onfinish: null, currentTime: 0 }; setTimeout(() => { if (a.onfinish) a.onfinish(); }, 0); return a; }
  getAnimations() { return []; }
  matches(sel) { return sel.split(',').some(s => matchChain(this, parse(s.trim()))); }
  closest(sel) { let n = this; while (n && n.nodeType === 1) { if (n.matches(sel)) return n; n = n.parentNode; } return null; }
  querySelectorAll(sel) { const out = []; const chains = sel.split(',').map(s => parse(s.trim())); walk(this, n => { if (chains.some(c => matchChain(n, c))) out.push(n); }); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getElementsByClassName(c) { return this.querySelectorAll('.' + c); }
  get content() { return new Frag0(this.ownerDocument); }
}

function walk(root, f) { root.childNodes.forEach(n => { if (n.nodeType === 1) { f(n); walk(n, f); } }); }
// selector: compound (tag, .c, #id, [a], [a=v], :not(...)) joined by spaces (descendant) or '>' (child)
function parse(sel) {
  const parts = []; let rel = ' ';
  sel.replace(/>/g, ' > ').split(/\s+/).filter(Boolean).forEach(tok => { if (tok === '>') { rel = '>'; return; } parts.push({ rel, c: compound(tok) }); rel = ' '; });
  return parts;
}
function compound(tok) {
  const c = { tag: null, cls: [], id: null, attrs: [], not: [] };
  let s = tok;
  s = s.replace(/:not\(([^)]*)\)/g, (m, inner) => { c.not.push(compound(inner)); return ''; });
  s = s.replace(/\[([\w-]+)(?:([~^$*]?=)["']?([^"'\]]*)["']?)?\]/g, (m, a, op, v) => { c.attrs.push({ a, op, v }); return ''; });
  const m = s.match(/^[a-zA-Z][\w-]*/); if (m) { c.tag = m[0].toUpperCase(); s = s.slice(m[0].length); }
  s.replace(/([.#])([\w-]+)/g, (x, k, v) => { if (k === '.') c.cls.push(v); else c.id = v; });
  return c;
}
function matchC(n, c) {
  if (!n || n.nodeType !== 1) return false;
  if (c.tag && n.tagName !== c.tag) return false;
  if (c.id && n.id !== c.id) return false;
  const cl = n._cls(); if (c.cls.some(x => cl.indexOf(x) < 0)) return false;
  for (const at of c.attrs) {
    const v = n.getAttribute(at.a); if (v == null) return false;
    if (at.op === '=' && v !== at.v) return false;
    if (at.op === '^=' && v.indexOf(at.v) !== 0) return false;
    if (at.op === '*=' && v.indexOf(at.v) < 0) return false;
  }
  if (c.not.some(x => matchC(n, x))) return false;
  return true;
}
function matchChain(n, parts) {
  if (!parts.length) return false;
  let i = parts.length - 1;
  if (!matchC(n, parts[i].c)) return false;
  let cur = n;
  while (i > 0) {
    const rel = parts[i].rel; i--;
    if (rel === '>') { cur = cur.parentNode; if (!matchC(cur, parts[i].c)) return false; }
    else { cur = cur.parentNode; while (cur && cur.nodeType === 1 && !matchC(cur, parts[i].c)) cur = cur.parentNode; if (!cur || cur.nodeType !== 1) return false; }
  }
  return true;
}

function install(opts) {
  opts = opts || {};
  const W = opts.width || 390, H = opts.height || 844;
  const doc = { _ls: {}, hidden: false, visibilityState: 'visible', activeElement: null };
  doc._rect = (el) => {
    if (el.attributes['data-testid'] === 'tr-cmd') return { left: 0, top: H - 140, width: W, height: 140 };
    if (el._cls().indexOf('tr-stage') >= 0) return { left: 0, top: 60, width: W, height: H - 200 };
    return { left: 0, top: 0, width: 80, height: 100 };
  };
  doc.createElement = (t) => new El(doc, t);
  doc.createElementNS = (ns, t) => new El(doc, t, ns);
  doc.createTextNode = (s) => new Text0(doc, String(s));
  doc.createDocumentFragment = () => new Frag0(doc);
  doc.documentElement = new El(doc, 'html');
  doc.body = new El(doc, 'body');
  doc.documentElement.appendChild(doc.body);
  doc.addEventListener = (t, f) => { (doc._ls[t] = doc._ls[t] || []).push(f); };
  doc.removeEventListener = (t, f) => { doc._ls[t] = (doc._ls[t] || []).filter(x => x !== f); };
  doc.dispatchEvent = (e) => { (doc._ls[e.type] || []).slice().forEach(f => f(e)); return true; };
  doc.querySelector = (s) => doc.documentElement.querySelector(s);
  doc.querySelectorAll = (s) => doc.documentElement.querySelectorAll(s);
  doc.getElementById = (id) => doc.documentElement.querySelector('#' + id);
  const win = { innerWidth: W, innerHeight: H, devicePixelRatio: 2, _ls: {},
    addEventListener(t, f) { (this._ls[t] = this._ls[t] || []).push(f); },
    removeEventListener(t, f) { this._ls[t] = (this._ls[t] || []).filter(x => x !== f); },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => makeStyle() };
  const saved = {};
  const set = { document: doc, window: win, requestAnimationFrame: (f) => setTimeout(() => f(Date.now()), 0), cancelAnimationFrame: (t) => clearTimeout(t),
    getComputedStyle: win.getComputedStyle };
  Object.keys(set).forEach(k => { saved[k] = Object.getOwnPropertyDescriptor(global, k); Object.defineProperty(global, k, { value: set[k], configurable: true, writable: true }); });
  return {
    document: doc, window: win,
    /** hide / show the app (fires visibilitychange) */
    setHidden(v) { doc.hidden = !!v; doc.visibilityState = v ? 'hidden' : 'visible'; doc.dispatchEvent({ type: 'visibilitychange' }); },
    restore() { Object.keys(set).forEach(k => { if (saved[k]) Object.defineProperty(global, k, saved[k]); else delete global[k]; }); }
  };
}

/** h(sel, attrs, ...kids): the same element builder as BC.ui.h (js/ui-app.js), over the fake document */
function h(sel, attrs) {
  const m = String(sel).match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i) || [];
  const el = document.createElement(m[1] || 'div');
  const cls = []; (m[2] || '').replace(/([.#])([\w-]+)/g, (x, k, v) => { if (k === '.') cls.push(v); else el.id = v; });
  if (cls.length) el.className = cls.join(' ');
  const kids = Array.prototype.slice.call(arguments, 2);
  if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  if (attrs) Object.keys(attrs).forEach(k => {
    const v = attrs[k];
    if (v == null || v === false) return;
    if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(p => { if (p.indexOf('--') === 0) el.style.setProperty(p, v[p]); else el.style[p] = v[p]; });
    else if (k === 'dataset') Object.keys(v).forEach(d => { el.dataset[d] = v[d]; });
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (/^on[A-Z]/.test(k)) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  (function add(list) { list.forEach(c => { if (c == null || c === false) return; if (Array.isArray(c)) add(c); else el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
  return el;
}

module.exports = { install, h };
