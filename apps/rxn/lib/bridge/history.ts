/**
 * A wallet's transfers through Relay, for the history on rxn.gg/bridge: Relay's own record of every order the
 * wallet made — through RXN or anywhere else — read by this site's server. `GET /requests/v3` (Relay's key) and, while
 * it lasts, the keyless `GET /requests/v2` (retired by Relay on 24.11.2026): both shapes are read into one.
 *
 * What Relay writes is data: symbols cut to plain text, hashes held to their alphabet, amounts as Relay formatted them.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type HistorySide = Readonly<{ chainId: number; symbol: string; amount: string | null; usd: number | null }>;

export type HistoryItem = Readonly<{
  id: string;
  status: 'success' | 'pending' | 'failure' | 'refund';
  at: number;
  from: HistorySide | null;
  to: HistorySide | null;
  inTx: Readonly<{ chainId: number; hash: string }> | null;
  outTx: Readonly<{ chainId: number; hash: string }> | null;
}>;

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const HASH = /^[0-9A-Za-z]{20,100}$/;

function sideOf(v: unknown): HistorySide | null {
  const a = record(v);
  const c = record(a?.currency);
  if (!a || !c || typeof c.chainId !== 'number') return null;
  const symbol = typeof c.symbol === 'string' ? c.symbol.replace(/[<>\u0000-\u001f]/g, '').slice(0, 16) : '';
  const formatted = typeof a.amountFormatted === 'string' && /^\d{1,30}(\.\d{1,36})?$/.test(a.amountFormatted) ? a.amountFormatted : null;
  const usd = typeof a.amountUsd === 'string' && Number.isFinite(Number(a.amountUsd)) ? Number(a.amountUsd) : null;
  return symbol ? { chainId: c.chainId, symbol, amount: formatted, usd } : null;
}

function txOf(list: unknown): HistoryItem['inTx'] {
  const tx = record(Array.isArray(list) ? list[0] : null);
  const hash = tx?.txHash ?? tx?.hash;
  return tx && typeof tx.chainId === 'number' && typeof hash === 'string' && HASH.test(hash) ? { chainId: tx.chainId, hash } : null;
}

const STATUS: Readonly<Record<string, HistoryItem['status']>> = {
  success: 'success',
  failure: 'failure',
  refund: 'refund',
  refunded: 'refund',
  waiting: 'pending',
  depositing: 'pending',
  pending: 'pending',
  submitted: 'pending',
  delayed: 'pending',
};

/** Relay's `requests` (v3 or v2), newest first, at most `max`. */
export function historyOf(body: unknown, max = 25): readonly HistoryItem[] {
  const list = Array.isArray(record(body)?.requests) ? (record(body)!.requests as unknown[]) : [];
  const out: HistoryItem[] = [];
  for (const raw of list) {
    const r = record(raw);
    const data = record(r?.data);
    if (!r || !data || typeof r.id !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(r.id)) continue;
    /* v3 keeps the route under data.route (actual, else quoted); v2 under data.metadata. */
    const route = record(record(data.route)?.actual) ?? record(record(data.route)?.quoted);
    const meta = record(data.metadata);
    const from = sideOf(meta?.currencyIn) ?? sideOf(record(route?.origin)?.inputCurrency);
    const to = sideOf(meta?.currencyOut) ?? sideOf(record(route?.destination)?.outputCurrency);
    const at = Date.parse(typeof r.createdAt === 'string' ? r.createdAt : '');
    out.push({
      id: r.id.toLowerCase(),
      status: STATUS[String(r.status)] ?? 'pending',
      at: Number.isFinite(at) ? at : 0,
      from,
      to,
      inTx: txOf(data.inTxs),
      outTx: txOf(data.outTxs),
    });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, max);
}
