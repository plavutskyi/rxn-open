/**
 * Pure domain contract, sanitization, validation, and deterministic cache keys for the RXN Prediction AI Analyst:
 * - Market Scan Brief (`/api/predictions/ai-brief`): scans live Hyperliquid prediction rows into 2–4 clean setups.
 * - Single-Event Deep Research (`/api/predictions/ai-event`): translates one Hyperliquid outcome into plain-English
 *   beginner clarity, odds/perp signal, entry/exit liquidity reality, best RXN tool fit, and main trap.
 *
 * Pure. Zero external imports, zero network/IO. Relative imports only.
 */

export const PREDICT_AI_LIMITS = {
  maxCandidates: 10,
  maxHeadlineChars: 160,
  maxFieldChars: 170,
  maxPicks: 4,
  minPicks: 1,
  maxTitleChars: 140,
  maxResolutionChars: 360,
  maxQuestionChars: 280,
  maxAnswerChars: 420,
  maxHighlights: 4,
  maxFollowUps: 3,
} as const;

export const PREDICT_AI_LOCALES = ['en', 'uk', 'ru', 'es', 'fr', 'pt', 'tr', 'id', 'vi', 'ja', 'ko', 'zh'] as const;
export type PredictAiLocale = (typeof PREDICT_AI_LOCALES)[number];

export const PREDICT_AI_LENSES = ['all', 'moving', 'surge', 'soon', 'size', 'perp', 'decided', 'even'] as const;
export type PredictAiLens = (typeof PREDICT_AI_LENSES)[number];

export const PREDICT_AI_REGIMES = ['active_flow', 'event_catalyst', 'thin_selective', 'calm_range'] as const;
export type PredictAiRegime = (typeof PREDICT_AI_REGIMES)[number];

export const PREDICT_AI_TOOL_FITS = ['direct_bet', 'ladder_bot', 'perp_hedge', 'watch_thin'] as const;
export type PredictAiToolFit = (typeof PREDICT_AI_TOOL_FITS)[number];

export type PredictAiCandidate = Readonly<{
  id: string;
  coin: string;
  title: string;
  cls: string;
  sideLabel: string;
  chance: number | null;
  move1h: number | null;
  move24h: number | null;
  volume24h: number | null;
  surge: number | null;
  spreadCents: number | null;
  passesUsd: number | null;
  hoursLeft: number | null;
  perpGapPts: number | null;
  ladderEligible: boolean;
}>;

export type PredictAiBriefRequest = Readonly<{
  locale: PredictAiLocale;
  lens: PredictAiLens;
  totalMarkets: number;
  totalVolume24h: number;
  candidates: readonly PredictAiCandidate[];
}>;

export type PredictAiBriefPick = Readonly<{
  id: string;
  title: string;
  fit: PredictAiToolFit;
  plain: string;
  edge: string;
  trap: string;
}>;

export type PredictAiBrief = Readonly<{
  headline: string;
  regime: PredictAiRegime;
  picks: readonly PredictAiBriefPick[];
  caution: string;
}>;

export type PredictAiEventRequest = Readonly<{
  locale: PredictAiLocale;
  id: string;
  title: string;
  cls: string;
  sideLabel: string;
  chance: number | null;
  move1h: number | null;
  move24h: number | null;
  move7d: number | null;
  volume24h: number | null;
  spreadCents: number | null;
  passesUsd: number | null;
  hoursLeft: number | null;
  stakeUsd: number;
  payoutUsd: number | null;
  exitLossPct: number | null;
  perpCoin: string | null;
  perpSpot: number | null;
  perpTarget: number | null;
  reachSharePct: number | null;
  externalSource: string | null;
  ladderEligible: boolean;
  resolution: string | null;
}>;

export type PredictAiEvent = Readonly<{
  toolFit: PredictAiToolFit;
  simple: string;
  signal: string;
  liquidity: string;
  strategy: string;
  risk: string;
}>;

export type PredictAiAskRequest = Readonly<{
  locale: PredictAiLocale;
  question: string;
  totalMarkets: number;
  focusEvent: PredictAiEventRequest | null;
  candidates: readonly PredictAiCandidate[];
}>;

export type PredictAiAskPick = Readonly<{
  id: string;
  coin: string;
  title: string;
  fit: PredictAiToolFit;
  why: string;
}>;

export type PredictAiAskResponse = Readonly<{
  answer: string;
  highlights: readonly string[];
  picks: readonly PredictAiAskPick[];
  followUps: readonly string[];
  caution: string;
}>;

