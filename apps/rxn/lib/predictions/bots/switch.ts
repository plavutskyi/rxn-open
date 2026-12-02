/**
 * The switch of live bots on predictions, `RXN_PREDICT_BOTS_LIVE`: on — `1`, `true`, `yes` or `on` in any case
 * — the ladder bot's board offers a live run on an AGG event beside Demo: real buys, each one an ordinary order on the
 * ticket's own route, within the limits the person set before the start. Off — unset, empty, `0`, `false`, `no`, `off`;
 * anything else is neither (null) and reads as off. Off wherever a deployment does not name it.
 *
 * Read on the server on every request and told to the page by `GET /api/predictions/bots` (`app/api/predictions/bots`);
 * no build carries it. The same word turns on the prediction read tools of the MCP package (`apps/rxn-mcp`).
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export const PREDICT_BOTS_SWITCH = 'RXN_PREDICT_BOTS_LIVE';

const ON = new Set(['1', 'true', 'yes', 'on']);
const OFF = new Set(['', '0', 'false', 'no', 'off']);

/** The switch's word: true, false, or null — a word that is neither. */
export function predictBotsSwitchOf(value: string | undefined): boolean | null {
  const word = (value ?? '').trim().toLowerCase();
  return ON.has(word) ? true : OFF.has(word) ? false : null;
}

/** Whether a deployment offers live bots on predictions: on only when its word says on. */
export const predictBotsLiveOn = (env: Readonly<Record<string, string | undefined>> = process.env): boolean => predictBotsSwitchOf(env[PREDICT_BOTS_SWITCH]) === true;

/**
 * The switch of the ladder bot live on Hyperliquid, `RXN_PREDICT_BOTS_HL`: on — the same words — the bot's board
 * offers a live run on Hyperliquid's own outcome markets beside Demo, in a build that trades on the Predictions tab: real
 * post-only buys through the event ticket's own tool and RXN's key, within the budget and the step set before the start.
 * Off — unset, empty, `0`, `false`, `no`, `off`, or any other word: the board is as it was. Read on the server on every
 * request and told to the page by `GET /api/predictions/bots` (`hl`); no build carries it. A run on while it turns off
 * stops at its next look and takes its orders off.
 */
export const PREDICT_BOTS_HL_SWITCH = 'RXN_PREDICT_BOTS_HL';

/** Whether a deployment offers the ladder bot live on Hyperliquid: on only when its word says on. */
export const predictBotsHlOn = (env: Readonly<Record<string, string | undefined>> = process.env): boolean => predictBotsSwitchOf(env[PREDICT_BOTS_HL_SWITCH]) === true;
