/**
 * The connector's privacy policy and terms — what `/privacy` and `/terms` serve (`pages.ts`) and the connector directory
 * links to (README, «Privacy Policy»). Every sentence about data is what this server's code does; a change there changes
 * this text:
 *
 * - no account, no sign-in, no cookie: `http.ts` sets none and reads none;
 * - no request log: neither transport writes a request anywhere — the CLI's own notes go to stderr at start only;
 * - what is held in memory: a session's id and protocol version until an hour without use (`SESSION_IDLE_MS`, swept every
 *   minute), the pace counters at most two minutes (`rate.ts`), the shared public market lists (`market.ts`); with
 *   Elysium's reads on, their sources' public answers for seconds to ten minutes, keyed by the request
 *   (`apps/rxn/lib/reads/elysium/sources.ts`), and — served beyond this machine — each network address's share of those
 *   sources at most two minutes (`share.ts` `memoryShares`); a restart drops all of it;
 * - what leaves the server: Hyperliquid's public info API (`hl.ts`) — and with it the market or address a call names; with
 *   Elysium's reads on (`RXN_ELYSIUM_READS`, `tools/elysium.ts`), Elysium's public sources too — and with them the token's
 *   address a call names.
 *
 * English: the product's public texts are English. Relative imports only.
 */

export const LEGAL = {
  effective: '11 November 2026',
  operator: 'RXN (rxn.gg)',
  contact: 'support@rxn.gg',
  site: 'https://rxn.gg',
} as const;

export type Section = Readonly<{ heading: string; paragraphs?: readonly string[]; points?: readonly string[] }>;
export type LegalText = Readonly<{ title: string; intro: string; sections: readonly Section[] }>;

export const PRIVACY: LegalText = {
  title: 'RXN connector — privacy policy',
  intro: `This policy covers RXN’s MCP server — the connector that lets Claude and other AI assistants read live market data from Hyperliquid through RXN. It is operated by ${LEGAL.operator}. It says what the connector receives, what it does with it, what it keeps and for how long.`,
  sections: [
    {
      heading: 'No account',
      paragraphs: ['The connector needs no account, no sign-in, no e-mail and no password. It sets no cookies and builds no profile of you.'],
    },
    {
      heading: 'What the connector receives',
      points: [
        'The tool calls your assistant sends: the tool’s name and its arguments — a market name such as “BTC” or “xyz:TSLA”, an interval, numbers such as a stop price or an amount of dollars, and, if you ask about one, a public wallet address.',
        'The technical details of the connection: the network address the call comes from (when you use Claude, that is Anthropic’s servers, not your device) and the protocol headers.',
      ],
      paragraphs: [
        'It does not receive your conversation, your name, your e-mail, your files or your assistant’s memory — only the arguments of each call. Please do not put personal information into a tool’s arguments; the tools never ask for it.',
      ],
    },
    {
      heading: 'How it is used',
      paragraphs: [
        'Only to answer the call. To answer, the connector reads Hyperliquid’s public information API (api.hyperliquid.xyz) from RXN’s server: the market, the interval or the public address a call names is sent to Hyperliquid in that read, from RXN’s address, not yours. Hyperliquid’s own terms and privacy policy apply to what it receives. A wallet address on Hyperliquid is public: anyone can read its positions and history there.',
        'When the server runs with its Elysium tools, it also reads Elysium’s public data: GeckoTerminal (api.geckoterminal.com), DexScreener (api.dexscreener.com), DefiLlama (api.llama.fi) and an RPC of the Elysium chain. A token’s contract address a call names is sent to them in that read, from RXN’s server, not from you; their own terms and privacy policies apply to what they receive.',
        'The connector places no orders, signs nothing, holds no keys and moves no money.',
      ],
    },
    {
      heading: 'Sharing',
      paragraphs: ['Nothing is shared, sold or rented to anyone. There are no analytics, advertising or tracking services in the connector. The only third parties it talks to are Hyperliquid and, with the Elysium tools, Elysium’s public data sources, as described above.'],
    },
    {
      heading: 'What is kept, and for how long',
      points: [
        'The connector writes no log of calls and keeps no record of who sent them; of what they asked and what they were answered, it keeps only what is listed below.',
        'In memory only: a connection’s session identifier, erased once it has gone an hour unused; counters that pace calls (by session and by network address), erased at most two minutes after the last call; Hyperliquid’s public market lists, which hold nothing about you. With the Elysium tools: the public answers of their sources, kept from a few seconds to ten minutes under the request that asked them (a token’s contract address among them) and nothing about who asked; and, on a server open to the network, counters of each network address’s share of those sources, erased at most two minutes after its last call. A restart of the server erases all of it.',
        'The hosting provider that runs the server may keep ordinary access logs — the calling network address, the time and the path asked for — for security and to keep the service running, for no longer than 30 days.',
      ],
    },
    {
      heading: 'Children',
      paragraphs: ['The connector is for adults 18 and over and is not directed to children.'],
    },
    {
      heading: 'Changes',
      paragraphs: ['Any change to this policy is posted on this page with a new effective date.'],
    },
    {
      heading: 'Contact',
      paragraphs: [`Questions and requests: ${LEGAL.contact}. Security issues: report them privately through “Report a vulnerability” on the Security tab of RXN’s open code repository.`],
    },
  ],
};

