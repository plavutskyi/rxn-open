/**
 * Every rule of the room, asked in turn of one push store: the ceiling of accounts, the rows of one account
 * from one network, the network's day (spent only by a device kept), the load, a renewed subscription, an address left
 * out, a row removed. What each ask got, the rows and — given `seats` — the seats are what a test compares: the fake
 * Redis against memory and against a real Redis (`keep.test.mjs`), and against Upstash itself.
 *
 * Test only. Relative imports only.
 */

import { createECDH, randomBytes } from "node:crypto";
import { PUSH_LIMITS } from "./limits.ts";
import { LOAD_KEY } from "./store.ts";

const NOON = Date.UTC(2026, 10, 10, 12, 0);
const DAY = 86_400_000;
const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
const account = (tag, i) => `0x${tag}${String(i).padStart(40 - tag.length, "0")}`;
/** A subscription of its own, the same endpoint every time for one `name` — two stores asked the same see the same ids. */
const subscription = (name) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: b64(createECDH("prime256v1").generateKeys()), auth: b64(randomBytes(16)) } });

export async function roomScenario(store, seats = null, now = NOON) {
  const said = [];
  const save = async (name, address, caller, extra = {}) => {
    const saved = await store.save({ subscription: subscription(name), address, prices: [], zone: null, previous: null, ...extra }, now, { caller, day: { name: `new:${caller}`, limit: PUSH_LIMITS.newRowsPerCallerDay, windowMs: DAY } });
    said.push(`${name}: ${saved.ok ? "ok" : saved.why}`);
    return saved;
  };
  // Five devices of one account from one network: the sixth refused «account»; from another network, room.
  for (let i = 0; i < 6; i++) await save(`x${i}`, account("x", 1), "net-x");
  await save("x-other", account("x", 1), "net-y");
  // The network's day: five new devices — the sixth «busy»; a device refused for room spends none of it.
  for (let i = 0; i < 6; i++) await save(`d${i}`, account("d", i), "net-d");
  // To the ceiling of accounts, each from its own network.
  for (let i = 0; i < PUSH_LIMITS.accounts; i++) await save(`c${i}`, account("c", i), `net-c${i}`);
  await save("past", account("p", 1), "net-p");
  // A new device for an account kept: room, at the ceiling.
  await save("c0-second", account("c", 0), "net-c0b");
  // Prices only: a row, no account.
  await save("prices", null, "net-q");
  // A renewed subscription: the new row takes the old one's account and place, and the old goes.
  await save("c1-renewed", null, "net-c1", { previous: subscription("c1").endpoint });
  // An address left out keeps the one kept.
  await save("c2", null, "net-c2");
  // A row removed frees its account's place.
  await store.remove(subscription("c3").endpoint);
  await save("after-remove", account("r", 1), "net-r");
  // The last run could not read every account due: no new account, a new device of one kept still.
  await store.set(LOAD_KEY, JSON.stringify({ at: now, held: 30, heldWaiting: 1, roundsWaiting: 0, venuesWaiting: 0 }), 600_000);
  await store.remove(subscription("c4").endpoint);
  await save("while-behind", account("w", 1), "net-w");
  await save("c5-second", account("c", 5), "net-c5b");
  const rows = (await store.rows()).map((r) => `${r.id}|${r.address ?? ""}|${r.by ?? ""}`).sort();
  return { said, rows, seats: seats ? (await seats()).sort() : null };
}

/** What `roomScenario` must say, whatever the store: each rule once. */
export const ROOM_SAYS = ["x5: account", "x-other: ok", "d5: busy", "past: full", "c0-second: ok", "after-remove: ok", "while-behind: full", "c5-second: ok"];
