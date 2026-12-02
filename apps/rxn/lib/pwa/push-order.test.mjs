import { test } from "node:test";
import assert from "node:assert/strict";
import { createECDH } from "node:crypto";

/**
 * The page's push in a made-up browser: the first price alert, set in the same tap that allowed notifications,
 * reaches the server — the change waits for the subscription being made instead of finding none — and «off» right after
 * «on» leaves nothing with the server. The build's switch and key are set before the module is read, as a build writes them.
 */

const pair = createECDH("prime256v1");
pair.generateKeys();
process.env.NEXT_PUBLIC_RXN_PUSH = "on";
process.env.NEXT_PUBLIC_RXN_VAPID_KEY = pair.getPublicKey().toString("base64url");

const asked = [];
let subscription = null;
const later = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pushManager = {
  getSubscription: async () => subscription,
  // A push service takes its time: the subscription comes after the page has moved on.
  subscribe: async () => {
    await later(30);
    subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/x", toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "p", auth: "a" } }), unsubscribe: async () => ((subscription = null), true) };
    return subscription;
  },
};
globalThis.window = { PushManager: function PushManager() {} };
// Node has a `navigator` of its own: this browser's stands in its place.
Object.defineProperty(globalThis, "navigator", { value: { serviceWorker: { ready: Promise.resolve({ pushManager }) } }, configurable: true });
globalThis.fetch = async (url, init) => {
  asked.push({ method: init.method, body: JSON.parse(init.body) });
  return new Response(JSON.stringify({ said: init.method === "POST" && JSON.parse(init.body).prices.length === 2 ? ["firstone"] : [] }), { status: 200, headers: { "content-type": "application/json" } });
};

const { PUSH_ON, pushOff, pushOn, pushSync } = await import("./push.ts");

test("the first alert reaches the server; the alerts push said come back; off right after on leaves nothing", async () => {
  assert.equal(PUSH_ON, true);
  const alert = { id: "firstone", coin: "BTC", op: "above", level: 1, at: 1 };
  // The bell's «Add»: notifications allowed (the subscription starts), the alert set at once.
  const on = pushOn({ prices: [], address: null });
  await pushSync({ on: true, prices: [alert], address: null });
  await on;
  assert.deepEqual(asked.map((a) => [a.method, a.body.prices?.length]), [["POST", 0], ["POST", 1]], "the alert is told after the subscription, not lost");
  assert.equal(asked[1].body.zone, Intl.DateTimeFormat().resolvedOptions().timeZone, "the device's zone, for the quiet hours");
  // The server names an alert it has said by push: the page drops it.
  let dropped = [];
  await pushSync({ on: true, prices: [alert, { ...alert, id: "secondone" }], address: null, said: (ids) => (dropped = ids) });
  assert.deepEqual(dropped, ["firstone"]);
  // On, then off before the subscription is made: the server is told to forget it.
  subscription = null;
  asked.length = 0;
  const again = pushOn({ prices: [], address: null });
  await pushOff();
  await again;
  assert.deepEqual(asked.map((a) => a.method), ["POST", "DELETE"]);
  assert.equal(subscription, null);
});
