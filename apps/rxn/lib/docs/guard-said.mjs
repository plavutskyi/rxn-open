/**
 * Where Guard stands, said. Guard stands only where a position can be liquidated (`engine/simple.ts`
 * `simpleLiquidates`; `guardPlace` places nothing without a liquidation price): a long at 1× has none, so no Guard. And it
 * is on by default on the terminal: one tap turns it off for a market. So no sentence — of the docs, of the site's words,
 * of a subject the blog's editor writes from — says Guard is on, stands or rides, on every position or on the one in hand,
 * without saying where.
 *
 * English is the source: each such sentence there names its condition (`unsaid`). A translation is held to it string for
 * string (`slipped`), since the words for «stands» differ in every language and a list of them would only drift: as many
 * sentences naming Guard with liquidation in its own words, liquidation named in the sentences that speak of Guard at least
 * as often as the English names it there (where it stands is one more «liquidation»: «that can be liquidated», «before
 * liquidation»), and «by default» where the English says it. A string kept under Guard's own key, or in a chapter's part on
 * Guard (`about`), speaks of Guard in every sentence, whether or not it names it.
 *
 * Read by `docs.test.mjs`, `lib/editor/editor.test.mjs` and `lib/news/news.test.mjs`. Relative imports only.
 */

import { plain } from './text.ts';

/**
 * Liquidation, in each language's own word — and not the words beside it. «Hyperliquid» is no word for liquidation. Nor is
 * liquidity: «liquidez», «liquidité» and a market «peu liquide», «likuiditas», «likidite», «ликвидность», «ліквідність»
 * and «неліквідний». In French «liquide» is a liquidation only as a verb, after its pronoun («vous liquide», «la liquide»).
 * The Korean «청산» is a liquidation, but «청산하다» is also to close: a position closed («청산해요», «청산할 때까지»,
 * «청산한 포지션»), not yet closed («미청산») or a close order («청산 주문») names none; «강제 청산» always does.
 */
export const LIQUIDATION = {
  en: /liquidat/i,
  es: /(?<!Hyper)liquid(?!ez)/i,
  fr: /(?<!Hyper)liquid(?!it|es?\b)|\b(?:la|le|les|vous|te|se|nous|me) liquides?\b/i,
  id: /likuid(?!it)/i,
  ja: /清算/,
  ko: /강제 ?청산|(?<!미)청산(?![하해했할한함합]| ?주문)/,
  pt: /(?<!Hyper)liquid(?!ez)/i,
  ru: /(?<!не)ликвид(?!н)/i,
  tr: /likid(?!it)/i,
  uk: /(?<!не)ліквід(?!н)/i,
  vi: /thanh lý/i,
  zh: /强平/,
};

/** Guard itself: not Scalp Guard or Earnings Guard, which are other things. */
export const GUARD = /(?<!Scalp |Earnings )Guard/;

export const sentencesOf = (text) => plain(text).split(/(?<=[.!?。！？])\s*/u).filter(Boolean);

export const GUARD_CLAIM = [
  /\bGuard (?:stands|standing|rides|is on)\b/,
  // «Behind your stop stands Guard».
  /\b(?:stands|rides) Guard\b/,
  // «Guard on.» said of everything: not a switch's label («Guard on {coin}», «{on, select, yes {Guard on} …}»), an act
  // («Turn the Guard on for»), a condition («opening with Guard on») or the venue («How to use Guard on RXN»).
  /(?<!with )\bGuard on\b(?!\s*[{}#]|\s+for\b|\s+RXN\b)/,
  /(?<!\bclos(?:es?|ing) )\b(?:every|each)(?: new| open)? position\b/,
  /\bon (?:all|your|its|the) positions?\b/,
  /\bwith (?:its|the) Guard\b/,
  // What RXN does once a position opens, in Guard's own part.
  /\bwhen (?:you open a position|a position opens)\b/i,
];
/** Where it stands, said: on a position that can be liquidated, before its liquidation. */
export const GUARD_WHERE = /\bcan be liquidated\b|\bwhere there is a liquidation\b|\bwith a liquidation price\b|\b(?:ahead of|before) (?:its |the |any )?liquidation\b/;
/**
 * A sentence over every position, or every new one, says which: those that can be liquidated. «Before liquidation» there
 * says when, not where — «the stop RXN places on every position before liquidation» still promises a long at 1× one.
 */
export const GUARD_EVERY = /(?<!\bclos(?:es?|ing) )\b(?:every|each)(?: new| open)? position\b|\bon (?:all|your) positions\b/;
export const GUARD_WHICH = /\bcan be liquidated\b|\bwhere there is a liquidation\b|\bwith a liquidation price\b/;

export const BY_DEFAULT = { en: /\bby default\b/i, es: /por defecto/i, fr: /par défaut/i, id: /secara default/i, ja: /初期設定/, ko: /기본/, pt: /por padrão/i, ru: /по умолчанию/i, tr: /varsayılan/i, uk: /за замовчуванням/i, vi: /mặc định|bật sẵn/i, zh: /默认/ };

/**
 * A string's sentences with its figures and its choices' keys left out: `{liquidation}` is the name of a number, and
 * `LIQUIDATED {…}` the name of a case, not words said.
 */
export const saidOf = (text) => sentencesOf(text.replace(/\{[A-Za-z]\w*\}/g, "#").replace(/\b[A-Z][A-Z_]+ ?(?=\{)/g, ""));
/** The sentences that speak of Guard: those that name it, or every one (`about`). */
const ofGuard = (text, about) => saidOf(text).filter((s) => about || GUARD.test(s));
/**
 * The sentences that say Guard is on or stands — not one that points to where it stands («Where Guard stands»), nor a
 * question, which promises nothing («What is Guard on RXN?»).
 */
export const guardClaims = (text, about = false) => ofGuard(text, about).filter((s) => !/\bwhere Guard stands\b/i.test(s) && !/\?\s*$/.test(s) && GUARD_CLAIM.some((r) => r.test(s)));
/** The English sentences that say Guard is on or stands and not where — or say it of every position and not which. */
export const unsaid = (text, about = false) => guardClaims(text, about).filter((s) => !GUARD_WHERE.test(s) || (GUARD_EVERY.test(s) && !GUARD_WHICH.test(s)));
/** How many sentences that speak of Guard name liquidation. */
export const guardBeside = (text, locale, about = false) => ofGuard(text, about).filter((s) => LIQUIDATION[locale].test(s)).length;
/** How many times a string names liquidation in the sentences that speak of Guard — and only there. */
export const liquidations = (text, locale, about = false) => {
  const word = new RegExp(LIQUIDATION[locale].source, `${LIQUIDATION[locale].flags}g`);
  return ofGuard(text, about).reduce((n, s) => n + (s.match(word)?.length ?? 0), 0);
};

/** What a translation drops of where Guard stands, beside the English string it translates: nothing, or why it slips. */
export function slipped(english, text, locale, about = false) {
  const out = [];
  if (guardBeside(text, locale, about) < guardClaims(english, about).length) out.push("says Guard stands without saying where");
  const named = liquidations(english, "en", about);
  if (named > 0) {
    if (!about && !saidOf(text).some((s) => GUARD.test(s))) out.push("drops the Guard the English names beside liquidation");
    const own = liquidations(text, locale, about);
    if (own < named) out.push(`names liquidation ${own} times where it speaks of Guard, the English ${named}: where it stands is missing`);
  }
  if ((about || GUARD.test(plain(english))) && BY_DEFAULT.en.test(plain(english)) && !BY_DEFAULT[locale].test(saidOf(text).join(" "))) out.push("drops «by default»");
  return out;
}
