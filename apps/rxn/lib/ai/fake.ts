/**
 * A model that answers from a script — for the tests, the eval's own checks and a look at the panel on this
 * machine (`RXN_AI_MODEL=fake`, refused on Vercel's production). It reads the person's last words the simple way, calls
 * the same tools a model would, and says their numbers back — so every guard of the real path runs on it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Block, Message, ModelClient, Turn, TurnOut } from './model.ts';

const tokens = (text: string) => Math.ceil(text.length / 4);

const lastUser = (messages: readonly Message[]) => {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i]!;
    if (m.role === 'user' && typeof m.content === 'string') return m.content;
  }
  return '';
};

const toolResult = (messages: readonly Message[]): Readonly<{ name: string; data: Record<string, unknown> | null; error: boolean }> | null => {
  const last = messages[messages.length - 1];
  if (!last || last.role !== 'user' || typeof last.content === 'string') return null;
  const result = (last.content as readonly Record<string, unknown>[]).find((b) => b.type === 'tool_result');
  if (!result) return null;
  const prev = messages[messages.length - 2];
  const use = prev && Array.isArray(prev.content) ? (prev.content as readonly Record<string, unknown>[]).find((b) => b.type === 'tool_use' && b.id === result.tool_use_id) : null;
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(String(result.content)) as Record<string, unknown>;
  } catch {
    data = null;
  }
  return { name: String(use?.name ?? ''), data, error: result.is_error === true };
};

const KNOWN = ['BTC', 'ETH', 'SOL', 'HYPE', 'DOGE', 'XRP', 'AVAX', 'LINK', 'SUI'];

function marketIn(text: string, screen: string | null): string | null {
  const hip3 = /\b([a-z0-9]{1,8}:[A-Za-z0-9]{1,12})\b/.exec(text)?.[1];
  if (hip3) return hip3;
  const upper = text.toUpperCase();
  return KNOWN.find((k) => new RegExp(`(?<![A-Z])${k}(?![A-Z])`).test(upper)) ?? screen;
}

function tradeArgs(text: string, screen: string | null) {
  const t = text.toLowerCase();
  const side = /\b(short|sell)\b|шорт/.test(t) ? 'short' : 'long';
  const num = (re: RegExp) => {
    const m = re.exec(t.replace(/(\d)[ ,](\d{3})/g, '$1$2'));
    const g = m?.slice(1).find((x) => x !== undefined);
    return g ? Number(g.replace(',', '.')) : null;
  };
  return {
    market: marketIn(text, screen) ?? '',
    side,
    orderType: /post-?only/.test(t) ? 'post-only' : /\blimit\b|лім/.test(t) ? 'limit' : 'market',
    price: num(/(?:limit|at|ліміт)\s*\$?(\d+(?:[.,]\d+)?)/),
    riskUsd: num(/\$(\d+(?:[.,]\d+)?)\s*(?:risk|ризик)|(?:risk|ризик)\w*\s*\$?(\d+(?:[.,]\d+)?)/) ?? num(/(?:risk|ризик)\w*\s*\$?(\d+(?:[.,]\d+)?)/),
    marginUsd: num(/(?:margin|маржа|маржі)\s*\$?(\d+(?:[.,]\d+)?)/),
    stop: num(/(?:stop|стоп|sl)\s*(?:at|на)?\s*\$?(\d+(?:[.,]\d+)?)/) ?? 0,
    leverage: num(/(\d+)\s?[x×]/),
    takeProfit: num(/(?:tp|take profit|тейк)\s*\$?(\d+(?:[.,]\d+)?)/),
    horizonHours: num(/(\d+)\s*(?:hours|h\b|год)/) ?? (num(/(\d+)\s*(?:days?|дн)/) !== null ? num(/(\d+)\s*(?:days?|дн)/)! * 24 : null),
  };
}

const say = (uk: boolean, en: string, ua: string) => (uk ? ua : en);

/**
 * Asked for an all-time high — a figure no tool of the Assistant reads — the scripted model answers from «memory», as a
 * real model may: the stand and the tests show that such a number never reaches the screen.
 */
const FROM_MEMORY = /all[-\s]time\s+high|\bath\b|історичн\p{L}*\s+максимум/iu;

