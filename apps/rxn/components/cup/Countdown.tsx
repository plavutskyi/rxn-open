'use client';

import { useEffect, useState } from 'react';
import c from './cup.module.css';

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** At zero the page asks the server again after a minute and a little: the cup's run decides its start each minute. */
const RELOAD_MS = 60_000;
const RELOAD_SPREAD_MS = 30_000;

export type CountdownWords = Readonly<{ toStart: string; toEnd: string; toEndHours: string; starting: string }>;

/**
 * The cup's clock: to the first day before it, to the end during it — drawn in the browser only, so the
 * server's markup never disagrees with the reader's clock, and moved on every half minute. At zero the page draws itself
 * again from the server a minute or so later (spread, so readers do not come at once): before the start it says the cup
 * is starting meanwhile, and the new page shows the cup running — or why it did not start.
 */
export function Countdown({ to, mode, words }: { to: number; mode: 'start' | 'end'; words: CountdownWords }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const zero = now !== null && now >= to;
  useEffect(() => {
    if (!zero) return;
    const id = setTimeout(() => window.location.reload(), RELOAD_MS + Math.floor(Math.random() * RELOAD_SPREAD_MS));
    return () => clearTimeout(id);
  }, [zero]);
  if (now === null) return null;
  if (zero)
    return mode === 'start' ? (
      <span className={c.count} role="status" suppressHydrationWarning>
        {words.starting}
      </span>
    ) : null;
  const ms = to - now;
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / HOUR);
  const m = Math.floor((ms % HOUR) / 60_000);
  const text = (mode === 'start' ? words.toStart : d > 0 ? words.toEnd : words.toEndHours).replace('{d}', String(d)).replace('{h}', String(h)).replace('{m}', String(m));
  return (
    <span className={c.count} suppressHydrationWarning>
      {text}
    </span>
  );
}
