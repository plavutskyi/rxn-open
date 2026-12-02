/**
 * The switch of agents' skills and passports, `RXN_SKILLS`: on — `1`, `true`, `yes` or `on` in any case — the
 * public REST serves `/v1/agents/{id}/passport` while `RXN_API` serves `/v1`, and its OpenAPI document describes it;
 * off — unset, empty, `0`, `false`, `no`, `off`, or any other word — it is no route (404) and not in the document. The
 * MCP server reads the same name with its own strict switches (`apps/rxn-mcp/src/cli.ts`). Read on the server where the
 * REST answers, as `RXN_VERDICTS` is: no build carries it. Off wherever a deployment does not name it: it is turned on
 * only by setting the flag on a deployment.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const SKILLS_FLAG = 'RXN_SKILLS';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment serves the skills' passports: on only when its word says on. */
export const skillsOn = (env: Env = process.env): boolean => ON.has((env[SKILLS_FLAG] ?? '').trim().toLowerCase());
