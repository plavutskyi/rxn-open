'use client';

import { useState } from 'react';
import s from './agents.module.css';

/** «Copy link» of the week's page: the address on the clipboard, and «Copied» for a moment. */
export function VersusCopy({ url, copy, copied }: { url: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.ghost}
      onClick={() => {
        void navigator.clipboard?.writeText(url).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 2_000);
          },
          () => undefined,
        );
      }}
    >
      {done ? copied : copy}
    </button>
  );
}
