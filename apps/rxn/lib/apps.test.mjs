import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { actionOf, botNameOf, linkOf, shipsOf } from "./apps.ts";
import apps from "../i18n/messages/en/apps.ts";
import { translator } from "../i18n/t.ts";

// A card's button as English says it: the source dictionary through the site's own `t`.
const t = translator("en", { apps }, "apps");
const actionWords = (ship) => {
  const { key, values } = actionOf(ship);
  return t(key, values);
};
import { mineOf } from "./partners/mine.ts";

test("a card's address: whole https only — never http, a script, a password or a bare word", () => {
  assert.equal(linkOf("https://github.com/rxn/releases/download/v1/RXN-setup.exe"), "https://github.com/rxn/releases/download/v1/RXN-setup.exe");
  assert.equal(linkOf("  https://t.me/rxn_gg_bot  "), "https://t.me/rxn_gg_bot");
  for (const bad of [undefined, "", "   ", "http://rxn.gg/app.exe", "javascript:alert(1)", "https://user:pw@rxn.gg/x", "https://localhost/x", "rxn.gg/app.exe", "not a url"]) assert.equal(linkOf(bad), null, String(bad));
});

test("until the deployment names an address, a card is not on the page at all: no «Coming soon»", () => {
  assert.deepEqual(shipsOf({}), []);
  // A broken value is no address either: no button to a file that is not there.
  assert.deepEqual(shipsOf({ NEXT_PUBLIC_RXN_DESKTOP_URL: "http://example.com/x.exe" }), []);
  // One address, one card.
  assert.deepEqual(shipsOf({ NEXT_PUBLIC_RXN_ANDROID_URL: "https://dl.rxn.gg/rxn.apk" }).map((s) => s.id), ["android"]);
  // Nothing in the dictionary promises a card that waits.
  assert.ok(!JSON.stringify(apps).includes("Coming soon"));
});

test("once an address is set, its card becomes the button: Windows, Android, the bot by its own name", () => {
  const ships = shipsOf({
    NEXT_PUBLIC_RXN_DESKTOP_URL: "https://dl.rxn.gg/RXN-setup.exe",
    NEXT_PUBLIC_RXN_ANDROID_URL: "https://dl.rxn.gg/rxn.apk",
    NEXT_PUBLIC_RXN_BOT_URL: "https://t.me/rxn_gg_bot",
  });
  assert.deepEqual(
    ships.map((s) => [s.href, actionWords(s)]),
    [
      ["https://dl.rxn.gg/RXN-setup.exe", "Download for Windows"],
      ["https://dl.rxn.gg/rxn.apk", "Download for Android"],
      ["https://t.me/rxn_gg_bot", "Open @rxn_gg_bot"],
    ],
  );
  assert.equal(botNameOf("https://t.me/rxn_gg_bot?start=apps"), "@rxn_gg_bot");
  assert.equal(botNameOf("https://example.com/bot"), null);
  assert.equal(actionWords(shipsOf({ NEXT_PUBLIC_RXN_BOT_URL: "https://example.com/rxn" })[0]), "Open in Telegram");
});

test("the partner link kept for the terminal's menu: RXN's own link and its wallet, nothing else", () => {
  const address = "0x" + "ab".repeat(20);
  assert.deepEqual(mineOf(JSON.stringify({ address, link: "https://rxn.gg/r/alice" })), { address, link: "https://rxn.gg/r/alice" });
  // A preview's own host, only on that host.
  assert.equal(mineOf(JSON.stringify({ address, link: "https://rxn-git-x.vercel.app/r/alice" })), null);
  assert.ok(mineOf(JSON.stringify({ address, link: "https://rxn-git-x.vercel.app/r/alice" }), "rxn-git-x.vercel.app"));
  for (const bad of [null, "", "{", JSON.stringify({ address, link: "https://evil.example/phish" }), JSON.stringify({ address, link: "https://rxn.gg.evil.example/r/alice" }), JSON.stringify({ address, link: "javascript:alert(1)//r/abc" }), JSON.stringify({ address: "0x1", link: "https://rxn.gg/r/alice" })]) assert.equal(mineOf(bad), null, String(bad));
});

test("Windows and Seeker stand as «Building» cards from the feature registry until each has an address — then a button", async () => {
  const { buildingOf } = await import("./apps-building.ts");
  const { FEATURES } = await import("./docs/features.ts");
  // Windows is built (unsigned, early); Seeker · Android is already live in the Solana dApp Store.
  assert.deepEqual(buildingOf([]).map((a) => [a.id, a.title, a.state]), [["desktop", "Windows", "early"], ["android", "Seeker · Android", "live"]]);
  // An address makes it a button, never both.
  const ships = shipsOf({ NEXT_PUBLIC_RXN_DESKTOP_URL: "https://dl.rxn.gg/rxn.exe" });
  assert.deepEqual(buildingOf(ships).map((a) => a.id), ["android"]);
  // The state is the map's: an app held as only planned has no card, one live with no address has none either.
  for (const id of ["desktop", "android"]) assert.ok(FEATURES.some((f) => f.id === id), id);
  // The browser never carries the registry: `apps.ts` (imported by browser code) does not import it.
  assert.doesNotMatch(readFileSync(new URL("./apps.ts", import.meta.url), "utf8"), /features\.ts/);
});
