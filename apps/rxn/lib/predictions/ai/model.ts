/**
 * Anthropic structured-output client for RXN Prediction AI Analyst:
 * - Market Scan Brief (`analyzeBrief`): picks 2–4 cleanest Hyperliquid outcome setups for the active screener lens.
 * - Event Deep Research (`analyzeEvent`): explains one Hyperliquid outcome in beginner-friendly plain English,
 *   reads odds & perp history, evaluates liquidity/exit cost, recommends the best RXN workflow tool, and names the main trap.
 *
 * Uses Claude Sonnet (`QUICK_MODEL` or `RXN_AI_QUICK_MODEL`) with `effort: 'low'` and strict `json_schema` structured
 * output. Supports deterministic local fake mode (`RXN_AI_MODEL=fake` + `RXN_AI_LOCAL=1`) for offline tests; strictly
 * refused on Vercel deployments.
 *
 * Server only. Relative imports only.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { PredictAiAskRequest, PredictAiBriefRequest, PredictAiEventRequest } from '../../../engine/outcome-ai.ts';
import { QUICK_MODEL, isModel } from '../../ai/rates.ts';

export const PREDICT_AI_TIMEOUT_MS = 16_000;
export const PREDICT_BRIEF_MAX_TOKENS = 1_200;
export const PREDICT_EVENT_MAX_TOKENS = 900;
export const PREDICT_ASK_MAX_TOKENS = 1_100;

export class PredictAiModelError extends Error {
  readonly paid: boolean;
  readonly status?: number;
  constructor(message: string, paid: boolean, cause?: unknown, status?: number) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'PredictAiModelError';
    this.paid = paid;
    if (typeof status === 'number') this.status = status;
  }
}

export interface PredictAiModel {
  analyzeBrief(req: PredictAiBriefRequest): Promise<unknown>;
  analyzeEvent(req: PredictAiEventRequest): Promise<unknown>;
  analyzeAsk?(req: PredictAiAskRequest): Promise<unknown>;
}

const BRIEF_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['headline', 'regime', 'picks', 'caution'],
  properties: {
    headline: { type: 'string' },
    regime: { type: 'string', enum: ['active_flow', 'event_catalyst', 'thin_selective', 'calm_range'] },
    picks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'fit', 'plain', 'edge', 'trap'],
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          fit: { type: 'string', enum: ['direct_bet', 'ladder_bot', 'perp_hedge', 'watch_thin'] },
          plain: { type: 'string' },
          edge: { type: 'string' },
          trap: { type: 'string' },
        },
      },
    },
    caution: { type: 'string' },
  },
} as const;

const EVENT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['toolFit', 'simple', 'signal', 'liquidity', 'strategy', 'risk'],
  properties: {
    toolFit: { type: 'string', enum: ['direct_bet', 'ladder_bot', 'perp_hedge', 'watch_thin'] },
    simple: { type: 'string' },
    signal: { type: 'string' },
    liquidity: { type: 'string' },
    strategy: { type: 'string' },
    risk: { type: 'string' },
  },
} as const;

const ASK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answer', 'highlights', 'picks', 'followUps', 'caution'],
  properties: {
    answer: { type: 'string' },
    highlights: { type: 'array', items: { type: 'string' } },
    picks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'fit', 'why'],
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          fit: { type: 'string', enum: ['direct_bet', 'ladder_bot', 'perp_hedge', 'watch_thin'] },
          why: { type: 'string' },
        },
      },
    },
    followUps: { type: 'array', items: { type: 'string' } },
    caution: { type: 'string' },
  },
} as const;

const BRIEF_SYSTEM = `You are a concise, crystal-clear prediction market research analyst inside RXN (Hyperliquid outcome markets).
Given strictly verified live JSON snapshots of Hyperliquid prediction markets (odds, 1h/24h point moves, 24h volume, surge vs usual, bid-ask spread, depth up to 1% impact, hours left, and perp model gap), produce a scannable Market Scan in the user's requested locale language.

Hard rules:
- Use ONLY event IDs, numbers, odds, volumes, spreads, and facts present in the JSON. Never invent numbers, events, or outcomes.
- Write in plain human language anyone new to prediction markets immediately grasps — ZERO jargon and NEVER repeat internal enum tokens like "direct_bet", "ladder_bot", "perp_hedge", or "watch_thin" inside prose text fields.
- NEVER give financial advice or trade commands ("buy now", "bet on", "guaranteed", "free money", "easy profit"). Describe what the market prices right now, which RXN tool fits best, and the concrete trap.
- Keep each text field under 135 characters, plain text, no markdown, no emojis.
- Pick 2 to 4 cleanest setups from candidates (at least 1 if fewer exist).`;

const EVENT_SYSTEM = `You are a concise, crystal-clear prediction market research analyst inside RXN (Hyperliquid outcome markets).
Given strictly verified live data for ONE Hyperliquid outcome market (title, chosen side, current chance, 1h/24h/7d move, volume, spread, depth, hours left, stake & payout if right, instant exit loss %, perp price & historical reach frequency if applicable, resolution source, and ladder eligibility), produce a 5-field research card in the user's requested locale language.

Hard rules:
- Use ONLY numbers and facts present in the JSON input. Never invent odds, targets, or payouts.
- NEVER write raw enum names like "watch_thin", "direct_bet", "ladder_bot", or "perp_hedge" inside prose fields — write plain natural human words in the requested language.
- Field "simple" MUST explain to a total beginner in one short plain sentence what this outcome pays ($1 per share if right, $0 if wrong) and what settles it — zero jargon.
- Field "signal" explains what current odds, recent shift, and perp/historical reach show objectively.
- Field "liquidity" honestly states entry spread, depth, and what exiting early costs right now.
- Field "strategy" states which RXN workflow fits objectively (limit order with 0% maker fee, two-sided Ladder Bot when eligible, perp hedge when a linked perp exists, or watch-only when the book is thin) — NEVER command the user to buy, sell, or bet, and NEVER promise profits.
- Field "risk" names the single sharpest concrete trap (full stake loss if wrong, thin exit, tight deadline, or outside settlement source).
- Every field must be ONE clean sentence (max 150 chars), plain text, no markdown, no emojis.`;

const ASK_SYSTEM = `You are RXN Predictions Copilot — an interactive research assistant embedded inside the RXN Hyperliquid prediction markets workspace.
Answer the user's specific question directly, concisely, and objectively in the user's requested locale language, grounded strictly in the live JSON snapshot provided (active focusEvent if open, and top live Hyperliquid candidates).

Hard rules:
- Use ONLY verified facts, event IDs, odds, spreads, depth, volume, perp gaps, and timings present in the JSON. Never fabricate events, prices, or politics markets that are not in the JSON (if asked about a category absent on Hyperliquid today, state honestly what categories are live right now).
- NEVER write raw enum identifiers ("watch_thin", "direct_bet", "ladder_bot", "perp_hedge") in prose fields.
- NEVER give financial advice, trade commands, or profit promises ("buy now", "bet on", "guaranteed", "free money"). Present objective odds math, spread/exit reality, and which RXN tool (limit order with 0% RXN maker fee, Ladder Bot, Radar perp gap, or Perp Hedge) matches the structure.
- Keep "answer" clear and readable (2–3 sentences, max 380 chars), "highlights" to 2–3 crisp bullet facts, "picks" to 0–3 matching event IDs from the JSON, "followUps" to 2–3 short next questions the user might ask, and "caution" to 1 plain risk reminder. Plain text only, no markdown, no emojis.`;

const LOCALE_NAMES: Readonly<Record<string, string>> = {
  en: 'English',
  uk: 'Ukrainian',
  ru: 'Russian',
  es: 'Spanish',
  fr: 'French',
  pt: 'Portuguese',
  tr: 'Turkish',
  id: 'Indonesian',
  vi: 'Vietnamese',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Simplified Chinese',
};

function pct(p: number | null): string {
  return p !== null ? `${Math.round(p * 100)}%` : '—';
}

function pickDiverse(candidates: PredictAiBriefRequest['candidates']) {
  const chosen: typeof candidates[number][] = [];
  const used = new Set<string>();
  const add = (c: typeof candidates[number] | undefined) => {
    if (!c || used.has(c.id)) return;
    used.add(c.id);
    chosen.push(c);
  };
  const liquidFirst = [...candidates].sort((a, b) => {
    const sa = (a.spreadCents ?? 99) <= 3 && (a.passesUsd ?? 0) >= 200 ? 1 : 0;
    const sb = (b.spreadCents ?? 99) <= 3 && (b.passesUsd ?? 0) >= 200 ? 1 : 0;
    if (sb !== sa) return sb - sa;
    return (b.volume24h ?? 0) - (a.volume24h ?? 0);
  });
  add(liquidFirst[0]);
  add(candidates.find((c) => c.ladderEligible && !used.has(c.id)));
  add(candidates.find((c) => c.perpGapPts !== null && Math.abs(c.perpGapPts) >= 2 && !used.has(c.id)));
  for (const c of liquidFirst) {
    if (chosen.length >= 3) break;
    add(c);
  }
  return chosen.slice(0, 3);
}

/** Deterministic quantitative fallback built strictly from live Hyperliquid snapshot figures. */
export function deterministicPredictBrief(req: PredictAiBriefRequest): unknown {
  const uk = req.locale === 'uk';
  const top = pickDiverse(req.candidates);
  const liquid = req.candidates.filter((c) => (c.spreadCents ?? 99) <= 4 && (c.passesUsd ?? 0) >= 200).length;
  const regime = liquid >= 2 ? 'active_flow' : req.candidates.some((c) => (c.hoursLeft ?? 999) <= 24) ? 'event_catalyst' : 'thin_selective';
  const headline = uk
    ? `На Hyperliquid зараз ${req.totalMarkets} активних прогнозів — фокус на ринках із вузьким спредом і живою глибиною.`
    : `${req.totalMarkets} live Hyperliquid outcomes right now — focus on tight spreads and markets with real exit depth.`;
  const caution = uk
    ? 'Уникайте ринків із широким спредом або малою глибиною: достроковий вихід там одразу з’їдає частину суми.'
    : 'Watch wide spreads and thin books: exiting before settlement there gives up a large chunk of the stake.';
  const picks = top.map((c) => {
    const fit = c.ladderEligible
      ? 'ladder_bot'
      : c.perpGapPts !== null && Math.abs(c.perpGapPts) >= 3
        ? 'perp_hedge'
        : (c.spreadCents ?? 99) > 5 || (c.passesUsd ?? 0) < 150
          ? 'watch_thin'
          : 'direct_bet';
    return {
      id: c.id,
      title: c.title.slice(0, 68),
      fit,
      plain: uk
        ? `${c.sideLabel}: ринок оцінює шанс у ${pct(c.chance)}, частка платить $1 за вірного результату.`
        : `${c.sideLabel} is priced around ${pct(c.chance)} odds — each share pays $1 if right or $0 if wrong.`,
      edge: uk
        ? `Обсяг 24г $${Math.round(c.volume24h ?? 0).toLocaleString('en-US')}, спред ${c.spreadCents != null ? `${c.spreadCents.toFixed(1)}¢` : '—'}, глибина до $${Math.round(c.passesUsd ?? 0)}.`
        : `24h volume $${Math.round(c.volume24h ?? 0).toLocaleString('en-US')}, spread ${c.spreadCents != null ? `${c.spreadCents.toFixed(1)}¢` : '—'}, passes up to $${Math.round(c.passesUsd ?? 0)}.`,
      trap: uk
        ? c.hoursLeft !== null && c.hoursLeft <= 2
          ? 'Залишилося мало часу до розрахунку — ціна може різко стрибнути.'
          : 'Перевірте спред і умови розрахунку перед входом: помилковий результат обнуляє ставку.'
        : c.hoursLeft !== null && c.hoursLeft <= 2
          ? 'Short time left to settlement — odds can swing sharply near the close.'
          : 'Check early-exit depth and settlement rules first — a wrong outcome pays $0.',
    };
  });
  return { headline, regime, picks, caution };
}

