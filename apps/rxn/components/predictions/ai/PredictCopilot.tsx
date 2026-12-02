'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import type {
  PredictAiAskResponse,
  PredictAiCandidate,
  PredictAiEventRequest,
  PredictAiToolFit,
} from '@/engine/outcome-ai';
import { hlMarkets } from '@/lib/predictions/bots/hl';
import { chanceValue } from '@/lib/predictions/chance';
import { usePredictDayPlan } from '@/lib/predictions/day-plan';
import { listChance, usePredictions } from '@/lib/predictions/store';
import { BOTS } from '../ladder-door';
import { useMounted } from '../parts';
import s from './ai.module.css';

const SPEECH_LANGS: Readonly<Record<string, string>> = {
  en: 'en-US',
  uk: 'uk-UA',
  ru: 'ru-RU',
  es: 'es-ES',
  fr: 'fr-FR',
  pt: 'pt-BR',
  tr: 'tr-TR',
  id: 'id-ID',
  vi: 'vi-VN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  zh: 'zh-CN',
};

type SpeechRecog = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

type SpeechCtor = new () => SpeechRecog;

function speechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function fitTone(fit: PredictAiToolFit): string {
  if (fit === 'direct_bet') return s.fitMint;
  if (fit === 'ladder_bot') return s.fitViolet;
  if (fit === 'perp_hedge') return s.fitAmber;
  return s.fitDim;
}

/** Build live workspace candidates directly from the shared Predictions store when not passed from Screener. */
function useStoreCandidates(mounted: boolean): { candidates: readonly PredictAiCandidate[]; totalMarkets: number } {
  const events = usePredictions((st) => st.events);
  const tops = usePredictions((st) => st.tops);
  const lasts = usePredictions((st) => st.lasts);
  return useMemo(() => {
    const active = events.filter((e) => !e.agg);
    const now = mounted ? Date.now() : 0;
    const ladderIds = new Set(mounted && BOTS ? hlMarkets(active, now).map((h) => h.id) : []);
    const ranked = [...active]
      .filter((e) => e.markets.some((m) => !m.fallback && m.mid !== null))
      .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
      .slice(0, 12)
      .map<PredictAiCandidate>((ev) => {
        const m = ev.markets.find((mk) => !mk.fallback && mk.mid !== null) ?? ev.markets[0]!;
        const c = chanceValue(listChance({ tops, lasts }, m));
        const top = tops[m.yes.coin];
        const spreadCents = top?.bid != null && top?.ask != null ? Math.max(0, (top.ask - top.bid) * 100) : null;
        const move24h = c !== null && m.prevDay !== null ? (c - m.prevDay) * 100 : null;
        const hoursLeft = mounted && ev.closesAt !== null ? Math.max(0, (ev.closesAt - now) / 3_600_000) : null;
        return {
          id: ev.id,
          coin: m.yes.coin,
          title: ev.title,
          cls: ev.cls,
          sideLabel: m.yes.label,
          chance: c,
          move1h: null,
          move24h,
          volume24h: ev.volume,
          surge: null,
          spreadCents,
          passesUsd: null,
          hoursLeft,
          perpGapPts: null,
          ladderEligible: ladderIds.has(ev.id),
        };
      });
    return { candidates: ranked, totalMarkets: active.length };
  }, [events, tops, lasts, mounted]);
}

/**
 * Interactive RXN Predictions AI Copilot (Text + Voice):
 * Embedded across Events, Screener, and Event Pages. Answers natural-language or voice questions grounded
 * strictly in live Hyperliquid markets, returning verified action cards (Open, + Day Plan, Run Ladder).
 */
