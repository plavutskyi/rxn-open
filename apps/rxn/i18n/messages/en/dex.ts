/**
 * Words of a HIP-3 venue's page, rxn.gg/dex/<name>, written whole by the server (lib/dex/pages.ts). Every
 * figure and name on it is Hyperliquid's or the venue's own; these words only say what each one is — never what a
 * venue is worth, and no campaign or agreement with a venue: those wait until they are switched on.
 * {venue}: the venue's full name as Hyperliquid lists it, «XYZ»; {dex}: its short name, «xyz».
 */
const dex = {
  // The page's title and description in a search result.
  title: '{venue} on Hyperliquid: HIP-3 markets, volume and open interest | RXN',
  description: 'Every market {venue} lists on Hyperliquid, live: price, 24h volume, open interest, funding, growth mode and the newest listings. Open any of them in the RXN terminal.',
  kicker: 'HIP-3 venue',
  // Under the name. {n}: its markets that trade now.
  sub: '{dex} · {n, plural, one {# market} other {# markets}} on Hyperliquid',
  line: 'Every market {venue} lists on Hyperliquid, live. Each one opens in the RXN terminal.',
  // The orange button: the venue's busiest market. {name}: its name.
  trade: 'Trade {name}',
  // A market's page links its venue's: beside «All markets».
  venueLink: 'All {venue} markets',
  stats: {
    volume: 'Volume, 24h',
    openInterest: 'Open interest',
    markets: 'Markets',
    growth: 'Growth mode',
    // Under the count of markets in growth mode. {n}: all its markets.
    growthOf: 'of {n, plural, one {# market} other {# markets}}',
  },
  // The «i» beside growth mode.
  terms: {
    aboutGrowth: 'About growth mode',
    growth: 'The venue sets it for each market. In growth mode Hyperliquid takes a tenth of its usual fee on that market.',
    // The «i» by the markets where most are in growth mode: only the exceptions carry a mark.
    marksStandard: 'Most of this venue’s markets are in growth mode: Hyperliquid takes a tenth of its usual fee there. The few at the standard fee are marked.',
  },
  markets: {
    title: 'Markets',
    trade: 'Trade',
    // For a screen reader: the row's button. {name}: the market's name.
    tradeAria: 'Trade {name} in the RXN terminal',
    growth: 'Growth',
    // The mark on a market at the standard fee, where most of the venue's are in growth mode.
    standard: 'Standard fee',
    new: 'New',
  },
  newest: {
    title: 'Newest listings',
    line: 'The last markets {venue} listed, by its own numbering. The day is their first daily candle on Hyperliquid.',
    // {day}: «3 Nov 2026».
    since: 'First traded {day}',
    unknown: 'First day not read yet',
  },
  hours: {
    title: 'Hours',
    always: 'Hyperliquid’s order books run 24/7, weekends included.',
    // {n}: the venue's markets that follow a stock listed in the US.
    stocks: '{n, plural, one {# market follows} other {# markets follow}} a US stock. Its exchange’s hours, now:',
    weekendPrices: 'While that exchange is closed, prices come from the order book.',
  },
  facts: {
    title: 'About {venue}',
    name: 'Short name',
    fullName: 'Full name',
    deployer: 'Deployer',
    oracleUpdater: 'Oracle updater',
    feeRecipient: 'Fee recipient',
    notSet: 'Not set',
    // The oracle updater the list leaves empty: Hyperliquid counts the deployer as the updater then (HIP-3 deploy).
    oracleDeployer: 'The deployer',
    oracleDeployerNote: 'No separate address is set, so Hyperliquid counts the deployer itself as the updater.',
    // Under the addresses: where they come from.
    source: 'As Hyperliquid’s list of venues gives them (perpDexs).',
    read: 'Read from Hyperliquid’s public API at {time}.',
    risk: 'Perpetual futures carry risk of loss. Not investment advice.',
  },
  // For the venue's own team: what RXN already offers anyone — only what the site's registry of features says is live.
  kit: {
    title: 'For {venue}’s own channels',
    // The line under the title names only what is live: both, the widgets alone, the partner link alone.
    line: 'Ready widgets of {venue}’s markets for a site, and links with a partner code for posts and bots.',
    lineWidgets: 'Ready widgets of {venue}’s markets for a site.',
    lineLink: 'Links with a partner code to {venue}’s markets, for posts and bots.',
    widgets: 'Widgets',
    card: 'Market card · {name}',
    button: 'Button · Trade {name} on RXN',
    badge: 'Badge for a README or a forum',
    // Under the code: it carries no partner code.
    noCode: 'This code leads to RXN without a partner code. Build it with yours in your cabinet.',
    // The same, while the partner program is not open: no cabinet to build it in.
    noCodeAlone: 'This code leads to RXN without a partner code.',
    link: 'Partner link',
    linkLine: 'Your code before any market of {venue}: the ticket opens on that market, and the traders the link brings count in your cabinet.',
    // The word in the link's place of a partner's code.
    codeWord: 'your-code',
    cabinet: 'Open your cabinet',
    docs: 'How widgets and partner links work',
    // The same link while the partner program is not open: the widgets alone.
    docsWidgets: 'How widgets work',
  },
  others: {
    title: 'Other HIP-3 venues',
    markets: '{n, plural, one {# market} other {# markets}}',
    all: 'All markets',
  },
  lost: {
    title: 'Not found | RXN',
    description: 'No HIP-3 venue trades on Hyperliquid at this address right now.',
    heading: 'Not trading',
    line: 'No HIP-3 venue trades on Hyperliquid at this address right now.',
    all: 'All markets',
    home: 'Home',
  },
};

export default dex;
