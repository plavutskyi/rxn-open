'use client';

import { useEffect, useMemo, useState } from 'react';
import type { AccountKind } from '../../engine/account-mode.ts';
import { useHref, useLocale, useT } from '@/i18n/client';
import { useMarket } from '@/lib/market/store';
import { PORTFOLIO_PATH } from '@/lib/places';
import { readModeOf } from '@/lib/portfolio/mode';
import { markRisk, riskHead } from '@/lib/portfolio/risk';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import r from '../portfolio/risk.module.css';

/** The account's mode as this mark knows it: not yet asked, Hyperliquid's word, or no answer (the store's own then). */
type Said = Readonly<{ kind: AccountKind | 'other' }> | 'waiting' | 'failed';

/**
 * The account's risk beside its value in the terminal: the Risk card's chip and its one number, a tap from the
 * card itself on rxn.gg/portfolio. Counted by the same engine from what the terminal already reads — every dex's
 * account and its markets — so the two say the same; nothing more is asked of Hyperliquid but the account's mode (once a
 * minute, `readModeOf`): the terminal's own store knows a portfolio-margin account only as unified, so nothing is shown
 * until Hyperliquid has said which it is — never a «Near liquidation» for an account that has no liquidation price. Only
 * the chip's state and number are counted (`grid: false`): the stress test's thirty moves stay on the card. No position
 * — nothing.
 */
export function RiskMark() {
  const t = useT('risk');
  const locale = useLocale();
  const href = useHref();
  const address = useWallet((st) => st.address);
  const accounts = useTrading((st) => st.accounts);
  const dexes = useTrading((st) => st.dexes);
  const markets = useTrading((st) => st.markets);
  const known = useTrading((st) => st.profile?.mode ?? null);
  const notes = useMarket((st) => st.notes);
  const [said, setSaid] = useState<Said>('waiting');

  useEffect(() => {
    setSaid('waiting');
    if (!address) return;
    let live = true;
    readModeOf(address).then(
      (mode) => live && setSaid({ kind: mode.kind }),
      () => live && setSaid('failed'),
    );
    return () => {
      live = false;
    };
  }, [address, known]);

  /* The engine over what the terminal reads (`markRisk`): a dex it follows that never answered is not read — never «Clear». */
  const risk = useMemo(() => {
    const mode = said === 'waiting' ? null : said === 'failed' ? known : said.kind;
    if (!accounts || !markets || !mode) return null;
    return markRisk({ mode, accounts, dexes, markets, notes });
  }, [accounts, dexes, markets, notes, said, known]);

  if (!risk || risk.state === 'none') return null;
  const head = riskHead(risk, { t, locale });
  const words = (
    <>
      <span className={r.chip} data-state={risk.state}>
        {t('badge', { state: head.chip })}
      </span>
      {head.figure !== '—' && <b>{head.figure}</b>}
    </>
  );
  return PORTFOLIO_PATH ? (
    <a className={r.mark} href={`${href(PORTFOLIO_PATH)}#risk`} title={`${head.label} ${head.figure}, ${head.line}`} data-testid="risk-mark" data-state={risk.state} data-ref>
      {words}
      <span className={r.markGo}>{t('open')} →</span>
    </a>
  ) : (
    <p className={r.mark} data-testid="risk-mark" data-state={risk.state}>
      {words}
    </p>
  );
}