const ENUM_LABELS: Readonly<Record<'en' | 'uk' | 'ru', Readonly<Record<string, string>>>> = {
  en: {
    direct_bet: 'limit order',
    ladder_bot: 'Ladder Bot',
    perp_hedge: 'perp hedge',
    watch_thin: 'watch-only thin book',
    active_flow: 'active flow',
    event_catalyst: 'catalyst window',
    thin_selective: 'selective thin books',
    calm_range: 'calm range',
  },
  uk: {
    direct_bet: 'лімітна заявка',
    ladder_bot: 'Бот-драбина',
    perp_hedge: 'хедж ф’ючерсом',
    watch_thin: 'тонкий стакан (спостереження)',
    active_flow: 'активний потік',
    event_catalyst: 'вікно подій',
    thin_selective: 'вибіркова ліквідність',
    calm_range: 'спокійний діапазон',
  },
  ru: {
    direct_bet: 'лимитная заявка',
    ladder_bot: 'Бот-лестница',
    perp_hedge: 'хедж фьючерсом',
    watch_thin: 'тонкий стакан (наблюдение)',
    active_flow: 'активный поток',
    event_catalyst: 'окно событий',
    thin_selective: 'выборочная ликвидность',
    calm_range: 'спокойный диапазон',
  },
};

const ENUM_RE = /[`'"]?\b(direct_bet|ladder_bot|perp_hedge|watch_thin|active_flow|event_catalyst|thin_selective|calm_range)\b[`'"]?/gi;

/** Scrub any leaked raw internal enum identifier from model prose before displaying to traders. */
export function humanizePredictAiText(text: string, locale: PredictAiLocale = 'en'): string {
  const dict = locale === 'uk' ? ENUM_LABELS.uk : locale === 'ru' ? ENUM_LABELS.ru : ENUM_LABELS.en;
  return text.replace(ENUM_RE, (_, key: string) => dict[key.toLowerCase()] ?? key.replace(/_/g, ' '));
}

const LOCALE_SET = new Set<string>(PREDICT_AI_LOCALES);
const LENS_SET = new Set<string>(PREDICT_AI_LENSES);
const REGIME_SET = new Set<string>(PREDICT_AI_REGIMES);
const FIT_SET = new Set<string>(PREDICT_AI_TOOL_FITS);

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const optNum = (v: unknown, min: number, max: number): number | null => (finite(v) ? Math.min(max, Math.max(min, v)) : null);
const cleanText = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? v
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, max)
    : '';
const optText = (v: unknown, max: number): string | null => {
  const s = cleanText(v, max);
  return s.length > 0 ? s : null;
};

export function localeOf(v: unknown): PredictAiLocale {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return LOCALE_SET.has(s) ? (s as PredictAiLocale) : 'en';
}

function sanitizeCandidates(rawList: unknown): PredictAiCandidate[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const candidates: PredictAiCandidate[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const id = cleanText(c.id, 64);
    const title = cleanText(c.title, PREDICT_AI_LIMITS.maxTitleChars);
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    candidates.push({
      id,
      coin: cleanText(c.coin, 32),
      title,
      cls: cleanText(c.cls, 24) || 'other',
      sideLabel: cleanText(c.sideLabel, 48) || 'Yes',
      chance: optNum(c.chance, 0, 1),
      move1h: optNum(c.move1h, -100, 100),
      move24h: optNum(c.move24h, -100, 100),
      volume24h: optNum(c.volume24h, 0, 1e12),
      surge: optNum(c.surge, 0, 1000),
      spreadCents: optNum(c.spreadCents, 0, 100),
      passesUsd: optNum(c.passesUsd, 0, 1e9),
      hoursLeft: optNum(c.hoursLeft, 0, 50_000),
      perpGapPts: optNum(c.perpGapPts, -100, 100),
      ladderEligible: Boolean(c.ladderEligible),
    });
    if (candidates.length >= PREDICT_AI_LIMITS.maxCandidates) break;
  }
  return candidates;
}

export function sanitizePredictBriefRequest(raw: unknown): PredictAiBriefRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const lensRaw = typeof body.lens === 'string' ? body.lens.trim().toLowerCase() : 'all';
  const lens: PredictAiLens = LENS_SET.has(lensRaw) ? (lensRaw as PredictAiLens) : 'all';
  const totalMarkets = optNum(body.totalMarkets, 0, 5000) ?? 0;
  const totalVolume24h = optNum(body.totalVolume24h, 0, 1e12) ?? 0;
  const candidates = sanitizeCandidates(body.candidates);
  if (candidates.length === 0) return null;
  return { locale: localeOf(body.locale), lens, totalMarkets: Math.round(totalMarkets), totalVolume24h, candidates };
}

