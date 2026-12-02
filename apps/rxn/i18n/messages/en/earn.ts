/**
 * rxn.gg/earn: every word the page says — the pools a person puts money into, their yield, lock and risk.
 * Honest words only: a yield is the past, never a promise; a loss is said as plainly as a gain; a button says what it
 * does. Pool names that are names (HLP) are written by the page, not here.
 */
const earn = {
  // The page's title and its preview.
  title: 'Earn',
  description: 'Put your money in Hyperliquid’s pools — HLP, staking HYPE, traders’ vaults — and see the yield, the lock and the risk before you deposit.',
  heading: 'Earn',
  lead: 'Put your money to work. See the yield, the lock and the risk before you deposit.',
  // The person's three tiles.
  deposits: 'Your deposits',
  earned: 'Earned',
  withdrawNow: 'Can withdraw now',
  withdrawNote: 'Vault money past its lock, and HYPE you can unstake. Unstaked HYPE reaches your balance 7 days later.',
  connectLine: 'Connect a wallet to see your deposits',
  readOnly: 'Read only: nothing is signed.',
  nothing: 'Nothing in Earn yet.',
  partial: 'Some of your figures could not be read now: these may be lower than they are.',
  mineFailed: 'Your deposits could not be read. Try again in a minute.',
  // The pools.
  pools: 'Pools',
  hyperliquid: 'Hyperliquid',
  open: 'Open',
  soon: 'Soon',
  hlpLine: 'Hyperliquid’s own vault. It makes markets and takes over liquidations.',
  stakeName: 'Stake HYPE',
  stakeLine: 'Back a validator that runs Hyperliquid. Rewards come in HYPE, and your stake’s dollar worth moves with HYPE’s price.',
  vaultsName: 'Trader vaults',
  vaultsLine: 'Vaults of Hyperliquid traders, with their real last 30 days — losses included.',
  yieldMonth: 'Last 30 days',
  yieldNow: 'Rate now',
  yieldMedian: 'Median · 30 days',
  // {value}: a share like «11.2%».
  perYear: '{value}/yr',
  // HLP's month at its pace over a year, beside the month itself. {value}: a share like «11.2%».
  pace: '≈ {value}/yr at that pace',
  // {gained}, {count}: whole numbers of trader vaults.
  gained: '{gained} of {count} gained',
  tvl: 'In the pool',
  validators: 'Validators',
  ranked: 'Listed',
  lock: 'Lock',
  unstake: 'Unstake',
  days: '{n, plural, one {# day} other {# days}}',
  // {word}: Low, Medium or High.
  risk: 'Risk: {word}',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  browse: 'Browse',
  notRead: 'Not read now',
  // The traders' vaults.
  traders: 'Trader vaults',
  tradersLine: 'The biggest open vaults with a month behind them, largest first: what depositors made or lost in 30 days, after the leader’s share.',
  vault: 'Vault',
  month: '30 days',
  fall: 'Deepest fall',
  inVault: 'In the vault',
  leaderShare: 'Leader’s own share',
  age: 'Age',
  view: 'View on Hyperliquid',
  noTraders: 'No trader’s vault clears the bar right now.',
  tradersUnread: 'Trader vaults could not be read now.',
  // How the figures are counted, behind a disclosure.
  how: 'How yield is counted',
  howVaults: 'HLP: its last 30 days, chained step by step — each step’s profit over the money in the vault at its start, so deposits never count as gains. Beside it, the same pace over a year (× 365 ÷ 30, no compounding): what the month would make if it repeated. Trader vaults: each one’s 30 days counted the same way, the leader’s 10% of profits already off, never turned into a year; the card shows the middle one and how many gained.',
  // {staked}: HYPE like «420M»; {rate}, {commission}: shares like «2.3%».
  howStake: 'Staking: Hyperliquid’s rate is 2.37% × √(400M ÷ HYPE staked). With {staked} HYPE staked that is {rate} a year, less a typical validator’s commission ({commission}).',
  // Staking's risk, beside its rate: the stake is HYPE, and leaving takes time.
  howStakeRisk: 'Your stake stays in HYPE: its dollar worth moves with HYPE’s price, and leaving takes 1 day off the validator and 7 days in the queue — at most 5 withdrawals can wait at once.',
  howLocks: 'Locks: you can withdraw from HLP 4 days after your latest deposit, and from a trader’s vault 1 day after it — each new deposit locks the whole amount again. A delegation stays with its validator at least 1 day; unstaked HYPE waits 7 days.',
  howPast: 'Past results, not a promise. A pool can lose money.',
  rules: 'Hyperliquid’s rules',
  // {time}: like «Nov 17, 14:20 UTC».
  readAt: 'Figures read {time}',
};

export default earn;