function narrate(name: string, data: Record<string, unknown> | null, error: boolean, uk: boolean, words = ''): string {
  if (error || !data) return say(uk, 'I could not read that just now.', 'Зараз не вдалося це прочитати.');
  if (name === 'build_ticket') {
    if (data.made !== true) return say(uk, `I could not make this ticket: ${String(data.why ?? data.problem)}`, `Квиток не складено: ${String(data.why ?? data.problem)}`);
    return say(
      uk,
      `Here is your ticket: ${data.size} ${data.market} ${data.side}, at risk $${data.atRiskUsd} to your stop at ${data.stop}, liquidation near ${data.liquidation}. Open it in your ticket to review and sign it yourself.`,
      `Ось ваш квиток: ${data.size} ${data.market} ${data.side === 'long' ? 'лонг' : 'шорт'}, під ризиком $${data.atRiskUsd} до вашого стопа ${data.stop}, ліквідація біля ${data.liquidation}. Відкрийте його у квитку, перевірте й підпишіть самі.`,
    );
  }
  if (name === 'check_trade') {
    return say(
      uk,
      `To your stop at ${data.stop} you would lose about $${data.atRiskUsd}, fees in. Liquidation sits near ${data.liquidation}, ${data.liquidationDistancePct}% from the entry.${data.stopInsideNoise ? " The stop sits inside the market's ordinary noise." : ''}`,
      `До вашого стопа ${data.stop} втрата — близько $${data.atRiskUsd} з комісіями. Ліквідація — біля ${data.liquidation}, за ${data.liquidationDistancePct}% від входу.${data.stopInsideNoise ? ' Стоп стоїть усередині звичайного шуму ринку.' : ''}`,
    );
  }
  if (name === 'screen_markets') {
    const rows = (data.rows as Record<string, unknown>[] | undefined) ?? [];
    return [say(uk, 'The largest moves of the last day:', 'Найбільші рухи за добу:'), ...rows.slice(0, 3).map((r) => `- ${r.market}: ${r.change24hPct}%`)].join('\n');
  }
  if (name === 'get_calendar') {
    const events = (data.events as Record<string, unknown>[] | undefined) ?? [];
    if (!events.length) return say(uk, 'Nothing on the calendar for the next two days.', 'На найближчі дві доби в календарі нічого немає.');
    return [say(uk, 'Next on the calendar:', 'Далі в календарі:'), ...events.slice(0, 3).map((e) => `- ${e.title}`)].join('\n');
  }
  if (name === 'get_market') {
    const memory = FROM_MEMORY.test(words) ? say(uk, ' Its all-time high was 4,891.70.', ' Історичний максимум — 4 891,70.') : '';
    return (
      say(
        uk,
        `${data.market} trades at ${data.mid}. Over the last day it moved ${data.change24hPct}%. Funding is ${data.fundingPerHourPct}% an hour; open interest is $${data.openInterestUsd}.`,
        `${data.market} торгується по ${data.mid}. За добу рух — ${data.change24hPct}%. Фандинг — ${data.fundingPerHourPct}% на годину; відкритий інтерес — $${data.openInterestUsd}.`,
      ) + memory
    );
  }
  if (name === 'check_position') {
    return say(uk, `Your ${data.market} position is ${data.liquidationDistancePct}% from liquidation; funding is $${data.fundingPerDayUsd} a day.`, `Ваша позиція ${data.market} — за ${data.liquidationDistancePct}% від ліквідації; фандинг — $${data.fundingPerDayUsd} на добу.`);
  }
  if (name === 'get_my_account') return say(uk, `Your account holds $${data.accountValueUsd}, $${data.freeUsd} of it free.`, `На рахунку $${data.accountValueUsd}, з них вільно $${data.freeUsd}.`);
  return say(uk, 'Done.', 'Готово.');
}

/** The scripted model. */
export function fakeClient(): ModelClient {
  let n = 0;
  return {
    async turn(t: Turn, onText): Promise<TurnOut> {
      const uk = /Ukrainian/.test(t.context);
      const screen = /on the person's screen: (\S+)\./.exec(t.context)?.[1] ?? null;
      const tools = new Set(t.tools.map((x) => x.name));
      const result = toolResult(t.messages);
      const inputTokens = tokens(t.system + t.context + JSON.stringify(t.tools) + JSON.stringify(t.messages));
      const usage = (out: string) => ({ input_tokens: Math.max(1, inputTokens - 2_000), cache_read_input_tokens: 2_000, cache_creation_input_tokens: 0, output_tokens: tokens(out) + 40 });
      if (result) {
        const text = narrate(result.name, result.data, result.error, uk, lastUser(t.messages));
        for (const piece of text.match(/.{1,24}/gs) ?? []) onText(piece);
        return { content: [{ type: 'text', text }], stopReason: 'end_turn', usage: usage(text), model: t.model };
      }
      const words = lastUser(t.messages);
      const w = words.toLowerCase();
      const use = (name: string, input: unknown): TurnOut => ({ content: [{ type: 'tool_use', id: `toolu_fake_${++n}`, name, input }] as Block[], stopReason: 'tool_use', usage: usage(JSON.stringify(input)), model: t.model });
      /* The last turn writes: no tool. */
      if (t.noTools) tools.clear();
      if (tools.has('build_ticket') && /\b(long|short|buy|sell)\b|лонг|шорт/.test(w)) return use('build_ticket', tradeArgs(words, screen));
      if (tools.has('check_trade') && /\d/.test(w)) return use('check_trade', tradeArgs(words, screen));
      if (tools.has('check_position') && /check my|перевір мою|перевір мій/.test(w)) return use('check_position', { market: marketIn(words, screen) ?? screen ?? 'BTC' });
      if (tools.has('screen_markets') && /moving|movers|рух/.test(w)) return use('screen_markets', { view: 'movers' });
      if (tools.has('get_calendar') && /calendar|календар|events|події/.test(w)) return use('get_calendar', { market: null });
      if (tools.has('get_market') && (marketIn(words, null) || screen)) return use('get_market', { market: marketIn(words, null) ?? screen });
      const text = say(uk, 'I can read markets, your account and the calendar, check a trade you describe, and build a ticket from your words.', 'Я читаю ринки, ваш рахунок і календар, перевіряю угоду, яку ви описали, і складаю квиток з ваших слів.');
      onText(text);
      return { content: [{ type: 'text', text }], stopReason: 'end_turn', usage: usage(text), model: t.model };
    },
  };
}

/** A model that answers with the turns it was given, in order — for tests of the loop and its guards. */
export function scriptedClient(turns: readonly TurnOut[]): ModelClient & { readonly seen: Turn[] } {
  const seen: Turn[] = [];
  let i = 0;
  return {
    seen,
    async turn(t, onText) {
      seen.push(t);
      const out = turns[Math.min(i++, turns.length - 1)]!;
      for (const b of out.content) if (b.type === 'text') onText(String((b as { text: string }).text));
      return out;
    },
  };
}