export function sanitizePredictAskRequest(raw: unknown): PredictAiAskRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const question = cleanText(body.question, PREDICT_AI_LIMITS.maxQuestionChars);
  if (question.length < 2) return null;
  const locale = localeOf(body.locale);
  const totalMarkets = Math.round(optNum(body.totalMarkets, 0, 5000) ?? 0);
  const focusEvent = body.focusEvent ? sanitizePredictEventRequest({ ...(body.focusEvent as Record<string, unknown>), locale }) : null;
  const candidates = sanitizeCandidates(body.candidates);
  return { locale, question, totalMarkets, focusEvent, candidates };
}

export function sanitizePredictEventRequest(raw: unknown): PredictAiEventRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const id = cleanText(body.id, 64);
  const title = cleanText(body.title, PREDICT_AI_LIMITS.maxTitleChars);
  if (!id || !title) return null;
  const stakeRaw = optNum(body.stakeUsd, 1, 1_000_000) ?? 100;
  return {
    locale: localeOf(body.locale),
    id,
    title,
    cls: cleanText(body.cls, 24) || 'other',
    sideLabel: cleanText(body.sideLabel, 48) || 'Yes',
    chance: optNum(body.chance, 0, 1),
    move1h: optNum(body.move1h, -100, 100),
    move24h: optNum(body.move24h, -100, 100),
    move7d: optNum(body.move7d, -100, 100),
    volume24h: optNum(body.volume24h, 0, 1e12),
    spreadCents: optNum(body.spreadCents, 0, 100),
    passesUsd: optNum(body.passesUsd, 0, 1e9),
    hoursLeft: optNum(body.hoursLeft, 0, 50_000),
    stakeUsd: Math.round(stakeRaw),
    payoutUsd: optNum(body.payoutUsd, 0, 1e9),
    exitLossPct: optNum(body.exitLossPct, 0, 100),
    perpCoin: optText(body.perpCoin, 24),
    perpSpot: optNum(body.perpSpot, 0, 1e9),
    perpTarget: optNum(body.perpTarget, 0, 1e9),
    reachSharePct: optNum(body.reachSharePct, 0, 100),
    externalSource: optText(body.externalSource, 64),
    ladderEligible: Boolean(body.ladderEligible),
    resolution: optText(body.resolution, PREDICT_AI_LIMITS.maxResolutionChars),
  };
}

export function validatePredictAiBrief(raw: unknown, req: PredictAiBriefRequest): PredictAiBrief | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const headline = humanizePredictAiText(cleanText(obj.headline, PREDICT_AI_LIMITS.maxHeadlineChars), req.locale);
  const caution = humanizePredictAiText(cleanText(obj.caution, PREDICT_AI_LIMITS.maxFieldChars), req.locale);
  const regime = typeof obj.regime === 'string' && REGIME_SET.has(obj.regime) ? (obj.regime as PredictAiRegime) : null;
  if (!headline || !caution || !regime || !Array.isArray(obj.picks)) return null;
  const byId = new Map(req.candidates.map((c) => [c.id, c]));
  const used = new Set<string>();
  const picks: PredictAiBriefPick[] = [];
  for (const item of obj.picks) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const id = cleanText(p.id, 64);
    const match = byId.get(id);
    if (!match || used.has(id)) continue;
    const fit = typeof p.fit === 'string' && FIT_SET.has(p.fit) ? (p.fit as PredictAiToolFit) : null;
    const plain = humanizePredictAiText(cleanText(p.plain, PREDICT_AI_LIMITS.maxFieldChars), req.locale);
    const edge = humanizePredictAiText(cleanText(p.edge, PREDICT_AI_LIMITS.maxFieldChars), req.locale);
    const trap = humanizePredictAiText(cleanText(p.trap, PREDICT_AI_LIMITS.maxFieldChars), req.locale);
    if (!fit || !plain || !edge || !trap) continue;
    used.add(id);
    picks.push({ id, title: cleanText(p.title, 80) || match.title, fit, plain, edge, trap });
    if (picks.length >= PREDICT_AI_LIMITS.maxPicks) break;
  }
  if (picks.length < PREDICT_AI_LIMITS.minPicks) return null;
  return { headline, regime, picks, caution };
}

