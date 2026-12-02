import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * /docs/fees#builder-share, in every language: what is said when RXN's fee shares hold an order that opens
 * holds against what the page does. The ticket and the grid say why; the autopilot and Follow say only that the order
 * was not placed — so no language promises a reader is told about the shares there, and each names Follow by the very
 * label its button carries.
 */
const LANGS = ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"];
const sectionOf = (lang) => {
  const text = readFileSync(new URL(`./content/${lang}.ts`, import.meta.url), "utf8");
  const from = text.indexOf("id: 'builder-share'");
  assert.ok(from > 0, `${lang}: the section is there`);
  const to = text.indexOf("{ h2:", from);
  return text.slice(from, to > 0 ? to : undefined);
};
const buttonOf = async (lang) => (await import(`../../i18n/messages/${lang}/follow.ts`)).default.button;

test("the shares' paragraph names Follow by its button's own label, in every language", async () => {
  for (const lang of LANGS) {
    const button = await buttonOf(lang);
    assert.ok(sectionOf(lang).includes(button), `${lang}: «${button}»`);
  }
});

test("no language still promises that you are told of the shares whatever placed the order", () => {
  const promises = { en: "and you are told", es: "y se te avisa", fr: "et vous en êtes averti", id: "dan Anda diberi tahu", ja: "その旨が表示されます", ko: "그 사실이 표시됩니다", pt: "e você é avisado", ru: "и вам об этом говорят", tr: "ve size söylenir", uk: "і вам про це кажуть", vi: "và bạn được báo", zh: "并告诉你" };
  for (const lang of LANGS) assert.ok(!sectionOf(lang).includes(promises[lang]), lang);
  assert.match(sectionOf("en"), /the grid says why\. The autopilot and Follow only say that the order was not placed: they do not name the shares\./);
});
