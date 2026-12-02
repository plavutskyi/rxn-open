/**
 * The dates the calendar knows, each from where it is published — read on 1.11.2026 and written here as published. A
 * date not here is not shown: the calendar never guesses one. Times are New York's (ET); `sessions.ts` turns them into
 * moments with the clock change.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type SourceId = 'nyse' | 'bls-cpi' | 'bls-jobs' | 'fomc' | 'nasdaq' | 'eia' | 'opec' | 'xyz';

/** Where each kind of date comes from — named under the «i». */
export const SOURCES: Readonly<Record<SourceId, Readonly<{ name: string; url: string }>>> = {
  nyse: { name: 'NYSE holiday and early-close calendar (NYSE Group, 23.12.2025)', url: 'https://www.nyse.com/markets/hours-calendars' },
  'bls-cpi': { name: 'BLS release schedule — Consumer Price Index', url: 'https://www.bls.gov/schedule/news_release/cpi.htm' },
  'bls-jobs': { name: 'BLS release schedule — The Employment Situation', url: 'https://www.bls.gov/schedule/news_release/empsit.htm' },
  fomc: { name: 'Federal Reserve — FOMC meeting calendar; statement at 2:00 p.m. ET', url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' },
  nasdaq: { name: 'Nasdaq earnings calendar (Zacks)', url: 'https://www.nasdaq.com/market-activity/earnings' },
  /* Oil: each source its own row, its official page. */
  eia: { name: 'U.S. EIA — Weekly Petroleum Status Report, release schedule', url: 'https://www.eia.gov/petroleum/supply/weekly/schedule.php' },
  opec: { name: 'OPEC — press releases: OPEC+ meetings', url: 'https://www.opec.org/opec_web/en/press_room/28.htm' },
  /* Stocks on XYZ at the weekend: who sets the price while the exchange is shut. */
  xyz: { name: 'trade.xyz — equities internal session hours', url: 'https://docs.trade.xyz/perpetuals/changelog/equities-internal-session-hours' },
};

/** NYSE's regular session, New York time. */
export const US_OPEN = '09:30';
export const US_CLOSE = '16:00';
/** An early close, New York time. */
export const US_EARLY_CLOSE = '13:00';

/** Days the NYSE and Nasdaq are closed (NYSE Group, 23.12.2025), from November 2026. */
export const US_HOLIDAYS: readonly (readonly [date: string, name: string])[] = [
  ['2026-11-26', 'Thanksgiving Day'],
  ['2026-12-25', 'Christmas Day'],
  ['2027-01-01', 'New Year’s Day'],
  ['2027-01-18', 'Martin Luther King, Jr. Day'],
  ['2027-02-15', 'Washington’s Birthday'],
  ['2027-03-26', 'Good Friday'],
  ['2027-05-31', 'Memorial Day'],
  ['2027-06-18', 'Juneteenth (observed)'],
  ['2027-07-05', 'Independence Day (observed)'],
  ['2027-09-06', 'Labor Day'],
  ['2027-11-25', 'Thanksgiving Day'],
  ['2027-12-24', 'Christmas Day (observed)'],
  ['2028-01-17', 'Martin Luther King, Jr. Day'],
  ['2028-02-21', 'Washington’s Birthday'],
  ['2028-04-14', 'Good Friday'],
  ['2028-05-29', 'Memorial Day'],
  ['2028-06-19', 'Juneteenth'],
  ['2028-07-04', 'Independence Day'],
  ['2028-09-04', 'Labor Day'],
  ['2028-11-23', 'Thanksgiving Day'],
  ['2028-12-25', 'Christmas Day'],
];

/** Days the NYSE closes at 1:00 p.m. ET (NYSE Group, 23.12.2025). */
export const US_EARLY_CLOSES: readonly (readonly [date: string, name: string])[] = [
  ['2026-11-27', 'Day after Thanksgiving'],
  ['2026-12-24', 'Christmas Eve'],
  ['2027-11-26', 'Day after Thanksgiving'],
  ['2028-07-03', 'Day before Independence Day'],
  ['2028-11-24', 'Day after Thanksgiving'],
];

/** The last year the calendars above cover: past it, the session is not known and not shown. */
export const US_CALENDAR_UNTIL = '2028-12-31';

export type MacroKind = 'cpi' | 'jobs' | 'fomc';

export type MacroDate = Readonly<{ kind: MacroKind; date: string; time: string; title: string; source: SourceId }>;

const cpi = (date: string, month: string): MacroDate => ({ kind: 'cpi', date, time: '08:30', title: `US CPI (${month})`, source: 'bls-cpi' });
const jobs = (date: string, month: string): MacroDate => ({ kind: 'jobs', date, time: '08:30', title: `US jobs report (${month})`, source: 'bls-jobs' });
const fomc = (date: string): MacroDate => ({ kind: 'fomc', date, time: '14:00', title: 'Fed rate decision', source: 'fomc' });

/**
 * US macro releases that move every market at once: CPI and the jobs report at 8:30 a.m. ET (BLS), the Fed's rate
 * decision on the last day of each FOMC meeting at 2:00 p.m. ET — each meeting tentative until confirmed at the one before.
 */
export const MACRO: readonly MacroDate[] = [
  jobs('2026-11-06', 'October'),
  cpi('2026-11-10', 'October'),
  jobs('2026-12-04', 'November'),
  fomc('2026-12-09'),
  cpi('2026-12-10', 'November'),
  jobs('2027-01-08', 'December'),
  cpi('2027-01-13', 'December'),
  fomc('2027-01-27'),
  jobs('2027-02-05', 'January'),
  cpi('2027-02-11', 'January'),
  jobs('2027-03-05', 'February'),
  cpi('2027-03-10', 'February'),
  fomc('2027-03-17'),
  jobs('2027-04-02', 'March'),
  cpi('2027-04-13', 'March'),
  fomc('2027-04-28'),
  jobs('2027-05-07', 'April'),
  cpi('2027-05-12', 'April'),
  jobs('2027-06-04', 'May'),
  fomc('2027-06-09'),
  cpi('2027-06-10', 'May'),
  jobs('2027-07-02', 'June'),
  cpi('2027-07-14', 'June'),
  fomc('2027-07-28'),
  jobs('2027-08-06', 'July'),
  cpi('2027-08-11', 'July'),
  jobs('2027-09-03', 'August'),
  cpi('2027-09-14', 'August'),
  fomc('2027-09-15'),
  jobs('2027-10-08', 'September'),
  cpi('2027-10-14', 'September'),
  fomc('2027-10-27'),
  jobs('2027-11-05', 'October'),
  cpi('2027-11-10', 'October'),
  jobs('2027-12-03', 'November'),
  fomc('2027-12-08'),
  cpi('2027-12-10', 'November'),
];

export type EnergyKind = 'eia' | 'opec';

export type EnergyDate = Readonly<{ kind: EnergyKind; date: string; time: string; title: string; source: SourceId }>;

/**
 * What moves oil on its own: the EIA's weekly report on US crude stocks (a release, New York time, from its
 * release schedule — a holiday moves it) and the OPEC+ meetings (a date and a time from OPEC's own press release). Only
 * for the oil markets (`events.ts`, `OIL_SYMBOLS`); metals follow the US releases above, as every class but crypto does.
 *
 * Written here as published, like every date above; a date not read from its source is not shown. The EIA's page, read
 * on 6.11.2026: Wednesday 10:30 but for the weeks it lists, of which 12.11.2026 (Veterans Day, Thursday 12:00) is the
 * last; it has no row for 2027 yet, so the list stops with 2026 and is read again then. OPEC's page answered 402 that
 * day: no OPEC+ date until it is read. A meeting whose page gives no time is not written.
 */
const eia = (date: string, time = '10:30'): EnergyDate => ({ kind: 'eia', date, time, title: 'EIA crude stocks', source: 'eia' });

export const ENERGY: readonly EnergyDate[] = [
  eia('2026-11-12', '12:00'),
  eia('2026-11-18'),
  eia('2026-11-25'),
  eia('2026-12-02'),
  eia('2026-12-09'),
  eia('2026-12-16'),
  eia('2026-12-23'),
  eia('2026-12-30'),
];

/**
 * trade.xyz's internal session for stocks, from its page in `SOURCES.xyz` as read on 6.11.2026: from Friday 20:00 to Sunday 20:05 New York time the stock's
 * own price is frozen, and its price on XYZ follows the trades on Hyperliquid alone (the oracle takes the book's impact
 * prices, an average over 30 minutes, within ±1/max leverage). Said on a weekend's card for a stock of that dex; what
 * other dexes do at the weekend, no source says here.
 */
export const XYZ_INTERNAL = { dex: 'xyz', from: { weekday: 5, time: '20:00' }, until: { weekday: 0, time: '20:05' }, source: 'xyz' } as const;
