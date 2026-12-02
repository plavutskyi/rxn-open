/**
 * Pure engine for RXN Telegram Alert Bridge & Personal Rule Reminders:
 * - Strictly validates Screener Alert events (price cross, near level, volume burst, funding extreme, strategy match)
 *   and Personal Rule Reminder events (approaching/hitting daily loss limit, daily trade cap, loss streak, guard pause);
 * - Formats crisp, factual, zero-advice Telegram HTML messages with direct deep-links back to `rxn.gg`;
 * - Evaluates personal trading rules against live daily stats (`evaluateRuleReminders`) with once-per-day deduplication.
 *
 * Pure module: zero DOM, React, storage, or network dependencies. Relative imports only.
 */

import type { Rules } from './plan.ts';
import type { ScreenerAlertKind } from './strategies.ts';

export type RuleReminderKind =
  | 'day_loss_near'
  | 'day_loss_hit'
  | 'trades_near'
  | 'trades_hit'
  | 'loss_streak'
  | 'guard_pause';

export type ScreenerTelegramEvent = Readonly<{
  kind: 'screener';
  alertKind: ScreenerAlertKind;
  coin: string;
  symbol: string;
  value: number;
  total?: number;
  way?: 'above' | 'below';
  label?: string;
  locale: string;
}>;

export type RuleReminderEvent = Readonly<{
  kind: 'rule_reminder';
  ruleKind: RuleReminderKind;
  current: number;
  limit: number;
  pauseMinutes?: number;
  locale: string;
}>;

export type TelegramBridgeEvent = ScreenerTelegramEvent | RuleReminderEvent;

export type FormattedTelegramBridge = Readonly<{
  text: string;
  buttonLabel: string;
  buttonUrl: string;
  dedupKey: string;
  urgent: boolean;
}>;

const ALERT_KINDS = new Set<string>(['price_cross', 'near_level', 'volume_burst', 'funding_extreme', 'strategy_match']);
const RULE_KINDS = new Set<string>(['day_loss_near', 'day_loss_hit', 'trades_near', 'trades_hit', 'loss_streak', 'guard_pause']);
const COIN_RE = /^[A-Za-z0-9:@/_.-]{1,32}$/;
const LOCALE_RE = /^[a-z]{2}$/;
const LIVE_LOCALES = new Set(['en', 'uk', 'ru', 'es', 'fr', 'id', 'ja', 'ko', 'pt', 'tr', 'vi', 'zh']);

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function cleanLocale(v: unknown): string {
  const s = typeof v === 'string' ? v.trim().toLowerCase().slice(0, 2) : 'en';
  return LOCALE_RE.test(s) && LIVE_LOCALES.has(s) ? s : 'en';
}

export function escapeBridgeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function parseTelegramBridgeEvent(raw: unknown): TelegramBridgeEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const locale = cleanLocale(o.locale);

  if (o.kind === 'screener') {
    if (typeof o.alertKind !== 'string' || !ALERT_KINDS.has(o.alertKind)) return null;
    const coin = typeof o.coin === 'string' ? o.coin.trim() : '';
    if (!COIN_RE.test(coin)) return null;
    const rawSym = typeof o.symbol === 'string' && o.symbol.trim() ? o.symbol.trim() : coin.split(':').pop() ?? coin;
    const symbol = rawSym.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 24) || coin;
    if (!finite(o.value) || Math.abs(o.value) > 1e12) return null;
    const total = finite(o.total) && o.total >= 1 && o.total <= 100 ? Math.round(o.total) : undefined;
    const way = o.way === 'above' || o.way === 'below' ? o.way : undefined;
    const label = typeof o.label === 'string' && o.label.trim() ? o.label.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64) : undefined;
    return {
      kind: 'screener',
      alertKind: o.alertKind as ScreenerAlertKind,
      coin,
      symbol,
      value: o.value,
      ...(total !== undefined ? { total } : {}),
      ...(way !== undefined ? { way } : {}),
      ...(label !== undefined ? { label } : {}),
      locale,
    };
  }

  if (o.kind === 'rule_reminder') {
    if (typeof o.ruleKind !== 'string' || !RULE_KINDS.has(o.ruleKind)) return null;
    if (!finite(o.current) || o.current < 0 || o.current > 1e9) return null;
    if (!finite(o.limit) || o.limit < 0 || o.limit > 1e9) return null;
    const pauseMinutes = finite(o.pauseMinutes) && o.pauseMinutes > 0 && o.pauseMinutes <= 10_080 ? Math.round(o.pauseMinutes) : undefined;
    return {
      kind: 'rule_reminder',
      ruleKind: o.ruleKind as RuleReminderKind,
      current: Math.round(o.current * 100) / 100,
      limit: Math.round(o.limit * 100) / 100,
      ...(pauseMinutes !== undefined ? { pauseMinutes } : {}),
      locale,
    };
  }

  return null;
}

