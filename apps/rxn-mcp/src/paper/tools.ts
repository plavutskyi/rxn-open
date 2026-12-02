/**
 * `--paper`: the trading stage's six tools — the same names, the same arguments (taken from the live tools themselves),
 * the same two steps, preview then `execute_preview` — against the paper account (`account.ts`) instead of Hyperliquid.
 * A preview quotes the order as a live one is quoted (`quoteOrder`, the paper account as the account); an execute fills
 * it on the paper book at the price read then. Nothing is signed and nothing goes to `/exchange`: there is no key, no
 * mandate and no market agent here, and every answer says it is paper.
 *
 * Paper keeps RXN Practice's rules where they differ from an agent key's: a limit or a stop may open a position (the
 * answer says live opens at the market only), there is no post-only, a position may flip, and only Hyperliquid's own
 * perps trade.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { randomUUID } from 'node:crypto';
import { defaultLeverage, leverageCeiling } from '../../../rxn/engine/market.ts';
import { practiceGuardAt } from '../../../rxn/lib/practice/guard.ts';
import { lotSize } from '../../../rxn/lib/practice/drafts.ts';
import type { LedgerEntry } from '../../../rxn/lib/practice/ledger.ts';
import { practiceFees, practiceOpens, plain } from '../../../rxn/lib/practice/rules.ts';
import { atHeldTerms, quoteOrder } from '../../../rxn/lib/trading/tools/quote.ts';
import type { OrderRequest } from '../../../rxn/lib/trading/tools/types.ts';
import { round, usd } from '../market.ts';
import { ToolError, type Session, type Tool, type ToolResult } from '../protocol.ts';
import { orderRequestOf, QUOTE_WORDS, quoteView } from '../tools/read.ts';
import { goesOut, PREVIEW_MS, TRADE_SCHEMAS } from '../trading/contract.ts';
import { HIP3_WORDS, type Outcome, type PaperAccount, type PaperOrder, type PaperOrderView } from './account.ts';

/** What every paper answer carries, so no reader takes it for money. */
export const PAPER_MARK = 'Paper — RXN Practice with imaginary money on Hyperliquid’s live prices. Nothing was signed or sent; never counted with live results.';

const SIGN = { mode: 'paper', note: 'execute_preview fills it on the paper account: nothing is signed, nothing is sent to Hyperliquid.' } as const;
const LIVE_RESTING = 'Live, through an agent key, a new position opens at the market only; on paper this order rests as RXN Practice lets it.';
const PREVIEW_KEY = 'paper-preview:';

type OrderPreview = Readonly<{ kind: 'order'; coin: string; order: PaperOrder; reduceOnly: boolean; label: string }>;
type ClosePreview = Readonly<{ kind: 'close'; coins: readonly string[]; share: number; label: string }>;
type CancelPreview = Readonly<{ kind: 'cancel'; coin: string; oid: number; label: string }>;
type ProtectPreview = Readonly<{ kind: 'protect'; coin: string; tp: string | null; sl: string | null; label: string }>;
type Preview = (OrderPreview | ClosePreview | CancelPreview | ProtectPreview) & Readonly<{ id: string; expiresAt: number }>;

export type PaperDeps = Readonly<{ now: () => number; account: PaperAccount }>;

const money = (value: number) => usd(value);

function accountView(s: ReturnType<PaperAccount['summary']>) {
  return {
    startUsd: s.start,
    balanceUsd: money(s.cash),
    equityUsd: money(s.equity),
    unrealisedPnlUsd: money(s.unrealised),
    pnlUsd: money(s.pnl),
    marginUsd: money(s.margin),
    availableUsd: money(s.available),
    realisedPnlUsd: money(s.realised),
    feesUsd: money(s.fees),
    fundingPaidUsd: money(s.funding),
    liquidations: s.liquidations,
    trades: s.trades,
    since: new Date(s.since).toISOString(),
  };
}

const orderView = (o: PaperOrderView) => ({ oid: o.oid, coin: o.coin, kind: o.kind, side: o.side, price: o.price, trigger: o.trigger, size: o.size, tp: o.tp, sl: o.sl, reduceOnly: o.reduceOnly, ...(o.guard ? { note: 'RXN’s Guard: it stays while the position is open.' } : {}) });

