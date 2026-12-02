/**
 * The terminal's first steps of one wallet, as the page watches its account: ready to trade, a Guard
 * standing, money on the account, the first order placed here, the first trade, the first position opened here. Each
 * is said once a watch — a page load — and the place the browser came by hears ready, money, the trade and the position
 * (`lib/ref.ts` counts each once a browser, and a trade on a later day as the second day). Orders, fills and
 * positions there before the wallet's first read are its baseline: what was already there was not done here now.
 *
 * `look` answers whether there is anything left to watch: once the steps every trader takes are said — ready, money on
 * the account, the first order, trade and position — it reads nothing more, so the page can stop calling it, and the
 * account's lists are not walked again on every update of the store. A Guard is no such step: a wallet that never stands
 * one would keep the orders walked for as long as the page is open. It is counted while the watch looks — a Guard is
 * most often placed with the first order — and not after.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type RefStepsState = Readonly<{
  /** The wallet whose account the store holds. */
  owner: string | null | undefined;
  /** The store's own word for trading access (`accessOf`); `ready` — the key and RXN's fee are approved. */
  access: string;
  orders?: readonly Readonly<{ oid: number; cloid?: string | null }>[] | null;
  fills?: readonly Readonly<{ time: number }>[] | null;
  account?: Readonly<{ accountValue?: number | null; positions: readonly Readonly<{ coin: string; size: number }>[] }> | null;
}>;

/** Where each step is said: the partner link's steps, the day's count, the newcomer's funnel. */
export type RefStepsSay = Readonly<{
  ref(step: 'ready' | 'funded' | 'trade' | 'position'): void;
  visit(step: 'ready' | 'guard'): void;
  first(step: 'ready' | 'funded' | 'order' | 'trade'): void;
}>;

export type RefStepsWatch = Readonly<{
  /** Looks at the store once; true — every step is said and nothing is left to watch. */
  look(state: RefStepsState): boolean;
}>;

export function refStepsWatch(address: string | null, say: RefStepsSay, isGuard: (cloid: string | null | undefined) => boolean): RefStepsWatch {
  const me = address?.toLowerCase() ?? null;
  let ready = false;
  let guarded = false;
  let held = false;
  let funded = false;
  let ordered = false;
  let traded = false;
  let before: Set<string> | null = null;
  let oids: Set<number> | null = null;
  let lastFill: number | null = null;
  const order = () => {
    if (ordered) return;
    ordered = true;
    say.first('order');
  };
  const trade = () => {
    if (traded) return;
    traded = true;
    order();
    say.ref('trade');
    say.first('trade');
  };
  /* Not the Guard: a step not every trader takes would keep the orders walked on every update for good. */
  const done = () => ready && funded && ordered && traded && held;
  return {
    look(st) {
      if (done()) return true;
      if (!ready && st.access === 'ready') {
        ready = true;
        say.ref('ready');
        say.visit('ready');
        say.first('ready');
      }
      const mine = me !== null && st.owner?.toLowerCase() === me;
      if (!mine) return false;
      /* A Guard standing on Hyperliquid for this wallet: the site's own count of who trades with one. */
      if (!guarded && st.orders?.some((o) => isGuard(o.cloid))) {
        guarded = true;
        say.visit('guard');
      }
      if (!funded && (st.account?.accountValue ?? 0) > 0) {
        funded = true;
        say.ref('funded');
        say.first('funded');
      }
      /* Orders and fills after the first read of this wallet's: what was there before was not placed here now. */
      if (!ordered && st.orders) {
        const now = st.orders.filter((o) => !isGuard(o.cloid)).map((o) => o.oid);
        if (!oids) oids = new Set(now);
        else if (now.some((oid) => !oids?.has(oid))) order();
      }
      if (!traded && st.fills) {
        const latest = st.fills.reduce((m, f) => Math.max(m, f.time), 0);
        if (lastFill === null) lastFill = latest;
        else if (latest > lastFill) trade();
      }
      // The account of the wallet this watch is for: another wallet's read is no baseline, and no position it opened.
      if (!held && st.account) {
        const open = st.account.positions.filter((p) => p.size !== 0).map((p) => p.coin);
        if (!before) before = new Set(open);
        else if (open.some((coin) => !before?.has(coin))) {
          held = true;
          say.ref('position');
          trade();
        }
      }
      return done();
    },
  };
}