function fmtPrice(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 1 });
  if (abs >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return Number(n.toPrecision(4)).toString();
}

function fmtUsd(n: number): string {
  return `$${Math.round(n * 100) / 100}`;
}

function localePrefix(locale: string): string {
  return locale === 'en' ? '' : `/${locale}`;
}

function pickLang(locale: string): 'uk' | 'ru' | 'en' {
  if (locale === 'uk') return 'uk';
  if (locale === 'ru') return 'ru';
  return 'en';
}

export function formatTelegramBridgeMessage(event: TelegramBridgeEvent, baseUrl = 'https://rxn.gg'): FormattedTelegramBridge {
  const origin = baseUrl.replace(/\/+$/, '');
  const lang = pickLang(event.locale);
  const pfx = localePrefix(event.locale);

  if (event.kind === 'screener') {
    const sym = escapeBridgeHtml(event.symbol);
    const lbl = event.label ? ` · ${escapeBridgeHtml(event.label)}` : '';
    let body = '';
    if (event.alertKind === 'price_cross') {
      const op = event.way === 'below' ? '≤' : '≥';
      body = `${sym} ${op} <b>${escapeBridgeHtml(fmtPrice(event.value))}</b>`;
    } else if (event.alertKind === 'near_level') {
      body =
        lang === 'uk'
          ? `${sym}: біля ключового рівня (<b>${event.value.toFixed(2)}%</b>)`
          : lang === 'ru'
            ? `${sym}: у ключевого уровня (<b>${event.value.toFixed(2)}%</b>)`
            : `${sym}: near key level (<b>${event.value.toFixed(2)}%</b>)`;
    } else if (event.alertKind === 'volume_burst') {
      body =
        lang === 'uk'
          ? `${sym}: сплеск обсягу <b>×${event.value.toFixed(1)}</b>`
          : lang === 'ru'
            ? `${sym}: всплеск объёма <b>×${event.value.toFixed(1)}</b>`
            : `${sym}: volume burst <b>×${event.value.toFixed(1)}</b>`;
    } else if (event.alertKind === 'funding_extreme') {
      const pct = (event.value / 100).toFixed(3);
      body =
        lang === 'uk'
          ? `${sym}: екстремальний фандинг <b>${pct}%/год</b>`
          : lang === 'ru'
            ? `${sym}: экстремальный фандинг <b>${pct}%/ч</b>`
            : `${sym}: extreme funding <b>${pct}%/h</b>`;
    } else {
      const total = event.total ?? event.value;
      body =
        lang === 'uk'
          ? `${sym}: збіг зі стратегією (<b>${Math.round(event.value)}/${total}</b>)${lbl}`
          : lang === 'ru'
            ? `${sym}: совпадение со стратегией (<b>${Math.round(event.value)}/${total}</b>)${lbl}`
            : `${sym}: strategy match (<b>${Math.round(event.value)}/${total}</b>)${lbl}`;
    }

    const title = lang === 'uk' ? 'RXN Скринер' : lang === 'ru' ? 'RXN Скринер' : 'RXN Screener';
    const buttonLabel =
      lang === 'uk'
        ? `Відкрити ${event.symbol} в RXN ↗`
        : lang === 'ru'
          ? `Открыть ${event.symbol} в RXN ↗`
          : `Open ${event.symbol} in RXN ↗`;

    return {
      text: `<b>${title}</b>\n${body}`,
      buttonLabel,
      buttonUrl: `${origin}${pfx}/trade?market=${encodeURIComponent(event.coin)}`,
      dedupKey: `scr:${event.alertKind}:${event.coin.toUpperCase()}`,
      urgent: false,
    };
  }

  const title = lang === 'uk' ? 'RXN · Мої правила' : lang === 'ru' ? 'RXN · Мои правила' : 'RXN · My rules';
  let body = '';
  if (event.ruleKind === 'day_loss_near') {
    body =
      lang === 'uk'
        ? `Денний збиток наближається до ліміту: <b>${fmtUsd(event.current)}</b> із <b>${fmtUsd(event.limit)}</b>.`
        : lang === 'ru'
          ? `Дневной убыток приближается к лимиту: <b>${fmtUsd(event.current)}</b> из <b>${fmtUsd(event.limit)}</b>.`
          : `Daily loss is nearing your limit: <b>${fmtUsd(event.current)}</b> of <b>${fmtUsd(event.limit)}</b>.`;
  } else if (event.ruleKind === 'day_loss_hit') {
    body =
      lang === 'uk'
        ? `Досягнуто денний ліміт збитку: <b>${fmtUsd(event.current)}</b> / <b>${fmtUsd(event.limit)}</b>. Виходи і стопи працюють як завжди.`
        : lang === 'ru'
          ? `Достигнут дневной лимит убытка: <b>${fmtUsd(event.current)}</b> / <b>${fmtUsd(event.limit)}</b>. Выходы и стопы работают как обычно.`
          : `Daily loss limit reached: <b>${fmtUsd(event.current)}</b> / <b>${fmtUsd(event.limit)}</b>. Exits and stops remain open.`;
  } else if (event.ruleKind === 'trades_near') {
    body =
      lang === 'uk'
        ? `Залишилась 1 угода за вашим денним лімітом: <b>${event.current}</b> із <b>${event.limit}</b>.`
        : lang === 'ru'
          ? `Осталась 1 сделка по вашему дневному лимиту: <b>${event.current}</b> из <b>${event.limit}</b>.`
          : `1 trade left under your daily cap: <b>${event.current}</b> of <b>${event.limit}</b>.`;
  } else if (event.ruleKind === 'trades_hit') {
    body =
      lang === 'uk'
        ? `Денний ліміт угод вичерпано: <b>${event.current}</b> / <b>${event.limit}</b>. Час зупинитись і розібрати день у Журналі.`
        : lang === 'ru'
          ? `Дневной лимит сделок исчерпан: <b>${event.current}</b> / <b>${event.limit}</b>. Время остановиться и разобрать день в Журнале.`
          : `Daily trade cap reached: <b>${event.current}</b> / <b>${event.limit}</b>. Time to step back and review your Journal.`;
  } else if (event.ruleKind === 'loss_streak') {
    const mins = event.pauseMinutes ?? 60;
    const hrs = Math.max(1, Math.round(mins / 60));
    body =
      lang === 'uk'
        ? `Серія з <b>${event.current}</b> збиткових угод поспіль (поріг ${event.limit}). Ваше правило передбачає паузу на <b>${hrs} год</b>.`
        : lang === 'ru'
          ? `Серия из <b>${event.current}</b> убыточных сделок подряд (порог ${event.limit}). Ваше правило задаёт паузу на <b>${hrs} ч</b>.`
          : `<b>${event.current}</b> losing trades in a row (limit ${event.limit}). Your rule calls for a <b>${hrs}h</b> cool-down pause.`;
  } else {
    const mins = event.pauseMinutes ?? 60;
    body =
      lang === 'uk'
        ? `Спрацювала пауза після Guard (залишилось ~<b>${mins} хв</b>). Закриття позицій доступні завжди.`
        : lang === 'ru'
          ? `Активна пауза после Guard (осталось ~<b>${mins} мин</b>). Закрытие позиций доступно всегда.`
          : `Guard cool-down pause active (~<b>${mins}m</b> remaining). Closing positions is always open.`;
  }

  const buttonLabel =
    lang === 'uk' ? 'Відкрити Журнал і правила ↗' : lang === 'ru' ? 'Открыть Журнал и правила ↗' : 'Open Journal & Rules ↗';

  return {
    text: `<b>${title}</b>\n${body}`,
    buttonLabel,
    buttonUrl: `${origin}${pfx}/journal`,
    dedupKey: `rule:${event.ruleKind}`,
    urgent: true,
  };
}

