// Written by scripts/locales.mjs from app/(site)/apps/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { Apps } from '@/components/apps/Apps';
import { localizedMetadata } from '@/i18n/meta';
import { shipsOf } from '@/lib/apps';

export const metadata: Metadata = localizedMetadata('apps', 'tr');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): the apps' addresses are the deployment's, read as it is built.
export const dynamic = 'error';

/** rxn.gg/apps — «Get RXN». */
export default function Page() {
  return (
    <Apps
      locale="tr"
      ships={shipsOf({
        NEXT_PUBLIC_RXN_DESKTOP_URL: process.env.NEXT_PUBLIC_RXN_DESKTOP_URL,
        NEXT_PUBLIC_RXN_ANDROID_URL: process.env.NEXT_PUBLIC_RXN_ANDROID_URL,
        NEXT_PUBLIC_RXN_BOT_URL: process.env.NEXT_PUBLIC_RXN_BOT_URL,
      })}
    />
  );
}
