/**
 * The switch of RXN's verdicts for agents, `RXN_VERDICTS`: on — `1`, `true`, `yes` or `on` in any case — the
 * public REST serves `cost_to_hold`, `pretrade_check` and `best_venue` under `/v1` while `RXN_API` serves `/v1`, and
 * its OpenAPI document describes them; off — unset, empty, `0`, `false`, `no`, `off`, or any other word — they are no
 * route (404) and not in the document. The MCP server reads the same name with its own strict switches
 * (`apps/rxn-mcp/src/cli.ts`). Read on the server where the REST answers, as `RXN_DEX` is: no build carries it. Off
 * wherever a deployment does not name it: it is turned on only by setting the flag on a deployment.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const VERDICTS_FLAG = 'RXN_VERDICTS';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment serves the verdicts: on only when its word says on. */
export const verdictsOn = (env: Env = process.env): boolean => ON.has((env[VERDICTS_FLAG] ?? '').trim().toLowerCase());