export function validatePredictAiEvent(raw: unknown, locale: PredictAiLocale = 'en'): PredictAiEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const toolFit = typeof obj.toolFit === 'string' && FIT_SET.has(obj.toolFit) ? (obj.toolFit as PredictAiToolFit) : null;
  const simple = humanizePredictAiText(cleanText(obj.simple, PREDICT_AI_LIMITS.maxFieldChars), locale);
  const signal = humanizePredictAiText(cleanText(obj.signal, PREDICT_AI_LIMITS.maxFieldChars), locale);
  const liquidity = humanizePredictAiText(cleanText(obj.liquidity, PREDICT_AI_LIMITS.maxFieldChars), locale);
  const strategy = humanizePredictAiText(cleanText(obj.strategy, PREDICT_AI_LIMITS.maxFieldChars), locale);
  const risk = humanizePredictAiText(cleanText(obj.risk, PREDICT_AI_LIMITS.maxFieldChars), locale);
  if (!toolFit || !simple || !signal || !liquidity || !strategy || !risk) return null;
  return { toolFit, simple, signal, liquidity, strategy, risk };
}

export function validatePredictAiAsk(raw: unknown, req: PredictAiAskRequest): PredictAiAskResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const answer = humanizePredictAiText(cleanText(obj.answer, PREDICT_AI_LIMITS.maxAnswerChars), req.locale);
  const caution = humanizePredictAiText(cleanText(obj.caution, PREDICT_AI_LIMITS.maxFieldChars), req.locale);
  if (!answer || !caution) return null;

  const highlights: string[] = [];
  if (Array.isArray(obj.highlights)) {
    for (const item of obj.highlights) {
      const line = humanizePredictAiText(cleanText(item, PREDICT_AI_LIMITS.maxFieldChars), req.locale);
      if (line) highlights.push(line);
      if (highlights.length >= PREDICT_AI_LIMITS.maxHighlights) break;
    }
  }

  const byId = new Map<string, { title: string; coin: string }>();
  for (const c of req.candidates) byId.set(c.id, { title: c.title, coin: c.coin });
  if (req.focusEvent && !byId.has(req.focusEvent.id)) {
    byId.set(req.focusEvent.id, { title: req.focusEvent.title, coin: '' });
  }
  const used = new Set<string>();
  const picks: PredictAiAskPick[] = [];
  if (Array.isArray(obj.picks)) {
    for (const item of obj.picks) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      const id = cleanText(p.id, 64);
      const match = byId.get(id);
      if (!match || used.has(id)) continue;
      const fit = typeof p.fit === 'string' && FIT_SET.has(p.fit) ? (p.fit as PredictAiToolFit) : 'direct_bet';
      const why = humanizePredictAiText(cleanText(p.why, PREDICT_AI_LIMITS.maxFieldChars), req.locale);
      if (!why) continue;
      used.add(id);
      picks.push({ id, coin: cleanText(p.coin, 32) || match.coin, title: cleanText(p.title, 80) || match.title, fit, why });
      if (picks.length >= 3) break;
    }
  }

  const followUps: string[] = [];
  if (Array.isArray(obj.followUps)) {
    for (const item of obj.followUps) {
      const q = humanizePredictAiText(cleanText(item, 90), req.locale);
      if (q) followUps.push(q);
      if (followUps.length >= PREDICT_AI_LIMITS.maxFollowUps) break;
    }
  }

  return { answer, highlights, picks, followUps, caution };
}

/** Deterministic cache key for a screener AI scan (bucketed by top candidate IDs & rounded odds). */
export function predictBriefCacheKey(req: PredictAiBriefRequest): string {
  const sig = req.candidates
    .slice(0, 6)
    .map((c) => `${c.id}:${c.chance !== null ? Math.round(c.chance * 20) : 'x'}`)
    .join(',');
  return `pb:${req.locale}:${req.lens}:${sig}`;
}

/** Deterministic cache key for single-event AI research (bucketed by odds 2pt step & rounded stake tier). */
export function predictEventCacheKey(req: PredictAiEventRequest): string {
  const oddsBucket = req.chance !== null ? Math.round(req.chance * 50) : 'x';
  const stakeBucket = req.stakeUsd <= 25 ? 25 : req.stakeUsd <= 100 ? 100 : req.stakeUsd <= 500 ? 500 : 1000;
  return `pe:${req.locale}:${req.id}:${req.sideLabel.toLowerCase()}:${oddsBucket}:${stakeBucket}`;
}

/** Deterministic cache key for interactive Copilot questions. */
export function predictAskCacheKey(req: PredictAiAskRequest): string {
  const normQ = req.question.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  const scope = req.focusEvent ? `ev:${req.focusEvent.id}:${req.focusEvent.chance !== null ? Math.round(req.focusEvent.chance * 20) : 'x'}` : req.candidates.slice(0, 4).map((c) => c.id).join(',');
  return `pa:${req.locale}:${scope}:${normQ}`;
}
