/**
 * `rxn-mcp paper` — the paper account as it is kept on this machine, read from its file without reaching Hyperliquid:
 * the balance from its journal, the positions and orders as last kept, the totals. `--reset` starts it over at $10 000 —
 * never while a server keeps it (its lock), never over a file that is not a whole paper account.
 * `--testnet` reads the testnet's account; `RXN_MCP_PAPER_FILE` (or `--file`) names another file.
 *
 * Relative imports only.
 */

import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { emptyStored, totalsOf } from '../../../rxn/lib/practice/ledger.ts';
import type { Network } from '../hl.ts';
import { letGoPaperLock, paperFileIn, readPaperFile, takePaperLock, writePaperFile } from './account.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** Where this machine keeps the network's paper account: `RXN_MCP_PAPER_FILE`, else `~/.rxn/paper.json` (`paper-testnet.json`). */
export const paperFileOf = (env: Env, home: string, network: Network): string => (env.RXN_MCP_PAPER_FILE?.trim() ? resolve(env.RXN_MCP_PAPER_FILE.trim()) : paperFileIn(home, network));

export function paperCommand(argv: readonly string[], env: Env, io: Readonly<{ home: string; now: () => number; out: (text: string) => void; note: (text: string) => void }>): number {
  const network: Network = argv.includes('--testnet') || env.RXN_MCP_NETWORK === 'testnet' ? 'testnet' : 'mainnet';
  const at = argv.indexOf('--file');
  if (at >= 0 && (!argv[at + 1] || argv[at + 1]!.startsWith('--'))) return (io.note('--file names the paper account’s file.'), 1);
  const file = at >= 0 ? resolve(argv[at + 1]!) : paperFileOf(env, io.home, network);
  if (argv.includes('--reset')) {
    try {
      /* Reading first: a file that is not a paper account is never overwritten. */
      readPaperFile(file, network, io.now());
    } catch (error) {
      return (io.note((error as Error).message), 1);
    }
    /* Never under a server that keeps the account: its next write would undo the reset, or the reset its fills. */
    const token = randomUUID();
    const holder = takePaperLock(file, token);
    if (holder) return (io.note(`The paper account ${file} is kept by an RXN server running now (process ${holder.pid}): stop it first, then reset.`), 1);
    try {
      writePaperFile(file, network, emptyStored(io.now(), true), {});
    } finally {
      letGoPaperLock(file, token);
    }
    io.note(`The paper account starts over at $10 000: ${file}`);
  }
  let kept;
  try {
    kept = readPaperFile(file, network, io.now());
  } catch (error) {
    return (io.note((error as Error).message), 1);
  }
  const { stored } = kept;
  const t = totalsOf(stored.start, stored.ledger, stored.carried);
  const books = Object.values(stored.books);
  io.out(
    `${JSON.stringify(
      {
        paper: true,
        file,
        network,
        since: new Date(stored.since).toISOString(),
        startUsd: stored.start,
        balanceUsd: Math.round(t.cash * 100) / 100,
        realisedPnlUsd: Math.round(t.realised * 100) / 100,
        feesUsd: Math.round(t.fees * 100) / 100,
        fundingPaidUsd: Math.round(t.funding * 100) / 100,
        trades: t.trades,
        liquidations: t.liquidations,
        positions: books.filter((b) => b.position).map((b) => ({ coin: b.coin, side: b.position!.size.startsWith('-') ? 'short' : 'long', size: Number(b.position!.size.replace(/^-/, '')), entry: Number(b.position!.entry), lastPrice: Number(b.last), at: new Date(b.at).toISOString() })),
        orders: books.reduce((n, b) => n + b.orders.length, 0),
        note: 'As kept on this machine; the agent’s server brings it up to Hyperliquid’s prices at its next call. Paper: imaginary money, never counted with live results.',
      },
      null,
      2,
    )}\n`,
  );
  return 0;
}
