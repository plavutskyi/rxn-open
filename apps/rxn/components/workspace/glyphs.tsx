/**
 * The desk's small marks, drawn in the current colour at 14 px: one per window type, and the frame's own —
 * link, add, float, out to a new window, maximize, close, lock, settings, layouts.
 */

import type { ReactNode } from 'react';

type Props = { className?: string };

const svg = (body: ReactNode) =>
  function Glyph({ className }: Props) {
    return (
      <svg className={className} width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {body}
      </svg>
    );
  };

export const DomGlyph = svg(
  <>
    <path d="M2 2.5h4M2 5h6M2 7.5h3" />
    <path d="M8 9h4M6 11.5h6" opacity="0.6" />
  </>,
);

export const ChartGlyph = svg(
  <>
    <path d="M3.5 3v8M7 2v9M10.5 4v6" opacity="0.55" />
    <rect x="2.5" y="5" width="2" height="4" rx="0.4" />
    <rect x="6" y="3.5" width="2" height="5" rx="0.4" />
    <rect x="9.5" y="5.5" width="2" height="3" rx="0.4" />
  </>,
);

export const TapeGlyph = svg(
  <>
    <circle cx="4" cy="4" r="1.6" />
    <circle cx="9.5" cy="5.5" r="2.4" />
    <circle cx="5" cy="10" r="1.1" />
    <circle cx="10.5" cy="11" r="0.9" />
  </>,
);

export const ClustersGlyph = svg(
  <>
    <rect x="2" y="2" width="4.2" height="4.2" rx="0.6" />
    <rect x="7.8" y="2" width="4.2" height="4.2" rx="0.6" opacity="0.6" />
    <rect x="2" y="7.8" width="4.2" height="4.2" rx="0.6" opacity="0.6" />
    <rect x="7.8" y="7.8" width="4.2" height="4.2" rx="0.6" />
  </>,
);

export const QuotesGlyph = svg(
  <>
    <path d="M2 3.5h1.5M2 7h1.5M2 10.5h1.5" />
    <path d="M5.5 3.5H12M5.5 7H12M5.5 10.5H12" opacity="0.7" />
  </>,
);

export const ScreenerGlyph = svg(
  <>
    <circle cx="7" cy="7" r="4.5" opacity="0.55" />
    <circle cx="7" cy="7" r="1.6" />
    <path d="M7 7 10.2 3.8" />
  </>,
);

export const AlertsGlyph = svg(
  <>
    <path d="M4 9.5V6.3a3 3 0 0 1 6 0v3.2l1 1.2H3z" />
    <path d="M6 12h2" />
  </>,
);

export const TicketGlyph = svg(
  <>
    <rect x="2.5" y="2" width="9" height="10" rx="1.2" />
    <path d="M4.5 5h5M4.5 7.5h5" opacity="0.7" />
    <path d="M4.5 10h2.5" />
  </>,
);

export const PositionsGlyph = svg(
  <>
    <path d="M2 4.5 7 2l5 2.5L7 7z" />
    <path d="m2 7.5 5 2.5 5-2.5M2 10l5 2.5 5-2.5" opacity="0.65" />
  </>,
);

export const OrdersGlyph = svg(
  <>
    <path d="M2 3.5h7M2 7h5M2 10.5h7" opacity="0.7" />
    <path d="m9.5 7 1.3 1.3L13 6" />
  </>,
);

export const LinkGlyph = svg(
  <>
    <path d="M6 8a2.5 2.5 0 0 0 3.5 0l2-2a2.5 2.5 0 0 0-3.5-3.5l-.6.6" />
    <path d="M8 6a2.5 2.5 0 0 0-3.5 0l-2 2A2.5 2.5 0 0 0 6 11.5l.6-.6" />
  </>,
);

export const PlusGlyph = svg(<path d="M7 2.5v9M2.5 7h9" />);

export const CloseGlyph = svg(<path d="m3.5 3.5 7 7m0-7-7 7" />);

export const MaxGlyph = svg(<path d="M2.5 5.5v-3h3M8.5 2.5h3v3M11.5 8.5v3h-3M5.5 11.5h-3v-3" />);

export const RestoreGlyph = svg(<path d="M5.5 2.5v3h-3M11.5 5.5h-3v-3M8.5 11.5v-3h3M2.5 8.5h3v3" />);

export const FloatGlyph = svg(
  <>
    <rect x="2" y="4" width="8" height="8" rx="1" opacity="0.55" />
    <rect x="4.5" y="2" width="7.5" height="7" rx="1" />
  </>,
);