export const TERMS: LegalText = {
  title: 'RXN connector — terms of use',
  intro: `These terms cover RXN’s MCP server — the connector that lets AI assistants read live market data from Hyperliquid through RXN — operated by ${LEGAL.operator}. By using the connector you agree to them; if you do not, do not use it.`,
  sections: [
    {
      heading: 'What the connector is',
      paragraphs: [
        'A read-only source of market information: markets, prices, order books, trades, candles, funding, open interest, spot and basis, any public account’s positions and risk, an event calendar, and calculators that size or quote an order before anyone places it.',
        'It does not place orders, sign anything, hold funds or keys, or move money. It is not an exchange, a broker, a custodian or an investment adviser. Hyperliquid is a decentralized exchange run by third parties; RXN does not control it.',
      ],
    },
    {
      heading: 'Not advice',
      paragraphs: [
        'Everything the connector returns — prices, rankings, sizes, quotes, liquidation prices, suggested leverage around events, flags on an account — is information, not financial, investment, legal or tax advice, and not a recommendation to trade. RXN makes no promise of profit.',
        'Perpetual futures are leveraged and high risk: a small move can liquidate a position and lose all of its margin. Only trade with money you can afford to lose, and decide for yourself.',
      ],
    },
    {
      heading: 'Accuracy',
      paragraphs: [
        'Data comes from Hyperliquid’s public API and can be delayed, incomplete or wrong; a list may be up to a minute old and says its age. Sizes, fees, liquidation prices and quotes are RXN’s estimates: what an exchange actually fills and charges decides.',
      ],
    },
    {
      heading: 'Fair use',
      paragraphs: [
        'Calls are paced — a connection and a network address get a number of calls a minute, and Hyperliquid’s own limits apply to RXN’s server. Do not try to get around the pace, overload the connector or Hyperliquid, or use the connector to break any law or manipulate a market.',
      ],
    },
    {
      heading: 'Eligibility',
      paragraphs: ['You must be 18 or older. It is your responsibility to make sure that trading perpetual futures, and using Hyperliquid, is lawful where you live.'],
    },
    {
      heading: 'Availability and liability',
      paragraphs: [
        'The connector is provided “as is” and “as available”, without warranties. RXN may change, pause or stop it at any time. To the fullest extent the law allows, RXN is not liable for losses from decisions made with its information, from trading, or from errors, delays or outages of the connector, Hyperliquid or any network. Nothing here limits liability that cannot be limited by law.',
      ],
    },
    {
      heading: 'Other terms',
      paragraphs: [`Hyperliquid’s terms apply to Hyperliquid, and your AI assistant’s terms to the assistant. Trading on rxn.gg is covered by RXN’s own terms there.`],
    },
    {
      heading: 'Changes and contact',
      paragraphs: [`Changes are posted on this page with a new effective date. Contact: ${LEGAL.contact}.`],
    },
  ],
};
