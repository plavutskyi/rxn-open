// Written by scripts/locales.mjs from app/(site)/desk/popout/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PopoutDesk } from '@/components/workspace/Popout';
import { getT } from '@/i18n/server';
import { PRO_DESK } from '@/lib/network';

// Windows of rxn.gg/desk out on another monitor: the desk's, not a page of their own — never in a search.
export function generateMetadata(): Metadata {
  return { title: getT('zh', 'workspace')('meta.title'), robots: { index: false, follow: false } };
}

// Drawn per request, with a nonce of its own (middleware.ts).
export const dynamic = 'force-dynamic';

export default function Page() {
  if (!PRO_DESK) notFound();
  return <PopoutDesk />;
}
