import { Bar } from '@/components/bar/Bar';
import { BarScript } from '@/components/bar/BarScript';
import type { ReactNode } from 'react';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/config';
import type { Place } from '@/lib/bar/nav';
import { CHROME_CSS, footerInner } from '@/lib/chrome';

/**
 * The site's one bar and one footer on a Next page: the bar of `lib/bar/html.ts` with its live parts, and the
 * footer the pages the server writes carry too. `here` is the place the page stands under; none lights none. The bar
 * is the same on every page — `quiet` is what pages written before it still pass, and changes nothing. A page that opens
 * the wallet in place (rxn.gg/portfolio) hands the bar the terminal's own (`wallet`). A nested page names the page it stands
 * under (`back`): a phone shows «Back» before the mark.
 */
export function SiteHeader({ here, wallet, back }: { here: Place | null; quiet?: boolean; wallet?: ReactNode; back?: string }) {
  return (
    <>
      <BarScript />
      <Bar here={here} wallet={wallet} back={back} />
    </>
  );
}

/** The footer, with its style, in the page's language. */
export function SiteFooter({ locale = DEFAULT_LOCALE }: { style?: boolean; locale?: Locale } = {}) {
  return (
    <>
      <style>{CHROME_CSS}</style>
      <footer className="rx-foot" dangerouslySetInnerHTML={{ __html: footerInner(locale) }} />
    </>
  );
}