/** Deterministic quantitative single-event summary built strictly from live Hyperliquid snapshot figures. */
export function deterministicPredictEvent(req: PredictAiEventRequest): unknown {
  const uk = req.locale === 'uk';
  const fit = req.ladderEligible
    ? 'ladder_bot'
    : req.perpCoin !== null
      ? 'perp_hedge'
      : (req.spreadCents ?? 99) > 5 || (req.exitLossPct ?? 0) >= 8
        ? 'watch_thin'
        : 'direct_bet';
  const pay = req.payoutUsd !== null ? `$${req.payoutUsd.toFixed(2)}` : '$1/share';
  return {
    toolFit: fit,
    simple: uk
      ? `Ставка $${req.stakeUsd} на «${req.sideLabel}» при шансі ${pct(req.chance)} дає близько ${pay} у разі виграшу або $0 у разі програшу.`
      : `A $${req.stakeUsd} stake on "${req.sideLabel}" at ${pct(req.chance)} pays roughly ${pay} if right, or $0 if wrong.`,
    signal: uk
      ? req.reachSharePct !== null
        ? `Поточний шанс ${pct(req.chance)}; історично монета проходила цю дистанцію у ${Math.round(req.reachSharePct)}% подібних вікон.`
        : `Поточний шанс ${pct(req.chance)}, зміна за 24г: ${req.move24h !== null ? `${req.move24h > 0 ? '+' : ''}${req.move24h.toFixed(1)} пт` : 'спокійно'}.`
      : req.reachSharePct !== null
        ? `Market prices ${pct(req.chance)} odds; historically the coin covered this distance in ${Math.round(req.reachSharePct)}% of matching windows.`
        : `Current odds sit near ${pct(req.chance)}, with 24h change ${req.move24h !== null ? `${req.move24h > 0 ? '+' : ''}${req.move24h.toFixed(1)} pts` : 'steady'}.`,
    liquidity: uk
      ? `Спред ${req.spreadCents != null ? `${req.spreadCents.toFixed(1)}¢` : '—'}; миттєвий вихід до фіналу коштуватиме близько ${req.exitLossPct != null ? `${req.exitLossPct.toFixed(1)}%` : 'спреду'}.`
      : `Spread is ${req.spreadCents != null ? `${req.spreadCents.toFixed(1)}¢` : '—'}; exiting immediately before settlement costs about ${req.exitLossPct != null ? `${req.exitLossPct.toFixed(1)}%` : 'the spread'}.`,
    strategy: uk
      ? req.ladderEligible
        ? 'Короткий ціновий ринок: можна використовувати лімітний вхід без комісії мейкера або Бот-драбину на обидва боки.'
        : req.perpCoin
          ? `Є пов’язаний ф’ючерс ${req.perpCoin}: частину цінового ризику можна збалансувати через Perp Hedge або лімітні заявки.`
          : 'Для економії на спреді краще працювати лімітною заявкою post-only (0% комісії RXN), а не бити в тонкий стакан.'
      : req.ladderEligible
        ? 'Short crypto price market: post-only limit orders (0% RXN fee) or the two-sided Ladder Bot fit this structure cleanly.'
        : req.perpCoin
          ? `Linked ${req.perpCoin} perp exists: directional risk can be balanced with the Perp Hedge card or resting limit bids.`
          : 'Post-only limit orders pay 0% RXN fee and avoid crossing a wide spread on thinner books.',
    risk: uk
      ? req.externalSource
        ? `Результат визначає зовнішнє джерело (${req.externalSource}), а за невірного результату вся сума $${req.stakeUsd} згорає.`
        : `У разі невірного результату ставка $${req.stakeUsd} обнуляється повністю; перевірте час закриття й ліквідність виходу.`
      : req.externalSource
        ? `Settled by ${req.externalSource}, and the full $${req.stakeUsd} stake goes to $0 if the other side wins.`
        : `Full $${req.stakeUsd} stake goes to $0 if wrong; check exit depth and exact settlement window before committing.`,
  };
}

