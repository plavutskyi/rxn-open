import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Root, rootMetadata, rootViewport } from '@/components/Root';

// The English site at the root of rxn.gg. Every other language served has its own root under its prefix, a copy
// of this group's pages in its words (`app/<lang>/`, written by scripts/locales.mjs); all draw `components/Root.tsx`.
export const metadata: Metadata = rootMetadata('en');

export const viewport: Viewport = rootViewport;

export default function RootLayout({ children }: { children: ReactNode }) {
  return <Root locale="en">{children}</Root>;
}
