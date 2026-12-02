// Written by scripts/locales.mjs from app/(site)/predictions/layout.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { ReactNode } from 'react';
import { Words } from '@/components/Root';

// The words this section's pages say beyond every page's: `i18n/page-words.ts`, `node scripts/page-words.mjs`.
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Words locale="tr" at="/predictions">
      {children}
    </Words>
  );
}