/** Deterministic quantitative Q&A fallback built strictly from live Hyperliquid snapshot figures. */
export function deterministicPredictAsk(req: PredictAiAskRequest): unknown {
  const uk = req.locale === 'uk';
  const q = req.question.toLowerCase();

  if (req.focusEvent) {
    const ev = req.focusEvent;
    const pay = ev.payoutUsd !== null ? `$${ev.payoutUsd.toFixed(2)}` : '$1/share';
    const exitStr = ev.exitLossPct !== null ? `${ev.exitLossPct.toFixed(1)}%` : uk ? 'спреду' : 'the spread';
    const spreadStr = ev.spreadCents !== null ? `${ev.spreadCents.toFixed(1)}¢` : '—';
    const fit = ev.ladderEligible
      ? 'ladder_bot'
      : ev.perpCoin
        ? 'perp_hedge'
        : (ev.spreadCents ?? 99) > 5 || (ev.exitLossPct ?? 0) >= 8
          ? 'watch_thin'
          : 'direct_bet';
    const asksExit = /exit|sell|спред|вихід|продат|ліквід|depth|глибин|fee|коміс/i.test(q);
    const asksLadder = /ladder|драбин|бот|bot|post.?only|ліміт|limit/i.test(q);
    const asksPerp = /perp|ф.?юч|хедж|hedge|радар|radar|model|модел/i.test(q);
    const answer = asksExit
      ? uk
        ? `За «${ev.title}» (${ev.sideLabel}) спред зараз ${spreadStr}, а миттєвий вихід до фіналу коштуватиме близько ${exitStr}. Лімітна заявка post-only іде з 0% комісії RXN і дозволяє не переплачувати за широкий стакан.`
        : `For "${ev.title}" (${ev.sideLabel}), the spread is ${spreadStr} and instant early exit costs roughly ${exitStr}. A post-only limit order carries 0% RXN fee and avoids crossing a wide book.`
      : asksLadder
        ? uk
          ? ev.ladderEligible
            ? `Подія «${ev.title}» підходить для Бот-драбини: короткий ціновий ринок дозволяє виставити парні лімітні сходинки Так/Ні з автоскасуванням за хвилину до закриття.`
            : `Ця подія зараз не входить у список Бот-драбини (вона працює на коротких цінових ринках крипти). Тут зручніше ставити лімітну заявку post-only з 0% комісії RXN.`
          : ev.ladderEligible
            ? `"${ev.title}" qualifies for the Ladder Bot: paired resting Yes/No rungs with 0% maker fee and automatic cancellation 1 minute before settlement.`
            : `This market is outside the short crypto price Ladder Bot window; resting post-only limit orders (0% RXN fee) fit cleanly here.`
        : asksPerp && ev.perpCoin
          ? uk
            ? `Ця подія прив’язана до ф’ючерсу ${ev.perpCoin}. Історична частота досягнення цілі — ${ev.reachSharePct !== null ? `${Math.round(ev.reachSharePct)}%` : 'за графіком'}, а частину руху можна збалансувати через картку Perp Hedge.`
            : `This outcome links directly to the ${ev.perpCoin} perp. Historical reach frequency is ${ev.reachSharePct !== null ? `${Math.round(ev.reachSharePct)}%` : 'shown on the card'}, and directional exposure can be offset via Perp Hedge.`
          : uk
            ? `Поточний шанс «${ev.sideLabel}» у події «${ev.title}» — ${pct(ev.chance)}. Ставка $${ev.stakeUsd} поверне близько ${pay}, якщо прогноз справдиться, або $0 у разі помилки; спред зараз ${spreadStr}.`
            : `"${ev.sideLabel}" on "${ev.title}" currently trades around ${pct(ev.chance)}. A $${ev.stakeUsd} stake returns about ${pay} if right or $0 if wrong, with a ${spreadStr} spread.`;
    const highlights = uk
      ? [
          `Поточний шанс: ${pct(ev.chance)}, зміна за 24г: ${ev.move24h !== null ? `${ev.move24h > 0 ? '+' : ''}${ev.move24h.toFixed(1)} пт` : 'спокійно'}.`,
          `Вихід достроково: спред ${spreadStr}, орієнтовна втрата на миттєвий продаж — ${exitStr}.`,
          ev.perpCoin
            ? `Є зв’язаний ф’ючерс ${ev.perpCoin} для звірки ціни або хеджу.`
            : `Лімітний ордер post-only на RXN іде з 0% комісії майданчика.`,
        ]
      : [
          `Current odds: ${pct(ev.chance)}, 24h move: ${ev.move24h !== null ? `${ev.move24h > 0 ? '+' : ''}${ev.move24h.toFixed(1)} pts` : 'steady'}.`,
          `Early exit reality: ${spreadStr} spread, estimated instant sell impact ${exitStr}.`,
          ev.perpCoin
            ? `Linked ${ev.perpCoin} perp is available to benchmark odds or balance exposure.`
            : `Post-only limit orders carry 0% RXN builder fee on Hyperliquid.`,
        ];
    const followUps = uk
      ? ['Яка реальна вартість дострокового виходу?', 'Чи підходить сюди Бот-драбина?', 'Який головний ризик розрахунку?']
      : ['What does an early exit cost right now?', 'Does Ladder Bot fit this market?', 'What is the main settlement risk?'];
    return {
      answer,
      highlights,
      picks: [{ id: ev.id, title: ev.title.slice(0, 72), fit, why: highlights[0] }],
      followUps,
      caution: uk
        ? `Інформаційний аналіз живих даних, не фінансова порада: за помилкового результату ставка $${ev.stakeUsd} обнуляється.`
        : `Live market data summary only, not financial advice — a wrong outcome settles at $0.`,
    };
  }

  const wantsPolitics = /politic|elect|trump|presiden|політик|вибор|трамп/i.test(q);
  const wantsSports = /sport|football|soccer|nba|nfl|match|team|спорт|футбол|матч|баскетб|хокей|гра|ліга/i.test(q);
  const wantsPerp = /perp|radar|gap|mispric|арбітр|радар|розрив|ф.?юч|хедж|hedge/i.test(q);
  const wantsLadder = /ladder|bot|драбин|бот|grid|сходинк/i.test(q);
  const wantsSafe = /liquid|tight|spread|safe|depth|ліквід|спред|глибин|чист|надійн/i.test(q);

  let pool = [...req.candidates];
  if (wantsSports) {
    const sp = pool.filter((c) => c.cls === 'sports');
    if (sp.length > 0) pool = sp;
  } else if (wantsPerp) {
    const pp = pool.filter((c) => c.perpGapPts !== null).sort((a, b) => Math.abs(b.perpGapPts ?? 0) - Math.abs(a.perpGapPts ?? 0));
    if (pp.length > 0) pool = pp;
  } else if (wantsLadder) {
    const ld = pool.filter((c) => c.ladderEligible);
    if (ld.length > 0) pool = ld;
  } else if (wantsSafe) {
    pool.sort((a, b) => (a.spreadCents ?? 99) - (b.spreadCents ?? 99) || (b.passesUsd ?? 0) - (a.passesUsd ?? 0));
  }

  const chosen = (wantsSports || wantsPerp || wantsLadder || wantsSafe ? pool.slice(0, 3) : pickDiverse(pool)).slice(0, 3);
  const sportsCount = req.candidates.filter((c) => c.cls === 'sports').length;
  const ladderCount = req.candidates.filter((c) => c.ladderEligible).length;

  const answer = wantsPolitics
    ? uk
      ? `На Hyperliquid сьогодні ще немає політичних подій — зараз відкрито ${req.totalMarkets} ринків: спорт, крипто-ціни, акції/метали та ставка ФРС. Нижче найліквідніші живі події прямо зараз.`
      : `Hyperliquid lists 0 politics markets right now — today's ${req.totalMarkets} live outcomes cover Sports, Crypto price targets, Stocks/Metals, and FOMC rates. Here are the cleanest live markets now.`
    : wantsSports
      ? uk
        ? `Серед топ-кандидатів знайдено ${sportsCount} спортивних подій із живими котируваннями. Оцінюйте спред і глибину стакана перед стартом матчу, щоб уникнути дорогого дострокового виходу.`
        : `Found ${sportsCount} active sports events in the live snapshot. Compare spread and exit depth before kickoff so early cash-out stays affordable.`
      : wantsPerp
        ? uk
          ? `Порівняння подій із моделлю ф’ючерсів показує ринки, де шанс події розходиться з ціною базового активу. Найширші розриви зручно перевіряти на вкладці Радар разом із глибиною стакана.`
          : `Comparing outcome odds against Hyperliquid perp pricing highlights where event odds diverge from the underlying model. Check Radar alongside book depth before acting.`
        : wantsLadder
          ? uk
            ? `У поточному зрізі ${ladderCount} ринків підходять під Бот-драбину. Він виставляє лімітні ордери post-only (0% комісії RXN) по обидва боки і знімає їх за хвилину до розрахунку.`
            : `${ladderCount} markets in the current feed qualify for the Ladder Bot — placing paired post-only bids (0% RXN fee) on both sides and auto-canceling 1 minute before close.`
          : uk
            ? `Зараз на Hyperliquid активно ${req.totalMarkets} ринків прогнозів. Найчистіші сетапи поєднують вузький спред (до 3¢), реальну глибину стакана та зрозумілий час розрахунку.`
            : `${req.totalMarkets} Hyperliquid prediction markets are live right now. The cleanest setups combine tight spreads (under 3¢), real exit depth, and clear settlement timing.`;

  const picks = chosen.map((c) => {
    const fit = c.ladderEligible
      ? 'ladder_bot'
      : c.perpGapPts !== null && Math.abs(c.perpGapPts) >= 3
        ? 'perp_hedge'
        : (c.spreadCents ?? 99) > 5 || (c.passesUsd ?? 0) < 150
          ? 'watch_thin'
          : 'direct_bet';
    const why = uk
      ? `${c.sideLabel} · шанс ${pct(c.chance)}, спред ${c.spreadCents != null ? `${c.spreadCents.toFixed(1)}¢` : '—'}, обсяг 24г $${Math.round(c.volume24h ?? 0).toLocaleString('en-US')}.`
      : `${c.sideLabel} at ${pct(c.chance)}, spread ${c.spreadCents != null ? `${c.spreadCents.toFixed(1)}¢` : '—'}, 24h vol $${Math.round(c.volume24h ?? 0).toLocaleString('en-US')}.`;
    return { id: c.id, coin: c.coin, title: c.title.slice(0, 72), fit, why };
  });

  const highlights = uk
    ? [
        `Лімітні заявки post-only на RXN не беруть комісію майданчика (0% проти 0.05% ринком).`,
        `Перевіряйте глибину до 1% зсуву перед входом на суму понад $100.`,
        `Зберігайте цікаві події в «План дня», щоб тримати їх перед очима на всіх вкладках.`,
      ]
    : [
        `Post-only limit orders on RXN pay 0% builder fee versus 0.05% taker fee.`,
        `Check 1% impact depth before sizing above $100 so early exit stays cheap.`,
        `Pin top setups to your Day Plan strip to track odds changes across tabs.`,
      ];

  const followUps = uk
    ? ['Де зараз найвужчий спред і найбільша глибина?', 'Які матчі по спорту скоро починаються?', 'Де найбільший розрив з ф’ючерсами?']
    : ['Which markets have the tightest spread right now?', 'What sports matches start soon?', 'Where is the biggest gap vs perp pricing?'];

  return {
    answer,
    highlights,
    picks,
    followUps,
    caution: uk
      ? 'Лише аналітика живих даних, не фінансова порада. Невірний прогноз обнуляє всю ставку.'
      : 'Live data research only, not financial advice. A wrong outcome settles to $0.',
  };
}

