/**
 * The guard against an empty first page: which pages a guest meets first, the lines no language may show on
 * them, and how a page's markup is read for them — the test (`no-empty.test.mjs`) and any check of a built page use
 * these. Plain functions over text, so they are tested on made-up markup too.
 */

import { LOCALE_INFO } from "../i18n/config.ts";
import { format } from "../i18n/icu.ts";
import { DICTIONARIES } from "../i18n/messages/index.ts";

/** The pages a guest meets first: the agents' old On-chain tab too, whose address now opens Top agents. */
export const GUARDED_PAGES = ["/daily", "/agents", "/agents/arena", "/agents?tab=onchain", "/leaderboard", "/points", "/rewards/hub", "/earn", "/bridge", "/bots"];

/**
 * The word a chip or a badge said for «soon», as each language wrote it — the words left the dictionaries with the chips,
 * so they are kept here to look for.
 */
const SOON = {
  en: ["Soon"],
  es: ["Pronto", "Próximamente"],
  fr: ["Bientôt"],
  id: ["Segera", "Segera hadir"],
  ja: ["近日公開", "近日対応", "まもなく"],
  ko: ["곧 제공", "곧 출시", "곧 시작"],
  pt: ["Em breve"],
  ru: ["Скоро"],
  tr: ["Yakında"],
  uk: ["Скоро"],
  vi: ["Sắp có"],
  zh: ["即将推出"],
};

/** «View only» beside a button that did nothing, as each language wrote it. */
const VIEW_ONLY = { en: "View only", es: "Solo consulta", fr: "Consultation seule", id: "Hanya lihat", ja: "閲覧のみ", ko: "보기 전용", pt: "Só visualização", ru: "Только просмотр", tr: "Yalnızca görüntüleme", uk: "Лише перегляд", vi: "Chỉ xem", zh: "仅供查看" };

/** The board of streaks with nobody on it, as each language said it. */
const NOBODY = {
  en: "Nobody has a 3-day streak yet.",
  es: "Nadie tiene aún una racha de 3 días.",
  fr: "Personne n’a encore de série de 3 jours.",
  id: "Belum ada yang punya runtunan 3 hari.",
  ja: "まだ3日連続の人はいません。",
  ko: "아직 3일 연속 기록을 세운 사람이 없어요.",
  pt: "Ninguém tem uma sequência de 3 dias ainda.",
  ru: "Серии в 3 дня пока ни у кого нет.",
  tr: "Henüz kimsenin 3 günlük serisi yok.",
  uk: "Серії в 3 дні ще ні в кого немає.",
  vi: "Chưa ai có chuỗi 3 ngày.",
  zh: "还没有人连续打卡满 3 天。",
};

/** Scripts that write words with no space between them: no word's edge to look for there. */
const CLOSE_UP = new Set(["ja", "zh"]);

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A phrase as a whole: never «0 answers» inside «10 answers», never «Скоро» inside «скорочено». */
function phrase(text, locale) {
  const head = CLOSE_UP.has(locale) ? (/^\p{N}/u.test(text) ? "(?<!\\p{N})" : "") : /^[\p{L}\p{N}]/u.test(text) ? "(?<![\\p{L}\\p{N}])" : "";
  const tail = CLOSE_UP.has(locale) ? "" : /[\p{L}\p{N}]$/u.test(text) ? "(?![\\p{L}\\p{N}])" : "";
  return new RegExp(`${head}${escape(text)}${tail}`, "iu");
}

/** Every line a language must never show on these pages, each with what it is. */
export function forbiddenOf(locale) {
  const words = DICTIONARIES[locale];
  const intl = LOCALE_INFO[locale].intl;
  const lines = [
    ...SOON[locale].map((soon) => ({ what: "a «Soon» chip", alone: soon })),
    { what: "«View only»", text: VIEW_ONLY[locale] },
    { what: "«nobody yet»", text: NOBODY[locale] },
    { what: "the season «soon»", text: format(words.season.soon, { n: 1 }, intl) },
    { what: "«0 answers so far today»", text: format(words.daily.count, { n: 0 }, intl) },
    { what: "«0 answers»", text: format(words.daily.people, { n: 0 }, intl) },
    { what: "«No trade yet»", text: words.arena.demo.lastNone },
    { what: "«No trades yet»", text: words.arena.hub.card.fresh },
  ];
  // English as the brief names the lines, wherever they stand in a sentence.
  if (locale === "en") lines.push({ what: "«soon»", pattern: /(?<![\p{L}\p{N}])soon(?![\p{L}\p{N}])/iu }, { what: "«nobody yet»", pattern: /\bnobody\b[^.<]*\byet\b/i }, { what: "«0 answers»", pattern: /(?<![\p{N}.,])0 answers?\b/iu });
  return lines;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name) => (name[0] === "#" ? String.fromCodePoint(name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : Number(name.slice(1))) : (ENTITIES[name] ?? all)));

/**
 * What a page shows and says, from its markup: the text of every element — hidden ones too, such as a closed menu — and
 * the names it gives a screen reader (`aria-label`, `title`, `alt`); never its scripts, its styles or the data the
 * framework hands its scripts.
 */
export function pageText(html) {
  const body = html.replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/<style\b[\s\S]*?<\/style>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  const nodes = [...body.matchAll(/>([^<]+)</g)].map((m) => decode(m[1]).replace(/\s+/g, " ").trim()).filter(Boolean);
  const names = [...body.matchAll(/\s(?:aria-label|title|alt)="([^"]*)"/gi)].map((m) => decode(m[1]).trim()).filter(Boolean);
  return { nodes, names };
}

/** What a page shows of the forbidden lines: each one found, with where. */
export function foundIn(html, locale) {
  const { nodes, names } = pageText(html);
  const all = [...nodes, ...names].join("\n");
  const found = [];
  for (const line of forbiddenOf(locale)) {
    if (line.alone) {
      const word = line.alone.toLocaleLowerCase(locale);
      const chip = nodes.find((node) => node.toLocaleLowerCase(locale) === word);
      const named = names.find((name) => phrase(line.alone, locale).test(name));
      if (chip || named) found.push(`${line.what}: «${chip ?? named}»`);
    } else if (line.text) {
      if (phrase(line.text, locale).test(all)) found.push(`${line.what}: «${line.text}»`);
    } else if (line.pattern.test(all)) {
      found.push(`${line.what}: «${all.match(line.pattern)[0]}»`);
    }
  }
  return found;
}

/** What a browser shows of the forbidden lines, from its visible text (`innerText`, one element a line). */
export function foundInText(text, locale) {
  const html = text
    .split("\n")
    .map((line) => `<p>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`)
    .join("");
  return foundIn(html, locale);
}
