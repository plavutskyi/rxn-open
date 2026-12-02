/**
 * Real frames of the terminal in rxn.gg/docs: taken from a production build on recorded Hyperliquid data — in
 * practice, or on a made-up wallet that signs nothing — no money. Each in every language it is taken in, at
 * `/docs-shots/<name>/<language>.webp` — or, for a frame the landing already shows, at the landing's own address (`dir`),
 * so the same picture is not kept twice; a language without its own frame shows the English one. Every frame of a name has
 * one size, so the page holds its place before it loads. A frame taller than wide stands beside its caption; one wider
 * than tall runs the column's width, at most `show` px, its caption under it. Pure, relative imports only.
 */

import type { Locale } from '../../i18n/config.ts';

type Shot = Readonly<{ width: number; height: number; langs: readonly Locale[]; dir?: string; show?: number }>;

const ALL: readonly Locale[] = ['en', 'uk', 'es', 'tr', 'ru', 'zh', 'ko', 'pt', 'vi', 'ja', 'id', 'fr'];

export const DOC_SHOTS = {
  /** The new ticket on BTC with a position held and $250 of the person's own money typed: margin and Guard, Long and
   *  Short, the trend, the money with the position it opens under it and the shares, More options, the line of the
   *  liquidation and the fee — RXN's part in it — and the button that says the money and the position. */
  ticket2: { width: 640, height: 1422, langs: ALL },
  /** The new ticket with $250 of the person's money typed and More options open on Chase: the order type, its price limit
   *  filled in from the recorded price, what happens to the rest and the line that it runs while the page is open — the
   *  tool at work, where the landing's own frame of it greys every figure. */
  algo: { width: 640, height: 970, langs: ALL },
  /** The terminal on a phone in practice: the market, its price, the chart and the book. */
  phone: { width: 780, height: 1200, langs: ALL },
  /** The whole terminal at 1440 on BTC, every figure greyed: the landing's «Your desk». */
  desk: { width: 760, height: 475, langs: ALL, dir: 'landing/desk' },
  /** The market list open over the chart: search, classes, sortable columns. */
  picker: { width: 1000, height: 889, langs: ALL, show: 600 },
  /** rxn.gg/portfolio for the stand's wallet: the account, its chart and a BTC position. */
  portfolio: { width: 1040, height: 566, langs: ALL },
  /** The Predictions tab: its topics and the top event with its chart. */
  events: { width: 1040, height: 353, langs: ALL },
  /** rxn.gg/bots: the heading and the grid bot's card. */
  bots: { width: 900, height: 770, langs: ALL, show: 560 },
  /** rxn.gg/agents: the heading and its line, Connect your AI and Create agent, bots against agents, the tabs, the arena. */
  agents: { width: 1040, height: 465, langs: ALL },
  /** rxn.gg/agents, My agents: «Connect your agent» with the one sentence for an AI and its copy button. */
  connect: { width: 1040, height: 196, langs: ALL },
  /** rxn.gg/agents, My agents: «Build an agent» for the stand's wallet, with Publish an agent and My agents. */
  publish: { width: 1040, height: 472, langs: ALL },
} as const satisfies Readonly<Record<string, Shot>>;

export type DocShot = keyof typeof DOC_SHOTS;

/** The frame's address for the page's language. */
export function shotSrc(id: DocShot, locale: Locale): string {
  const shot: Shot = DOC_SHOTS[id];
  return `/${shot.dir ?? `docs-shots/${id}`}/${shot.langs.includes(locale) ? locale : 'en'}.webp`;
}

/** Whether the frame runs the column's width (wider than tall), and how wide at most. */
export function shotWidth(id: DocShot): number | null {
  const shot: Shot = DOC_SHOTS[id];
  return shot.width > shot.height ? (shot.show ?? 760) : null;
}
