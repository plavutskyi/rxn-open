/**
 * The switch of RXN's Elysium reads, `RXN_ELYSIUM_READS`: on — `1`, `true`, `yes` or `on` in any case — the
 * five reads are served (the MCP server's tools, the public REST's `/v1/elysium/*` while `RXN_API` serves `/v1`); off —
 * unset, empty, `0`, `false`, `no`, `off`; anything else is neither (null): the MCP server refuses to start on it, the
 * site reads it as off. Off wherever a deployment does not name it.
 *
 * `RXN_ELYSIUM_RPC` names the deployment's own RPC for Elysium (`sources.ts`, `rpcUrlOf`); without one the public RPC
 * answers, with a smaller budget.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export const ELYSIUM_SWITCH = 'RXN_ELYSIUM_READS';
export const ELYSIUM_RPC = 'RXN_ELYSIUM_RPC';

const ON = new Set(['1', 'true', 'yes', 'on']);
const OFF = new Set(['', '0', 'false', 'no', 'off']);

/** The switch's word: true, false, or null — a word that is neither. */
export function elysiumSwitchOf(value: string | undefined): boolean | null {
  const word = (value ?? '').trim().toLowerCase();
  return ON.has(word) ? true : OFF.has(word) ? false : null;
}

/** Whether a deployment serves the Elysium reads: on only when its word says on. */
export const elysiumReadsOn = (env: Readonly<Record<string, string | undefined>>): boolean => elysiumSwitchOf(env[ELYSIUM_SWITCH]) === true;
