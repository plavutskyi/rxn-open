// A window just large enough for the bridge: elements with tags, attributes and classes, the selectors the bridge
// asks (`input`, `dialog[open]`, `[role='dialog']`, `[contenteditable]:not([contenteditable='false'])`,
// `.ryntra-scalp-keys`), key events that bubble from the element pressed to the window, focus, storage and Tauri's IPC.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/** Splits a selector list at its top-level commas. */
function list(selector) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i];
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(selector.slice(start).trim());
  return parts;
}

/** Whether one element matches one compound selector: a tag, classes, attributes, `:not(…)`. */
function compound(el, sel) {
  let rest = sel;
  const tag = /^[a-z][a-z0-9-]*/i.exec(rest);
  if (tag) {
    if (el.tagName !== tag[0].toLowerCase()) return false;
    rest = rest.slice(tag[0].length);
  }
  while (rest.length) {
    let m;
    if ((m = /^\.([\w-]+)/.exec(rest))) {
      if (!el.classList.contains(m[1])) return false;
    } else if ((m = /^\[([\w-]+)(?:='([^']*)')?\]/.exec(rest))) {
      if (!el.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
    } else if ((m = /^:not\((.+?\])\)/.exec(rest))) {
      if (compound(el, m[1])) return false;
    } else {
      throw new Error(`fake window: selector not understood: ${sel}`);
    }
    rest = rest.slice(m[0].length);
  }
  return true;
}

export class FakeElement {
  constructor(tagName, attrs = {}, doc = null) {
    this.tagName = tagName.toLowerCase();
    this.attrs = new Map(Object.entries(attrs));
    this.children = [];
    this.parentNode = null;
    this.ownerDocument = doc;
    this.listeners = new Map();
    this.drawn = true;
    const el = this;
    this.classList = { contains: (c) => String(el.attrs.get('class') ?? '').split(/\s+/).includes(c) };
  }
  hasAttribute(name) {
    return this.attrs.has(name);
  }
  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentNode = this;
      node.ownerDocument = this.ownerDocument;
      this.children.push(node);
    }
    return this;
  }
  matches(selector) {
    return list(selector).some((sel) => compound(this, sel));
  }
  closest(selector) {
    for (let el = this; el && el instanceof FakeElement; el = el.parentNode) if (el.matches(selector)) return el;
    return null;
  }
  contains(other) {
    for (let el = other; el; el = el.parentNode) if (el === this) return true;
    return false;
  }
  *walk() {
    yield this;
    for (const child of this.children) yield* child.walk();
  }
  getClientRects() {
    return this.drawn ? [{}] : [];
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  /** Bubbles from here to the document's root, then the window. */
  dispatchEvent(event) {
    event.target ??= this;
    for (let el = this; el; el = el.parentNode) {
      if (event.stopped) break;
      event.currentTarget = el;
      for (const fn of el.listeners.get(event.type) ?? []) fn(event);
    }
    const win = this.ownerDocument?.defaultView;
    if (win && !event.stopped) for (const fn of win.listeners.get(event.type) ?? []) fn(event);
    return !event.defaultPrevented;
  }
}

export class FakeKeyboardEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.key = init.key ?? '';
    this.code = init.code ?? '';
    this.shiftKey = Boolean(init.shiftKey);
    this.ctrlKey = Boolean(init.ctrlKey);
    this.altKey = Boolean(init.altKey);
    this.metaKey = Boolean(init.metaKey);
    this.repeat = Boolean(init.repeat);
    this.bubbles = Boolean(init.bubbles);
    this.defaultPrevented = false;
    this.isTrusted = false;
    this.stopped = false;
    this.target = null;
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
  stopPropagation() {
    this.stopped = true;
  }
}

/** A window on `origin` with Tauri's IPC recorded in `calls`; `answer(cmd, args)` gives the shell's answers. */
export function fakeWindow({ origin = 'https://rxn.gg', pathname = '/trade', answer = () => null, now = () => 1000 } = {}) {
  const calls = [];
  const listeners = new Map();
  const session = new Map();
  const local = new Map();
  class Registration {}
  Registration.prototype.showNotification = function original() {
    throw new Error('the browser’s own notification');
  };
  class Win {}
  Object.defineProperty(Win.prototype, 'documentPictureInPicture', { get: () => ({ requestWindow() {} }), configurable: true });
  const win = Object.create(Win.prototype);
  const doc = {
    defaultView: win,
    visibilityState: 'visible',
    focused: true,
    hasFocus() {
      return this.focused;
    },
  };
  const html = new FakeElement('html', {}, doc);
  const body = new FakeElement('body', {}, doc);
  html.append(body);
  doc.documentElement = html;
  doc.body = body;
  doc.querySelectorAll = (selector) => [...html.walk()].filter((el) => el.matches(selector));
  doc.querySelector = (selector) => doc.querySelectorAll(selector)[0] ?? null;
  doc.create = (tag, attrs) => new FakeElement(tag, attrs, doc);
  Object.assign(win, {
    location: { origin, pathname, href: `${origin}${pathname}` },
    document: doc,
    listeners,
    name: '',
    Window: Win,
    ServiceWorkerRegistration: Registration,
    KeyboardEvent: FakeKeyboardEvent,
    Notification: function BrowserNotification() {},
    performance: { now },
    sessionStorage: { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => session.set(k, String(v)) },
    localStorage: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)) },
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 5)),
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn));
    },
    dispatchEvent(event) {
      for (const fn of [...(listeners.get(event.type) ?? [])]) fn(event);
      return true;
    },
    __TAURI_INTERNALS__: {
      invoke(cmd, args) {
        calls.push({ cmd, args });
        try {
          return Promise.resolve(answer(cmd, args));
        } catch (error) {
          return Promise.reject(error);
        }
      },
    },
  });
  win.close = function browserClose() {
    calls.push({ cmd: 'browser.close' });
  };
  return { win, doc, calls, session, local };
}

/** A trusted key press from the keyboard on `target`, as the system delivers it. */
export function press(target, init) {
  const event = new FakeKeyboardEvent('keydown', { bubbles: true, ...init });
  event.isTrusted = true;
  target.dispatchEvent(event);
  return event;
}

/** The bridge file, as the shell injects it: an expression that is the bridge's function. */
export function loadBridge() {
  const source = readFileSync(new URL('../bridge/bridge.js', import.meta.url), 'utf8');
  return vm.runInThisContext(source, { filename: 'bridge.js' });
}
