/**
 * The newcomer's path's five steps and the words the funnel hears of it — on their own, with no import: the
 * site's visit count (`lib/visits/first.ts`, on every page) names them without carrying the path's code.
 */

export const PATH_STEPS = ['trade', 'stop', 'exit', 'plan', 'bot'] as const;
export type PathStep = (typeof PATH_STEPS)[number];

/** The path seen in Demo, each of its steps done, walked to the end and finished, or closed before the end. */
export const PATH_WORDS = ['seen', ...PATH_STEPS, 'finished', 'closed'] as const;
export type PathWord = (typeof PATH_WORDS)[number];
