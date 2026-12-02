/**
 * A trade's replay behind its own flag, `NEXT_PUBLIC_RXN_REPLAY`: «on» — a fill that closed a trade on
 * rxn.gg/portfolio offers «Replay», `/api/replay` makes a link, and rxn.gg/replay/<id> answers with its picture. Anything
 * else — unset, a typo — and the portfolio is as it was, `/api/replay` and every replay's page are the site's 404. It
 * reads only public data and the server signs nothing — the person's wallet signs words only, that the trade is theirs
 * (`sign.ts`), through the account pages' discovery, never the trading code — so a build that does not trade may have it
 * too; off wherever a deployment does not name it, Production included.
 *
 * Read when the site is built (the portfolio's button) and by the server (its routes) — the same variable. Pure.
 */

export const REPLAY_FLAG = 'NEXT_PUBLIC_RXN_REPLAY';

export function replayOn(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/** As the build wrote it in. Next writes a `NEXT_PUBLIC_` variable into the build only where its name is spelled out. */
export const REPLAY: boolean = replayOn(process.env.NEXT_PUBLIC_RXN_REPLAY);
