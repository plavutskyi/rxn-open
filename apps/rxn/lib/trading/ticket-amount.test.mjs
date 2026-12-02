// The amount's field says its word once. Over it the switch already says «Margin» or «Size»: the field's label
// is then for a screen reader alone, so «Margin» is not seen twice. A size by risk keeps its own word in sight — the
// switch says «Risk», the field «Can lose». The live ticket's field and Demo's alike, drawn as the page draws them.
import assert from "node:assert/strict";
import test from "node:test";

await import("../../tests/page-modules.mjs");
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const live = await import("../../components/trading/ticket/fields.tsx");
const demo = await import("../../components/practice/amount-field.tsx");

/** The field's label as drawn: its words, and whether a reader sees it or a screen reader alone hears it. */
function labelOf(Field, props) {
  const html = renderToStaticMarkup(createElement(Field, { value: "", onChange: () => {}, amount: true, ...props }));
  const label = /<label([^>]*)>([^<]*)<\/label>/.exec(html);
  assert.ok(label, html);
  const cls = /\bclass="([^"]*)"/.exec(label[1])?.[1] ?? "";
  return { text: label[2], seen: !/\bsr-only\b/.test(cls) };
}

for (const [where, Field] of [["live", live.Field], ["Demo", demo.Field]]) {
  test(`${where}: «Margin» and «Size» under a switch that says them — named for a screen reader, not seen twice`, () => {
    assert.deepEqual(labelOf(Field, { label: "Margin", echoes: true }), { text: "Margin", seen: false });
    assert.deepEqual(labelOf(Field, { label: "Size", echoes: true }), { text: "Size", seen: false });
  });

  test(`${where}: «Can lose» says what «Risk» does not — it stays in sight`, () => {
    assert.deepEqual(labelOf(Field, { label: "Can lose", echoes: false }), { text: "Can lose", seen: true });
  });
}

test("every other figure of the ticket keeps its label in sight", () => {
  assert.deepEqual(labelOf(live.Field, { label: "TP", amount: false }), { text: "TP", seen: true });
});
