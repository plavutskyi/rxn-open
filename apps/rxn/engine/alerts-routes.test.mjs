import assert from "node:assert/strict";
import test from "node:test";

import { CHANNELS, DEFAULT_ROUTES, ROUTE_KINDS, SIMPLE, actorOf, delivers, kindsOf, kindsOn, routeKindOf, routeOn, sanitizeRoutes, withRoute } from "./alerts-routes.ts";

const cloid = (head) => `0x${head}${"0".repeat(32 - head.length)}`;

test("the simple set: liquidation risk and fills on everywhere they can go; price alerts on; the rest off", () => {
  assert.deepEqual(SIMPLE, ["liquidation", "fills"]);
  for (const channel of CHANNELS) {
    for (const kind of ROUTE_KINDS) {
      const on = (kind === "liquidation" || kind === "fills" || kind === "price") && delivers(channel, kind);
      assert.equal(routeOn(DEFAULT_ROUTES, channel, kind), on, `${kind} · ${channel}`);
    }
  }
});

test("a cell a channel cannot say is never on: push has no fills, the terminal no calendar", () => {
  assert.equal(delivers("push", "fills"), false);
  assert.equal(delivers("push", "bots"), false);
  assert.equal(delivers("terminal", "news"), false);
  const forced = sanitizeRoutes({ fills: { push: true }, news: { terminal: true } });
  assert.equal(forced.fills.push, false);
  assert.equal(forced.news.terminal, false);
  assert.equal(withRoute(DEFAULT_ROUTES, "bots", "push", true).bots.push, false);
});

test("without the Monitor there is no Telegram and no calendar news anywhere", () => {
  const off = { monitor: false };
  for (const kind of ROUTE_KINDS) assert.equal(delivers("telegram", kind, off), false, kind);
  assert.equal(delivers("push", "news", off), false);
  assert.equal(delivers("push", "news", { monitor: true }), true);
  assert.equal(delivers("terminal", "liquidation", off), true);
});

test("routes from storage: a broken value keeps its default, a boolean is kept", () => {
  assert.deepEqual(sanitizeRoutes(null), DEFAULT_ROUTES);
  assert.deepEqual(sanitizeRoutes("x"), DEFAULT_ROUTES);
  assert.deepEqual(sanitizeRoutes([1, 2]), DEFAULT_ROUTES);
  const kept = sanitizeRoutes({ funding: { telegram: true, push: "yes" }, liquidation: { terminal: false } });
  assert.equal(kept.funding.telegram, true);
  assert.equal(kept.funding.push, false, "not a boolean: the default");
  assert.equal(kept.liquidation.terminal, false);
  assert.equal(kept.liquidation.push, true);
});

test("one cell changed leaves every other as it was", () => {
  const next = withRoute(DEFAULT_ROUTES, "funding", "telegram", true);
  assert.equal(next.funding.telegram, true);
  for (const kind of ROUTE_KINDS) for (const channel of CHANNELS) if (!(kind === "funding" && channel === "telegram")) assert.equal(next[kind][channel], DEFAULT_ROUTES[kind][channel]);
  assert.deepEqual(kindsOn(next, "telegram"), ["price", "liquidation", "fills", "funding"]);
});

test("kinds over the wire: known ones once, in the screen's order; anything else is not a list", () => {
  assert.deepEqual(kindsOf(["bots", "fills", "fills", "nope", 3]), ["fills", "bots"]);
  assert.deepEqual(kindsOf([]), []);
  assert.equal(kindsOf("fills"), null);
  assert.equal(kindsOf(null), null);
  assert.equal(kindsOf(Array.from({ length: 40 }, () => "fills")), null);
});

test("who acted, by the order's id: the Guard, a bot, an agent, or the person", () => {
  assert.equal(actorOf(cloid("72786e6775617264")), "guard");
  assert.equal(actorOf(cloid("72786e67726964abcdef")), "bot", "a grid");
  assert.equal(actorOf(cloid("72786e646361abcdef")), "bot", "a DCA on RXN's server");
  assert.equal(actorOf(cloid("72786e6d6dabcdef")), "bot", "a market maker on RXN's server");
  assert.equal(actorOf(cloid("72786e70")), "bot", "the autopilot");
  assert.equal(actorOf(cloid("72786e6100000064")), "agent");
  assert.equal(actorOf(cloid("72786e77")), "agent", "the night watch");
  assert.equal(actorOf(cloid("72786e6578697473a6000064")), "agent", "an agent's bracket");
  assert.equal(actorOf(cloid("72786e657869747312")), "own", "the person's own TP/SL");
  assert.equal(actorOf(cloid("72786e6368617365")), "own", "a chase the person started");
  assert.equal(actorOf(cloid("72786e7363616c65")), "own", "a scale the person started");
  assert.equal(actorOf(cloid("72786E70").toUpperCase().replace("0X", "0x")), "bot", "upper case reads the same");
  for (const raw of [null, undefined, "", "0x12", 7, "72786e70000000000000000000000000"]) assert.equal(actorOf(raw), "own", String(raw));
});

test("each note finds its row: the Guard and a liquidation with the risk; a bot's fill with the bots", () => {
  assert.equal(routeKindOf("guard"), "liquidation");
  assert.equal(routeKindOf("liquidated"), "liquidation");
  assert.equal(routeKindOf("liquidation"), "liquidation");
  assert.equal(routeKindOf("price"), "price");
  assert.equal(routeKindOf("funding"), "funding");
  assert.equal(routeKindOf("fill"), "fills");
  assert.equal(routeKindOf("fill", "bot"), "bots");
  assert.equal(routeKindOf("fill", "agent"), "bots");
  assert.equal(routeKindOf("fill", "guard"), "liquidation");
  assert.equal(routeKindOf("event"), "news");
  assert.equal(routeKindOf("stalled"), "bots");
  for (const own of ["divergence", "move", "listing", "anything"]) assert.equal(routeKindOf(own), null, own);
});
