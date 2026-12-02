/**
 * Made-up answers of Hyperliquid's public reads for rxn.gg/earn, in the venue's own shapes — `vaultDetails`,
 * `validatorSummaries`, `userVaultEquities`, `delegatorSummary`, `delegations`, `delegatorRewards`, `allMids` and the
 * list of vaults its app reads — for the tests and for drawing the page where Hyperliquid cannot be reached. Every
 * figure is invented and every address is plainly no one's; the shapes follow the Python SDK's recorded answers and the
 * TypeScript SDK's types field for field.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const DAY = 86_400_000;

/** The made-up addresses: a run of one digit each. */
export const FIXTURE = {
  hlp: '0x1111111111111111111111111111111111111111',
  leader: '0x2222222222222222222222222222222222222222',
  person: '0x3333333333333333333333333333333333333333',
  vaults: ['0x4444444444444444444444444444444444444444', '0x5555555555555555555555555555555555555555', '0x6666666666666666666666666666666666666666', '0x7777777777777777777777777777777777777777', '0x8888888888888888888888888888888888888888', '0x9999999999999999999999999999999999999999'],
  validators: ['0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', '0xcccccccccccccccccccccccccccccccccccccccc', '0xdddddddddddddddddddddddddddddddddddddddd'],
} as const;

type Pair = [number, string];
type Window = { accountValueHistory: Pair[]; pnlHistory: Pair[]; vlm: string };

/** A window of `days` daily samples: the value grows by `flow` a day, the PnL line by `gain` a day with a wobble. */
function window(now: number, days: number, start: number, gain: number, flow: number, wobble: number): Window {
  const values: Pair[] = [];
  const pnls: Pair[] = [];
  let pnl = 0;
  for (let i = 0; i <= days; i += 1) {
    const at = now - (days - i) * DAY;
    if (i > 0) pnl += gain + wobble * Math.sin(i * 1.7);
    values.push([at, (start + i * flow + pnl).toFixed(6)]);
    pnls.push([at, pnl.toFixed(6)]);
  }
  return { accountValueHistory: values, pnlHistory: pnls, vlm: '0.0' };
}

/** A `portfolio` answer: the four windows the page reads, and the perps-only four it does not. */
function portfolio(now: number, start: number, gain: number, flow: number, wobble: number, ageDays: number): [string, Window][] {
  const month = window(now, 30, start, gain, flow, wobble);
  const week = window(now, 7, start + 23 * flow, gain, flow, wobble);
  const day = window(now, 1, start + 29 * flow, gain, flow, wobble);
  const all = window(now, ageDays, start - ageDays * flow, gain, flow, wobble);
  return [['day', day], ['week', week], ['month', month], ['allTime', all], ['perpDay', day], ['perpWeek', week], ['perpMonth', month], ['perpAllTime', all]];
}

type Follower = { user: string; vaultEquity: string; pnl: string; allTimePnl: string; daysFollowing: number; vaultEntryTime: number; lockupUntil: number };

/** A `vaultDetails` answer. */
export function vaultDetails(now: number, input: Readonly<{ address: string; name: string; start: number; gain: number; flow?: number; wobble?: number; ageDays?: number; relationship?: 'normal' | 'parent'; commission?: number; fraction?: number; follower?: Follower | null }>) {
  return {
    name: input.name,
    vaultAddress: input.address,
    leader: FIXTURE.leader,
    description: '',
    portfolio: portfolio(now, input.start, input.gain, input.flow ?? 0, input.wobble ?? 0, input.ageDays ?? 400),
    apr: 0,
    followerState: input.follower ?? null,
    leaderFraction: input.fraction ?? 0.1,
    leaderCommission: input.commission ?? 0.1,
    followers: [{ user: 'Leader', vaultEquity: '1000.0', pnl: '0.0', allTimePnl: '0.0', daysFollowing: 400, vaultEntryTime: now - 400 * DAY, lockupUntil: now - 399 * DAY }],
    maxDistributable: 0,
    maxWithdrawable: input.start,
    isClosed: false,
    relationship: { type: input.relationship ?? 'normal' },
    allowDeposits: true,
    alwaysCloseOnWithdraw: false,
  };
}

/** HLP: a big vault, a steady month. */
export const hlpDetails = (now: number, follower: Follower | null = null) =>
  vaultDetails(now, { address: FIXTURE.hlp, name: 'Hyperliquidity Provider (HLP)', start: 380_000_000, gain: 115_000, flow: 150_000, wobble: 260_000, relationship: 'parent', commission: 0, fraction: 0.001, follower });

