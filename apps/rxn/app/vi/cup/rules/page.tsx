// Written by scripts/locales.mjs from app/(site)/cup/rules/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CupRules } from '@/components/cup/CupRules';
import { CUP_RULES_PATH } from '@/lib/cup/flag';
import { cupMetadata, cupRules } from '@/lib/cup/page';

// rxn.gg/cup/rules: the Community Cup's rules in the page's language, with the organizer's dates and prizes in.
// While RXN_CUP is off, or the organizer's plan is not set, the site's 404.
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return cupMetadata('vi', CUP_RULES_PATH);
}

export default async function Page() {
  const page = await cupRules('vi');
  if (!page) notFound();
  return <CupRules head={page.head} rules={page.rules} locale="vi" />;
}
