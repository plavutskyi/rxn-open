'use client';

import { useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import type { PartnerView } from '@/lib/partners/client';
import { PARTNER } from '@/lib/partners/rules';
import a from '../account/page.module.css';
import c from './payclaim.module.css';

/**
 * «Claim» on the referrals' payouts: once a partner is owed the least payout, one press asks the operator to pay
 * it now instead of waiting for Monday — paid in USDC to this same wallet. Once asked, the line says so until a payout
 * comes after it. Nothing is signed: the payout goes only to the partner's own address.
 */
export function PayClaim({ view, address, onAsked }: { view: PartnerView; address: string; onAsked: (asked: Readonly<{ at: number; micro: number }>) => void }) {
  const t = useT('referrals');
  const f = useFormat();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const usd = (micro: number) => f.usd(micro / 1_000_000, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const owed = view.stats && !view.partner?.revoked ? view.stats.owedMicro : 0;
  if (view.asked) {
    return (
      <p className={c.asked} role="status">
        {t('payAsked', { amount: usd(view.asked.micro), day: f.date(view.asked.at, { month: 'long', day: 'numeric', timeZone: 'UTC' }) })}
      </p>
    );
  }
  if (owed < PARTNER.payoutMinMicro) return null;
  const press = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch('/api/partners', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ step: 'pay', address }), cache: 'no-store' });
      const body = (await response.json().catch(() => null)) as { ok?: boolean; asked?: { at: number; micro: number } } | null;
      if (response.ok && body?.ok && body.asked) onAsked(body.asked);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={c.claim}>
      <button type="button" className={a.go} disabled={busy} aria-busy={busy} onClick={() => void press()}>
        {busy ? t('payBusy') : t('payClaim', { amount: usd(owed) })}
      </button>
      {failed && (
        <p className={a.wrong} role="alert">
          {t('payFailed')}
        </p>
      )}
    </div>
  );
}