/** Six traders' vaults: three good months, one flat, one losing, one too young to rank. */
export const traderDetails = (now: number) => [
  vaultDetails(now, { address: FIXTURE.vaults[0], name: 'Trend Desk', start: 4_200_000, gain: 3_600, wobble: 9_000 }),
  vaultDetails(now, { address: FIXTURE.vaults[1], name: 'Basis Carry', start: 12_500_000, gain: 3_200, wobble: 2_000 }),
  vaultDetails(now, { address: FIXTURE.vaults[2], name: 'Night Scalper', start: 860_000, gain: 900, wobble: 7_500 }),
  vaultDetails(now, { address: FIXTURE.vaults[3], name: 'Flat Book', start: 2_100_000, gain: 20, wobble: 600 }),
  vaultDetails(now, { address: FIXTURE.vaults[4], name: 'Momentum 5x', start: 1_400_000, gain: -5_000, wobble: 14_000 }),
  vaultDetails(now, { address: FIXTURE.vaults[5], name: 'New Kid', start: 900_000, gain: 2_000, ageDays: 12 }),
];

/** The list of vaults Hyperliquid's app reads: each with its summary. */
export const vaultList = (now: number) => [
  { apr: 0.1, pnls: [], summary: { name: 'Hyperliquidity Provider (HLP)', vaultAddress: FIXTURE.hlp, leader: FIXTURE.leader, tvl: '380000000.0', isClosed: false, relationship: { type: 'parent', data: { childAddresses: [] } }, createTimeMillis: now - 900 * DAY } },
  ...traderDetails(now).map((d) => ({ apr: 0, pnls: [], summary: { name: d.name, vaultAddress: d.vaultAddress, leader: FIXTURE.leader, tvl: d.maxWithdrawable.toFixed(1), isClosed: false, relationship: { type: 'normal' }, createTimeMillis: now - 400 * DAY } })),
  { apr: 0, pnls: [], summary: { name: 'Closed One', vaultAddress: '0x1212121212121212121212121212121212121212', leader: FIXTURE.leader, tvl: '9000000.0', isClosed: true, relationship: { type: 'normal' }, createTimeMillis: now - 400 * DAY } },
];

/** `validatorSummaries`: stake in HYPE × 1e8, commission as a decimal word. */
export const validatorSummaries = () =>
  [
    ['Made-up Validator A', 180_000_000, '0.04', false],
    ['Made-up Validator B', 120_000_000, '0.05', false],
    ['Made-up Validator C', 95_000_000, '0.07', false],
    ['Made-up Validator D', 25_000_000, '0.01', true],
  ].map(([name, hype, commission, jailed], i) => ({
    validator: FIXTURE.validators[i],
    signer: FIXTURE.validators[i],
    name,
    description: '',
    nRecentBlocks: 900,
    stake: (hype as number) * 100_000_000,
    isJailed: jailed,
    unjailableAfter: null,
    isActive: true,
    commission,
    stats: [['day', { uptimeFraction: '1.0', predictedApr: '0.021', nSamples: 24 }], ['week', { uptimeFraction: '0.999', predictedApr: '0.021', nSamples: 168 }], ['month', { uptimeFraction: '0.998', predictedApr: '0.021', nSamples: 720 }]],
  }));

/** A person with money in HLP and one trader's vault, and HYPE staked with one validator. */
export function personAnswers(now: number) {
  const hlpFollower: Follower = { user: FIXTURE.person, vaultEquity: '1500.0', pnl: '12.4', allTimePnl: '21.4', daysFollowing: 40, vaultEntryTime: now - 40 * DAY, lockupUntil: now - 36 * DAY };
  const vaultFollower: Follower = { user: FIXTURE.person, vaultEquity: '500.0', pnl: '-3.1', allTimePnl: '-3.1', daysFollowing: 0, vaultEntryTime: now - 3_600_000, lockupUntil: now + DAY - 3_600_000 };
  return {
    userVaultEquities: [
      { vaultAddress: FIXTURE.hlp, equity: '1500.0', lockedUntilTimestamp: now - 36 * DAY },
      { vaultAddress: FIXTURE.vaults[0], equity: '500.0', lockedUntilTimestamp: now + DAY - 3_600_000 },
    ],
    vaultDetails: { [FIXTURE.hlp]: hlpDetails(now, hlpFollower), [FIXTURE.vaults[0]]: { ...traderDetails(now)[0], followerState: vaultFollower } } as Record<string, unknown>,
    delegatorSummary: { delegated: '10.0', undelegated: '0.0', totalPendingWithdrawal: '0.0', nPendingWithdrawals: 0 },
    delegations: [{ validator: FIXTURE.validators[0], amount: '10.0', lockedUntilTimestamp: now - 5 * DAY }],
    delegatorRewards: [{ time: now - DAY, source: 'delegation', totalAmount: '0.012' }, { time: now - 2 * DAY, source: 'delegation', totalAmount: '0.011' }],
    allMids: { HYPE: '38.5', BTC: '91000.0' },
  };
}
