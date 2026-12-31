// A page without a browser: the few DOM parts React needs to mount the lab, and an address bar with a history that behaves
// like a browser's. Setting `hash` adds an entry, `replace` and `replaceState` do not; the first two fire `hashchange` in a
// later task, `replaceState` never does.
export function installFakePage(startHash) {
  const HTML = 'http://www.w3.org/1999/xhtml';
  class Node {
    childNodes = []; parentNode = null; listeners = []; style = { setProperty() {} }; dataset = {}; attrs = new Map();
    constructor(type, name, text = '') { this.nodeType = type; this.nodeName = this.tagName = name; this.nodeValue = text; }
    namespaceURI = HTML;
    get ownerDocument() { return document; }
    get parentElement() { return this.parentNode; }
    get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
    get firstChild() { return this.childNodes[0] ?? null; }
    get lastChild() { return this.childNodes.at(-1) ?? null; }
    get nextSibling() { const all = this.parentNode?.childNodes ?? []; return all[all.indexOf(this) + 1] ?? null; }
    get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((n) => n.textContent).join(''); }
    set textContent(v) { this.childNodes = v === '' ? [] : [new Node(3, '#text', String(v))]; }
    insertBefore(n, before) {
      n.parentNode?.removeChild(n);
      this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, n);
      n.parentNode = this;
      return n;
    }
    appendChild(n) { return this.insertBefore(n, null); }
    removeChild(n) { this.childNodes = this.childNodes.filter((c) => c !== n); n.parentNode = null; return n; }
    contains(n) { for (let at = n; at; at = at.parentNode) if (at === this) return true; return false; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    removeAttribute(k) { this.attrs.delete(k); }
    hasAttribute(k) { return this.attrs.has(k); }
    addEventListener(type, fn) { this.listeners.push([type, fn]); }
    removeEventListener(type, fn) { this.listeners = this.listeners.filter(([t, f]) => t !== type || f !== fn); }
    fire(event) { for (const [type, fn] of [...this.listeners]) if (type === event.type) fn.call(this, event); }
    *all() { yield this; for (const c of this.childNodes) yield* c.all(); }
    focus() {} scrollTo() {} getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, width: 0, height: 0 }; }
    offsetTop = 0; scrollTop = 0; clientHeight = 0; scrollHeight = 0;
  }
  const document = new Node(9, '#document');
  const window = new Node(0, 'window');
  Object.assign(document, {
    defaultView: window, documentElement: new Node(1, 'HTML'), body: new Node(1, 'BODY'), activeElement: null, title: '', visibilityState: 'visible', compatMode: 'CSS1Compat',
    createElement: (n) => new Node(1, n.toUpperCase()), createElementNS: (ns, n) => Object.assign(new Node(1, n), { namespaceURI: ns }),
    createTextNode: (t) => new Node(3, '#text', t), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
  });

  // Fragments as a browser serializes them: quotes, spaces and angle brackets are percent-encoded, the rest stays as typed.
  const fragment = (h) => { const u = new URL('http://localhost/'); u.hash = h; return u.hash; };
  let entries = [fragment(startHash)], at = 0, stopped = false;
  const page = { events: 0, get entries() { return entries.length; }, get hash() { return entries[at]; } };
  const changed = () => stopped || setTimeout(() => { page.events++; window.fire(new Event('hashchange')); });
  const location = {
    get hash() { return entries[at]; },
    set hash(h) { h = fragment(h); if (h !== entries[at]) { entries = [...entries.slice(0, ++at), h]; changed(); } },
    replace(h) { h = fragment(h); if (h !== entries[at]) { entries[at] = h; changed(); } },
    get href() { return 'http://localhost/' + entries[at]; }, search: '', pathname: '/', protocol: 'http:', hostname: 'localhost', origin: 'http://localhost',
  };
  const history = { state: null, replaceState(_state, _title, h) { entries[at] = fragment(h); } };
  const store = new Map([['statum-lab:lang', 'en']]);
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: () => null, length: 0 };
  Object.assign(window, {
    document, location, history, localStorage: storage, sessionStorage: storage, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    matchMedia: (media) => ({ media, matches: /reduced-motion/.test(media), addEventListener() {}, removeEventListener() {} }),
    getSelection: () => null, getComputedStyle: () => ({}), performance, setTimeout, clearTimeout,
    requestAnimationFrame: (fn) => setTimeout(() => fn(performance.now())), cancelAnimationFrame: clearTimeout,
    HTMLIFrameElement: class {}, HTMLElement: Node, Element: Node, Node,
  });
  for (const k of ['document', 'location', 'history', 'localStorage', 'sessionStorage', 'matchMedia', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'HTMLElement', 'Element', 'Node']) {
    Object.defineProperty(globalThis, k, { value: window[k], configurable: true, writable: true });
  }
  Object.defineProperty(globalThis, 'window', { value: window, configurable: true, writable: true });

  const root = document.body.appendChild(new Node(1, 'DIV'));
  const event = (type, more) => Object.assign(new Event(type, { cancelable: true }), more);
  return Object.assign(page, {
    root,
    find: (test) => [...root.all()].find((n) => n.nodeType === 1 && test(n)) ?? null,
    open(h) { location.hash = h; },
    /** No more hashchange events: an address that never settles must not keep the test process alive. */
    stop() { stopped = true; },
    back() { at--; changed(); },
    forward() { at++; changed(); },
    key(key) { window.fire(event('keydown', { key, altKey: false, ctrlKey: false, metaKey: false })); },
    /** A click with the left button: React's listeners on the root run first, then the link is followed. */
    click(node) {
      const e = event('click', { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false });
      Object.defineProperty(e, 'target', { value: node });
      root.fire(e);
      if (!e.defaultPrevented && node.hasAttribute('href')) location.hash = node.getAttribute('href');
    },
  });
}
