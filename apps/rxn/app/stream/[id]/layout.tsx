import type { ReactNode } from 'react';
import { DEFAULT_LOCALE, LOCALE_INFO } from '@/i18n/config';
import { overlayFor } from '@/lib/stream/page';
import { fontsOf } from '@/styles/fonts';

/**
 * The stream overlay's own root: OBS's browser source draws this page over the stream, so it has nothing of
 * the site — no bar, no footer, no background: the body is transparent and every pixel not drawn is the stream. Its
 * language is the link's.
 */
export const dynamic = 'force-dynamic';

export default async function StreamRoot({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = (await overlayFor(id))?.locale ?? DEFAULT_LOCALE;
  const fonts = fontsOf(locale);
  return (
    <html lang={LOCALE_INFO[locale].tag} className={fonts.className} style={{ ...fonts.style, background: 'transparent', colorScheme: 'dark' }}>
      <body style={{ margin: 0, background: 'transparent', overflow: 'hidden' }}>{children}</body>
    </html>
  );
}
