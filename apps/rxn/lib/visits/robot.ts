/**
 * Who is not a person, by the agent a request says it is: crawlers, link previews, monitors and scripts. The site's own
 * counters leave them out — a visit (`visits.ts`), a step of a link's tag (`/api/ref`, `lib/ref-tally.ts`) and a click on
 * a partner's link (`lib/partners/http.ts`). An agent that is missing or only a few letters long is no browser
 * either. The agent is read to decide, never kept.
 *
 * A link posted in a chat or a feed is fetched by that app's preview first (X, Telegram, Slack, Discord, WhatsApp, every
 * Mastodon server that shows the post): those fetches are the app's, not a reader's click.
 *
 * Pure. No imports: `node --test` imports this module directly.
 */

export const ROBOT =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|externalagent|embedly|monitor|lighthouse|headless|curl|wget|python|httpclient|axios|node-fetch|go-http|java\/|okhttp|undici|scrapy|libwww|postman|whatsapp|mastodon|pleroma|misskey/i;

export const robot = (agent: string | null | undefined): boolean => !agent || agent.length < 12 || ROBOT.test(agent);
