'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useFormat, useHref, useLocale, useT } from '@/i18n/client';
import type { BacktestReport } from '@/engine/backtest';
import { newRunId } from '@/engine/mandate';
import { marketOf, SENTENCE, sentenceBot, type SentenceAsk, type SentenceBot, type SentenceDraft, type SentenceField, type SentenceMarket, type SentenceNumber, type SentenceReading, type SentenceRefusal } from '@/engine/sentence';
import { LEGAL_PATHS } from '@/lib/legal/pages';
import { formatPrice } from '@/lib/market/hyperliquid';
import { NETWORK, NEWCOMER_PATH, PILOT } from '@/lib/network';
import { TERMINAL } from '@/lib/places';
import { funding30, history } from '@/lib/practice/history';
import { practiceFees, PRACTICE_START } from '@/lib/practice/rules';
import { SENTENCE_GRID } from '@/lib/sentence/grid';
import { leaveHandoff } from '@/lib/sentence/handoff';
import { takeSaid } from '@/lib/sentence/said';
import { readMarkets } from '@/lib/sentence/markets';
import { limitReached, SENTENCE_TEST_DAYS, sentenceTest, testFrame } from '@/lib/sentence/test';
import { FIELD_OF, refusalValues } from '@/lib/sentence/words';
import { useBotForm } from '../bots/form';
import { money } from '../grid/GridPanel';
import { Info } from '../Info';
import a from '../account/page.module.css';
import s from './sentence.module.css';

/**
 * «Say what your bot should do»: one field on rxn.gg/autopilot. The person's sentence goes to the model
 * (`/api/bots/draft`), which only sorts its words into a draft; the engine makes the bot of it here, on the venue's
 * facts read now (`engine/sentence.ts`) — or says, in plain words, each reason it cannot. The card says what was
 * understood in a few numbers, names what the template set because the person did not, and shows the engine's test on
 * the last 30 days with every fee («Simulation, not results»). Two actions: «Start in Demo» — the draft goes to the
 * terminal's Demo, which makes and starts the bot on paper (`components/sentence/Start.tsx`) — and «Change». With the
 * autopilot (`RXN_PILOT`) a DCA or a Trend may go on to its five steps and the person's signature; without it there is
 * no way to real money here. This component sends nothing to Hyperliquid and signs nothing.
 */

/** Before a wallet: the limits are drawn up for stand-ins, to be read — as Practice's panels do. */
const STAND_IN_ACCOUNT = '0x0000000000000000000000000000000000000001';
const STAND_IN_AGENT = '0x0000000000000000000000000000000000000002';
/** The 30-day funding average is waited for this long; then this hour's rate stands in. */
const FUNDING_WAIT_MS = 2_500;

type Test = 'reading' | 'failed' | Readonly<{ report: BacktestReport; from: number }>;
type State =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'reading' }>
  | Readonly<{ kind: 'ask'; ask: SentenceAsk }>
  | Readonly<{ kind: 'error'; code: string; minutes?: number }>
  | Readonly<{ kind: 'refused'; refusals: readonly SentenceRefusal[]; szDecimals: number }>
  | Readonly<{ kind: 'bot'; bot: SentenceBot; draft: SentenceDraft; dropped: readonly SentenceNumber[]; test: Test }>;

const rates = () => {
  const fees = practiceFees();
  /* A bot's entry rests post-only at RXN's algorithm rate; every exit takes. */
  return { maker: fees.grid, taker: fees.taker };
};

