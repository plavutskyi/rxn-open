import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { watchClose } from "./close-watcher.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** A browser with `CloseWatcher`: `back()` is Android's Back — the newest watcher hears it, once. */
function browser() {
  const live = [];
  class CloseWatcher {
    constructor() {
      this.onclose = null;
      live.push(this);
    }
    destroy() {
      const at = live.indexOf(this);
      if (at >= 0) live.splice(at, 1);
    }
  }
  const back = () => {
    const top = live.pop();
    if (!top) return "left the page";
    top.onclose?.();
    return "closed";
  };
  return { win: { CloseWatcher }, live, back };
}

test("Back closes what is on top, once — and the next Back is the browser's own again", () => {
  const b = browser();
  let closed = 0;
  watchClose(() => closed++, b.win);
  assert.equal(b.live.length, 1);
  assert.equal(b.back(), "closed");
  assert.equal(closed, 1);
  assert.equal(b.back(), "left the page");
  assert.equal(closed, 1);
});

test("a sheet closed another way takes its watcher away: Back does not close something already gone", () => {
  const b = browser();
  let closed = 0;
  const off = watchClose(() => closed++, b.win);
  off();
  assert.equal(b.live.length, 0);
  assert.equal(b.back(), "left the page");
  assert.equal(closed, 0);
  off();
  // After Back the answer is safe to call too: nothing is destroyed twice.
  const again = watchClose(() => closed++, b.win);
  b.back();
  again();
  assert.equal(closed, 1);
});

test("a browser without CloseWatcher, or one that refuses another: nothing added, nothing thrown", () => {
  let closed = 0;
  assert.doesNotThrow(() => watchClose(() => closed++, {})());
  assert.doesNotThrow(() => watchClose(() => closed++, undefined)());
  const refusing = { CloseWatcher: class { constructor() { throw new Error("no more"); } } };
  assert.doesNotThrow(() => watchClose(() => closed++, refusing)());
  assert.equal(closed, 0);
});

test("the phone's sheet and More's sheet hear Back: the sheet by this, More in the bar's own script", () => {
  const sheet = read("components/window/WindowSheet.tsx");
  assert.ok(sheet.includes("watchClose("), "the sheet of a phone");
  assert.ok(/held/.test(sheet.slice(sheet.indexOf("watchClose(") - 400, sheet.indexOf("watchClose("))), "a sheet that may not be closed is not closed by Back");
  const bar = read("lib/bar/script.ts");
  assert.ok(bar.includes("new CloseWatcher()"), "More's sheet");
});

test("the working screens are not offered to a browser's machine translation; the pages to read are", async () => {
  const { localizedMetadata } = await import("../i18n/meta.ts");
  for (const page of ["trade", "portfolio"]) assert.deepEqual(localizedMetadata(page, "en").other, { google: "notranslate" }, page);
  for (const page of ["trade", "portfolio"]) assert.deepEqual(localizedMetadata(page, "uk").other, { google: "notranslate" }, `${page} in Ukrainian`);
  for (const page of ["home", "agents", "apps", "referrals"]) assert.equal(localizedMetadata(page, "en").other, undefined, page);
});
