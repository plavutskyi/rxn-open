/**
 * Pure cross-venue matcher for Hyperliquid HIP-4 vs Direct Polymarket V2 markets.
 * Finds genuine same-question pairs across venues (sports matchups, league winners,
 * price-above/below thresholds) and computes exact probability spread & net edge after
 * both venues' fees so Radar shows actionable cross-venue opportunities with zero AGG dependency.
 */

export type VenueMarketSnap = Readonly<{
  id: string;
  coin: string;
  venue: 'hl' | 'pm';
  title: string;
  outcomeLabel: string;
  cls: string;
  /** Implied probability 0..1 (mid or best ask). */
  chance: number;
  bestAsk: number | null;
  bestBid: number | null;
  volumeUsd: number | null;
  closesAt: number | null;
  /** Market-level protocol taker fee rate (0 for HL HIP-4 buy, 0..0.05 for PM). */
  protocolFeeRate?: number;
}>;

export type CrossVenuePair = Readonly<{
  key: string;
  hl: VenueMarketSnap;
  pm: VenueMarketSnap;
  /** Signed gap in percentage points: (hl.chance - pm.chance) * 100. */
  gapPts: number;
  /** Absolute probability divergence in percentage points. */
  absGapPts: number;
  /** Which venue currently prices this outcome cheaper. */
  cheaperVenue: 'hl' | 'pm';
  /** Estimated combined round-trip / entry fee drag in percentage points (both venues). */
  feeDragPts: number;
  /** Net edge after combined fees (absGapPts - feeDragPts). */
  netEdgePts: number;
  /** Match confidence (0..1) from token overlap & structural alignment. */
  confidence: number;
}>;

const STOP_WORDS = new Set([
  'will', 'the', 'be', 'in', 'on', 'at', 'of', 'to', 'by', 'a', 'an', 'for', 'or', 'and',
  'is', 'are', 'above', 'below', 'over', 'under', 'win', 'winner', 'vs', 'versus', 'price',
  'close', 'end', 'utc', 'before', 'after', 'yes', 'no', 'market', 'markets',
]);

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9$.]+/g, ' ')
    .trim();
}

function keyTokens(raw: string): Set<string> {
  const tokens = normalizeText(raw).split(/\s+/).filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

/** Extract normalized dollar/number thresholds like $100000 or 100k -> 100000. */
function extractThresholds(raw: string): readonly number[] {
  const out: number[] = [];
  const cleaned = raw.replace(/,/g, '');
  const re = /\$(\d+(?:\.\d+)?)([kmb])?\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    let val = Number(m[1]);
    const suf = (m[2] ?? '').toLowerCase();
    if (suf === 'k') val *= 1_000;
    else if (suf === 'm') val *= 1_000_000;
    else if (suf === 'b') val *= 1_000_000_000;
    if (Number.isFinite(val) && val > 0) out.push(val);
  }
  return out;
}

function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

function directionOf(raw: string): 'above' | 'below' | null {
  const s = raw.toLowerCase();
  if (/\b(above|over|exceed|reach|hit|higher)\b/.test(s)) return 'above';
  if (/\b(below|under|drop|dip|lower)\b/.test(s)) return 'below';
  return null;
}

function closeWindowCompatible(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return true;
  // Require resolution dates within 10 days of each other to avoid matching different seasons/expiries.
  return Math.abs(a - b) <= 10 * 86_400_000;
}

/** Compute structural similarity score (0..1) between an HL market and a Polymarket market. */
export function matchScore(hl: VenueMarketSnap, pm: VenueMarketSnap): number {
  if (!closeWindowCompatible(hl.closesAt, pm.closesAt)) return 0;

  // Direction check for threshold questions ("above $100k" must never match "below $100k").
  const hlDir = directionOf(hl.title);
  const pmDir = directionOf(pm.title);
  if (hlDir && pmDir && hlDir !== pmDir) return 0;

  // Threshold numeric alignment if both carry dollar targets.
  const hlNums = extractThresholds(hl.title);
  const pmNums = extractThresholds(pm.title);
  if (hlNums.length > 0 && pmNums.length > 0) {
    const close = hlNums.some((x) => pmNums.some((y) => Math.abs(x - y) / Math.max(x, y) <= 0.015));
    if (!close) return 0;
  }

  const titleSim = jaccard(keyTokens(hl.title), keyTokens(pm.title));
  const hlOut = keyTokens(hl.outcomeLabel);
  const pmOut = keyTokens(pm.outcomeLabel);
  const outSim = hlOut.size > 0 && pmOut.size > 0 ? jaccard(hlOut, pmOut) : 1;

  // If both are multi-outcome picks with distinct outcome labels, outcome labels must match strongly.
  if (hlOut.size > 0 && pmOut.size > 0 && outSim < 0.5) return 0;

  return Number((titleSim * 0.72 + outSim * 0.28).toFixed(4));
}

type IndexedSnap = Readonly<{
  snap: VenueMarketSnap;
  dir: 'above' | 'below' | null;
  nums: readonly number[];
  titleTokens: ReadonlySet<string>;
  outTokens: ReadonlySet<string>;
}>;

function indexSnap(snap: VenueMarketSnap): IndexedSnap {
  return {
    snap,
    dir: directionOf(snap.title),
    nums: extractThresholds(snap.title),
    titleTokens: keyTokens(snap.title),
    outTokens: keyTokens(snap.outcomeLabel),
  };
}