export function PredictCopilot({
  candidates: passedCandidates,
  totalMarkets: passedTotal,
  focusEvent = null,
  compact = false,
  onOpenEvent,
  onClose,
}: {
  candidates?: readonly PredictAiCandidate[];
  totalMarkets?: number;
  focusEvent?: PredictAiEventRequest | null;
  compact?: boolean;
  onOpenEvent?: (eventId: string, coin: string) => void;
  /** Opened by a button: its × closes the whole panel, and the field takes the cursor as it opens. */
  onClose?: () => void;
}) {
  const t = useT('predictPro');
  const locale = useLocale();
  const mounted = useMounted();
  const fromStore = useStoreCandidates(mounted);
  const candidates = passedCandidates && passedCandidates.length > 0 ? passedCandidates : fromStore.candidates;
  const totalMarkets = passedTotal ?? fromStore.totalMarkets;

  const pins = usePredictDayPlan((st) => st.pins);
  const togglePin = usePredictDayPlan((st) => st.togglePin);

  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<PredictAiAskResponse | null>(null);
  const [askedText, setAskedText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recogRef = useRef<SpeechRecog | null>(null);
  const manualStopRef = useRef(false);
  const spokenRef = useRef('');
  const submittedRef = useRef(false);

  const canVoice = mounted && speechCtor() !== null;

  useEffect(() => {
    return () => {
      try {
        recogRef.current?.abort();
      } catch {
        /* ignore */
      }
    };
  }, []);

  /* Clear answer when switching focused event. */
  const focusId = focusEvent?.id ?? 'workspace';
  useEffect(() => {
    setReply(null);
    setAskedText(null);
    setError(null);
  }, [focusId]);

  const submitQuestion = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (q.length < 2 || loading) return;
      setLoading(true);
      setError(null);
      setVoiceError(null);
      setAskedText(q);
      try {
        const res = await fetch('/api/predictions/ai-ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            locale,
            question: q,
            totalMarkets,
            focusEvent,
            candidates: candidates.slice(0, 10),
          }),
        });
        const json = (await res.json().catch(() => null)) as { ok?: boolean; reply?: PredictAiAskResponse; error?: string } | null;
        if (!res.ok || !json?.ok || !json.reply) {
          setError(res.status === 429 ? t('ai.rateLimit') : t('ai.error'));
          return;
        }
        setReply(json.reply);
      } catch {
        setError(t('ai.error'));
      } finally {
        setLoading(false);
      }
    },
    [candidates, focusEvent, loading, locale, t, totalMarkets],
  );

  const toggleVoice = () => {
    if (listening) {
      manualStopRef.current = true;
      try {
        recogRef.current?.stop();
      } catch {
        /* ignore */
      }
      setListening(false);
      return;
    }
    const Ctor = speechCtor();
    if (!Ctor) {
      setVoiceError(t('copilot.voiceUnsupported'));
      return;
    }
    setVoiceError(null);
    manualStopRef.current = false;
    spokenRef.current = '';
    submittedRef.current = false;
    try {
      try {
        recogRef.current?.abort();
      } catch {
        /* ignore stale session */
      }
      const rec = new Ctor();
      rec.lang = SPEECH_LANGS[locale] ?? 'en-US';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const chunks: string[] = [];
        let isFinal = false;
        for (let i = 0; i < ev.results.length; i += 1) {
          const item = ev.results[i];
          if (!item) continue;
          const alt = item[0];
          if (alt?.transcript) chunks.push(alt.transcript);
          if (item.isFinal) isFinal = true;
        }
        const latest = chunks.join(' ').trim();
        if (latest) {
          spokenRef.current = latest;
          setQuestion(latest);
        }
        if (isFinal && latest.length >= 2 && !submittedRef.current) {
          submittedRef.current = true;
          setListening(false);
          try {
            rec.stop();
          } catch {
            /* ignore */
          }
          void submitQuestion(latest);
        }
      };
      rec.onerror = (ev) => {
        setListening(false);
        const code = ev?.error ?? '';
        if (manualStopRef.current && code === 'aborted') return;
        if (code === 'no-speech') {
          setVoiceError(t('copilot.voiceError'));
          return;
        }
        setVoiceError(t('copilot.voiceError'));
      };
      rec.onend = () => {
        setListening(false);
        const captured = spokenRef.current.trim();
        if (!submittedRef.current && captured.length >= 2) {
          submittedRef.current = true;
          void submitQuestion(captured);
        }
      };
      recogRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceError(t('copilot.voiceUnsupported'));
    }
  };

  const quickChips = focusEvent
    ? [t('copilot.evChip1'), t('copilot.evChip2'), t('copilot.evChip3')]
    : [t('copilot.chip1'), t('copilot.chip2'), t('copilot.chip3'), t('copilot.chip4')];

  const openPick = (id: string, coin: string) => {
    if (onOpenEvent) {
      onOpenEvent(id, coin);
      return;
    }
    const st = usePredictions.getState();
    if (coin) st.setWant({ event: id, coin });
    st.openEvent(id);
  };

  return (
    <section
      className={`${s.panel} ${compact ? s.copilotCompact : ''}`}
      aria-label={t('copilot.title')}
      data-predict-copilot=""
    >
      <div className={s.copilotHead}>
        <div className={s.headLeft}>
          <span className={s.badge}>
            <span aria-hidden="true">✦</span>
            <span>{t('copilot.badge')}</span>
          </span>
          <b className={s.eventHeadTitle}>{focusEvent ? t('copilot.eventTitle') : t('copilot.title')}</b>
        </div>
        {(reply || onClose) && (
          <button
            type="button"
            className={s.iconBtn}
            aria-label={t('ai.close')}
            onClick={() => {
              setReply(null);
              setAskedText(null);
              setQuestion('');
              onClose?.();
            }}
          >
            ✕
          </button>
        )}
      </div>

      <form
        className={s.copilotForm}
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
      >
        <input
          type="text"
          className={s.copilotInput}
          autoFocus={onClose !== undefined}
          value={question}
          maxLength={240}
          placeholder={listening ? t('copilot.listening') : focusEvent ? t('copilot.eventPlaceholder') : t('copilot.placeholder')}
          aria-label={t('copilot.title')}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button
          type="button"
          className={`${s.micBtn} ${listening ? s.micOn : ''}`}
          onClick={toggleVoice}
          aria-pressed={listening}
          aria-label={listening ? t('copilot.voiceStop') : t('copilot.voiceStart')}
          title={canVoice ? (listening ? t('copilot.voiceStop') : t('copilot.voiceStart')) : t('copilot.voiceUnsupported')}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" />
            <path d="M3 7.5a5 5 0 0010 0M8 12.5v2M5.5 14.5h5" />
          </svg>
        </button>
        <button type="submit" className={s.primaryBtn} disabled={loading || question.trim().length < 2}>
          <span>{loading ? t('ai.thinking') : t('copilot.askBtn')}</span>
        </button>
      </form>

      <div className={s.chipRow}>
        {quickChips.map((chip) => (
          <button
            key={chip}
            type="button"
            className={s.promptChip}
            disabled={loading}
            onClick={() => {
              setQuestion(chip);
              void submitQuestion(chip);
            }}
          >
            {chip}
          </button>
        ))}
      </div>

      {voiceError && <p className={s.voiceNote}>{voiceError}</p>}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {reply && (
        <div className={s.copilotAnswer}>
          {askedText && <p className={s.copilotAsked}>“{askedText}”</p>}
          <p className={s.copilotLead}>{reply.answer}</p>

          {reply.highlights.length > 0 && (
            <ul className={s.copilotList}>
              {reply.highlights.map((h, idx) => (
                <li key={idx}>{h}</li>
              ))}
            </ul>
          )}

          {reply.picks.length > 0 && !focusEvent && (
            <div className={s.picks}>
              {reply.picks.map((p) => {
                const cand = candidates.find((c) => c.id === p.id);
                const pinned = pins.some((pin) => pin.eventId === p.id);
                return (
                  <article key={p.id} className={s.pickCard}>
                    <div className={s.pickTop}>
                      <b className={s.pickTitle}>{p.title}</b>
                      <span className={`${s.fitTag} ${fitTone(p.fit)}`}>{t(`ai.fit.${p.fit}`)}</span>
                    </div>
                    <p className={s.pickPlain}>{p.why}</p>
                    <div className={s.pickActions}>
                      <button type="button" className={s.openBtn} onClick={() => openPick(p.id, p.coin || cand?.coin || '')}>
                        {t('ai.openMarket')}
                      </button>
                      <button
                        type="button"
                        className={s.ghostBtn}
                        aria-pressed={pinned}
                        onClick={() =>
                          togglePin({
                            eventId: p.id,
                            coin: p.coin || cand?.coin || '',
                            title: p.title,
                            side: 0,
                            sideLabel: cand?.sideLabel ?? 'Yes',
                            refChance: cand?.chance ?? null,
                          })
                        }
                      >
                        {pinned ? t('dayPlan.pinned') : t('dayPlan.pin')}
                      </button>
                      {p.fit === 'ladder_bot' && BOTS && (
                        <button
                          type="button"
                          className={s.ghostBtn}
                          onClick={() => usePredictions.getState().openLadderFor(p.id)}
                        >
                          {t('ladderAction.run')}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {reply.followUps.length > 0 && (
            <div className={s.followRow}>
              <span className={s.followLabel}>{t('copilot.followUp')}</span>
              {reply.followUps.map((fq) => (
                <button
                  key={fq}
                  type="button"
                  className={s.promptChip}
                  disabled={loading}
                  onClick={() => {
                    setQuestion(fq);
                    void submitQuestion(fq);
                  }}
                >
                  {fq}
                </button>
              ))}
            </div>
          )}

          <div className={s.foot}>
            <span className={s.caution}>{reply.caution}</span>
            <span className={s.disclaimer}>{t('ai.disclaimer')}</span>
          </div>
        </div>
      )}
    </section>
  );
}
