/**
 * The site's stand-in for the core chart's replay and paper account (`@ryntra/core/chart/replay`) in a build without
 * the chart core (see `chart.ts` here). Demo's paper book is the core's: here it cannot be made, and says so; the
 * replay's clock and controls draw and count nothing; a feed followed is never fed.
 */

const NO_CORE = 'Demo needs the chart core, which is not in this build.';

/** How long a paper price stays fresh, as the site reads it. */
export const PAPER_PRICE_FRESH_MS = 15_000;

/** The paper account: not in this build. */
export class PaperExecutor {
  constructor(_options?: unknown) {
    throw new Error(NO_CORE);
  }
}

/** A paper position's liquidation price: none known. */
export const paperLiquidation = (..._args: unknown[]): null => null;

/** A feed followed for paper: nothing comes; the returned function stops nothing. */
export const followPaper = (..._args: unknown[]): (() => void) => () => {};

/** The tables a page's language is written into (`lib/chart/words/`): empty, and nothing here reads them. */
export const REPLAY_WORDS = { en: {}, uk: {} };
export const PRACTICE_WORDS = { en: {}, uk: {} };

/** The words of Practice and of the replay: none to say. */
export const practiceWords = (_lang?: string) => Object.freeze({ refusals: Object.freeze({}) as Readonly<Record<string, string>>, refused: (why: string) => why, rejectedAtPrice: '' });
export const replayWords = (_lang?: string) => Object.freeze({ flatFirst: '' });

/** The replay's clock: not in this build. */
export class ReplayClock {
  constructor(_options?: unknown) {
    throw new Error(NO_CORE);
  }
}

/** A replayed source: the source as it is. */
export const replaySource = <T>(source: T, _clock?: unknown): T => source;

/** The replay's controls: nothing drawn. */
export const ReplayControls = (_props: unknown): null => null;
