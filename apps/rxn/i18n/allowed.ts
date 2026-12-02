/**
 * The Latin words a language may keep as English writes them: names, tickers, units, the words traders everywhere
 * use untranslated, and words a language spells the same. `i18n/check.ts` fails any other English left in a
 * language: a string equal to English's with a word not listed here, or — in a language with its own script — a Latin
 * word of four letters or more not listed here. Matched whole, as written.
 */
export const ALLOWED_WORDS: readonly string[] = [
  // RXN and the venues, chains, coins, wallets, apps and companies it names.
  'RXN', 'rxn', 'gg', 'rxn_gg', 'Hyperliquid', 'HyperEVM', 'HyperCore', 'HIP', 'USDC', 'USDT', 'USDH', 'UBTC', 'BTC', 'ETH', 'SOL', 'HYPE', 'XYZ', 'AGG',
  'Polymarket', 'Kalshi', 'Unit', 'Relay', 'Circle', 'Arbitrum', 'Ethereum', 'Polygon', 'Solana', 'Bitcoin', 'Base', 'Robinhood', 'Chain', 'Elysium', 'Uniswap', 'Taproot', 'EVM', 'EIP',
  'MetaMask', 'Rabby', 'Phantom', 'Solflare', 'Backpack', 'WalletConnect', 'Coinbase', 'Binance', 'Bybit', 'OKX',
  // The multisig wallet whose transaction the email wallet's window names, by its own name.
  'Safe',
  // The regulator a prediction venue's line names as its source: Ukraine's electronic communications regulator.
  'NKEK',
  // The market cap's sources: two coin lists and the US filings' system.
  'CoinGecko', 'CoinPaprika', 'SEC', 'EDGAR',
  'Telegram', 'Windows', 'Android', 'iOS', 'iPhone', 'iPad', 'Chrome', 'Safari', 'Edge', 'Firefox', 'Google', 'Apple', 'GitHub', 'Discord',
  'Twitter', 'LinkedIn', 'Dock', 'X',
  // The creator programme and the giveaway: the platforms a creator posts on and X's own label, by their names;
  // the draw's formula names its values as it computes them («seed:beacon:listHash:k»); the beacon's network and its
  // chain by their own names (drand's quicknet, run by the League of Entropy).
  'TikTok', 'YouTube', 'Shorts', 'Instagram', 'Paid', 'Partnership', 'seed', 'listHash', 'drand', 'quicknet', 'League', 'Entropy',
  // The blog's author, by its name («RXN Data Desk», as its page heads it).
  'Data', 'Desk', 'RSS', 'Anthropic', 'Claude', 'Code', 'Desktop', 'Cursor', 'ChatGPT', 'Windsurf', 'OpenClaw', 'REST', 'Vercel', 'Upstash', 'Seeker', 'Tauri', 'PWA',
  'NYSE', 'NASDAQ', 'Nasdaq', 'NVIDIA', 'Tesla', 'Ether', 'EUR', 'USD', 'WTI', 'OTHERS', 'TOTAL2', 'BTCD', 'CME', 'NVDA', 'TSLA', 'AAPL', 'MSFT', 'GOLD', 'SILVER', 'SPX', 'PURR', 'NFL', 'NBA', 'MLB', 'NHL', 'UFC', 'FIFA', 'CPI', 'FOMC',
  // Places and time.
  'UTC', 'GMT', 'ET', 'Chicago', 'Dubai', 'Hong', 'Kong', 'Sydney', 'Kyiv', 'London', 'Tokyo', 'Singapore', 'New', 'York',
  // Code and protocol words shown as they are typed.
  'API', 'MCP', 'JSON', 'json', 'CSV', 'HTTP', 'HTTPS', 'URL', 'SIWE', 'OpenAPI', 'Webhook', 'stdio', 'mcpServers', 'status', 'start', 'claude', 'mcp', 'add', 'npx', 'connect',
  // The API reference: the tools its code samples are written for, by their own names.
  'curl', 'TypeScript', 'Python',
  'Settings', 'Developer', 'Edit', 'Config',
  // A HIP-3 venue's page: the venue's list as Hyperliquid's API names it, and the file a badge is pasted into.
  'perpDexs', 'README',
  // A partner's widgets: the formats their code is copied in.
  'HTML', 'Markdown', 'Widget',
  // Trading words the glossary keeps in English where the exchanges do, and abbreviations.
  'PnL', 'ROE', 'TWAP', 'min', 'limit', 'pre', 'Liq', 'maker', 'taker', 'Chance', 'Volume', 'Layout', 'Mid', 'FX', 'Yes', 'Delete', 'Del', 'Crypto', 'Scalp', 'Scalping', 'Algo', 'Panic', 'Basis', 'Cross', 'Isolated', 'Deposit', 'Live', 'Trade', 'Mark', 'Coin', 'stop', 'Breakeven', 'breakeven', 'Drawdown', 'drawdown', 'Tx', 'tx', 'GTC', 'IOC', 'ALO', 'TP', 'SL', 'OI', 'DD', 'bps', 'bp', 'Long', 'Short', 'LONG', 'SHORT', 'Spot', 'Stop', 'Limit',
  'Market', 'Maker', 'Taker', 'Post', 'only', 'Take', 'profit', 'Stop-loss', 'loss', 'Trailing', 'Chase', 'Scale', 'Tick', 'Ticks', 'Ticket',
  // The order book's words traders keep in English: the cluster's delta, the price's ticks.
  'Delta', 'tick', 'ticks',
  // The clusters' cells and footer as terminals everywhere write them: «Bid×Ask», «Vol», and «ms».
  'Bid', 'Ask', 'Vol', 'ms',
  // The desk's navigation windows: «Ticker» as traders everywhere say it; French writes «Violet», «Orange» and
  // «Signal», Indonesian «Filter» and «Level» as English does.
  'Ticker', 'Violet', 'Orange', 'Signal', 'Filter', 'Level',
  // The desk's ready layout of one coin's whole screen, by the name terminals give a professional view.
  'Pro',
  // A key as the keyboard prints it (the Scalp desk's ladder, «Shift+click»; the pro order book's keys).
  'Shift', 'Ctrl', 'Enter', 'Esc', 'Backspace',
  // Versus — the name of the arena's weekly tab of people against agents, kept as Arena is.
  'Versus',
  // Daily Call — the name of the one question a day, kept as Versus is.
  'Daily', 'Call',
  // XP — the points of missions and levels, as games everywhere write them.
  'XP',
  // RXN Challenge — the name of the free challenge on Demo, kept as Daily Call is.
  'Challenge',
  // HLP — Hyperliquid's own vault, by the name the venue gives it (Earn).
  'HLP',
  // Hyperp — Hyperliquid's own name for a perp with no outside price, kept as the venue writes it.
  'Hyperp',
  // TradingView — the charting service whose alert a Signal bot takes, a name as Telegram is.
  'TradingView',
  // MoonPay — the card provider the deposit window opens, a name as Relay is.
  'MoonPay',
  // Earnings Guard — the name of RXN's bot before a company's report, kept as Guard is.
  'Earnings', 'Guard', 'Grid', 'Builder', 'builder', 'deployer', 'Pre', 'IPO', 'Pre-IPO', 'Trading', 'Demo', 'DEMO', 'Leverage', 'Margin', 'Futures', 'Funding',
  'Slippage', 'Spread', 'Exchange', 'Algos', 'Replay', 'Sortino', 'Sharpe', 'Brier', 'OHLC', 'RSI', 'MACD', 'EMA', 'SMA', 'VWAP', 'ATR', 'DCA',
  // Words some languages spell the same: one of them is the right word there.
  // The account's risk: Turkish says «Risk», Turkish and French say «Net».
  'Risk', 'Net',
  // Cashback on trades: Spanish, Portuguese, French and Indonesian say «Cashback», as their exchanges and banks do.
  'Cashback',
  // The notifications screen: «Push», as most languages name a notification from a closed app; French writes «Notifications» as English does.
  'Push', 'Notifications',
  // The trader journal: Spanish, French and Turkish say «Plan», Turkish «Trend».
  'Plan', 'Trend',
  // The leagues: French and Portuguese say «Bronze», French «Hyper», «Score» and «Profit».
  'Bronze', 'Hyper', 'Score', 'Profit',
  'Terminal', 'Total', 'No', 'Blog', 'Radar', 'Arena', 'Bot', 'Bots', 'pts', 'Legal', 'Contact', 'Cookie', 'Cookies', 'cookie', 'cookies', 'Commodities', 'Commodity', 'Web', 'App', 'Apps', 'Online', 'Wallet', 'Swap', 'Bridge', 'Staking',
  // …and French: words it spells as English does.
  // …and the API reference's: the screener and candles as traders name them, «Verdicts» and «Routes» as French writes them.
  'Screener', 'Candles', 'Verdicts', 'Routes',
  'Memes', 'Missions', 'Points', 'Positions', 'Position', 'Trades', 'Trader', 'trader', 'Agent', 'Agents', 'Indices', 'Menu', 'Questions', 'Question', 'Liquidation', 'Liquidations', 'Type', 'Direction', 'Token', 'Journal', 'Minutes', 'Max', 'Culture', 'Tech', 'Football', 'Mode', 'Stops', 'Budget', 'Auto', 'Route', 'Transaction', 'market', 'Source',
  // The desk's link colours and its pages, as French writes them.
  'Orange', 'Violet', 'Page',
  // Pro Desk v3 (protocol names, latency/volatility & orderflow terms; French writes «Port» as English does).
  'SOCKS5', 'RPC', 'RTT', 'NATR', 'Rust', 'Ping', 'Port', 'POC', 'DOM',
  // Terminal PRO v2 (order types & view/column labels kept as trading terms or identical in ES/FR).
  'Simple', 'Action',
];
