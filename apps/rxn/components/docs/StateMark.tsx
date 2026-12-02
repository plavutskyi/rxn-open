import type { FeatureState } from '@/lib/docs/features';

/** A feature's state as a mark of its own shape, so it reads without colour: beside a heading and in a scheme. */
export function StateMark({ state, className }: { state: FeatureState; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 12 12" aria-hidden="true">
      {state === 'live' && <circle cx="6" cy="6" r="4" fill="currentColor" />}
      {state === 'early' && <path d="M6 2a4 4 0 1 1 0 8z" fill="currentColor" />}
      {state === 'early' && <circle cx="6" cy="6" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.2" />}
      {state === 'practice' && <circle cx="6" cy="6" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.2 1.6" />}
      {state === 'building' && <path d="M2.5 9.5h7M3.5 9.5V6h2v3.5M6.5 9.5V3.5h2v6" fill="none" stroke="currentColor" strokeWidth="1.4" />}
      {state === 'planned' && <circle cx="6" cy="6" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.4" />}
    </svg>
  );
}
