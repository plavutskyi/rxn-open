/**
 * The browser for the desk's tests: a channel every page hears, a lock one page holds, a socket to the venue,
 * and a clock — all in memory. Two pages are two sets of objects on one channel and one lock.
 */

/** One channel, many pages: a message reaches every page but its sender, after the turn that sent it (as a browser's does). */
export function channel() {
  const pages = new Set();
  const queue = [];
  let flushing = false;
  const flush = () => {
    flushing = false;
    while (queue.length) {
      const [from, message] = queue.shift();
      for (const page of [...pages]) if (page !== from && !page.closed) for (const l of [...page.listeners]) l(structuredClone(message));
    }
  };
  return {
    sent: [],
    open() {
      const page = { listeners: new Set(), closed: false };
      pages.add(page);
      const self = this;
      return {
        post(message) {
          if (page.closed) return;
          self.sent.push(message);
          queue.push([page, message]);
          if (!flushing) {
            flushing = true;
            queueMicrotask(flush);
          }
        },
        listen(listener) {
          page.listeners.add(listener);
          return () => page.listeners.delete(listener);
        },
        close() {
          page.closed = true;
          pages.delete(page);
        },
      };
    },
  };
}

/** One lock for every page: the first to ask holds it; the next waits until it is given up. */
export function locks() {
  const held = new Map();
  const waiting = new Map();
  const grant = (name) => {
    if (held.has(name)) return;
    const next = (waiting.get(name) ?? []).shift();
    if (!next) return;
    held.set(name, next);
    queueMicrotask(next.granted);
  };
  return {
    holder: (name) => held.get(name)?.who ?? null,
    forPage(who) {
      return {
        hold(name, granted, lost, options = {}) {
          const entry = { who, granted, lost };
          if (options.steal && held.has(name)) {
            const old = held.get(name);
            held.delete(name);
            queueMicrotask(() => old.lost?.());
          }
          waiting.set(name, [...(waiting.get(name) ?? []), entry]);
          grant(name);
          return () => {
            if (held.get(name) === entry) {
              held.delete(name);
              grant(name);
            } else waiting.set(name, (waiting.get(name) ?? []).filter((e) => e !== entry));
          };
        },
      };
    },
  };
}

/** A clock whose timers run only when the test moves it. */
export function clock() {
  let now = 1_000_000;
  let id = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimer: (run, ms) => {
      id += 1;
      timers.set(id, { at: now + ms, run });
      return id;
    },
    clearTimer: (t) => timers.delete(t),
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = Math.max(now, due[1].at);
        due[1].run();
        await settle();
      }
      now = end;
      await settle();
    },
  };
}

/** Lets every message and microtask of the moment through. */
export async function settle() {
  for (let i = 0; i < 20; i += 1) await new Promise((resolve) => setImmediate(resolve));
}

/** The venue: every real socket opened, what each was sent, and a way to speak on it. */
export function venue() {
  const sockets = [];
  return {
    sockets,
    open(url) {
      const ws = { url, readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null, onerror: null, closed: false };
      ws.send = (text) => {
        if (ws.readyState !== 1) throw new Error("send on a socket that is not open");
        ws.sent.push(JSON.parse(text));
      };
      ws.close = () => {
        if (ws.closed) return;
        ws.closed = true;
        ws.readyState = 3;
        queueMicrotask(() => ws.onclose?.({}));
      };
      ws.up = () => {
        ws.readyState = 1;
        ws.onopen?.({});
      };
      ws.say = (message) => ws.onmessage?.({ data: JSON.stringify(message) });
      ws.drop = () => {
        ws.closed = true;
        ws.readyState = 3;
        ws.onclose?.({});
      };
      sockets.push(ws);
      return ws;
    },
    /** Sockets still open. */
    live: () => sockets.filter((s) => !s.closed),
    /** Asks a socket was sent, as `method type coin`. */
    asks: (ws) => ws.sent.filter((m) => m.method === "subscribe" || m.method === "unsubscribe").map((m) => `${m.method} ${m.subscription.type}${m.subscription.coin ? ` ${m.subscription.coin}` : ""}`),
  };
}

/** A feed's side of a socket: what it heard, opened, closed. */
export function feed(socket) {
  const heard = [];
  const log = { heard, opened: 0, closed: 0, socket };
  socket.onopen = () => (log.opened += 1);
  socket.onmessage = (e) => heard.push(JSON.parse(e.data));
  socket.onclose = () => (log.closed += 1);
  return log;
}