// ---------- Personal Rule Reminders Evaluator ----------

export type RuleReminderEvalInput = Readonly<{
  rules: Rules;
  /** Positive USD figure representing how much the trader has lost today (0 when flat or profitable). */
  dayLossUsd: number;
  /** Number of trades opened today since local midnight. */
  dayTrades: number;
  /** Current consecutive closed losing trades count. */
  lossStreak: number;
  /** Timestamp when Guard pause expires, or null. */
  guardPausedUntil: number | null;
  /** Map of `<dayKey>:<ruleKind>` -> sentAt timestamp already dispatched. */
  alreadySent: Readonly<Record<string, number>>;
  dayKey: string;
  locale: string;
  now: number;
}>;

export function evaluateRuleReminders(input: RuleReminderEvalInput): readonly Readonly<{ key: string; event: RuleReminderEvent }>[] {
  const out: Array<{ key: string; event: RuleReminderEvent }> = [];
  const push = (ruleKind: RuleReminderKind, current: number, limit: number, pauseMinutes?: number) => {
    const key = `${input.dayKey}:${ruleKind}`;
    if (input.alreadySent[key]) return;
    out.push({
      key,
      event: {
        kind: 'rule_reminder',
        ruleKind,
        current: Math.round(current * 100) / 100,
        limit: Math.round(limit * 100) / 100,
        ...(pauseMinutes !== undefined ? { pauseMinutes } : {}),
        locale: cleanLocale(input.locale),
      },
    });
  };

  const lossLim = input.rules.dayLimit.lossUsd;
  if (lossLim !== null && lossLim > 0 && input.dayLossUsd > 0) {
    if (input.dayLossUsd >= lossLim) {
      push('day_loss_hit', input.dayLossUsd, lossLim);
    } else if (input.dayLossUsd >= lossLim * 0.8) {
      push('day_loss_near', input.dayLossUsd, lossLim);
    }
  }

  const tradesLim = input.rules.safety.tradesPerDay;
  if (tradesLim !== null && tradesLim > 0 && input.dayTrades > 0) {
    if (input.dayTrades >= tradesLim) {
      push('trades_hit', input.dayTrades, tradesLim);
    } else if (tradesLim >= 2 && input.dayTrades === tradesLim - 1) {
      push('trades_near', input.dayTrades, tradesLim);
    }
  }

  const streakLim = input.rules.safety.lossStreak;
  if (streakLim !== null && streakLim > 0 && input.lossStreak >= streakLim) {
    push('loss_streak', input.lossStreak, streakLim, input.rules.safety.streakPauseHours * 60);
  }

  if (input.guardPausedUntil !== null && input.guardPausedUntil > input.now) {
    const mins = Math.max(1, Math.ceil((input.guardPausedUntil - input.now) / 60_000));
    push('guard_pause', mins, (input.rules.pauseAfterGuardHours ?? 0) * 60 || mins, mins);
  }

  return out;
}
