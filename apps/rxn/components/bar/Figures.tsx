'use client';

import { useEffect, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { mineFor } from '@/lib/partners/mine';
import { PARTNER } from '@/lib/partners/rules';
import { LEADERBOARD_PATH, POINTS_PATH, REFERRALS_PATH } from '@/lib/places';
import { loadMe, useMe, useMyStanding } from '@/lib/points/me';
import { pointsWord, SEASON_OPEN } from '@/lib/points/view';
import type { Place } from '@/lib/bar/nav';

/**
 * The person's own figures at the top of the phone's More: their points and their place in the season's newest
 * scored week, and Referrals — a copy of their own link where this browser keeps it, the programme's share otherwise.
 * Nothing until a wallet has connected in this browser. A partner's earnings open only with their signature:
 * never a figure kept here. Before the season opens there are no points and no rank to show: only
 * Referrals stands (a phone's More shows what works first, no «Soon»).
 */
export function SeasonFigures({ here }: { here: Place | null }) {
  const t = useT('chrome');
  const f = useFormat();
  const href = useHref();
  const me = useMyStanding();
  const address = useMe((st) => st.address);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(loadMe, []);
  useEffect(() => setLink(mineFor(address)), [address]);
  if (!address) return null;
  return (
    <>
      {SEASON_OPEN && (
        <>
          <a className="rb-fig" href={href(POINTS_PATH)} aria-current={here === 'points' ? 'page' : undefined}>
            <small>{t('me.points')}</small>
            <b>{pointsWord(me?.points ?? 0)}</b>
          </a>
          <a className="rb-fig" href={href(LEADERBOARD_PATH)} aria-current={here === 'leaderboard' ? 'page' : undefined}>
            <small>{t('me.rank')}</small>
            <b>{me ? `#${me.rank}` : t('me.unranked')}</b>
          </a>
        </>
      )}
      {/* Referrals opens its page; the partner's own link, where this browser keeps it, copies from its own small button. */}
      <div className="rb-fig rb-figref" aria-current={here === 'referrals' ? 'page' : undefined}>
        <a className="rb-figlink" href={href(REFERRALS_PATH)}>
          <small>{t('me.referrals')}</small>
          <b>{t('me.share', { share: f.percent(PARTNER.shareBps / 10_000) })}</b>
        </a>
        {link && (
          <button
            type="button"
            className="rb-copy"
            aria-label={t('me.copy')}
            onClick={() =>
              void navigator.clipboard?.writeText(link).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2_000);
              })
            }
          >
            {copied ? t('me.copied') : t('me.copy')}
          </button>
        )}
      </div>
    </>
  );
}
