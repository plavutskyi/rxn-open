'use client';

import { useEffect } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { kindHref, otherKind, type Kind } from '@/lib/kind/kind';
import { openCompanion, useKindLink } from '@/lib/kind/link';
import s from './kind.module.css';

/**
 * Perpetuals · Spot — the same two tabs at the same place in the market's row of rxn.gg/trade and of rxn.gg/spot: the
 * page on screen lit, the other a plain link to the same market there (so a middle click or «open in new tab» works as
 * on any link). Beside them, on a desk, «open the other in its own window»: a second window for a second monitor, which
 * follows the market picked in this one (`lib/kind/link.ts`); in such a window a small chain says it follows, and turns
 * that off and on.
 *
 * `market` — the name the other page opens on (a perp for the terminal, the pair's name for the spot); null where this
 * market has no twin there, and the other page opens as it does by itself. `perp` — the perp this page's market stands
 * beside, said to the other window; `onFollow` — go to the market of that perp, when this window follows. `wide` — a
 * phone's: the two as one whole row at the top of the page, each half a thumb's size, the same on both pages.
 */
export function KindTabs({ here, market, perp, onFollow, wide = false }: { here: Kind; market: string | null; perp: string | null; onFollow: (perp: string) => void; wide?: boolean }) {
  const t = useT('chrome');
  const locale = useLocale();
  const other = otherKind(here);
  const href = localePath(locale, kindHref(other, '', market));
  const { companion, linked, setLinked } = useKindLink({ kind: here, perp, onFollow });
  const names: Readonly<Record<Kind, string>> = { perps: t('menu.items.perps.name'), spot: t('menu.items.spot.name') };
  useEarlyLink();
  return (
    <nav className={wide ? `${s.kind} ${s.wide}` : s.kind} aria-label={t('kind.label')} data-testid="kind-tabs" data-here={here}>
      <span className={s.tabs}>
        {(['perps', 'spot'] as const).map((kind) =>
          kind === here ? (
            <span key={kind} className={s.tab} aria-current="page" data-testid={`kind-${kind}`}>
              {names[kind]}
            </span>
          ) : (
            <a key={kind} className={s.tab} href={href} data-kind-tab="" data-testid={`kind-${kind}`}>
              {names[kind]}
            </a>
          ),
        )}
      </span>
      {companion && (
        <button type="button" className={s.icon} aria-pressed={linked} aria-label={t(linked ? 'kind.following' : 'kind.follow')} title={t(linked ? 'kind.following' : 'kind.follow')} onClick={() => setLinked(!linked)} data-testid="kind-link">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6.75 9.25a2.75 2.75 0 0 0 3.9 0l2.1-2.1a2.75 2.75 0 0 0-3.9-3.9l-.7.7" />
            <path d="M9.25 6.75a2.75 2.75 0 0 0-3.9 0l-2.1 2.1a2.75 2.75 0 0 0 3.9 3.9l.7-.7" />
            {!linked && <path d="M2.5 2.5l11 11" />}
          </svg>
        </button>
      )}
      <button type="button" className={`${s.icon} ${s.out}`} aria-label={t('kind.window', { name: names[other] })} title={t('kind.window', { name: names[other] })} onClick={() => void openCompanion(other, href)} data-testid="kind-window">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2.25" y="5.25" width="8.5" height="8.5" rx="1.2" />
          <path d="M5.75 5.25v-1.8a1.2 1.2 0 0 1 1.2-1.2h5.6a1.2 1.2 0 0 1 1.2 1.2v5.6a1.2 1.2 0 0 1-1.2 1.2h-1.8" />
        </svg>
      </button>
    </nav>
  );
}

const RULES_MARK = 'data-kind-early';

/**
 * The other tab's page asked for a moment early: while the pointer rests on the tab, or as it is pressed, the browser
 * fetches the page the tab leads to (speculation rules, where a browser has them), so the press opens a page already
 * here. One rule a page, for every such tab on it; under the page's own nonce, as its policy asks of any script. A
 * browser without the rules, or a page with no nonce to give, opens the tab as any link.
 */
function useEarlyLink() {
  useEffect(() => {
    if (document.querySelector(`script[${RULES_MARK}]`)) return;
    const supports = (HTMLScriptElement as unknown as { supports?: (type: string) => boolean }).supports;
    if (typeof supports !== 'function' || !supports('speculationrules')) return;
    const nonce = (document.querySelector('script[nonce]') as HTMLScriptElement | null)?.nonce;
    if (!nonce) return;
    const rules = document.createElement('script');
    rules.type = 'speculationrules';
    rules.nonce = nonce;
    rules.setAttribute(RULES_MARK, '');
    rules.textContent = JSON.stringify({ prefetch: [{ where: { selector_matches: 'a[data-kind-tab]' }, eagerness: 'moderate' }] });
    document.head.append(rules);
  }, []);
}
