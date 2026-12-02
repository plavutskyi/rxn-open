import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Locale } from '@/i18n/config';
import { VERSUS_ON } from '@/lib/network';

/**
 * rxn.gg/agents/arena/versus in every language: its head and its page only in a build with Versus
 * (`RXN_VERSUS`) — without it, the site's 404. The page itself (`VersusView.tsx`) is imported only under the build's own
 * flag, written out so the build reads it as it compiles: a build without Versus drops the import, and none of Versus's
 * code or styles is in it at all.
 */
export async function versusMetadata(locale: Locale, week?: string): Promise<Metadata> {
  if (process.env.NEXT_PUBLIC_RXN_VERSUS === 'on') {
    const { versusViewMetadata } = await import('./VersusView');
    return versusViewMetadata(locale, week);
  }
  return { robots: { index: false } };
}

export async function VersusPage({ locale, week }: { locale: Locale; week?: string }) {
  if (!VERSUS_ON) notFound();
  if (process.env.NEXT_PUBLIC_RXN_VERSUS === 'on') {
    const { VersusView } = await import('./VersusView');
    return <VersusView locale={locale} week={week} />;
  }
  notFound();
}
