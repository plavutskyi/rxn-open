import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Overlay } from '@/components/stream/Overlay';
import { messagesOf } from '@/i18n/messages';
import { overlayFor } from '@/lib/stream/page';

/**
 * rxn.gg/stream/<id> — a trader's stream overlay (lib/stream/): the account's open positions in percent, the
 * ladder and the latest trades, for OBS's browser source at 1920 × 1080 or 1080 × 1920 — each frame read and counted on
 * RXN's server and asked for by the page (`GET /api/stream/<id>/frame`). The page is told the switch, the language and
 * the partner link, never the account. Never indexed, never kept by a cache. A link that is not there, and every link
 * while NEXT_PUBLIC_RXN_STREAM is not `on`, is a 404 that draws nothing.
 */
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const overlay = await overlayFor(id);
  return { title: messagesOf(overlay?.locale ?? 'en').stream.overlay.title, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

export default async function StreamPage({ params }: Props) {
  const { id } = await params;
  const overlay = await overlayFor(id);
  if (!overlay) notFound();
  return <Overlay id={id} hidden={overlay.hidden} locale={overlay.locale} partner={overlay.ref} words={messagesOf(overlay.locale).stream.overlay} />;
}
