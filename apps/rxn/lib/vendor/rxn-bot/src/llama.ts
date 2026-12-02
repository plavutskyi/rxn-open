/**
 * What the builder watch reads from DefiLlama — public GETs of `api.llama.fi`, the same any page makes, and only
 * two of them:
 *
 *   /summary/fees/<slug>   a protocol's fees (`total24h`, `total7d`, `total30d`); with `dataType=dailyRevenue`, its revenue
 *   /protocols             every protocol DefiLlama lists, with its `category` and `tags`
 *
 * A read without the documented shape is null, never zeros: a figure DefiLlama did not give is not a 0. The shapes are
 * DefiLlama's documented ones; the tests read recorded answers of that
 * shape (`tests/recorded/`), and the first live tick is the check.
 *
 * Pure but for `llamaClient`. Relative imports only: `node --test` imports this module directly.
 */

export const LLAMA_URL = 'https://api.llama.fi';

/** DefiLlama's tag of the builders on Hyperliquid — as its page `defillama.com/protocols/hyperliquid-builder` names them. */
export const BUILDER_TAG = 'Hyperliquid Builder';

/** RXN on DefiLlama: `defillama.com/protocol/rxn`. */
export const RXN_SLUG = 'rxn';

/** A slug as DefiLlama writes them: small letters, digits, dots, dashes. */
const SLUG = /^[a-z0-9][a-z0-9._-]{0,80}$/;

export type LlamaPath = Readonly<{ kind: 'protocols' }> | Readonly<{ kind: 'fees'; slug: string; revenue?: boolean; lean?: boolean }>;

/** A read's answer: the body; «missing» — DefiLlama answered 404 (it does not know the protocol); «failed» — no answer to read. */
export type LlamaAnswer = Readonly<{ status: 'ok'; body: unknown }> | Readonly<{ status: 'missing' }> | Readonly<{ status: 'failed'; why: string }>;

export type Llama = (path: LlamaPath) => Promise<LlamaAnswer>;

/** The URL of a read — and nothing but these two shapes ever becomes one. */
export function llamaUrl(path: LlamaPath, base = LLAMA_URL): string {
  if (path.kind === 'protocols') return `${base}/protocols`;
  if (!SLUG.test(path.slug)) throw new Error(`not a DefiLlama slug: ${path.slug}`);
  const query = [...(path.revenue ? ['dataType=dailyRevenue'] : []), ...(path.lean ? ['excludeTotalDataChart=true', 'excludeTotalDataChartBreakdown=true'] : [])];
  return `${base}/summary/fees/${path.slug}${query.length ? `?${query.join('&')}` : ''}`;
}

/** DefiLlama over HTTP: GET only, a timeout each — the list of every protocol is a few megabytes, so it is given longer. */
export function llamaClient(fetchImpl: typeof fetch = fetch, base = LLAMA_URL, timeoutMs = 10_000, listTimeoutMs = 25_000): Llama {
  if (!/^https:\/\/[^/]+$/.test(base)) throw new Error(`not a DefiLlama origin: ${base}`);
  return async (path) => {
    let url: string;
    try {
      url = llamaUrl(path, base);
    } catch (error) {
      return { status: 'failed', why: error instanceof Error ? error.message : 'bad path' };
    }
    try {
      const response = await fetchImpl(url, { method: 'GET', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(path.kind === 'protocols' ? listTimeoutMs : timeoutMs) });
      if (response.status === 404) return { status: 'missing' };
      if (!response.ok) return { status: 'failed', why: `HTTP ${response.status}` };
      return { status: 'ok', body: await response.json() };
    } catch (error) {
      return { status: 'failed', why: (error instanceof Error ? error.message : 'failed').slice(0, 120) };
    }
  };
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
/**
 * A figure as DefiLlama gives it: a number, or the same number written as a string (`"0.0043"`) — cents stay cents, never
 * a «no figure» that would read as a silent day. Anything else — null.
 */
const figure = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\s*\d+(?:\.\d+)?(?:e-?\d+)?\s*$/i.test(value) ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** A protocol's summary: its figure for a day, 7 and 30 days; null — not a summary at all. A window without a figure — null. */
export function summaryOf(body: unknown): Readonly<{ d1: number | null; d7: number | null; d30: number | null }> | null {
  const b = record(body);
  if (!b) return null;
  return { d1: figure(b.total24h), d7: figure(b.total7d), d30: figure(b.total30d) };
}

/**
 * RXN's `total24h` for the silence check: the figure; null — DefiLlama answered without one (the field missing, empty, not
 * a number, or DefiLlama does not know RXN); «failed» — nothing to read, so the day stays unknown.
 */
export function dayFigureOf(answer: LlamaAnswer): number | null | 'failed' {
  if (answer.status === 'missing') return null;
  if (answer.status === 'failed') return 'failed';
  const summary = summaryOf(answer.body);
  return summary === null ? 'failed' : summary.d1;
}

export type Listed = Readonly<{ slug: string; name: string }>;

/** A protocol's tags: a list of words (one word alone is read too). */
const tagsOf = (p: Record<string, unknown>): string[] => (Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === 'string') : typeof p.tags === 'string' ? [p.tags] : []);

/**
 * The builders of the tag in DefiLlama's list of protocols — a protocol whose `tags` (or `category`) is the tag — and RXN
 * among them even untagged, so it always has a place. Null when the answer is not a list.
 */
export function buildersOf(body: unknown, tag: string = BUILDER_TAG, rxnSlug: string = RXN_SLUG): Readonly<{ builders: readonly Listed[]; rxn: Listed | null; tagged: number; untagged: boolean }> | null {
  if (!Array.isArray(body)) return null;
  const wanted = tag.toLowerCase();
  const out = new Map<string, Listed>();
  let rxn: Listed | null = null;
  for (const raw of body) {
    const p = record(raw);
    if (!p || p.disabled === true) continue;
    const slug = text(p.slug)?.toLowerCase() ?? null;
    const name = text(p.name) ?? slug;
    if (!slug || !name || !SLUG.test(slug)) continue;
    const carries = tagsOf(p).some((t) => t.toLowerCase() === wanted) || text(p.category)?.toLowerCase() === wanted;
    if (slug === rxnSlug) rxn = { slug, name };
    if (carries && !out.has(slug)) out.set(slug, { slug, name });
  }
  const tagged = out.size;
  const untagged = rxn !== null && !out.has(rxn.slug);
  if (rxn && untagged) out.set(rxn.slug, rxn);
  return { builders: [...out.values()], rxn, tagged, untagged };
}
