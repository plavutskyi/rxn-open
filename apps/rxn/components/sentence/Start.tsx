'use client';

import { useEffect } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { newRunId } from '@/engine/mandate';
import { sentenceBot } from '@/engine/sentence';
import { openInterestUsd } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { usePracticeBots } from '@/lib/practice/bot-store';
import { runBots, startPracticeBot } from '@/lib/practice/bots';
import { bookSettling, liveBook, say } from '@/lib/practice/engine';
import { runGrids, startPracticeGrid } from '@/lib/practice/grid';
import { funding30 } from '@/lib/practice/history';
import { practiceFees } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { SENTENCE_GRID } from '@/lib/sentence/grid';
import { takeHandoff } from '@/lib/sentence/handoff';
import { FIELD_OF } from '@/lib/sentence/words';
import { defaultFloor } from '@/lib/trading/algo/grid';
import { useBotForm } from '../bots/form';
import { useGridForm } from '../grid/form';

/**
 * «Start in Demo», the terminal's half: the draft the person read on rxn.gg/autopilot arrives with them
 * (`lib/sentence/handoff.ts`), and once Demo is on and the market's paper book stands, the engine makes the bot again —
 * on the paper account's value, its other bots and the price now — and Practice starts it as it starts a panel's
 * (`startPracticeBot`, `startPracticeGrid`): the same launch check, the same paper book. «Algo» opens on it. A bot that
 * cannot start here is said in one line, never started another way — and a draft that did not arrive whole, or waited
 * too long, starts nothing: the line names what of it is missing. Nothing of it reaches Hyperliquid.
 */

/* Practice's runners, as its ticket starts them (`components/practice/`): on a phone the ticket is a sheet not yet open, and a
   bot started here must still be kept and stepped. Each starts once a page. */
runBots();
runGrids();

const PRACTICE_ACCOUNT = '0x0000000000000000000000000000000000000001';
const PRACTICE_AGENT = '0x0000000000000000000000000000000000000002';
const LOOK_MS = 300;
const WAIT_MS = 25_000;

export default function Start() {
  const t = useT('sentence');
  const locale = useLocale();
  useEffect(() => {
    const handed = takeHandoff(sessionStorage, Date.now());
    if (!handed) return;
    if (!handed.ok) {
      /* Not the draft the person read: nothing is started from a part of it, and what is missing is said — once Demo
         stands with its market's book, so the line is not spent on a page still loading. */
      const fields = [...new Set(handed.lost.map((part) => t(`field.${FIELD_OF[part]}`)))];
      const line = t('demoRefused', { code: handed.late ? 'LATE' : fields.length > 0 ? 'LOST' : 'OTHER', coin: '', fields: new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(fields) });
      const from = Date.now();
      const wait = setInterval(() => {
        const coin = useMarket.getState().coin;
        if ((usePractice.getState().on && liveBook(coin) && !bookSettling(coin)) || Date.now() - from > WAIT_MS) {
          clearInterval(wait);
          say(line, 'bad');
        }
      }, LOOK_MS);
      return () => clearInterval(wait);
    }
    const asked = handed.draft;
    const began = Date.now();
    let over = false;
    const refuse = (code: string, coin: string) => say(t('demoRefused', { code, coin, fields: '' }), 'bad');
    const showAlgo = (algo: 'dca' | 'trend' | 'grid') => {
      useBotForm.getState().pick(algo);
      useGridForm.getState().show('practice', true);
    };
    const timer = setInterval(() => {
      if (over) return;
      const stop = () => {
        over = true;
        clearInterval(timer);
      };
      const practice = usePractice.getState();
      const market = useMarket.getState();
      /* The market by the venue's own name, as the card handed it over. */
      const coin = asked.market;
      const known = market.known[coin];
      if (practice.on && practice.elsewhere) {
        stop();
        return refuse('ELSEWHERE', coin);
      }
      const ctx = known ? market.ctx[coin] : undefined;
      const ready = practice.on && known && market.coin === coin && ctx && liveBook(coin) && !bookSettling(coin);
      if (!ready) {
        if (Date.now() - began > WAIT_MS) {
          stop();
          refuse('TIMEOUT', coin);
          showAlgo(asked.template);
        }
        return;
      }
      stop();
      void (async () => {
        const fees = practiceFees();
        const fundingAvg = await Promise.race([funding30(coin), new Promise<null>((done) => setTimeout(() => done(null), 2_500))]);
        const runs = Object.values(usePracticeBots.getState().bots)
          .filter((b) => b.status !== 'stopped')
          .map((b) => ({ mandate: b.mandate }));
        const account = usePractice.getState().account;
        const answer = sentenceBot(asked, {
          markets: [{ coin, szDecimals: known.szDecimals, maxLeverage: known.maxLeverage, price: ctx.markPx, fundingPerHour: ctx.funding, openInterestUsd: openInterestUsd(ctx), dayVolumeUsd: ctx.dayNtlVlm }],
          rates: { maker: fees.grid, taker: fees.taker },
          fundingAvg,
          account: PRACTICE_ACCOUNT,
          agent: PRACTICE_AGENT,
          network: 'testnet',
          chainId: 1,
          runId: newRunId(),
          now: Date.now(),
          accountValueUsd: account.equity,
          runs,
          grid: SENTENCE_GRID,
        });
        showAlgo(asked.template);
        if (!answer.ok) return refuse(answer.refusals[0]?.code ?? 'OTHER', coin);
        const bot = answer.bot;
        const problem =
          bot.template === 'grid'
            ? startPracticeGrid({ coin, plan: bot.plan, leverage: bot.leverage, maxLeverage: known.maxLeverage, maxLoss: bot.mandate.maxLossUsd, floor: defaultFloor(account.free) })
            : bot.template === 'dca'
              ? startPracticeBot({ kind: 'dca', params: bot.params, mandate: bot.mandate, risk: bot.risk })
              : startPracticeBot({ kind: 'trend', params: bot.params, mandate: bot.mandate, risk: bot.risk });
        if (problem) refuse(typeof problem === 'string' ? problem : problem.code, coin);
      })();
    }, LOOK_MS);
    return () => {
      over = true;
      clearInterval(timer);
    };
  }, [t, locale]);
  return null;
}
