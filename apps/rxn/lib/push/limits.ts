/**
 * What RXN's push may spend and keep — said once, here, so the watch (`watch.ts`), the store (`store.ts`),
 * `/api/push` (`http.ts`) and rxn.gg/docs (`lib/docs/facts.ts`) name the same numbers. Pure, no imports.
 *
 * **The weight, as it really adds up.** Hyperliquid counts 1 200 a minute for one address of the internet. RXN's server
 * on Vercel has no address of its own: each call of a function goes out from one of Vercel's shared addresses, and which
 * one, and who else reads from it that minute, is not RXN's to know. So RXN's budgets are not a sum held under 1 200 —
 * each job keeps a cap of its own, and none passes 600 alone:
 *
 * - the public REST — 600 a minute in the project's Redis (`lib/v1/budget.ts`, the window `hl-weight`); push's reads are
 *   counted in that same window, its own ones even when the REST has spent it — so the window can count 600 + 450 in a
 *   minute, and in push's worst minute the REST has 150 of its 600 left;
 * - push — `weightPerMinute` a run, a run a minute (below), never past it: every read is planned at the most it can
 *   weigh before it is made, a fills answer at its heaviest;
 * - the bot — its tick 600 and its commands 400 (`apps/rxn-bot`), counted in the bot, not in `hl-weight`;
 * - and every other job of the site that reads Hyperliquid (the X detector, the competitions' tables, the arena) with
 *   its own cap, said in its own module.
 *
 * Several of them on one address in one minute can pass 1 200, and then Hyperliquid answers 429. A run of push that
 * hears it stops reading at once; the accounts it did not read wait and say so (`heldWaiting`, the run's `behind`,
 * and no new account while they do), and the next run reads them first. One address with one budget for all of it
 * is RXN's own server. Every time below holds while Hyperliquid answers.
 *
 * **The worst minute — the ceiling.** Push takes `accounts` accounts at most, and that number is what is left of a
 * minute's weight once everything a minute must have room for at its worst has its room:
 *
 *   weightPerMinute = accounts × accountShare + fillsReserve + marketsReserve + sweepReserve
 *              450 =        30 × 4            +          240 +             60 +           30
 *
 * - `accountShare` (4) — each account its own perps (`accountRead`, 2) and one HIP-3 venue (2) every minute, whatever it
 *   holds: an account on one venue has it read every minute, one on thirteen has its venues read one a minute in turn —
 *   each at least every thirteen minutes — and never takes another account's minute. So a venue costs no room: an
 *   address holding on every venue counts as one holding none (`roomFor`, `store.ts`);
 * - `fillsReserve` (240) — two fills answers at their heaviest (`fillsAtOnce` × `fillsMost`): every minute two
 *   accounts' fills at least, the account owed longest first among all of them;
 * - `marketsReserve` (60) — three dexes' markets a minute, the least recently read first;
 * - `sweepReserve` (30) — one look over every venue a minute (`2 × 13` with the 13 venues listed on 8.11).
 *
 * A test holds the sum (`capacity.test.mjs`).
 *
 * **What it gives at the ceiling.** Each account's own perps every minute (the liquidation risk and the Guard there
 * within the minute); each HIP-3 venue held at least every as many minutes as the account holds venues; a Guard's note
 * within `GUARD_MINUTES` minutes (15), whatever the other accounts do — two answers a minute, the longest owed first, and
 * an account once answered goes behind every account that waited longer whether or not its Guard's note reached anyone
 * (one that did not is sent again from what was read, its fills not read again: `GuardNote`, `store.ts`), so at most
 * `accounts − 1` go before it — never more accounts than the ceiling, counted and taken in one script of the store's (on a
 * HIP-3 venue, plus the minutes until its venue's turn); a new HIP-3 position found within the hour (one look a minute
 * over 30 accounts); an account with no position read every `idleEveryMin` minutes.
 *
 * Push plans at most `weightPerMinute` a run, in this order:
 *
 * 1. **Every account's own perps** (`accountRead`) — those with a position or owing fills every minute, the least
 *    recently read first; then **an account never read**; then those with no position every `idleEveryMin` — forced,
 *    from step 1's weight; then **the HIP-3 venues** the accounts hold (`accountRead` each) in passes: each account one
 *    venue a pass, its venue read longest ago first, the account whose last venue read is the oldest first. The first
 *    pass always fits (the accounts' shares); the next passes take what step 1's weight leaves. A venue not read this
 *    minute keeps its last positions (never taken for closed) and is read first the next. Step 1 weighs up to
 *    `weightPerMinute − fillsReserve − marketsReserve − sweepReserve` and what the markets known to be wanted and the
 *    looks not due leave of their reserves. So every account's perps and one venue of each are read, and their rules
 *    said, before any fills.
 * 2. **the fills of a position that shrank** (where the Guard may have fired) — a pass of their own after step 1. A fills
 *    answer weighs 20 and one more for every 20 fills, up to `fillsMost` (Hyperliquid answers 2 000 fills at most); it is
 *    asked with the parts of one order as one fill (`aggregateByTime`) and only for the minute between the two reads.
 *    One is read only while its heaviest answer still fits — so a run never passes its weight, a first answer included —
 *    from `fillsReserve`, what step 1 left beyond the HIP-3 venues still waiting (`fits()` keeps their room), the
 *    markets' reserve the markets known to be wanted leave, and the looks' reserve when no look is due. One queue for
 *    all: the account that has waited longest for an answer first — since its fills were first owed, or since its last
 *    answer when that came later. Owed fills are dropped an hour after they were first owed; a debt dropped unread is
 *    logged (`fills-dropped`) and named in the admin.
 * 3. **the HIP-3 venues still waiting** — from what the fills left.
 * 4. **the markets** of the positions read and of the price alerts — `marketsReserve`, the least recently read first;
 * 5. **the look over every venue** for a new HIP-3 position — an account never looked over first, then every
 *    `sweepEveryMin` the least recently looked — from `sweepReserve` and whatever is left: one look a minute at least,
 *    never at the cost of steps 1, 2 and 4.
 *
 * **Room.** Past `accounts`, or while the last run could not read an account's own perps or one venue of every account
 * holding one, a new account is refused and the page says so — never «on» for a device the watch would not read. The room
 * is counted and taken in one script (`KEEP_SCRIPT`, `store.ts`), so asks made at once never pass it between them and
 * none waits on another.
 *
 * **Sending.** The Guard and liquidation risk of every browser go before anything else, then the rest — at most
 * `pricesPerRun` price alerts of one browser a run (the others the next minute) — `sendAtOnce` at a time, each given
 * `sendTimeoutMs`; a browser whose push service failed a message gets no more that run. One whose push service says the
 * subscription is done for (403, 404, 410 — `GONE` of `webpush.ts`), or whose key no message can be encrypted for
 * (`UNSEALABLE`), is removed at once; one refused 400, 401 or 413 (`REFUSED`: the request, not the subscription — a
 * malformed request, the VAPID signature, the size) is removed only when that answer did not come for most of the people
 * with an account the run reached — rows of prices only do not vote, an account a push service took a message for is one
 * person never joined with another, one network's refused accounts are one (`refusalOf`, `watch.ts`): when it did, the
 * fault may be RXN's own, every row stays, and the admin asks for a check, never for new keys. Each browser of an account
 * gets each note: it is said only once every browser has it (`reached`).
 *
 * **Rows.** One a browser: at most `rows` in all; at most `rowsPerAccount` of one account from one network (the hash
 * of an IPv4 address or of an IPv6 /64), so nobody elsewhere can take a person's own room for their account; a new one
 * from one network at most `newRowsPerCallerDay` a day (an IPv6 one by its /48); asks of `/api/push` from one address
 * (an IPv6 one by its /64) at most `apiPerTenMinutes` in ten minutes. A row lives `rowTtlDays` from the browser's last
 * word (a page renews its row on each visit with notifications on; push saying an alert does not) — and while the
 * account it watches holds a position, from the watch's last read of that position for it, up to `heldRowDays` after
 * the browser's last word: a person who keeps a position open and RXN closed keeps their place, and a browser that
 * blocked notifications without a word is not kept past that.
 */

