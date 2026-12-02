/**
 * rxn.gg/agents/connect: every word of «Connect an agent». The page's head is written by the server (closed, the
 * address sends to the docs); the rest rides to the browser only in a build that trades (`TRADING_NAMESPACES`). The wallet's own button is
 * the `wallet` words'.
 */
const connect = {
  metaTitle: 'Connect your own agent to Hyperliquid | RXN',
  metaDescription: 'Connect your own AI agent to your Hyperliquid account. Its key stays on your computer and can never withdraw; you set the most it may lose, the markets, the leverage and the days, and your agent’s program keeps to them. Remove its key on Hyperliquid any time.',
  eyebrow: 'Agents',
  title: 'Connect your agent',
  sub: 'Your agent trades on your Hyperliquid account; its program keeps to the limits you sign. Its key stays on your computer and can never withdraw.',

  agent: {
    title: 'Your agent',
    lead: 'Your agent makes its key on its own computer and prints a link to this page. Only the key’s address comes here.',
    label: 'Agent key address',
    placeholder: '0x… printed by your agent',
    use: 'Use this address',
    change: 'Change',
    empty: 'Paste the address your agent printed.',
    key: 'That is a private key — never paste it anywhere. Only the address goes here: 0x and 40 characters. Make your agent a new key.',
    keyInLink: 'This link carried a private key. Treat that key as exposed: make your agent a new one.',
    bad: 'That is not an address: 0x and 40 characters.',
    self: 'That is your wallet’s own address. Your agent needs a key of its own.',
    check: 'Check its last {n} characters against what your terminal printed:',
    mine: 'I made this key myself, on my own computer',
    warn: 'Your agent’s program keeps to the limits — Hyperliquid does not. Whoever holds a key you approve can trade this account without them: never approve an address someone sent you.',
    network: 'This link is for {network}; this site trades on {here}. Make the link again for {here}.',
  },

  wallet: {
    title: 'Your wallet',
    lead: 'The wallet of the Hyperliquid account your agent will trade.',
  },

  approve: {
    title: 'Approve the key',
    lead: 'On Hyperliquid’s API page: paste the address, give it any name but RXN — Claude, say — and authorize. Your wallet signs once.',
    open: 'Open Hyperliquid',
    copy: 'Copy address',
    copied: 'Copied',
    waiting: 'Waiting for Hyperliquid to list it…',
    check: 'Check again',
    done: 'Approved as «{name}» until {until}.',
    doneUnnamed: 'Approved, without a name, until {until}.',
    doneNoEnd: 'Approved as «{name}».',
    slots: 'Named keys on your account: {n} of {max}.',
    full: 'All {max} named keys are taken. On Hyperliquid, give this key the name of the one it replaces — or remove one below first.',
    rxnName: 'This key is approved under the name RXN — the terminal’s own key. It has replaced the terminal’s key, and turning trading on there would replace it in turn. On Hyperliquid, approve it again under another name.',
  },

  limits: {
    title: 'Its limits',
    loss: 'Most it may lose',
    other: 'Other',
    lossBad: 'From {min} to {max}.',
    markets: 'Markets',
    marketsHint: 'Up to {max}. Hyperliquid’s own perps.',
    leverage: 'Highest leverage',
    days: 'For',
    daysN: '{n, plural, one {# day} other {# days}}',
    summary: 'At most {loss} lost — more in a gap or an outage. It may hold up to {held}, at up to {lev}×, on {markets}, until {until}.',
    sign: 'Sign the limits',
    busy: 'Waiting for your wallet…',
    fine: 'Your wallet signs words: nothing moves, nothing costs.',
    needsApproval: 'Approve the key first: its limits end with its approval.',
    fromLink: 'Limits filled from the link — check each before you sign.',
    refused: 'Not taken from the link — not a choice here: {what, select, loss {most it may lose} leverage {highest leverage} markets {markets} other {days}}. Set to {value} instead.',
  },

  errors: {
    DECLINED: 'You declined in your wallet.',
    ACCOUNT: 'Another account is open in your wallet. Switch it to {account}.',
    CONTRACT_SIGNER: 'This wallet signs as a contract, and an agent would not accept it. Sign with the account’s own wallet.',
    WALLET: 'Your wallet did not answer. Try again.',
    RULES: 'These limits can’t be signed. Check them and try again.',
    READ: 'Hyperliquid did not answer. Trying again…',
  },

  done: {
    title: 'Give it to your agent',
    lead: 'Signed. Paste this where your agent runs: it checks the signature and saves it.',
    command: 'With RXN’s MCP server',
    code: 'The code',
    copy: 'Copy',
    copied: 'Copied',
    download: 'Download {file}',
    file: 'Or put the file at ~/.rxn/mandate.json on your agent’s computer.',
    again: 'Sign other limits',
  },

  list: {
    title: 'Keys on your account',
    lead: 'Every key that can trade for this account. None of them can withdraw.',
    empty: 'No keys yet.',
    connectFirst: 'Connect your wallet to see them.',
    unnamed: 'Without a name',
    mine: 'This agent',
    rxn: 'RXN in a browser',
    until: 'until {date}',
    noEnd: 'no end date',
    revoke: 'Remove on Hyperliquid',
    revokeHow: 'Remove it on Hyperliquid’s API page — its address is copied. Your wallet signs once; this list updates by itself.',
    rxnOff: 'Turn it off in the terminal.',
  },
};

export default connect;
