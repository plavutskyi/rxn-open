/**
 * The partner's board: a period runs to the last day a statement covers; a day before the cabinet's first is
 * unknown, not zero; the sources add up to the link's whole; the table finds, filters and sorts; the files are plain CSV
 * a spreadsheet will not run; the next payout is the rules' Monday.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { nextPayoutOf, otherEarnedOf, untilOf, referralsCsv, rowsOf, seriesCsv, seriesOf, sourcesCsv, sourcesOf, spanOf, summaryOf } from './board.ts';

const M = 1_000_000;
const at = (iso) => Date.parse(iso);
const day = (iso) => at(`${iso}T00:00:00Z`);
const row = (who, joined, source, volume, last, extra = {}) => ({ who, at: day(joined), source, firstAt: last ? day(joined) : null, fills: last ? 3 : 0, volumeMicro: volume * M, feesMicro: volume * 400, earnedMicro: volume * 100, lastAt: last ? day(last) : null, ...extra });

const cabinet = {
  v: 1,
  through: '2026-11-29',
  since: '2026-11-09',
  referees: 6,
  referrals: [
    row('0xaaaa…0001', '2026-11-03', 'x', 1_000, '2026-11-28'),
    row('0xbbbb…0002', '2026-11-10', 'tg', 500, '2026-11-12'),
    row('0xcccc…0003', '2026-11-25', 'card', 0, null),
    row('0xdddd…0004', '2026-11-04', 'x', 300, '2026-11-27', { out: true }),
  ],
  earlier: { count: 1, summed: true, trading: 1, volumeMicro: 2_000 * M, feesMicro: 800_000, earnedMicro: 200_000, lastDays: ['2026-11-20'] },
  weeks: [
    { start: '2026-11-02', end: '2026-11-08', referees: 3, traders: 2, volumeMicro: 900 * M, feesMicro: 360_000, earnedMicro: 90_000 },
    { start: '2026-11-09', end: '2026-11-15', referees: 4, traders: 3, volumeMicro: 1_200 * M, feesMicro: 480_000, earnedMicro: 120_000 },
    { start: '2026-11-23', end: '2026-11-29', referees: 5, traders: 2, volumeMicro: 1_500 * M, feesMicro: 600_000, earnedMicro: 150_000 },
  ],
  days: [
    { day: '2026-11-10', traders: 2, volumeMicro: 700 * M, feesMicro: 280_000, earnedMicro: 70_000 },
    { day: '2026-11-12', traders: 1, volumeMicro: 500 * M, feesMicro: 200_000, earnedMicro: 50_000 },
    { day: '2026-11-27', traders: 1, volumeMicro: 300 * M, feesMicro: 120_000, earnedMicro: 30_000 },
    { day: '2026-11-28', traders: 1, volumeMicro: 1_200 * M, feesMicro: 480_000, earnedMicro: 120_000 },
  ],
};

describe('the period', () => {
  it('runs to the last day a statement covers, and says when it begins before the days are known', () => {
    assert.deepEqual(spanOf(cabinet, 7), { from: '2026-11-23', to: '2026-11-29', fromMs: at('2026-11-23T00:00:00Z'), toMs: at('2026-11-30T00:00:00Z'), before: false });
    assert.equal(spanOf(cabinet, 30).before, true, 'from Oct 31, the days start Nov 9');
    assert.equal(spanOf(cabinet, null).before, false);
    assert.equal(spanOf({ ...cabinet, since: null }, 7).before, true);
  });

  it('sums the period’s days; all time — every week’s referral line; active — a counted trade inside it', () => {
    assert.deepEqual(summaryOf(cabinet, 7), { referrals: 6, active: 1, volumeMicro: 1_500 * M, feesMicro: 600_000, earnedMicro: 150_000 });
    assert.deepEqual(summaryOf(cabinet, null), { referrals: 6, active: 3, volumeMicro: 3_600 * M, feesMicro: 1_440_000, earnedMicro: 360_000 });
    assert.equal(summaryOf(cabinet, 30).active, 3, 'the earlier ones counted by their days');
    // An agent creator's share is in «earned to date», never in the referrals' earnings.
    assert.equal(otherEarnedOf(cabinet, 410_000), 50_000);
    assert.equal(otherEarnedOf(cabinet, 360_000), 0);
  });
});

describe('the chart', () => {
  it('has every day from the first known one, zero where nothing traded; weeks that end inside the period', () => {
    const days = seriesOf(cabinet, 30, 'day');
    assert.equal(days[0].key, '2026-11-09', 'not before the days are known');
    assert.equal(days.at(-1).key, '2026-11-29');
    assert.equal(days.length, 21);
    assert.equal(days.find((d) => d.key === '2026-11-11').volumeMicro, 0);
    assert.equal(days.reduce((s, d) => s + d.earnedMicro, 0), 270_000);
    assert.deepEqual(seriesOf(cabinet, 7, 'week').map((w) => w.key), ['2026-11-23']);
    assert.deepEqual(seriesOf(cabinet, 21, 'week').map((w) => w.key), ['2026-11-09', '2026-11-23'], 'not the week begun before the 21 days');
    assert.deepEqual(seriesOf(cabinet, 30, 'week').map((w) => w.key), ['2026-11-02', '2026-11-09', '2026-11-23'], 'whole weeks inside the 30 days (from Oct 31)');
    assert.equal(seriesOf(cabinet, null, 'week').length, 3);
    assert.deepEqual(seriesOf({ ...cabinet, since: null, days: [] }, 30, 'day'), []);
  });
});

describe('the sources', () => {
  it('clicks → joins → trading by place, the rest from before places were counted, adding up to the whole', () => {
    const counts = { clicks: 120, joins: 9, sources: { clicks: { direct: 10, x: 50, tg: 20, li: 0, card: 15 }, joins: { direct: 1, x: 3, tg: 2, li: 0, card: 1 } } };
    const rows = sourcesOf(counts, cabinet);
    assert.deepEqual(rows.map((r) => [r.source, r.clicks, r.joins, r.trading]), [
      ['direct', 10, 1, 0],
      ['x', 50, 3, 1],
      ['tg', 20, 2, 1],
      ['li', 0, 0, 0],
      ['card', 15, 1, 0],
      ['embed', 0, 0, 0],
      [null, 25, 2, 1],
    ]);
    assert.equal(sourcesOf(counts, { ...cabinet, earlier: { ...cabinet.earlier, trading: 0 } }).at(-1).trading, 0);
    assert.equal(rows.reduce((s, r) => s + r.clicks, 0), counts.clicks);
    assert.equal(sourcesOf({ clicks: 0, joins: 0 }, null).length, 6, 'nothing yet: no row of «before»');
  });
});

describe('the table', () => {
  const ask = { query: '', active: false, period: null, sort: 'at', down: true };
  it('finds by the shortened address or the place, filters the active, sorts any column', () => {
    assert.deepEqual(rowsOf(cabinet, ask).map((r) => r.who), ['0xcccc…0003', '0xbbbb…0002', '0xdddd…0004', '0xaaaa…0001']);
    assert.deepEqual(rowsOf(cabinet, { ...ask, query: 'BBBB' }).map((r) => r.who), ['0xbbbb…0002']);
    assert.deepEqual(rowsOf(cabinet, { ...ask, query: '0xaaaa...0001' }).map((r) => r.who), ['0xaaaa…0001'], 'three dots as typed');
    assert.deepEqual(rowsOf(cabinet, { ...ask, query: 'tele' }, (s) => ({ tg: 'Telegram' })[s] ?? '').map((r) => r.who), ['0xbbbb…0002']);
    assert.deepEqual(rowsOf(cabinet, { ...ask, active: true, period: 7 }).map((r) => r.who), ['0xaaaa…0001'], 'not one no longer counted');
    assert.deepEqual(rowsOf(cabinet, { ...ask, sort: 'volumeMicro' }).map((r) => r.volumeMicro / M), [1_000, 500, 300, 0]);
    assert.deepEqual(rowsOf(cabinet, { ...ask, sort: 'firstAt', down: false }).map((r) => r.who), ['0xcccc…0003', '0xaaaa…0001', '0xdddd…0004', '0xbbbb…0002'], 'by the day earning ends');
    assert.deepEqual(rowsOf(cabinet, { ...ask, sort: 'lastAt', down: false }).map((r) => r.who)[0], '0xcccc…0003', 'never traded first going up');
  });

  it('goes to a file as it shows, a cell a spreadsheet would run made plain', () => {
    const text = referralsCsv(rowsOf(cabinet, ask), cabinet.earlier);
    const lines = text.trim().split('\r\n');
    assert.equal(lines[0], 'address,joined,source,first_trade,earning_until,fills,volume_usd,rxn_fees_usd,your_earnings_usd,last_counted_trade,still_counted');
    assert.equal(lines[1], '0xcccc…0003,2026-11-25,card,,,0,0.00,0.00,0.00,,yes');
    assert.equal(lines[3], '0xdddd…0004,2026-11-04,x,2026-11-04,2027-11-03,3,300.00,0.12,0.03,2026-11-27,no');
    assert.equal(lines[5], 'earlier_referrals_1,,,,,,2000.00,0.80,0.20,,yes');
    assert.equal(untilOf({ firstAt: null }), null);
    assert.match(seriesCsv(seriesOf(cabinet, 7, 'day')), /^from,to,trading_referrals,volume_usd,your_earnings_usd\r\n2026-11-23,2026-11-23,0,0\.00,0\.00\r\n/);
    assert.match(sourcesCsv([{ source: null, clicks: 1, joins: 0, trading: 0 }, { source: '=cmd', clicks: 0, joins: 0, trading: 0 }]), /before_sources,1,0,0\r\n'=cmd,0,0,0\r\n$/);
  });
});

describe('the next payout', () => {
  it('is the coming Monday (today on a Monday), due once owed the minimum', () => {
    assert.deepEqual(nextPayoutOf(at('2026-11-05T12:00:00Z'), 12 * M), { on: at('2026-11-09T00:00:00Z'), due: true, shortMicro: 0 });
    assert.deepEqual(nextPayoutOf(at('2026-11-09T23:00:00Z'), 7_500_000), { on: at('2026-11-09T00:00:00Z'), due: false, shortMicro: 2_500_000 });
    assert.equal(nextPayoutOf(at('2026-11-08T23:59:00Z'), 0).on, at('2026-11-09T00:00:00Z'));
  });
});

// «To be paid» used to stand with no date: statements have stopped since 8.11, so an old sum looked fresh and «Paid on
// Mondays» promised a day nothing could bring. The line now says the statement's day, and a Monday only for a statement
// that is the one due.
describe('the money still to be paid, dated', async () => {
  const { payoutLineOf, STATEMENT_DUE_DAYS } = await import('./board.ts');
  const now = Date.parse('2026-11-20T09:00:00Z');

  it('no statement yet: no sum and no Monday', () => {
    assert.deepEqual(payoutLineOf(null, false, now), { kind: 'none' });
    assert.deepEqual(payoutLineOf(undefined, false, now), { kind: 'none' });
  });

  it('a statement of 8 November read on 20 November: its day, and no Monday promised', () => {
    const line = payoutLineOf({ through: '2026-11-08', owedMicro: 42_000_000 }, false, now);
    assert.deepEqual(line, { kind: 'owed', owedMicro: 42_000_000, asOf: '2026-11-08', fresh: false, nextOn: null });
  });

  it('last week’s statement: its day and the next Monday, once the minimum is owed', () => {
    const line = payoutLineOf({ through: '2026-11-15', owedMicro: 42_000_000 }, false, now);
    assert.deepEqual(line, { kind: 'owed', owedMicro: 42_000_000, asOf: '2026-11-15', fresh: true, nextOn: Date.parse('2026-11-23T00:00:00Z') });
    assert.equal(payoutLineOf({ through: '2026-11-15', owedMicro: 4_000_000 }, false, now).nextOn, null, 'under the minimum: no day');
    assert.equal(payoutLineOf({ through: '2026-11-15', owedMicro: 42_000_000 }, true, now).owedMicro, 0, 'a code taken back is owed nothing here');
    // The edge: the statement stays the one due to the end of the Wednesday the next one is made on.
    assert.equal(STATEMENT_DUE_DAYS, 10);
    assert.equal(payoutLineOf({ through: '2026-11-15', owedMicro: 1 }, false, Date.parse('2026-11-25T23:59:59Z')).fresh, true);
    assert.equal(payoutLineOf({ through: '2026-11-15', owedMicro: 1 }, false, Date.parse('2026-11-26T00:00:00Z')).fresh, false);
  });

  // The weekly job reads a week two days after it ends, at its daily run at 04:25 UTC: the statement of a week is made on
  // the Wednesday after it. «Late» used to show from Tuesday 00:00 to that Wednesday, every week. Hour by hour over a
  // year of weeks the job made on time, the desk never says «late»; a week it missed is late from the Thursday.
  it('«late» only when a statement is: never in a year of weeks made on time, from the Thursday when one is missed', () => {
    const H = 3_600_000;
    const D = 24 * H;
    const RUN = 4 * H + 25 * 60_000;
    const firstSunday = Date.parse('2027-01-03T00:00:00Z');
    /** The latest statement at `t`: the latest Sunday whose week ended two days before a daily run at or before `t`. */
    const latestAt = (t) => {
      const run = Math.floor((t - RUN) / D) * D + RUN;
      const sunday = Math.floor((run - 2 * D - D - firstSunday) / (7 * D)) * 7 * D + firstSunday;
      return new Date(sunday).toISOString().slice(0, 10);
    };
    let late = 0;
    let hours = 0;
    for (let t = firstSunday + 3 * D + RUN; t < firstSunday + 52 * 7 * D; t += H) {
      const line = payoutLineOf({ through: latestAt(t), owedMicro: 50_000_000 }, false, t);
      hours += 1;
      if (!line.fresh) late += 1;
      // The Monday promised is the next one, from the statement due.
      assert.ok(line.nextOn !== null && new Date(line.nextOn).getUTCDay() === 1 && line.nextOn >= t - D && line.nextOn - t < 7 * D);
    }
    assert.ok(hours > 8_000);
    assert.equal(late, 0, `«late» for ${late} of ${hours} hours`);
    // The job missed the week of 10 January: the statement of the 3rd is the latest from Wednesday the 13th on.
    const missed = (t) => payoutLineOf({ through: '2027-01-03', owedMicro: 50_000_000 }, false, t);
    assert.equal(missed(Date.parse('2027-01-13T23:00:00Z')).fresh, true, 'the Wednesday: the day it is made in');
    assert.equal(missed(Date.parse('2027-01-14T00:00:00Z')).fresh, false, 'the Thursday: late');
    assert.equal(missed(Date.parse('2027-01-14T00:00:00Z')).nextOn, null, 'a late statement promises no Monday');
  });

  it('the desk says the day and the honest line, and no longer «Paid on Mondays»', () => {
    const desk = readFileSync(new URL('../../components/partners/PartnerDesk.tsx', import.meta.url), 'utf8');
    assert.match(desk, /payoutLineOf\(/);
    assert.match(desk, /desk\.payouts\.noStatement/);
    assert.match(desk, /desk\.payouts\.late/);
    const en = readFileSync(new URL('../../i18n/messages/en/partners.ts', import.meta.url), 'utf8');
    assert.match(en, /owed: 'To be paid: \{owed\}, by the statement to \{day\}'/);
    assert.doesNotMatch(en.slice(en.indexOf('  desk: {')), /Paid on Mondays/);
  });
});

