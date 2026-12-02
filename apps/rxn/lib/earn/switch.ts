/**
 * The switches of rxn.gg/earn and of the Rewards page, each read by the server on every request:
 *
 * - `RXN_EARN` — Earn: the pools a person puts money into (HLP, staking HYPE, traders' vaults).
 * - `RXN_REWARDS_HUB` — Rewards: the referral link, the partner programme, the Community Cup, the season's points and the
 *   leaderboard on one page.
 *
 * On — `1`, `true`, `yes` or `on` in any case; off — unset, empty, `0`, `false`, `no`, `off`; anything else is neither
 * (null) and the page reads it as off. Off wherever a deployment does not name it: the page is the site's 404, and a
 * link to it is never drawn (`earnOn`, `rewardsHubOn` for whoever links).
 *
 * The Rewards page lives beside the register of fee refunds, which keeps `/rewards` (`lib/rewards/page.ts`).
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export const EARN_SWITCH = 'RXN_EARN';
export const REWARDS_HUB_SWITCH = 'RXN_REWARDS_HUB';

/** rxn.gg/earn. */
export const EARN_PATH = '/earn';
/** The Rewards page: `/rewards` itself is the register of fee refunds. */
export const REWARDS_HUB_PATH = '/rewards/hub';

const ON = new Set(['1', 'true', 'yes', 'on']);
const OFF = new Set(['', '0', 'false', 'no', 'off']);

/** A switch's word: true, false, or null — a word that is neither. */
export function switchOf(value: string | undefined): boolean | null {
  const word = (value ?? '').trim().toLowerCase();
  return ON.has(word) ? true : OFF.has(word) ? false : null;
}

type Env = Readonly<Record<string, string | undefined>>;

/** Whether a deployment serves rxn.gg/earn: on only when its word says on. */
export const earnOn = (env: Env): boolean => switchOf(env[EARN_SWITCH]) === true;

/** Whether a deployment serves the Rewards page: on only when its word says on. */
export const rewardsHubOn = (env: Env): boolean => switchOf(env[REWARDS_HUB_SWITCH]) === true;
