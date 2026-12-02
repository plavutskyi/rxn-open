/**
 * The RXN Cup's time of a wallet, for the cashback. One record says where it begins — the join itself
 * (`store.ts` `CupSeasons`): from the moment a wallet joined a season's cup, or that season's first moment if it joined
 * before, its perp fills — what the cup counts — earn no cashback: their share of RXN's fee goes to the cup's pool instead.
 * Its spot fills earn cashback as ever.
 *
 * It ends at the season's end, or where the cup was closed for good (`closed`, written once): by the word
 * `RXN_CUP_POOL=closed`, or — whatever the switch says — by sub-builders on (`RXN_SUB_BUILDERS`), which close every season
 * running, at the first read that finds them on (`sealCups`, run first by the clock, the cashback's count and the page).
 * From then on its perp fills earn cashback again. A season not begun yet is not closed ahead: it takes no join. The clock reads
 * every joined wallet up to that end whatever the switch says (`wire.ts` `cupReadersOf`), so a fill of the cup's time
 * lands in its pool — a cup switched off, its share taken away, or its page gone stops only joins.
 *
 * Server only. Relative imports only.
 */

import { seasonOf } from '../../engine/cup-pool.ts';
import { cupPoolSetupOf, subBuildersOn } from './flag.ts';
import { cupPoolStoreOf, cupSeasonsOf, type Closing, type CupSeasons } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** The season the word `closed` names here (or sub-builders close); null — none. */
export function closingSeasonOf(env: Env, now: number): string | null {
  const setup = cupPoolSetupOf(env, now);
  return setup?.mode === 'closed' ? setup.from : null;
}

/** Where a season's cup ends: its close, if it was closed before its end, else its end. */
export async function cupEndOf(seasons: CupSeasons, season: string): Promise<number> {
  const { end } = seasonOf(season);
  const closed = await seasons.closed(season);
  return closed ? Math.min(end, closed.at) : end;
}

/** A wallet's time in the RXN Cup, every season it joined: `[from, to)`, no cashback on its perp fills. */
export async function cupTimeIn(seasons: CupSeasons, user: string): Promise<Array<readonly [number, number]>> {
  const out: Array<readonly [number, number]> = [];
  for (const season of await seasons.seasons()) {
    const joined = await seasons.joined(season, user);
    if (!joined) continue;
    const from = Math.max(seasonOf(season).start, joined.at);
    const to = await cupEndOf(seasons, season);
    if (to > from) out.push([from, to]);
  }
  return out;
}

/** The cashback's reader of a wallet's time in the cup here — every close due written first (`sealCups`); null — no cup's store here. */
export function cupTimeOf(env: Env = process.env, clock: () => number = Date.now): ((user: string) => Promise<Array<readonly [number, number]>>) | null {
  const seasons = cupSeasonsOf(env);
  if (!seasons) return null;
  return async (user) => {
    await sealCups(env, clock());
    return cupTimeIn(seasons, user);
  };
}

/**
 * Every close due here, written now, at this moment within its season: the season the word `closed` names, and — while
 * sub-builders are on, whatever the switch says — every season running that anyone joined. A season not begun is left
 * open. The closes written (a close already there stands).
 */
export async function sealCups(env: Env = process.env, now = Date.now()): Promise<Closing[]> {
  const seasons = cupSeasonsOf(env);
  return seasons ? sealCupsIn(seasons, env, now) : [];
}

/** `sealCups` over one store of seasons. */
export async function sealCupsIn(seasons: CupSeasons, env: Env, now: number): Promise<Closing[]> {
  const due = new Set<string>();
  const named = closingSeasonOf(env, now);
  if (named && now >= seasonOf(named).start) due.add(named);
  if (subBuildersOn(env)) for (const season of await seasons.seasons()) if (now >= seasonOf(season).start && now < seasonOf(season).end) due.add(season);
  const out: Closing[] = [];
  for (const season of due) {
    const { start, end } = seasonOf(season);
    out.push((await seasons.closed(season)) ?? (await seasons.close(season, Math.max(start, Math.min(now, end)), now)));
  }
  return out;
}

/** Whether a season's days overlap another season anyone joined: a fill would count in both — no join then. */
export async function overlapsOf(seasons: CupSeasons, season: string): Promise<boolean> {
  const { start, end } = seasonOf(season);
  for (const other of await seasons.seasons()) {
    if (other === season) continue;
    const o = seasonOf(other);
    if (start < (await cupEndOf(seasons, other)) && o.start < end) return true;
  }
  return false;
}

/** Whether this season's cup is open here now — on (or made-up), a share of RXN's fee set, not closed for good. */
export async function cupOpenNow(env: Env = process.env, now = Date.now()): Promise<boolean> {
  const setup = cupPoolSetupOf(env, now);
  if (!setup || setup.mode === 'closed' || setup.shareBps <= 0) return false;
  const store = cupPoolStoreOf(env, now);
  return store ? (await store.season.closed().catch(() => null)) === null : false;
}

/**
 * Whether a joined wallet's perp fills may be the cup's now — this season's cup open here, or a season anyone joined still
 * running, whatever the switch says: the cashback page says so then.
 */
export async function cupRunningNow(env: Env = process.env, now = Date.now()): Promise<boolean> {
  if (await cupOpenNow(env, now)) return true;
  const seasons = cupSeasonsOf(env);
  if (!seasons) return false;
  for (const season of await seasons.seasons().catch(() => [])) if (now >= seasonOf(season).start && now < (await cupEndOf(seasons, season).catch(() => 0))) return true;
  return false;
}