export const OutGlyph = svg(
  <>
    <path d="M8 2.5h3.5V6M11.5 2.5 7 7" />
    <path d="M10 8.5v2.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h2.5" />
  </>,
);

export const LockGlyph = svg(
  <>
    <rect x="2.75" y="6.25" width="8.5" height="5.75" rx="1.1" />
    <path d="M4.75 6.25V4.5a2.25 2.25 0 0 1 4.5 0v1.75" />
  </>,
);

export const GearGlyph = svg(
  <>
    <circle cx="7" cy="7" r="2" />
    <path d="M7 1.5v1.6M7 10.9v1.6M1.5 7h1.6M10.9 7h1.6M3.1 3.1l1.15 1.15M9.75 9.75l1.15 1.15M3.1 10.9l1.15-1.15M9.75 4.25l1.15-1.15" />
  </>,
);

export const LayoutGlyph = svg(
  <>
    <rect x="2" y="2" width="10" height="10" rx="1.2" />
    <path d="M6 2v10M6 7h6" />
  </>,
);

export const StarGlyph = svg(<path d="m7 2 1.5 3.1 3.4.5-2.45 2.4.6 3.4L7 9.8l-3.05 1.6.6-3.4L2.1 5.6l3.4-.5z" />);

export const SearchGlyph = svg(
  <>
    <circle cx="6" cy="6" r="3.6" />
    <path d="m8.8 8.8 2.7 2.7" />
  </>,
);

export const ChevronGlyph = svg(<path d="m4 5.5 3 3 3-3" />);

export const MoreGlyph = svg(
  <>
    <circle cx="3" cy="7" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="7" cy="7" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="11" cy="7" r="1.1" fill="currentColor" stroke="none" />
  </>,
);

export const GripGlyph = svg(
  <>
    <circle cx="5" cy="3.5" r="0.95" fill="currentColor" stroke="none" />
    <circle cx="9" cy="3.5" r="0.95" fill="currentColor" stroke="none" />
    <circle cx="5" cy="7" r="0.95" fill="currentColor" stroke="none" />
    <circle cx="9" cy="7" r="0.95" fill="currentColor" stroke="none" />
    <circle cx="5" cy="10.5" r="0.95" fill="currentColor" stroke="none" />
    <circle cx="9" cy="10.5" r="0.95" fill="currentColor" stroke="none" />
  </>,
);

export const SplitGlyph = svg(
  <>
    <rect x="2" y="2" width="10" height="10" rx="1.4" />
    <path d="M7 2v10M2 7h10" opacity="0.85" />
  </>,
);

export const PaletteGlyph = svg(
  <>
    <path d="M7 2a5 5 0 1 0 4.6 7c.3-.7-.2-1.4-1-1.4H9.4a1.1 1.1 0 0 1-1.1-1.1c0-.5.3-.9.7-1.1A5 5 0 0 0 7 2Z" />
    <circle cx="4.8" cy="6.2" r="0.7" fill="currentColor" stroke="none" />
    <circle cx="6.8" cy="4.6" r="0.7" fill="currentColor" stroke="none" />
    <circle cx="4.8" cy="8.8" r="0.7" fill="currentColor" stroke="none" />
  </>,
);

export const EyeGlyph = svg(
  <>
    <path d="M1.5 7s2.1-3.5 5.5-3.5S12.5 7 12.5 7s-2.1 3.5-5.5 3.5S1.5 7 1.5 7Z" />
    <circle cx="7" cy="7" r="1.5" />
  </>,
);

export const WindowsGlyph = svg(
  <>
    <rect x="2" y="2" width="4.4" height="4.4" rx="0.9" />
    <rect x="7.6" y="2" width="4.4" height="4.4" rx="0.9" />
    <rect x="2" y="7.6" width="4.4" height="4.4" rx="0.9" />
    <rect x="7.6" y="7.6" width="4.4" height="4.4" rx="0.9" opacity="0.6" />
  </>,
);

export const CloudGlyph = svg(<path d="M4.2 11h6a2.6 2.6 0 0 0 .3-5.2 3.6 3.6 0 0 0-6.9.9A2.2 2.2 0 0 0 4.2 11Z" />);

export const DesktopGlyph = svg(
  <>
    <rect x="1.8" y="2.3" width="10.4" height="7" rx="1" />
    <path d="M5 11.8h4M7 9.3v2.5" />
  </>,
);
