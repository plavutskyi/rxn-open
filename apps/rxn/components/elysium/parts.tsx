'use client';

import { useFormat } from '@/i18n/client';
import type { Block, Flag, Missing, Refusal, Unchecked } from './types';
import { useWords } from './words';
import s from './hub.module.css';

/** The section's mark: a hexagon, Elysium's shape in the menu. */
export function Hex({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z" />
      <path d="M12 8.2 15.3 10.1v3.8L12 15.8 8.7 13.9v-3.8z" />
    </svg>
  );
}

/** A token's mark when it has no picture: a colour of its own, from its address. */
export function TokenDot({ address }: { address: string }) {
  const hue = Number.parseInt(address.slice(2, 8), 16) % 360;
  return <span className={s.dot} style={{ background: `linear-gradient(135deg, hsl(${hue} 70% 68%), hsl(${(hue + 40) % 360} 60% 38%))` }} aria-hidden="true" />;
}

/** A flag as a chip: its short words, and the fact behind it on hover and to a screen reader. */
export function FlagChip({ flag, symbol }: { flag: Flag; symbol: string | null }) {
  const t = useWords();
  const f = useFormat();
  const pct = typeof flag.value === 'number' ? f.percent(flag.value / 100, { maximumFractionDigits: 1 }) : '';
  let label: string;
  let fact: string;
  switch (flag.code) {
    case 'created-under-1h':
      label = t('flags.young');
      fact = t('facts.young', { min: typeof flag.value === 'number' ? flag.value : 0 });
      break;
    case 'liquidity-under-1k':
      label = t('flags.thin');
      fact = t('facts.thin', { usd: typeof flag.value === 'number' ? f.usd(flag.value) : '' });
      break;
    case 'can-mint':
      label = t('flags.mint');
      fact = t('facts.mint', { fn: String(flag.value) });
      break;
    case 'upgradeable':
      label = t('flags.upgradeable');
      fact = t('facts.upgradeable');
      break;
    case 'top10-holders':
      label = t('flags.top10', { pct });
      fact = t('facts.top10', { pct });
      break;
    case 'liquidity-locked':
      label = t('flags.locked', { pct });
      fact = t('facts.locked', { pct });
      break;
    default:
      label = t('flags.copy', { symbol: symbol ?? '?' });
      fact = t('facts.copy', { symbol: symbol ?? '?' });
  }
  return (
    <span className={s.flag} data-tone={flag.tone} title={fact}>
      {label}
      <span className="sr-only">{`: ${fact}`}</span>
    </span>
  );
}

/**
 * A row's flags, and what its checks did not read beside them — never «No flags» while anything is unread: a row with
 * nothing read is not a row with nothing found.
 */
export function Flags({ flags, symbol, unchecked = [] }: { flags: readonly Flag[]; symbol: string | null; unchecked?: readonly Unchecked[] }) {
  const t = useWords();
  if (flags.length === 0 && unchecked.length === 0) return <span className={s.faint}>{t('discover.noFlags')}</span>;
  const list = unchecked.map((u) => t(`discover.uncheckedParts.${u}`)).join(', ');
  return (
    <span className={s.flags}>
      {flags.map((flag) => (
        <FlagChip key={flag.code} flag={flag} symbol={symbol} />
      ))}
      {unchecked.length > 0 && (
        <span className={s.flag} data-tone="unchecked" title={t('discover.uncheckedFact', { list })}>
          {t('discover.unchecked', { list })}
          <span className="sr-only">{`: ${t('discover.uncheckedFact', { list })}`}</span>
        </span>
      )}
    </span>
  );
}

/** Why there is nothing to show, in words, with «Try again» — never zeros in its place. */
export function Refused({ refusal, failed, onRetry }: { refusal: Refusal | null; failed: boolean; onRetry: () => void }) {
  const t = useWords();
  if (!refusal && !failed) return null;
  const words = !refusal ? t('state.source', { sec: 60 }) : refusal.code === 'off' ? t('state.off') : refusal.code === 'unlisted' ? t('state.unlisted') : refusal.code === 'spent' ? t('state.spent', { sec: refusal.retryInSec }) : t('state.source', { sec: refusal.retryInSec });
  return (
    <div className={`${s.state} ${refusal?.code === 'off' ? '' : s.warn}`} role="status">
      <span>{words}</span>
      {refusal?.code !== 'off' && (
        <button type="button" className={`${s.ghost} ${s.small}`} onClick={onRetry}>
          {t('state.retry')}
        </button>
      )}
    </div>
  );
}

/** What could not be read this time, and a chain that stands still: said above the figures. */
export function Partial({ missing, stale }: { missing: readonly Missing[]; stale: boolean }) {
  const t = useWords();
  const list = missing.filter((m) => m !== 'head').map((m) => t(`state.missing.${m}`));
  return (
    <>
      {stale && (
        <div className={`${s.state} ${s.warn}`} role="status">
          {t('state.stale')}
        </div>
      )}
      {list.length > 0 && (
        <div className={s.state} role="status">
          {t('state.partial', { list: list.join(', ') })}
        </div>
      )}
    </>
  );
}

/** Where the figures stand: their sources, when they were read, Elysium's block. */
export function SourceLine({ sources, asOf, block }: { sources: readonly string[]; asOf: string; block: Block }) {
  const t = useWords();
  const f = useFormat();
  const time = f.date(asOf, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  return (
    <p className={s.note}>
      {t('source', { list: sources.join(' · '), time })}
      {block ? ` · #${f.number(block.height)}` : ''}
    </p>
  );
}

export function Loading() {
  const t = useWords();
  return (
    <div aria-busy="true" aria-live="polite" style={{ display: 'grid', gap: 12, padding: '8px 0' }}>
      <span className="sr-only">{t('state.loading')}</span>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className={s.skeleton} style={{ width: `${92 - i * 9}%` }} />
      ))}
    </div>
  );
}

/** An age in minutes, in the page's words: minutes, hours, days. */
export function useAge(): (minutes: number | null) => string {
  const t = useWords();
  return (minutes) => {
    if (minutes === null) return '—';
    if (minutes < 120) return t('age.min', { n: minutes });
    if (minutes < 48 * 60) return t('age.h', { n: Math.floor(minutes / 60) });
    return t('age.d', { n: Math.floor(minutes / 1440) });
  };
}