function parseJson(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!cleaned) throw new PredictAiModelError('Empty model output', true);
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    throw new PredictAiModelError('Malformed JSON output', true, err);
  }
}

function safeApiSummary(err: unknown): { status?: number; detail: string } {
  if (err instanceof Anthropic.APIError) {
    const body = err.error as { error?: { type?: string; message?: string } } | undefined;
    const type = body?.error?.type ?? 'api_error';
    const msg = (body?.error?.message ?? err.message ?? '').slice(0, 120);
    return { status: err.status, detail: `anthropic_${err.status}_${type}: ${msg}` };
  }
  return { detail: err instanceof Error ? err.message.slice(0, 120) : 'unknown_error' };
}

export function predictAiModelOf(env: Readonly<Record<string, string | undefined>>): PredictAiModel | null {
  const mode = env.RXN_AI_MODEL?.trim().toLowerCase();
  if (mode === 'fake') {
    if (Boolean(env.VERCEL?.trim()) || env.VERCEL_ENV === 'production' || env.RXN_AI_LOCAL !== '1') return null;
    return {
      async analyzeBrief(req) {
        return deterministicPredictBrief(req);
      },
      async analyzeEvent(req) {
        return deterministicPredictEvent(req);
      },
      async analyzeAsk(req) {
        return deterministicPredictAsk(req);
      },
    };
  }
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  const quickEnv = env.RXN_AI_QUICK_MODEL?.trim();
  const model = quickEnv && isModel(quickEnv) ? quickEnv : QUICK_MODEL;
  const client = new Anthropic({ apiKey, maxRetries: 0, timeout: PREDICT_AI_TIMEOUT_MS });

  async function ask(system: string, user: string, schema: Record<string, unknown>, maxTokens: number): Promise<unknown> {
    let msg: Anthropic.Message;
    try {
      msg = (await client.messages.create({
        model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: 'user', content: user }],
        thinking: { type: 'between_tools' as const },
        output_config: {
          effort: 'low',
          format: { type: 'json_schema', schema },
        },
      } as Parameters<typeof client.messages.create>[0])) as Anthropic.Message;
    } catch (err) {
      if (err instanceof Anthropic.APIError && err.status === 400) {
        try {
          msg = (await client.messages.create({
            model,
            max_tokens: maxTokens,
            system: `${system}\nReturn ONLY raw JSON matching this schema (no markdown fences): ${JSON.stringify(schema)}`,
            messages: [{ role: 'user', content: user }],
            thinking: { type: 'between_tools' as const },
          } as Parameters<typeof client.messages.create>[0])) as Anthropic.Message;
        } catch (fallbackErr) {
          const info = safeApiSummary(fallbackErr);
          throw new PredictAiModelError(
            info.detail,
            !(fallbackErr instanceof Anthropic.APIError && typeof fallbackErr.status === 'number'),
            fallbackErr,
            info.status,
          );
        }
      } else {
        const info = safeApiSummary(err);
        throw new PredictAiModelError(
          info.detail,
          !(err instanceof Anthropic.APIError && typeof err.status === 'number'),
          err,
          info.status,
        );
      }
    }
    if (msg.stop_reason === 'refusal' || msg.stop_reason === 'max_tokens') {
      throw new PredictAiModelError(`Model stopped: ${msg.stop_reason}`, true);
    }
    const rawText = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    return parseJson(rawText);
  }

  return {
    analyzeBrief(req) {
      const lang = LOCALE_NAMES[req.locale] ?? 'English';
      const prompt = `Output language: ${lang}\nActive lens: ${req.lens}\nLive Hyperliquid prediction markets JSON:\n${JSON.stringify(req)}`;
      return ask(BRIEF_SYSTEM, prompt, BRIEF_SCHEMA, PREDICT_BRIEF_MAX_TOKENS);
    },
    analyzeEvent(req) {
      const lang = LOCALE_NAMES[req.locale] ?? 'English';
      const prompt = `Output language: ${lang}\nLive Hyperliquid outcome snapshot JSON:\n${JSON.stringify(req)}`;
      return ask(EVENT_SYSTEM, prompt, EVENT_SCHEMA, PREDICT_EVENT_MAX_TOKENS);
    },
    analyzeAsk(req) {
      const lang = LOCALE_NAMES[req.locale] ?? 'English';
      const prompt = `Output language: ${lang}\nUser question: ${req.question}\nLive Hyperliquid context JSON:\n${JSON.stringify({ totalMarkets: req.totalMarkets, focusEvent: req.focusEvent, candidates: req.candidates })}`;
      return ask(ASK_SYSTEM, prompt, ASK_SCHEMA, PREDICT_ASK_MAX_TOKENS);
    },
  };
}