// With the desk on, the cabinet returned before its link card, and «Share on X / Telegram / LinkedIn» with their place
// tags went with it: the table of places was left with no places. The desk carries them now.
describe('sharing from the desk', async () => {
  const { shareLinksOf } = await import('./share.ts');

  it('each link carries the place it goes, the post text with it', () => {
    const to = shareLinksOf('https://rxn.gg/r/nightdesk', 'Trade with me');
    assert.equal(new URL(to.x).searchParams.get('url'), 'https://rxn.gg/r/nightdesk?c=x');
    assert.equal(new URL(to.x).searchParams.get('text'), 'Trade with me');
    assert.equal(new URL(to.tg).searchParams.get('url'), 'https://rxn.gg/r/nightdesk?c=tg');
    assert.equal(new URL(to.li).searchParams.get('url'), 'https://rxn.gg/r/nightdesk?c=li');
    assert.equal(to.liLink, 'https://rxn.gg/r/nightdesk?c=li');
  });

  it('the desk and the board both show the share links', () => {
    const desk = readFileSync(new URL('../../components/partners/PartnerDesk.tsx', import.meta.url), 'utf8');
    const board = readFileSync(new URL('../../components/partners/Cabinet.tsx', import.meta.url), 'utf8');
    assert.match(desk, /<ShareLinks link=\{view\.partner!\.link\} \/>/);
    assert.match(board, /<ShareLinks link=\{partner\.link\} \/>/);
    assert.doesNotMatch(board, /x\.com\/intent/, 'one place makes the links');
  });
});
