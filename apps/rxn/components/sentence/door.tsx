'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

/**
 * «One sentence → a bot» only in a build that names it (`RXN_SENTENCE`) — the condition written out in place at
 * each import, so the bundler drops the branch and a build without it carries none of its code: no field on
 * rxn.gg/autopilot, nothing waiting in the terminal (a condition kept in a constant would leave the chunks in the build).
 * The door itself imports nothing of the feature — no style sheet, no module: what it would bring, every build would
 * carry, with the switch or without (`tests/sentence.test.mjs` holds it to that, and the built chunks were read).
 */
/* Asked for by the page's own script, as the autopilot's part is: a chunk named in the server's HTML would be a script the
   page's policy has no nonce for. Its place is kept meanwhile, so nothing below it jumps (the field's own height, as
   `sentence.module.css` `.wrap` draws it). */
const Field = process.env.NEXT_PUBLIC_RXN_SENTENCE === 'on' ? dynamic(() => import('./Sentence'), { ssr: false, loading: () => <div style={{ minHeight: 252, marginBottom: 20 }} aria-hidden /> }) : null;
const Start = process.env.NEXT_PUBLIC_RXN_SENTENCE === 'on' ? dynamic(() => import('./Start'), { ssr: false }) : null;

/** The field and its card on rxn.gg/autopilot, above the autopilot's own part. */
export function SentenceSlot() {
  return Field ? <Field /> : null;
}

/** Whether a draft waits in the tab's memory — `lib/sentence/hand.ts`'s own key (`HAND_KEY`), written out: the door imports nothing. */
function draftWaits(): boolean {
  try {
    return sessionStorage.getItem('rxn.practice.sentence') !== null;
  } catch {
    return false;
  }
}

/**
 * In the terminal: a bot handed over by «Start in Demo» is started on paper once Demo is on (`Start.tsx`). Its code —
 * and Practice's with it — is asked for only when a draft waits in the tab's memory.
 */
export function SentenceStartSlot() {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_RXN_SENTENCE === 'on') setWaiting(draftWaits());
  }, []);
  return Start && waiting ? <Start /> : null;
}
