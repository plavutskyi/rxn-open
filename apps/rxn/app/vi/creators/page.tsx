// Written by scripts/locales.mjs from app/(site)/creators/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CreatorProgram } from '@/components/giveaway/CreatorProgram';
import { creatorMetadata, creatorPage } from '@/lib/creator-program/page';

// rxn.gg/creators: the creator programme — who, what they get (per trader who trades on 2 different days, never
// per post), how to apply in the partner cabinet, the rules. Drawn per request (lib/creator-program/page.ts). While
// RXN_CREATOR_PROGRAM is not on, the site's 404.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return creatorMetadata('vi');
}

export default function Page() {
  const view = creatorPage('vi');
  if (!view) notFound();
  return <CreatorProgram view={view} />;
}
