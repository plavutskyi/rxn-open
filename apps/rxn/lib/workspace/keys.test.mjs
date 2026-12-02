import assert from "node:assert/strict";
import test from "node:test";
import { commandOf, DESK_KEYS, isTyping } from "./keys.ts";

/** The desk's keys: each holds Alt, a letter alone starts the market search, a field keeps its letters. */

const press = (key, code, mods = {}) => ({ key, code, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });

test("a letter or a digit alone opens the search with it; Shift, Ctrl and Meta keep the browser's and the books' keys", () => {
  assert.deepEqual(commandOf(press("e", "KeyE"), false), { do: "search", text: "E" });
  assert.deepEqual(commandOf(press("1", "Digit1"), false), { do: "search", text: "1" });
  assert.equal(commandOf(press("B", "KeyB", { shiftKey: true }), false), null, "Shift B is a book's buy");
  assert.equal(commandOf(press("c", "KeyC", { ctrlKey: true }), false), null);
  assert.equal(commandOf(press("ArrowUp", "ArrowUp"), false), null);
});

test("in a field only Esc is the desk's", () => {
  assert.equal(commandOf(press("e", "KeyE"), true), null);
  assert.equal(commandOf(press("m", "KeyM", { altKey: true }), true), null);
  assert.deepEqual(commandOf(press("Escape", "Escape"), true), { do: "escape" });
  assert.equal(isTyping({ tagName: "INPUT", type: "text" }), true);
  assert.equal(isTyping({ tagName: "INPUT", type: "checkbox" }), false);
  assert.equal(isTyping({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(isTyping({ tagName: "BUTTON" }), false);
  assert.equal(isTyping(null), false);
});

test("Alt with a key's place, not its letter: the colours, maximize, float, out, add, close, lock, pages", () => {
  assert.deepEqual(commandOf(press("¡", "Digit1", { altKey: true }), false), { do: "link", link: "orange" }, "a Mac writes another letter under Alt");
  assert.deepEqual(commandOf(press("6", "Digit6", { altKey: true }), false), { do: "link", link: "sand" });
  assert.deepEqual(commandOf(press("0", "Digit0", { altKey: true }), false), { do: "link", link: null });
  assert.equal(commandOf(press("7", "Digit7", { altKey: true }), false), null, "six colours");
  const cases = { KeyM: "maximize", KeyF: "float", KeyO: "popout", KeyN: "add", KeyW: "close", KeyL: "lock" };
  for (const [code, does] of Object.entries(cases)) assert.equal(commandOf(press("x", code, { altKey: true }), false)?.do, does, code);
  assert.deepEqual(commandOf(press("PageDown", "PageDown", { altKey: true }), false), { do: "page", step: 1 });
  assert.deepEqual(commandOf(press("PageUp", "PageUp", { altKey: true }), false), { do: "page", step: -1 });
});

test("the settings list every key the desk listens for, once", () => {
  const does = DESK_KEYS.map((k) => k.does);
  assert.equal(new Set(does).size, does.length);
  for (const d of ["search", "link", "unlink", "maximize", "float", "popout", "add", "close", "lock", "page", "escape"]) assert.ok(does.includes(d), d);
});
