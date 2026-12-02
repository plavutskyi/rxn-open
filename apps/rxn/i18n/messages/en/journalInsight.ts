/**
 * Where the money goes on rxn.gg/journal: where the money goes — filters over the page and the
 * trades as a spreadsheet, what costs the most and what breaking one's own rules cost, the trades cut by market, hour,
 * weekday, length and size, each week and day. Plain words a newcomer reads at a glance; every number is the engine's
 * (`engine/journal-insight.ts`), the words only name it. A loss is said as plainly as a profit, and nothing promises one.
 */
const journalInsight = {
  filters: {
    label: 'Filter the trades',
    coin: 'All markets',
    side: { all: 'Long and short', long: 'Long only', short: 'Short only' },
    result: { all: 'Profit and loss', win: 'In profit', loss: 'In loss' },
    plan: { all: 'With or without a plan', with: 'With a plan', without: 'Without a plan' },
    tag: 'Any reason',
    rules: { all: 'Rules kept or broken', kept: 'Rules kept', broken: 'Rules broken' },
    // {shown}: «23»; {count}: «61».
    shown: '{shown} of {count, plural, one {# trade} other {# trades}}',
    // {count}: «61».
    all: '{count, plural, one {# trade} other {# trades}}',
    clear: 'Clear filters',
    none: 'No trade matches these filters.',
  },
  export: 'Export CSV',
  // {count}: «23».
  exportHint: 'The {count, plural, one {# trade} other {# trades}} the filters show, as a spreadsheet: made in your browser, sent nowhere.',
  // {count}: «4».
  exportHintDay: 'The {count, plural, one {# trade} other {# trades}} of the day picked in the calendar, as a spreadsheet: made in your browser, sent nowhere.',
  views: { trades: 'Trades', details: 'Details', weeks: 'Days and weeks' },
  viewsLabel: 'View',
  leaks: {
    title: 'What costs you money',
    // {count}: «61».
    lead: 'From {count, plural, one {# trade} other {# trades}}, the costliest first. Each with the trades behind it.',
    // {count}: «12»; {from}: «30»; {need}: «18». The page's one word on how many trades its figures need.
    need: 'With {count, plural, one {# trade} other {# trades}} the figures say little yet: conclusions here start at {from} trades — {need, plural, one {# more to go} other {# more to go}}.',
    needAll: 'Or pick «All» above to count every trade read.',
    none: 'Nothing stands out: no group of 5 trades or more lost money and did worse than your average trade.',
    groups: { how: 'How you trade', when: 'When', what: 'What' },
    kinds: {
      afterLoss: 'Right after a loss',
      addedLoser: 'Adding to a losing trade',
      bigger: 'Larger than your usual size',
      noPlan: 'Trades without a plan',
    },
    explain: {
      afterLoss: 'Opened within 15 minutes of a losing trade.',
      addedLoser: 'You bought more below your entry, or sold more above it.',
      bigger: 'Over twice the size you usually trade.',
      noPlan: 'Opened without a plan in the ticket.',
      hour: 'Opened in this hour, your local time.',
      weekday: 'Opened on this day of the week.',
      coin: 'Trades of this market.',
      tag: 'Trades you marked with this reason.',
    },
    // {count}: «12»; {share}: «22%».
    trades: '{count, plural, one {# trade} other {# trades}} · {share} in profit',
    // {usd}: «+$96.40».
    without: 'Without them: {usd}',
  },
  breaks: {
    title: 'Breaking your own rules',
    // {usd}: «−$212.40»; {count}: «8».
    cost: '{usd} over {count, plural, one {# trade} other {# trades}}',
    // {usd}: «+$124.60».
    without: 'Without them: {usd}',
    none: 'Not one of these trades broke your plan, your stop or your rules.',
    unmeasured: 'Nothing to measure against yet: no plan, no stop and no rule over these trades.',
    // Someone else's account: its stops are measured, and any plan this device kept for it; «My rules» never.
    lookup: 'Not your account: its stops moved further count, and any plan this device kept for it. «My rules» count only on your own account.',
    // Demo keeps no plan: its stops alone are measured.
    demo: 'Demo keeps no plans: only stops moved further count here. Plans and «My rules» count on your live account.',
    asNow: 'Your plans and stops, and your rules as they stand now.',
    codes: {
      STOP_FURTHER: 'Stop moved further',
      PLAN_LOSS: 'Lost past the plan’s risk',
      PLAN_ADDED: 'Grew past the plan’s size',
      RULE_RISK: 'Lost past one trade’s risk',
      RULE_DAY: 'Opened after the day’s loss limit',
      RULE_WEEK: 'Opened after the week’s budget',
      RULE_PLAN_ONLY: 'No plan under «Plan only»',
    },
    // {what}: «Stop moved further»; {count}: «3».
    code: '{what}: {count}',
    mark: 'Rules broken',
  },
  details: {
    perTrade: 'Per trade on average',
    runs: 'Longest runs',
    // {wins}: «5»; {losses}: «7».
    runsValue: '{wins} in profit · {losses} in loss',
    held: 'Held: profit · loss',
    costs: 'Costs took',
    // {share}: «31%»; {price}: «$120.30».
    costsShare: '{share} of the {price} the price gave you',
    // {price}: «−$40.10».
    costsNoGain: 'Before costs the price gave {price}',
    // {hl}: «$41.20»; {app}: «$12.60»; {funding}: «−$3.10».
    costsSplit: 'Hyperliquid {hl} · app {app} · funding {funding}',
    // {fees}: «$4.20»; {funding}: «−$0.10».
    costsSplitDemo: 'Fees {fees} · funding {funding}',
    // {count}: «61».
    fundingAll: '{count, plural, one {Funding read for the trade} other {Funding read for all # trades}}',
    // {read}: «58»; {count}: «61».
    fundingPart: 'Funding read for {read} of {count, plural, one {# trade} other {# trades}}: the rest count after fees only, with funding as 0.',
    cuts: { coin: 'By market', side: 'Long and short', hour: 'By hour you opened', weekday: 'By weekday', length: 'How long you held', size: 'Size of the trade', tag: 'By reason' },
    cols: { trades: 'Trades', wins: 'In profit', result: 'Result', avg: 'Per trade' },
    hourHint: 'Your local time. Each bar: the result of the trades opened in that hour.',
    noTags: 'Mark reasons on a trade’s card to see them here.',
    // A step of a ladder. {to}: «1 min»; {from}: «$500».
    under: 'Under {to}',
    range: '{from} – {to}',
    over: 'Over {from}',
    units: { m: '{n} min', h: '{n} h', d: '{n} d' },
  },
  weeks: {
    // {from}: «Nov 24»; {to}: «Nov 30».
    range: '{from} – {to}',
    // {count}: «14».
    trades: '{count, plural, one {# trade} other {# trades}}',
    // {usd}: «$12.40».
    costs: 'costs {usd}',
    // {share}: «43%».
    wins: '{share} in profit',
    // {usd}: «−$71.30».
    vsPrev: '{usd} against the week before',
    part: 'The period starts inside this week: only part of it is here.',
    // {count}: «6»; {usd}: «+$31.00».
    withTrend: 'With the trend {count} · {usd}',
    againstTrend: 'against it {count} · {usd}',
    planKept: 'plan kept {count} · {usd}',
    planBroken: 'broken {count} · {usd}',
    // {count}: «3».
    breaks: '{count, plural, one {# broke your rules} other {# broke your rules}}',
    dayOpen: 'Show this day’s trades',
  },
};

export default journalInsight;
