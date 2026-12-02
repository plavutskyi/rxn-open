/**
 * The switch of the new agents page, `RXN_AGENTS2`: on — `1`, `true`, `yes` or `on` in any case — rxn.gg/agents
 * is the page of agents apart from bots: a goal and limits, its tabs (Top agents, Human vs Agent, My agents, On-chain)
 * and «Create agent»; off — unset, empty, `0`, `false`, `no`, `off` — the page as it was. Anything else is neither (null)
 * and reads as off. Read on the server for each request: the page is drawn per request, so turning it on or off needs no
 * new build.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export const AGENTS2_SWITCH = 'RXN_AGENTS2';

const ON = new Set(['1', 'true', 'yes', 'on']);
const OFF = new Set(['', '0', 'false', 'no', 'off']);

/** The switch's word: true, false, or null — a word that is neither. */
export function agents2SwitchOf(value: string | undefined): boolean | null {
  const word = (value ?? '').trim().toLowerCase();
  return ON.has(word) ? true : OFF.has(word) ? false : null;
}

/** Whether this deployment shows the new agents page: on only when its word says on. */
export const agents2On = (env: Readonly<Record<string, string | undefined>> = process.env): boolean => agents2SwitchOf(env[AGENTS2_SWITCH]) === true;
