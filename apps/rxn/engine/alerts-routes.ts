/**
 * Where each notification goes: one switch per kind of notification and per channel — the open terminal, push
 * from RXN's server with the tab closed, and Telegram — chosen once on rxn.gg's notifications screen. Plain data and
 * plain functions, so the terminal, the push watch and the Telegram bot agree on what a choice lets through.
 *
 * - **Kinds** a person chooses among: a price alert they set; liquidation risk (the Guard firing and a liquidation go
 *   with it); a fill; funding against a position; news of the markets they hold (the calendar); what a bot or an agent
 *   of theirs did (its fills, a grid that stopped stepping).
 * - **What each channel can say** (`delivers`): a cell a channel cannot deliver is never on — the screen draws it as a
 *   dash, never as a switch that changes nothing.
 * - **The simple set** for someone new (`SIMPLE`): liquidation risk and fills, on. Price alerts are on too — a person
 *   sets each one; funding, news and the bots' actions wait one tap away, off.
 *
 * A choice only filters what is said. It never signs, sends or changes an order.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const ROUTE_KINDS = ["price", "liquidation", "fills", "funding", "news", "bots"] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number];

export const CHANNELS = ["terminal", "push", "telegram"] as const;
export type Channel = (typeof CHANNELS)[number];

export type Routes = Readonly<Record<RouteKind, Readonly<Record<Channel, boolean>>>>;

/** The rows a person sees first; the rest open with one tap. */
export const SIMPLE: readonly RouteKind[] = ["liquidation", "fills"];

/**
 * What each channel can say at all. The terminal says what the open page reads (no calendar); push says what its watch
 * reads every minute (no fills: its reads of fills are spent on the Guard alone); the Telegram bot reads them all.
 */
const SAYS: Readonly<Record<Channel, ReadonlySet<RouteKind>>> = {
  terminal: new Set<RouteKind>(["price", "liquidation", "fills", "funding", "bots"]),
  push: new Set<RouteKind>(["price", "liquidation", "funding", "news"]),
  telegram: new Set<RouteKind>(ROUTE_KINDS),
};

/** What runs beside the page: the Monitor (`RXN_MONITOR`) — the Telegram bot's rules and the calendar's news. */
export type Reach = Readonly<{ monitor: boolean }>;

/** Whether `channel` can say `kind` on this deployment. */
export function delivers(channel: Channel, kind: RouteKind, reach: Reach = { monitor: true }): boolean {
  if (!SAYS[channel].has(kind)) return false;
  // Telegram is the Monitor's bot; the calendar's news is the Monitor's rule, whoever sends it.
  if (channel === "telegram" || kind === "news") return reach.monitor;
  return true;
}

/** On before the person touches anything: the simple set, and the price alerts they set themselves. */
const FIRST_ON: ReadonlySet<RouteKind> = new Set<RouteKind>(["price", ...SIMPLE]);

const rowOf = (kind: RouteKind, on: (channel: Channel) => boolean): Readonly<Record<Channel, boolean>> =>
  Object.freeze({ terminal: SAYS.terminal.has(kind) && on("terminal"), push: SAYS.push.has(kind) && on("push"), telegram: SAYS.telegram.has(kind) && on("telegram") });

export const DEFAULT_ROUTES: Routes = Object.freeze(
  Object.fromEntries(ROUTE_KINDS.map((kind) => [kind, rowOf(kind, () => FIRST_ON.has(kind))])) as Record<RouteKind, Readonly<Record<Channel, boolean>>>,
);

/** Routes as data from anywhere — this browser's storage, a request — checked: a cell not said, or not a boolean, keeps its default. */
export function sanitizeRoutes(raw: unknown): Routes {
  const kept = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return Object.freeze(
    Object.fromEntries(
      ROUTE_KINDS.map((kind) => {
        const row = kept[kind] && typeof kept[kind] === "object" ? (kept[kind] as Record<string, unknown>) : {};
        return [kind, rowOf(kind, (channel) => (typeof row[channel] === "boolean" ? (row[channel] as boolean) : DEFAULT_ROUTES[kind][channel]))];
      }),
    ) as Record<RouteKind, Readonly<Record<Channel, boolean>>>,
  );
}

/** Whether a note of `kind` goes out on `channel`. */
export function routeOn(routes: Routes, channel: Channel, kind: RouteKind): boolean {
  return SAYS[channel].has(kind) && routes[kind][channel] === true;
}

/** One cell changed: the routes as they are after it; a cell the channel cannot say stays off. */
export function withRoute(routes: Routes, kind: RouteKind, channel: Channel, on: boolean): Routes {
  return sanitizeRoutes({ ...routes, [kind]: { ...routes[kind], [channel]: SAYS[channel].has(kind) && on } });
}

/** The kinds a channel says, in the screen's order — what goes over the wire to push and to the bot. */
export function kindsOn(routes: Routes, channel: Channel): readonly RouteKind[] {
  return ROUTE_KINDS.filter((kind) => routeOn(routes, channel, kind));
}

/** Kinds as a request names them, checked: known ones, once each, in the screen's order; null — not a list. */
export function kindsOf(raw: unknown): readonly RouteKind[] | null {
  if (!Array.isArray(raw) || raw.length > 32) return null;
  const named = new Set(raw.filter((k): k is string => typeof k === "string"));
  return ROUTE_KINDS.filter((kind) => named.has(kind));
}

/* -------------------------------------------------------- who acted -- */

/** Who placed the order a fill belongs to, as its `cloid` says: the person, a bot of theirs, an agent, or the Guard. */
export type Actor = "own" | "bot" | "agent" | "guard";

/**
 * The marks RXN's code writes at the head of an order's id: «rxnguard» (the Guard, the autopilot's too), «rxngrid» (a grid),
 * «rxndca» (a DCA on RXN's server), «rxnmm» (a market maker on RXN's server), «rxnp» (the autopilot), «rxna» (an agent's order), «rxnw» (an agent's night watch), and
 * «rxnexits» with `a6` after it (an agent's bracket). The person's own TP/SL, chase and scale orders carry marks of their own and stay the person's.
 */
const MARKS: readonly (readonly [head: string, actor: Actor])[] = [
  ["72786e6775617264", "guard"],
  ["72786e67726964", "bot"],
  ["72786e646361", "bot"],
  ["72786e6d6d", "bot"],
  ["72786e70", "bot"],
  ["72786e6578697473a6", "agent"],
  ["72786e61", "agent"],
  ["72786e77", "agent"],
];

export function actorOf(cloid: unknown): Actor {
  if (typeof cloid !== "string" || !/^0x[0-9a-fA-F]{32}$/.test(cloid)) return "own";
  const hex = cloid.slice(2).toLowerCase();
  for (const [head, actor] of MARKS) if (hex.startsWith(head)) return actor;
  return "own";
}

/**
 * The kind a note is chosen by — the terminal's notes (`lib/pwa/notes.ts`) and the Monitor's (`alerts-monitor.ts`) alike;
 * null for what has a switch of its own (the radar's gaps, moves a person set in the chat, new listings).
 */
export function routeKindOf(kind: string, actor: Actor = "own"): RouteKind | null {
  switch (kind) {
    case "guard":
    case "liquidation":
    case "liquidated":
      return "liquidation";
    case "price":
      return "price";
    case "funding":
      return "funding";
    case "fill":
      return actor === "guard" ? "liquidation" : actor === "own" ? "fills" : "bots";
    case "event":
      return "news";
    case "stalled":
      return "bots";
    default:
      return null;
  }
}