export default function Sentence() {
  const t = useT('sentence');
  const f = useFormat();
  const href = useHref();
  const locale = useLocale();
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [markets, setMarkets] = useState<readonly SentenceMarket[] | null>(null);
  /* A newer sentence ends whatever an older one still waits for. */
  const turn = useRef(0);

  /* The Demo path's plan, handed over in this tab's own storage — never in the address — stands in the field
     to read and send; nothing goes by itself. Read only in a build that has the path (`RXN_PATH`). */
  useEffect(() => {
    if (!NEWCOMER_PATH) return;
    let said: string | null = null;
    try {
      said = takeSaid(sessionStorage, Date.now(), SENTENCE.maxChars);
    } catch {
      /* A browser that keeps nothing: the field stays empty. */
    }
    if (said) setText(said);
  }, []);

  useEffect(() => {
    let live = true;
    readMarkets().then((list) => live && setMarkets(list), () => undefined);
    return () => {
      live = false;
    };
  }, []);

  const runTest = async (bot: SentenceBot, draft: SentenceDraft, dropped: readonly SentenceNumber[], mine: number) => {
    setState({ kind: 'bot', bot, draft, dropped, test: 'reading' });
    let test: Test = 'failed';
    try {
      const { frame, warm } = testFrame(bot);
      const h = await history(bot.coin, SENTENCE_TEST_DAYS, warm, frame);
      const report = sentenceTest(bot, h, rates(), PRACTICE_START);
      if (report) test = { report, from: h.from };
    } catch {
      test = 'failed';
    }
    if (turn.current === mine) setState({ kind: 'bot', bot, draft, dropped, test });
  };

  const make = async (reading: SentenceReading, list: readonly SentenceMarket[], mine: number) => {
    if (reading.kind === 'ask') return setState({ kind: 'ask', ask: reading.ask });
    const market = marketOf(reading.draft.market, list);
    const fundingAvg = market ? await Promise.race([funding30(market.coin), new Promise<null>((done) => setTimeout(() => done(null), FUNDING_WAIT_MS))]) : null;
    if (turn.current !== mine) return;
    const answer = sentenceBot(reading.draft, { markets: list, rates: rates(), fundingAvg, account: STAND_IN_ACCOUNT, agent: STAND_IN_AGENT, network: NETWORK, chainId: 1, runId: newRunId(), now: Date.now(), grid: SENTENCE_GRID });
    if (!answer.ok) return setState({ kind: 'refused', refusals: answer.refusals, szDecimals: market?.szDecimals ?? 2 });
    await runTest(answer.bot, reading.draft, reading.dropped, mine);
  };

  const submit = async (sentence: string) => {
    const said = sentence.trim();
    if (!said || state.kind === 'reading') return;
    const mine = (turn.current += 1);
    setState({ kind: 'reading' });
    try {
      const [res, list] = await Promise.all([
        fetch('/api/bots/draft', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sentence: said, locale }) }),
        readMarkets().catch(() => markets),
      ]);
      if (turn.current !== mine) return;
      const body = (await res.json().catch(() => ({}))) as { reading?: SentenceReading; code?: string; retryAfter?: number };
      if (!res.ok || !body.reading) return setState({ kind: 'error', code: body.code ?? 'other', ...(body.retryAfter ? { minutes: Math.max(1, Math.ceil(body.retryAfter / 60)) } : {}) });
      if (!list) return setState({ kind: 'error', code: 'markets' });
      setMarkets(list);
      await make(body.reading, list, mine);
    } catch {
      if (turn.current === mine) setState({ kind: 'error', code: 'other' });
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit(text);
  };
  const example = (sentence: string) => {
    setText(sentence);
    void submit(sentence);
  };
  const change = () => {
    turn.current += 1;
    setState({ kind: 'idle' });
    field.current?.focus();
  };

  const eth = markets?.find((m) => m.coin === 'ETH')?.price ?? null;
  /* The grid's example stands around the price now: an example a person taps should make a bot. */
  const round = (v: number) => String(Math.round(v / 50) * 50);
  const examples = [t('example.dca'), t('example.trend'), ...(eth ? [t('example.grid', { lower: round(eth * 0.95), upper: round(eth * 1.05) })] : [])];
  const busy = state.kind === 'reading';

  return (
    <section className={`${a.card} ${s.wrap}`} data-testid="sentence">
      <form className={s.form} onSubmit={onSubmit}>
        {/* Who reads the sentence — a model of another company's (Anthropic) — and what it is given: one press away, beside the field's name. */}
        <div className={s.titleRow}>
          <label className={s.title} htmlFor={id}>
            {t('title')}
          </label>
          <Info label={t('privacy')} align="end" wide>
            <span data-testid="sentence-note">
              {t('note')}{' '}
              <a className={s.privacy} href={href(`${LEGAL_PATHS.privacy}#sharing`)}>
                {t('privacy')}
              </a>
            </span>
          </Info>
        </div>
        <div className={s.row}>
          <textarea
            ref={field}
            id={id}
            className={s.field}
            rows={2}
            maxLength={SENTENCE.maxChars}
            placeholder={t('placeholder')}
            value={text}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            data-testid="sentence-field"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit(text);
              }
            }}
          />
          {/* One button stands out: with a card below, that is «Start in Demo», and this one goes quiet. */}
          <button type="submit" className={`${state.kind === 'bot' ? a.ghost : a.go} ${s.go}`} disabled={busy || !text.trim()} data-testid="sentence-build">
            {busy ? t('reading') : t('build')}
          </button>
        </div>
      </form>

      <div role="status" aria-live="polite">
        {state.kind === 'ask' && (
          <p className={s.ask} data-testid="sentence-ask">
            {t('ask', { ask: state.ask })}
          </p>
        )}
        {state.kind === 'error' && (
          <p className={s.why} data-testid="sentence-error">
            {t('error', { code: state.code, minutes: state.minutes ?? 1 })}
          </p>
        )}
        {state.kind === 'refused' && (
          <div className={s.refused} data-testid="sentence-refused">
            <b>{t('refused')}</b>
            <ul>
              {state.refusals.map((r) => (
                <li key={r.code}>{t('refusal', refusalValues(r, { money: (usd) => money(usd), price: (v) => `$${formatPrice(v, state.szDecimals)}` }))}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {state.kind !== 'bot' && state.kind !== 'reading' && (
        <div className={s.examples}>
          <span className={s.quiet}>{t('examples')}</span>
          {examples.map((sentence) => (
            <button key={sentence} type="button" className={s.example} onClick={() => example(sentence)} data-testid="sentence-example">
              {sentence}
            </button>
          ))}
        </div>
      )}

      {state.kind === 'bot' && <Card bot={state.bot} dropped={state.dropped} test={state.test} onTest={() => void runTest(state.bot, state.draft, state.dropped, (turn.current += 1))} onChange={change} onDemo={() => {
            /* The draft goes with the person in the tab's own memory, its market by the venue's own name; the terminal opens in Demo on that market and takes it once. Without storage the terminal still opens there, and the bot is set by hand. */
            try {
              leaveHandoff(sessionStorage, { ...state.draft, market: state.bot.coin }, Date.now());
            } catch {
              /* No storage in this browser. */
            }
            location.assign(`${href(TERMINAL)}?market=${encodeURIComponent(state.bot.coin)}&practice`);
          }} listOf={(items) => new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items)} day={(ms) => f.date(ms, { day: 'numeric', month: 'short' })} />}

    </section>
  );
}

/** The bot's numbers into the autopilot's own forms, and its five steps opened at the parameters (`components/pilot/Launch.tsx`). */
function goLive(bot: SentenceBot): void {
  if (bot.template === 'grid') return;
  const form = useBotForm.getState();
  form.on(bot.coin);
  if (bot.template === 'dca') form.setDca({ amount: String(bot.params.amountUsd), everyHours: bot.params.everyHours, buys: String(bot.params.buys), cap: String(bot.params.priceCap), stopLine: String(bot.params.stopLine), maxLoss: String(bot.mandate.maxLossUsd), dips: false, dipSteps: 0 });
  else form.setTrend({ mode: bot.params.mode, frame: bot.params.frame, lookback: String(bot.params.lookback), atrStop: String(bot.params.atrStop), trail: bot.params.trail, sides: bot.params.sides, perTrade: String(bot.params.riskPerTradeUsd), leverage: bot.params.leverage, maxLoss: String(bot.mandate.maxLossUsd) });
  form.hand({ bot: bot.template, coin: bot.coin });
  document.querySelector('[data-testid="pilot-launch"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function Card({ bot, dropped, test, onTest, onChange, onDemo, listOf, day }: { bot: SentenceBot; dropped: readonly SentenceNumber[]; test: Test; onTest: () => void; onChange: () => void; onDemo: () => void; listOf: (items: readonly string[]) => string; day: (ms: number) => string }) {
  const t = useT('sentence');
  const px = (v: number) => `$${formatPrice(v, bot.szDecimals)}`;
  const loss: readonly [string, ReactNode, string?] = [t('rows.loss'), t('rows.lossValue', { loss: money(bot.mandate.maxLossUsd) }), 'bad'];
  const rows: (readonly [string, ReactNode, string?])[] =
    bot.template === 'dca'
      ? [
          [t('rows.buys'), t('rows.buysValue', { amount: money(bot.params.amountUsd), coin: bot.coin, every: bot.params.everyHours, buys: bot.params.buys, budget: money(bot.budgetUsd) })],
          [t('rows.stop'), t('rows.stopValue', { price: px(bot.params.stopLine) })],
          [t('rows.cap'), px(bot.params.priceCap)],
          loss,
        ]
      : bot.template === 'trend'
        ? [
            [t('rows.trades'), t('rows.tradesValue', { sides: bot.params.sides, frame: bot.params.frame, signal: bot.params.mode })],
            [t('rows.perTrade'), money(bot.params.riskPerTradeUsd)],
            [t('rows.leverage'), t('rows.leverageValue', { leverage: bot.leverage })],
            loss,
          ]
        : [
            [t('rows.range'), t('rows.rangeValue', { lower: px(bot.params.lower), upper: px(bot.params.upper), lines: bot.params.lines })],
            [t('rows.order'), t('rows.orderValue', { amount: money(bot.params.perOrderUsd), side: bot.params.side })],
            [t('rows.leverage'), t('rows.leverageValue', { leverage: bot.leverage })],
            [t('rows.gridStop'), t('rows.gridStopValue', { price: px(bot.stopLine) })],
            loss,
          ];
  /* What the template set: the fields the person did not say, and those they wrote in words, not digits. */
  const unsaid = [...new Set<SentenceField>([...bot.assumed, ...dropped.map((name) => FIELD_OF[name])])];
  const report = typeof test === 'object' ? test.report : null;
  const stopped = report ? limitReached(report, bot.mandate.maxLossUsd) : null;

  return (
    <div className={s.card} data-testid="sentence-card">
      <p className={s.kicker}>{t('understood')}</p>
      <h2 className={s.bot}>{t('bot', { template: bot.template, coin: bot.coin })}</h2>
      <p className={s.about}>{t('about', { template: bot.template })}</p>
      <dl className={s.rows} data-testid="sentence-rows">
        {rows.map(([k, v, tone]) => (
          <div key={k} className={tone === 'bad' ? s.bad : undefined}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {unsaid.length > 0 && (
        <p className={s.assumed} data-testid="sentence-assumed">
          {t('assumed', { fields: listOf(unsaid.map((name) => t(`field.${name}`))), count: unsaid.length })}
          {dropped.length > 0 && ` ${t('digits')}`}
        </p>
      )}

      <div className={s.test} data-testid="sentence-test">
        <span className={s.badge}>{t('test.badge')}</span>
        {test === 'reading' && <p className={s.quiet}>{t('test.reading')}</p>}
        {test === 'failed' && (
          <p className={s.quiet}>
            {t('test.failed')}{' '}
            <button type="button" className={s.link} onClick={onTest}>
              {t('test.again')}
            </button>
          </p>
        )}
        {report && (
          <>
            <p className={s.result}>{report.fills === 0 ? t('test.idle') : t('test.line', { days: SENTENCE_TEST_DAYS, net: money(report.net, true), fees: money(report.fees.total), drawdown: money(-report.maxDrawdown, true) })}</p>
            {stopped && <p className={s.quiet}>{t('test.limit', { date: day(stopped.at) })}</p>}
            {bot.template !== 'trend' && report.fills > 0 && <p className={s.quiet}>{t('test.anchored')}</p>}
          </>
        )}
      </div>

      <div className={s.actions}>
        <button type="button" className={`${a.go} ${s.go}`} onClick={onDemo} data-testid="sentence-demo">
          {t('startDemo')}
        </button>
        <button type="button" className={`${a.ghost} ${s.go}`} onClick={onChange} data-testid="sentence-change">
          {t('change')}
        </button>
      </div>
      <p className={s.quiet}>{t('demoNote')}</p>
      {/* Real money only through the autopilot's own five steps and the person's signature — and only where the build has it. */}
      {PILOT && bot.template !== 'grid' && (
        <button type="button" className={s.link} onClick={() => goLive(bot)} data-testid="sentence-live">
          {t('goLive')}
        </button>
      )}
    </div>
  );
}
