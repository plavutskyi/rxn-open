/** The desk windows' small glyphs: drawn in the text's colour, 16 units square. */

const svg = { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const StarGlyph = ({ on = false }: { on?: boolean }) => (
  <svg {...svg} fill={on ? 'currentColor' : 'none'}>
    <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
  </svg>
);

export const FilterGlyph = () => (
  <svg {...svg}>
    <path d="M2 3h12l-4.6 5.4v4.4l-2.8 1.4V8.4z" />
  </svg>
);

export const GearGlyph = () => (
  <svg {...svg}>
    <circle cx="8" cy="8" r="2.2" />
    <path d="M8 1.5v1.8M8 12.7v1.8M14.5 8h-1.8M3.3 8H1.5M12.6 3.4l-1.3 1.3M4.7 11.3l-1.3 1.3M12.6 12.6l-1.3-1.3M4.7 4.7L3.4 3.4" />
  </svg>
);

export const SoundGlyph = ({ on = true }: { on?: boolean }) => (
  <svg {...svg}>
    <path d="M2.5 6h2.5l3.5-3v10l-3.5-3H2.5z" />
    {on ? <path d="M11 5.5a3.5 3.5 0 010 5M12.8 3.8a6 6 0 010 8.4" /> : <path d="M11 6l3.5 4M14.5 6L11 10" />}
  </svg>
);

export const FlashGlyph = () => (
  <svg {...svg}>
    <path d="M9 1.5L3.5 9h4l-1 5.5L12.5 7h-4z" />
  </svg>
);

export const BellGlyph = () => (
  <svg {...svg}>
    <path d="M4 11V7a4 4 0 018 0v4l1.3 1.5H2.7zM6.5 14a1.6 1.6 0 003 0" />
  </svg>
);

export const LockGlyph = ({ on = false }: { on?: boolean }) => (
  <svg {...svg}>
    <rect x="3" y="7" width="10" height="7" rx="1.5" />
    <path d={on ? 'M5.2 7V5a2.8 2.8 0 015.6 0v2' : 'M5.2 7V5a2.8 2.8 0 015.4-1'} />
  </svg>
);

export const ChevronGlyph = () => (
  <svg {...svg} viewBox="0 0 10 10">
    <path d="M2 3.5l3 3 3-3" />
  </svg>
);

export const CrossGlyph = () => (
  <svg {...svg}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);

export const BroomGlyph = () => (
  <svg {...svg}>
    <path d="M10.5 1.5L7 7M4 8.5l3.5-1.5 2 2L8 12.5c-1.5 1.5-4 2-6 2 0-2 .5-4.5 2-6z" />
  </svg>
);
