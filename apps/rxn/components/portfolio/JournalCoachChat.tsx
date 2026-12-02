'use client';

import { useState, type FormEvent } from 'react';
import type {
  JournalChatCoinRow,
  JournalChatHourRow,
  JournalChatRequest,
  JournalChatResponse,
  JournalChatStrategyRow,
  JournalChatTurn,
  MemoryAiRequest,
} from '@/engine/trader-memory';
import { useT } from '@/i18n/client';
import v from './journal-v2.module.css';

type ChatMessage =
  | Readonly<{ id: string; role: 'user'; text: string }>
  | Readonly<{ id: string; role: 'assistant'; text: string; takeaway: string; citedMetric: string }>;

const STARTER_KEYS = ['hours', 'strategy', 'leak', 'focus'] as const;

/**
 * Interactive AI Journal Coach Chat (`POST /api/journal/ai-chat`):
 * Answers specific questions strictly from aggregated engine statistics (zero PII, zero buy/sell advice),
 * with 4 one-click starter prompts and crisp cited-metric proof on every answer.
 */
export function JournalCoachChat({
  locale,
  summary,
  coins,
  hours,
  strategies,
}: {
  locale: string;
  summary: MemoryAiRequest;
  coins: readonly JournalChatCoinRow[];
  hours: readonly JournalChatHourRow[];
  strategies: readonly JournalChatStrategyRow[];
}) {
  const t = useT('traderJournal');
  const [messages, setMessages] = useState<readonly ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const sendQuestion = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || loading) return;
    setLoading(true);
    setErr(null);
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: q };
    const prevHistory: JournalChatTurn[] = messages.slice(-4).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    const payload: JournalChatRequest = {
      locale,
      question: q,
      history: prevHistory,
      summary,
      coins,
      hours,
      strategies,
    };

    try {
      const res = await fetch('/api/journal/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as { reply?: JournalChatResponse } | null;
      if (!res.ok || !data?.reply) {
        setErr(t('v2.coach.error'));
        return;
      }
      const reply = data.reply;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply.answer,
          takeaway: reply.takeaway,
          citedMetric: reply.citedMetric,
        },
      ]);
    } catch {
      setErr(t('v2.coach.error'));
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <section className={`${v.glass} ${v.panel}`} style={{ gap: 10 }} data-testid="journal-coach-chat">
      <div className={v.panelHead} style={{ marginBottom: 0 }}>
        <p className={v.panelTitle}>
          <span>✦ {t('v2.coach.title')}</span>
          <span className={v.help} tabIndex={0} aria-label={t('v2.coach.help')}>
            ?
            <span className={v.helpTip}>{t('v2.coach.help')}</span>
          </span>
        </p>
        {messages.length > 0 && (
          <button type="button" className={v.leakGhost} onClick={() => (setMessages([]), setErr(null))}>
            {t('v2.coach.clear')}
          </button>
        )}
      </div>

      {/* 1-click starter prompts */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {STARTER_KEYS.map((k) => {
          const prompt = t(`v2.coach.prompts.${k}` as Parameters<typeof t>[0]);
          return (
            <button
              key={k}
              type="button"
              className={v.leakGhost}
              disabled={loading}
              onClick={() => void sendQuestion(prompt)}
              data-testid={`coach-starter-${k}`}
              style={{ fontSize: 12, padding: '5px 10px' }}
            >
              {prompt}
            </button>
          );
        })}
      </div>

      {/* Conversation thread */}
      {messages.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflowY: 'auto', paddingRight: 2 }}>
          {messages.map((m) =>
            m.role === 'user' ? (
              <div
                key={m.id}
                style={{
                  alignSelf: 'flex-end',
                  maxWidth: '86%',
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'rgba(153, 69, 255, 0.2)',
                  border: '1px solid rgba(153, 69, 255, 0.42)',
                  fontSize: 12.5,
                  color: '#eef1ff',
                }}
              >
                {m.text}
              </div>
            ) : (
              <div
                key={m.id}
                data-testid="coach-reply"
                style={{
                  alignSelf: 'flex-start',
                  maxWidth: '94%',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(16, 13, 30, 0.85)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <p style={{ margin: 0, fontSize: 12.8, lineHeight: 1.48, color: 'var(--text)' }}>{m.text}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  <span
                    className={v.classTag}
                    style={{
                      color: '#9bf7d1',
                      borderColor: 'rgba(20, 241, 149, 0.34)',
                      background: 'rgba(20, 241, 149, 0.08)',
                      whiteSpace: 'normal',
                      textAlign: 'left',
                    }}
                  >
                    → {m.takeaway}
                  </span>
                  {m.citedMetric && (
                    <span className={v.classTag} style={{ color: '#c9a2ff', borderColor: 'rgba(153, 69, 255, 0.35)' }}>
                      ◈ {m.citedMetric}
                    </span>
                  )}
                </div>
              </div>
            ),
          )}
        </div>
      )}

      {err && (
        <p style={{ margin: 0, fontSize: 12, color: 'var(--short)' }} role="status">
          {err}
        </p>
      )}

      {/* Question Input */}
      <form onSubmit={onSubmit} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type="text"
          className={v.searchInput}
          style={{ flex: '1 1 auto', height: 36, minWidth: 0 }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('v2.coach.placeholder')}
          maxLength={240}
          disabled={loading}
          data-testid="coach-input"
        />
        <button
          type="submit"
          className={v.btnPrimary}
          style={{ height: 36, padding: '0 14px', fontSize: 12.5, flex: 'none' }}
          disabled={loading || input.trim().length < 2}
          data-testid="coach-send"
        >
          {loading ? t('v2.coach.thinking') : `✦ ${t('v2.coach.send')}`}
        </button>
      </form>
    </section>
  );
}