function scoreIndexed(hl: IndexedSnap, pm: IndexedSnap): number {
  if (hl.dir && pm.dir && hl.dir !== pm.dir) return 0;
  if (hl.nums.length > 0 && pm.nums.length > 0) {
    const close = hl.nums.some((x) => pm.nums.some((y) => Math.abs(x - y) / Math.max(x, y) <= 0.015));
    if (!close) return 0;
  }
  const titleSim = jaccard(hl.titleTokens, pm.titleTokens);
  if (titleSim < 0.25) return 0;
  const outSim = hl.outTokens.size > 0 && pm.outTokens.size > 0 ? jaccard(hl.outTokens, pm.outTokens) : 1;
  if (hl.outTokens.size > 0 && pm.outTokens.size > 0 && outSim < 0.5) return 0;
  return Number((titleSim * 0.72 + outSim * 0.28).toFixed(4));
}

/**
 * Pair live Hyperliquid and Polymarket snapshots into ranked cross-venue spread opportunities.
 * Pre-tokenizes once and uses an inverted token index so matching hundreds of markets runs in <2ms.
 * Deduplicates greedily by highest confidence so each HL market pairs with at most one PM market.
 */
export function findCrossVenuePairs(
  hlSnaps: readonly VenueMarketSnap[],
  pmSnaps: readonly VenueMarketSnap[],
  opts: Readonly<{
    minConfidence?: number;
    hlFeeBps?: number;
    pmBuilderTakerBps?: number;
    maxPairs?: number;
  }> = {},
): readonly CrossVenuePair[] {
  const minConf = opts.minConfidence ?? 0.56;
  const hlBps = opts.hlFeeBps ?? 5;
  const pmBuilderBps = opts.pmBuilderTakerBps ?? 50;
  const maxPairs = opts.maxPairs ?? 24;

  const validHl = hlSnaps
    .filter((s) => Number.isFinite(s.chance) && s.chance > 0.01 && s.chance < 0.99)
    .map(indexSnap);
  const validPm = pmSnaps
    .filter((s) => Number.isFinite(s.chance) && s.chance > 0.01 && s.chance < 0.99)
    .map(indexSnap);

  // Build inverted index: index by outcome tokens for multi-outcome markets (dramatically narrows
  // 30-team leagues like NBA/EPL), and by title tokens for binary Yes/No markets.
  const byOutToken = new Map<string, number[]>();
  const byTitleToken = new Map<string, number[]>();
  for (let i = 0; i < validPm.length; i++) {
    const pm = validPm[i]!;
    const targetMap = pm.outTokens.size > 0 ? byOutToken : byTitleToken;
    const tokens = pm.outTokens.size > 0 ? pm.outTokens : pm.titleTokens;
    for (const tok of tokens) {
      let bucket = targetMap.get(tok);
      if (!bucket) {
        bucket = [];
        targetMap.set(tok, bucket);
      }
      bucket.push(i);
    }
  }

  const scored: { hl: VenueMarketSnap; pm: VenueMarketSnap; confidence: number }[] = [];
  const seen = new Set<number>();

  for (const hl of validHl) {
    seen.clear();
    let best: { pm: VenueMarketSnap; confidence: number } | null = null;
    const probe = (
      map: Map<string, number[]>,
      tokens: ReadonlySet<string>,
      cur: { pm: VenueMarketSnap; confidence: number } | null,
    ): { pm: VenueMarketSnap; confidence: number } | null => {
      let next = cur;
      for (const tok of tokens) {
        const bucket = map.get(tok);
        if (!bucket) continue;
        for (const idx of bucket) {
          if (seen.has(idx)) continue;
          seen.add(idx);
          const pm = validPm[idx]!;
          const sc = scoreIndexed(hl, pm);
          if (sc >= minConf && (!next || sc > next.confidence)) {
            next = { pm: pm.snap, confidence: sc };
          }
        }
      }
      return next;
    };
    if (hl.outTokens.size > 0) {
      // Multi-outcome HL leg can match a multi-outcome PM leg (shared outcome token)
      // OR a binary PM question whose title names that outcome (e.g. "Arsenal win Premier League?").
      best = probe(byOutToken, hl.outTokens, best);
      best = probe(byTitleToken, hl.outTokens, best);
    } else {
      best = probe(byTitleToken, hl.titleTokens, best);
    }
    if (best) scored.push({ hl: hl.snap, pm: best.pm, confidence: best.confidence });
  }

  scored.sort((a, b) => b.confidence - a.confidence);
  const usedPm = new Set<string>();
  const pairs: CrossVenuePair[] = [];

  for (const item of scored) {
    const pmKey = `${item.pm.id}:${item.pm.coin}`;
    if (usedPm.has(pmKey)) continue;
    usedPm.add(pmKey);

    const gapPts = Number(((item.hl.chance - item.pm.chance) * 100).toFixed(2));
    const absGapPts = Math.abs(gapPts);
    const cheaperVenue: 'hl' | 'pm' = item.hl.chance <= item.pm.chance ? 'hl' : 'pm';

    // Estimate combined taker fee drag in percentage points:
    // HL (hlBps / 100) + PM protocol curve + PM RXN builder (pmBuilderBps / 100)
    const p = item.pm.chance;
    const pmProtoPct = (item.pm.protocolFeeRate ?? 0.01) * p * (1 - p) * 100;
    const feeDragPts = Number((hlBps / 100 + pmBuilderBps / 100 + pmProtoPct).toFixed(2));
    const netEdgePts = Number((absGapPts - feeDragPts).toFixed(2));

    pairs.push({
      key: `${item.hl.coin}<>${item.pm.coin}`,
      hl: item.hl,
      pm: item.pm,
      gapPts,
      absGapPts,
      cheaperVenue,
      feeDragPts,
      netEdgePts,
      confidence: item.confidence,
    });
  }

  return pairs.sort((a, b) => b.absGapPts - a.absGapPts).slice(0, maxPairs);
}