const lineView = (e: LedgerEntry) => ({
  coin: e.coin,
  what: e.what,
  side: e.side,
  price: e.price === null ? null : Number(e.price),
  size: e.size === null ? null : Number(e.size),
  feeUsd: round(Number(e.fee), 6),
  ...(e.what === 'funding' ? { fundingPaidUsd: round(-Number(e.realised), 6) } : { realisedPnlUsd: round(Number(e.realised), 6) }),
  positionAfter: Number(e.after),
  ...(e.worst ? { worstCase: true } : {}),
  at: new Date(e.t).toISOString(),
});

const isFill = (e: LedgerEntry) => e.what !== 'funding' && e.what !== 'rejected';

export function paperTools(deps: PaperDeps): readonly Tool[] {
  const { account, now } = deps;
  /* The live tools' own arguments (`trading/contract.ts`): a paper tool takes exactly what its live namesake takes — and brings no signer with it. */
  const schemaOf = (name: keyof typeof TRADE_SCHEMAS) => TRADE_SCHEMAS[name];
  /** Every paper call but get_mandate needs the file kept by this server: another server keeping it, this one only reads. */
  const owned = () => {
    const busy = account.claim();
    if (busy) throw new ToolError(busy);
  };

  function keep(session: Session, preview: Preview): Preview {
    for (const [key, value] of session.memory) if (key.startsWith(PREVIEW_KEY) && (value as Preview).expiresAt < now()) session.memory.delete(key);
    session.memory.set(PREVIEW_KEY + preview.id, preview);
    return preview;
  }
  const opened = (preview: Preview) => ({ ok: true, paper: true, previewId: preview.id, expiresAt: new Date(preview.expiresAt).toISOString(), action: preview.label });

  function receipt(outcome: Outcome, preview: Preview, at: number, extra: Readonly<Record<string, unknown>> = {}): ToolResult {
    const fills = outcome.trades.filter(isFill);
    const state = !outcome.ok ? 'refused' : fills.length > 0 ? 'filled' : outcome.resting.length > 0 ? 'resting' : preview.kind === 'order' && preview.order.kind === 'market' ? 'cancelled' : 'done';
    return {
      data: {
        ok: outcome.ok && state !== 'cancelled',
        paper: true,
        state,
        previewId: preview.id,
        action: preview.label,
        ...(outcome.refused ? { refused: outcome.refused } : {}),
        fills: outcome.trades.map(lineView),
        resting: outcome.resting.map(orderView),
        ...extra,
        account: accountView(account.summary()),
        saved: outcome.fileProblem === null,
        ...(outcome.fileProblem ? { fileProblem: outcome.fileProblem } : {}),
        notes: account.takeNotes(),
        practice: PAPER_MARK,
        at: new Date(at).toISOString(),
      },
      error: !outcome.ok || state === 'cancelled',
    };
  }

  const previewOrder: Tool = {
    name: 'preview_order',
    title: 'Preview a paper order',
    description:
      'Paper mode. Step 1 of placing an order on the paper account (RXN Practice: imaginary money, Hyperliquid’s live prices), with optional take-profit and stop-loss. Returns the order as a live one is quoted: size, value, margin, both fees, liquidation price, the dollars at risk, where RXN’s Guard will stand, and the paper account’s free margin. Nothing is sent. Execute it with execute_preview and the previewId within 2 minutes. A market order fills at the price then; a limit or a stop rests on the paper book until the price reaches it.',
    inputSchema: schemaOf('preview_order'),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const raw = orderRequestOf(args);
      if (!practiceOpens(raw.coin)) throw new ToolError(HIP3_WORDS);
      if (raw.tif === 'Alo') throw new ToolError('Paper has no post-only order: RXN Practice fills a resting limit as the price trades through it. Leave postOnly out.');
      if (raw.reduceOnly && raw.type !== 'market') throw new ToolError('On paper an order that only reduces goes at the market. For a take-profit or a stop on the position use preview_protection; to close, preview_close.');
      if (raw.type === 'stop' && (raw.tp !== null || raw.sl !== null)) throw new ToolError('On paper a stop order carries no take-profit or stop-loss: set them with preview_protection once it fills.');
      return account.serial(async () => {
        owned();
        const f = (await account.sync([raw.coin])).get(raw.coin)!;
        const market = { ...f.market, mid: f.mid, mark: f.mark ?? f.market.mark };
        const ceiling = leverageCeiling(market.coin, market.maxLeverage);
        const cross = raw.margin === 'cross';
        const paperAccount = account.perpAccount(cross);
        const request: OrderRequest = atHeldTerms({ ...raw, coin: market.coin, leverage: raw.leverage > 0 ? raw.leverage : defaultLeverage(ceiling) }, paperAccount);
        const quote = quoteOrder({ request, market, account: paperAccount, rates: { taker: null, maker: null, builderRides: true }, book: f.depth });
        const refuse = (refused: string): ToolResult => ({ data: { ok: false, paper: true, refused, quote: quoteView(quote, market), account: accountView(account.summary()) }, error: true });
        if (quote.problem) return refuse(QUOTE_WORDS[quote.problem] ?? quote.problem);
        const reduces = goesOut(request, quote);
        if (raw.reduceOnly && !quote.ticket.reduces) return refuse(`No paper position on ${market.coin} for this order to reduce.`);
        const other = !reduces && request.margin === 'cross' ? account.crossElsewhere(market.coin) : null;
        if (other) return refuse(`Paper holds one cross position at a time, as RXN Practice does, and ${other} holds it: use isolated margin, or close ${other} first.`);
        const t = quote.ticket;
        const size = lotSize(t.sizeNumber, market.szDecimals);
        if (!(Number(size) > 0)) return refuse(QUOTE_WORDS.NO_AMOUNT!);
        const guard = !reduces ? practiceGuardAt({ side: request.side, entry: t.entry, liquidation: t.liquidationPrice, szDecimals: market.szDecimals }) : null;
        const order: PaperOrder = {
          side: request.side === 'long' ? 'buy' : 'sell',
          kind: request.type,
          size,
          price: request.type === 'limit' && request.price ? plain(request.price) : null,
          trigger: request.type === 'stop' && request.trigger ? plain(request.trigger) : null,
          tp: request.tp ? plain(request.tp) : null,
          sl: request.sl ? plain(request.sl) : null,
          leverage: quote.leverage,
          margin: request.margin,
        };
        const label = `paper: ${reduces ? 'reduce' : 'open'} ${request.side} ${size} ${market.coin} (${request.type})`;
        const preview = keep(context.session, { id: randomUUID(), kind: 'order', coin: market.coin, order, reduceOnly: raw.reduceOnly === true, label, expiresAt: now() + PREVIEW_MS });
        return {
          data: {
            ...opened(preview),
            quote: quoteView(quote, market),
            guard: guard !== null ? { willPlace: true, trigger: round(guard, 8), note: 'RXN’s Guard on paper: a stop 80% of the way to the liquidation price, moved with the position.' } : null,
            account: { availableUsd: money(account.summary().available), freeUsd: money(account.summary().free) },
            ...(request.type !== 'market' && !reduces ? { live: LIVE_RESTING } : {}),
            sign: SIGN,
            notes: account.takeNotes(),
          },
        };
      });
    },
  };

  const previewClose: Tool = {
    name: 'preview_close',
    title: 'Preview closing a paper position',
    description: 'Paper mode. Step 1 of closing a paper position at the market — whole or a share of it. coin "all" closes every paper position. Execute with execute_preview.',
    inputSchema: schemaOf('preview_close'),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const share = typeof args.share === 'number' ? args.share : 1;
      const name = String(args.coin);
      if (name !== 'all' && !practiceOpens(name)) throw new ToolError(HIP3_WORDS);
      return account.serial(async () => {
        owned();
        await account.sync(name === 'all' ? [] : [name]);
        const held = account.positions().filter((p) => name === 'all' || p.coin.toLowerCase() === name.toLowerCase());
        if (held.length === 0) throw new ToolError(name === 'all' ? 'No paper position.' : `No paper position on ${name}.`);
        const coins = held.map((p) => p.coin);
        const label = `paper: close ${share === 1 ? 'all of' : `${Math.round(share * 100)}% of`} ${coins.join(', ')}`;
        const preview = keep(context.session, { id: randomUUID(), kind: 'close', coins, share, label, expiresAt: now() + PREVIEW_MS });
        return { data: { ...opened(preview), positions: held.map((p) => ({ coin: p.coin, side: p.side, size: p.size * share, pnlUsd: money(p.unrealisedPnlUsd * share) })), note: 'At the market on the paper book; the Guard goes with the position, or follows the smaller one.', sign: SIGN } };
      });
    },
  };

  const previewCancel: Tool = {
    name: 'preview_cancel',
    title: 'Preview cancelling a paper order',
    description: 'Paper mode. Step 1 of cancelling an open paper order by its oid (get_mandate lists them). RXN’s Guard cannot be cancelled. Execute with execute_preview.',
    inputSchema: schemaOf('preview_cancel'),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const name = String(args.coin);
      if (!practiceOpens(name)) throw new ToolError(HIP3_WORDS);
      const oid = Number(args.oid);
      return account.serial(async () => {
        owned();
        const f = (await account.sync([name])).get(name)!;
        const order = account.orders().find((o) => o.oid === oid && o.coin === f.market.coin);
        if (!order) throw new ToolError('No such paper order: get_mandate lists the paper orders with their oid.');
        if (order.guard) throw new ToolError('That is RXN’s Guard: it stays while the position is open.');
        const label = `paper: cancel order ${oid} on ${f.market.coin}`;
        const preview = keep(context.session, { id: randomUUID(), kind: 'cancel', coin: f.market.coin, oid, label, expiresAt: now() + PREVIEW_MS });
        return { data: { ...opened(preview), order: orderView(order), sign: SIGN } };
      });
    },
  };

  const previewProtect: Tool = {
    name: 'preview_protection',
    title: 'Preview take-profit and stop-loss on a paper position',
    description: 'Paper mode. Step 1 of protecting an open paper position: a take-profit and/or a stop-loss on the whole position (replacing the ones it had). RXN’s Guard already stands on every paper position that can be liquidated, ahead of its liquidation; one with no liquidation price (an isolated long at 1×) has none (guard: true alone asks which). Execute with execute_preview.',
    inputSchema: schemaOf('preview_protection'),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const name = String(args.coin);
      if (!practiceOpens(name)) throw new ToolError(HIP3_WORDS);
      const tp = typeof args.tp === 'number' ? args.tp : null;
      const sl = typeof args.sl === 'number' ? args.sl : null;
      if (tp === null && sl === null && args.guard !== true) throw new ToolError('Give tp, sl or guard: true.');
      return account.serial(async () => {
        owned();
        const f = (await account.sync([name])).get(name)!;
        const held = account.positions().find((p) => p.coin === f.market.coin);
        if (!held) throw new ToolError(`No paper position on ${f.market.coin}.`);
        const long = held.side === 'long';
        if (tp !== null && (long ? tp <= f.mid : tp >= f.mid)) throw new ToolError(QUOTE_WORDS.TP_SIDE!);
        if (sl !== null && (long ? sl >= f.mid : sl <= f.mid)) throw new ToolError(QUOTE_WORDS.SL_SIDE!);
        const parts = [tp !== null ? `take-profit ${tp}` : null, sl !== null ? `stop-loss ${sl}` : null, tp === null && sl === null ? 'Guard' : null].filter(Boolean);
        const label = `paper: ${parts.join(', ')} on ${f.market.coin}`;
        const preview = keep(context.session, { id: randomUUID(), kind: 'protect', coin: f.market.coin, tp: tp === null ? null : plain(tp), sl: sl === null ? null : plain(sl), label, expiresAt: now() + PREVIEW_MS });
        return {
          data: {
            ...opened(preview),
            position: { side: held.side, size: held.size, entry: held.entry, liquidation: held.liquidation, priceMoveToStopUsd: sl !== null ? money(Math.max(0, long ? held.entry - sl : sl - held.entry) * held.size) : null },
            guard: { on: held.guard !== null, trigger: held.guard, note: held.liquidation === null ? 'No Guard: this paper position has no liquidation price for it to stand ahead of.' : 'RXN’s Guard stands on every paper position that can be liquidated, ahead of its liquidation.' },
            sign: SIGN,
          },
        };
      });
    },
  };

  const execute: Tool = {
    name: 'execute_preview',
    title: 'Execute a paper preview',
    description:
      'Paper mode. Step 2: fill exactly what a preview showed (by previewId, within 2 minutes of it) on the paper account, at Hyperliquid’s price now. The answer is a receipt marked paper: what filled (price, size, fee, P/L), what rests, the paper account after it. A preview is executed once. Nothing is signed or sent to Hyperliquid.',
    inputSchema: schemaOf('execute_preview'),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context): Promise<ToolResult> {
      const key = PREVIEW_KEY + String(args.previewId);
      const preview = context.session.memory.get(key) as Preview | undefined;
      if (!preview) throw new ToolError('No such preview in this session (or it was executed already). Preview again.');
      context.session.memory.delete(key);
      if (preview.expiresAt < now()) throw new ToolError('The preview is older than 2 minutes: preview again.');
      /* A preview is spent once the paper account has acted on it: a read that fails first leaves it standing. */
      let acted = false;
      return account
        .serial(async (): Promise<ToolResult> => {
          owned();
          const coins = preview.kind === 'close' ? preview.coins : [preview.coin];
          const fresh = await account.sync(coins);
          const at = now();
          acted = true;
          switch (preview.kind) {
            case 'order': {
              const f = fresh.get(preview.coin)!;
              const outcome = preview.reduceOnly ? await account.close(f, 1, preview.order.size) : await account.place(f, preview.order);
              const guard = account.positions().find((p) => p.coin === preview.coin)?.guard ?? null;
              return receipt(outcome, preview, at, { guard: { on: guard !== null, trigger: guard }, next: 'get_mandate shows the paper account, its positions and orders.' });
            }
            case 'close': {
              const all: Outcome[] = [];
              for (const coin of preview.coins) all.push(await account.close(fresh.get(coin)!, preview.share));
              const merged: Outcome = { ok: all.every((o) => o.ok), refused: all.map((o) => o.refused).filter(Boolean).join(' ') || null, trades: all.flatMap((o) => o.trades), resting: [], fileProblem: all.map((o) => o.fileProblem).filter(Boolean).at(-1) ?? null };
              return receipt(merged, preview, at);
            }
            case 'cancel':
              return receipt(await account.cancel(fresh.get(preview.coin)!, preview.oid), preview, at);
            case 'protect': {
              const f = fresh.get(preview.coin)!;
              if (preview.tp === null && preview.sl === null) {
                const guard = account.positions().find((p) => p.coin === preview.coin)?.guard ?? null;
                return receipt({ ok: true, refused: null, trades: [], resting: [], fileProblem: null }, preview, at, { guard: { on: guard !== null, trigger: guard } });
              }
              const outcome = await account.protect(f, preview.tp, preview.sl);
              const exits = account.orders().filter((o) => o.coin === preview.coin && o.reduceOnly);
              return receipt({ ...outcome, resting: [] }, preview, at, { exits: exits.map(orderView), replaced: outcome.replaced });
            }
          }
        })
        .catch((error: unknown) => {
          if (!acted) context.session.memory.set(key, preview);
          throw error;
        });
    },
  };

  const getMandate: Tool = {
    name: 'get_mandate',
    title: 'Get the paper account',
    description: 'Paper mode: the paper account this agent trades — RXN Practice, $10,000 of imaginary money to start, on Hyperliquid’s live prices: balance, equity, P/L, fees, funding, the positions with their liquidation and RXN’s Guard, the open orders with their oid, the latest fills, and the rules it trades by. Use it before an order and between orders. Nothing here is live: no key, no mandate, nothing sent.',
    inputSchema: schemaOf('get_mandate'),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run() {
      return account.serial(async () => {
        const busy = account.claim();
        if (busy) return { data: { mode: 'paper', paper: true, network: account.network, readOnly: true, problem: busy, kept: account.kept(), practice: PAPER_MARK } };
        await account.sync();
        const fees = practiceFees();
        return {
          data: {
            mode: 'paper',
            paper: true,
            network: account.network,
            account: accountView(account.summary()),
            positions: account.positions().map((p) => ({ ...p, marginUsd: money(p.marginUsd), unrealisedPnlUsd: money(p.unrealisedPnlUsd) })),
            orders: account.orders().map(orderView),
            recent: account.recent(10).map(lineView),
            rules: {
              markets: 'Hyperliquid’s own perps (HIP-3 markets are not on paper yet).',
              feesBps: { taker: round(fees.taker * 10_000, 4), maker: round(fees.maker * 10_000, 4), ofWhichRxn: round(fees.rxn * 10_000, 4) },
              leverage: 'Up to RXN’s ceiling on each market; a position keeps its own.',
              margin: 'Isolated, or cross on one market at a time.',
              funding: 'Paid every hour at the market’s rate now.',
              liquidation: 'At Hyperliquid’s maintenance margin: half the initial margin at the market’s maximum leverage.',
              guard: 'RXN’s Guard on every position that can be liquidated: a stop 80% of the way to the liquidation price. A position with no liquidation price (an isolated long at 1×) has nothing for it to stand ahead of.',
              fills: 'A market order fills at the price when it is executed, past the middle by what its size takes from the book; a resting order fills when the price trades through it; between calls, the minutes in between are played from Hyperliquid’s candles.',
            },
            ...(account.file ? { file: account.file } : {}),
            notes: account.takeNotes(),
            practice: PAPER_MARK,
          },
        };
      });
    },
  };

  return [getMandate, previewOrder, previewClose, previewCancel, previewProtect, execute];
}
