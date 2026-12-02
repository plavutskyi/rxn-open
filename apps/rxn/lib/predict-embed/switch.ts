/**
 * The switch of the prediction event's widget, `RXN_PREDICT_EMBED`: on — `1`, `true`, `yes` or `on` in any
 * case — rxn.gg/embed/event answers an event's widget (its chance, a small chart and «Trade on RXN») and an event's page
 * offers the line to paste it. It rides on the partners' widgets (`RXN_EMBED`, `lib/network.ts` `EMBED`): only there may
 * another site frame a page of rxn.gg at all, so without them it stays off whatever this says. Off — unset, empty, `0`,
 * `false`, `no`, `off`, or any other word — the address is a 404 no site may frame and the page offers nothing. Read on
 * the server; off wherever a deployment does not name it.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const PREDICT_EMBED_FLAG = 'RXN_PREDICT_EMBED';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment serves the event widget: its own word on, and the partners' widgets on (`embed`). */
export const predictEmbedOn = (env: Env, embed: boolean): boolean => embed && ON.has((env[PREDICT_EMBED_FLAG] ?? '').trim().toLowerCase());