const WEIGHT = 450;
const MARKETS = 60;
const SWEEP = 30;
const READ = 2;
const FILLS_MOST = 120;
const FILLS_AT_ONCE = 2;
/** What one account takes of a minute at the worst: its own perps and one HIP-3 venue. */
const SHARE = 2 * READ;

export const PUSH_LIMITS = {
  weightPerMinute: WEIGHT,
  marketsReserve: MARKETS,
  /** Fills answers at their heaviest there is always room for after step 1. */
  fillsAtOnce: FILLS_AT_ONCE,
  fillsReserve: FILLS_AT_ONCE * FILLS_MOST,
  sweepReserve: SWEEP,
  /** `clearinghouseState`, one venue. */
  accountRead: READ,
  /** One account a minute at the worst: its own perps and one HIP-3 venue — its venues in turn. */
  accountShare: SHARE,
  /** `userFillsByTime` at its heaviest: 20, and one more for every 20 of the 2 000 fills Hyperliquid answers at most. */
  fillsMost: FILLS_MOST,
  /** Accounts watched at most: what is left of the worst minute, an account's share each. */
  accounts: Math.floor((WEIGHT - FILLS_AT_ONCE * FILLS_MOST - MARKETS - SWEEP) / SHARE),
  rows: 250,
  rowsPerAccount: 5,
  newRowsPerCallerDay: 5,
  rowTtlDays: 7,
  /** A row the watch keeps for a position held lives no more than this past the browser's last word. */
  heldRowDays: 30,
  heldEveryMin: 1,
  idleEveryMin: 5,
  sweepEveryMin: 10,
  /** Asks of `/api/push` one caller may make in ten minutes: a page tells the server on each change of its alerts. */
  apiPerTenMinutes: 60,
  /** Messages to push services at once, and how long one may take. */
  sendAtOnce: 16,
  sendTimeoutMs: 4_000,
  /** Price alerts one browser is sent in a run at most; the others wait for the next minute. */
  pricesPerRun: 3,
} as const;

/** Weight step 1 always has: every account's own perps and one HIP-3 venue of each, a new account's first read among them. */
export const HELD_WEIGHT = PUSH_LIMITS.weightPerMinute - PUSH_LIMITS.fillsReserve - PUSH_LIMITS.marketsReserve - PUSH_LIMITS.sweepReserve;

/**
 * A Guard's note at the ceiling, at the latest, in minutes after its fill, whatever the other accounts do, while
 * Hyperliquid answers: the fill is seen at the next minute's read of the account's perps, and `fillsAtOnce` accounts'
 * fills are read a minute at least, the longest waiting first — of `accounts`, the account itself the last of them at the
 * worst, every other one answered once before it and then behind it (its Guard's note delivered or not). On a HIP-3
 * venue, plus the minutes until its venue's turn.
 */
export const GUARD_MINUTES = Math.ceil(PUSH_LIMITS.accounts / PUSH_LIMITS.fillsAtOnce);

export const ROW_TTL_MS = PUSH_LIMITS.rowTtlDays * 86_400_000;
export const HELD_ROW_MS = PUSH_LIMITS.heldRowDays * 86_400_000;
