import type { SentenceMarket } from '../../engine/sentence.ts';
import { INFO_URL, openInterestUsd, parseMetaAndCtxs, type Snapshot } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';

/**
 * Hyperliquid's own perps as «one sentence → a bot» checks a draft against them: each market's lot, its
 * leverage ceiling, its mark, this hour's funding, its open interest and day's volume — one read of the public info API
 * (`metaAndAssetCtxs`), through the page's one reader. Read only; nothing here is the person's.
 */

/** A snapshot of the venue's list as the engine's check reads it. */
export function marketsOf(snapshot: Snapshot): SentenceMarket[] {
  return snapshot.assets.map((asset) => {
    const ctx = snapshot.ctx[asset.coin];
    return { coin: asset.coin, szDecimals: asset.szDecimals, maxLeverage: asset.maxLeverage, price: ctx && ctx.markPx > 0 ? ctx.markPx : null, fundingPerHour: ctx ? ctx.funding : null, ...(ctx ? { openInterestUsd: openInterestUsd(ctx), dayVolumeUsd: ctx.dayNtlVlm } : {}) };
  });
}

export async function readMarkets(): Promise<SentenceMarket[]> {
  const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'metaAndAssetCtxs' }) });
  if (!res.ok) throw new Error(`info ${res.status}`);
  const snapshot = parseMetaAndCtxs(await res.json());
  if (!snapshot || snapshot.assets.length === 0) throw new Error('No markets.');
  return marketsOf(snapshot);
}
