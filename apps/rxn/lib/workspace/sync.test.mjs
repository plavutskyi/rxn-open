import assert from "node:assert/strict";
import test from "node:test";
import { channel, clock, settle } from "./fakes.mjs";
import { windowsIn, windowsOfPage } from "./model.ts";
import { defaultWorkspace } from "./presets.ts";
import { DeskFollower, DeskOwner, GONE_MS } from "./sync.ts";

/**
 * The desk and a window out on another monitor, one state: two pages on one channel. A change made out there
 * reaches the desk and comes back to every page; the window closed, or gone silent, gives its windows back where they
 * stood; the desk gone, the window out there closes.
 */

const NAMES = { scalp: "Scalp", "perp-spot": "Perp + spot", four: "4 books", flow: "Flow" };

async function deskWithWindowOut() {
  const bus = channel();
  const time = clock();
  const timers = { setTimer: time.setTimer, clearTimer: time.clearTimer, now: time.now };
  const kept = [];
  const owner = new DeskOwner(bus.open(), defaultWorkspace(NAMES), (ws) => kept.push(ws), timers);
  const page = owner.state.pages[0];
  const dom = windowsOfPage(page).find((id) => owner.state.windows[id].type === "dom");
  owner.dispatch({ t: "popout", page: page.id, windows: [dom], active: dom, rect: null });
  const pop = Object.keys(owner.state.popouts)[0];
  const states = [];
  let orphaned = 0;
  const follower = new DeskFollower(bus.open(), pop, (ws) => states.push(ws), () => (orphaned += 1), timers);
  await settle();
  return { bus, time, owner, follower, states, kept, dom, pop, page, orphaned: () => orphaned };
}

test("the window out there hears the desk's state at once, its own window in it", async () => {
  const { follower, dom, pop } = await deskWithWindowOut();
  assert.ok(follower.state);
  assert.deepEqual(windowsIn(follower.state.popouts[pop].root), [dom]);
});

test("a coin picked out there moves the whole colour on the desk, and every page hears it", async () => {
  const { owner, follower, states, dom, page } = await deskWithWindowOut();
  follower.dispatch({ t: "instrument", id: dom, instrument: { coin: "ETH", kind: "perp" } });
  await settle();
  const chart = windowsOfPage(owner.state.pages[0]).find((id) => owner.state.windows[id].type === "chart");
  assert.equal(owner.state.windows[dom].instrument.coin, "ETH");
  assert.equal(owner.state.windows[chart].instrument.coin, "ETH", "the chart in orange on the desk follows the book out there");
  assert.equal(states.at(-1).windows[chart].instrument.coin, "ETH");
  // And the other way: the desk's change reaches the window out there.
  owner.dispatch({ t: "instrument", id: chart, instrument: { coin: "SOL", kind: "perp" } });
  await settle();
  assert.equal(follower.state.windows[dom].instrument.coin, "SOL");
  // Settings too.
  follower.dispatch({ t: "settings", id: dom, settings: { step: 5 } });
  await settle();
  assert.deepEqual(owner.state.windows[dom].settings, { step: 5 });
  assert.equal(page.id, owner.state.pages[0].id);
});

test("the window out there closed: its windows come back where they stood", async () => {
  const { owner, follower, dom, pop } = await deskWithWindowOut();
  follower.leave();
  await settle();
  assert.equal(owner.state.popouts[pop], undefined);
  assert.ok(windowsOfPage(owner.state.pages[0]).includes(dom));
});

test("the window out there gone silent: the desk takes its windows back by itself", async () => {
  const { owner, follower, time, dom, pop } = await deskWithWindowOut();
  follower.dispose();
  await time.advance(GONE_MS + 3_000);
  assert.equal(owner.state.popouts[pop], undefined);
  assert.ok(windowsOfPage(owner.state.pages[0]).includes(dom));
});

test("the desk gone: the window out there closes; opened again, the desk puts the windows back", async () => {
  const { owner, time, orphaned, bus, dom } = await deskWithWindowOut();
  owner.dispose();
  await time.advance(GONE_MS + 3_000);
  assert.equal(orphaned(), 1);
  // The desk opens again with what it kept: a window out there nobody answers for comes back in place.
  const again = new DeskOwner(bus.open(), owner.state, () => undefined, { setTimer: time.setTimer, clearTimer: time.clearTimer, now: time.now });
  await time.advance(GONE_MS + 3_000);
  assert.deepEqual(again.state.popouts, {});
  assert.ok(windowsOfPage(again.state.pages[0]).includes(dom));
});

test("a desk opened again while the window out there lives: it keeps the window out there", async () => {
  const { owner, bus, time, follower, pop } = await deskWithWindowOut();
  owner.dispose();
  const again = new DeskOwner(bus.open(), owner.state, () => undefined, { setTimer: time.setTimer, clearTimer: time.clearTimer, now: time.now });
  await time.advance(GONE_MS + 3_000);
  assert.ok(again.state.popouts[pop], "the window out there said it is alive");
  assert.ok(again.alive(pop));
  assert.ok(follower.state.popouts[pop]);
});
