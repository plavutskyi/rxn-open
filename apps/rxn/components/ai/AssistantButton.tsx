'use client';

import { useLocale } from '@/i18n/client';
import { isAiLocale } from '@/lib/ai/config';
import { useAssistant } from '@/lib/ai/open';
import { WORDS } from '@/lib/ai/words';
import s from './assistant.module.css';

/**
 * RXN Assistant's button: in the desk's market row beside the alerts, and on the phone floating over
 * Long and Short. Only in a language the Assistant speaks (`AI_LOCALES`).
 */
export default function AssistantButton({ place }: { place: 'desk' | 'phone' }) {
  const locale = useLocale();
  const open = useAssistant((st) => st.open);
  if (!isAiLocale(locale)) return null;
  const w = WORDS[locale];
  return (
    <button
      type="button"
      className={place === 'desk' ? s.deskButton : s.phoneButton}
      aria-label={w.openHint}
      title={w.openHint}
      aria-expanded={open}
      aria-haspopup="dialog"
      onClick={() => useAssistant.getState().toggle()}
      data-ai-button={place}
    >
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M8 1.8l1.5 3.4 3.4 1.5-3.4 1.5L8 11.6 6.5 8.2 3.1 6.7l3.4-1.5z" strokeLinejoin="round" />
        <path d="M12.6 10.6l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" strokeLinejoin="round" />
      </svg>
      {place === 'desk' && <span className={s.deskLabel}>{w.open}</span>}
    </button>
  );
}
