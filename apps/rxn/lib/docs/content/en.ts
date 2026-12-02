/**
 * rxn.gg/docs in English — the source every translation keeps block for block (`lib/docs/model.ts`). Only what
 * rxn.gg does; what is switched off says so (`when`, `tone: 'off'`); every figure is `{name}` from `lib/docs/facts.ts`.
 * Honest words: nothing here promises a profit, a token or a payout that is not made.
 */

import type { DocsContent } from '../model.ts';

const docs: DocsContent = {
  intro: {
    title: 'Introduction',
    description: 'What RXN is: a pro terminal for every Hyperliquid market — crypto, stocks, indices, gold, oil and FX — where your money stays in your own account.',
    lead: 'RXN is a terminal for every Hyperliquid market — crypto, stocks, gold, FX — where your money stays in your own account.',
    blocks: [
      {
        steps: [
          { title: 'Look without a wallet', text: 'Every market, chart and book is live at [rxn.gg/trade](/trade).' },
          { title: 'Demo for free', text: '{practiceBalance} of play money on live prices, with the same ticket.' },
          { title: 'Trade from your account', text: 'Connect a wallet, deposit USDC, and RXN sends your orders.' },
        ],
      },
      {
        flow: [
          { title: 'Your wallet', text: 'Signs deposits and withdrawals. Only it can move money.' },
          { title: 'RXN', text: 'Sends your orders with a key that can trade and can never withdraw.' },
          { title: 'Your Hyperliquid account', text: 'Holds your money and positions, on chain.' },
        ],
        caption: 'RXN never receives your money: it lives in your own Hyperliquid account.',
      },
      { h2: 'What RXN is', id: 'what' },
      { p: 'One screen with the chart, the book, the ticket and your positions, plus what RXN adds on top of Hyperliquid.' },
      {
        shot: 'desk',
        caption: 'The terminal on one screen: the chart, the order book, the ticket and your positions; here every figure is greyed out.',
        alt: 'The RXN terminal at full width: the bar of sections, the chart with its tools, the order book, the ticket with Long, Short and the amount, and the positions table under the chart; every figure is a grey bar.',
      },
      {
        more: 'Everything in RXN',
        body: [
          { p: 'RXN is a website and an app — a terminal — that sends your orders to Hyperliquid, a decentralized exchange with its own order book.' },
          { p: 'You see the chart, the book, the ticket and your positions on one screen, with what RXN adds on top of Hyperliquid: **Guard** (an automatic stop before liquidation), the full cost of a trade before you click, Chase and a scalping desk, Demo on live prices, predictions from other venues through AGG, AI agents, bots within a budget you sign, and a cross-chain bridge. Each part of these docs says its state. [Product map](/docs/map).' },
          {
            ul: [
              '**Terminal** — chart, order book, ticket, positions and a screener of every market at [rxn.gg/trade](/trade).',
              '**Markets** — crypto, stocks, indices, pre-IPO, commodities such as gold and oil, and FX: every market Hyperliquid lists, from its own perps to markets other teams deploy on it (HIP-3).',
              '**Protection** — Guard on by default wherever a position can be liquidated, a cost check before every order, a consent step above {consentAbove} leverage.',
              '**Tools** — TWAP, Chase, Scale, trailing stops, TP/SL ladders, hotkeys and a scalping desk. [Tools](/docs/tools).',
              '**Automation** — bots and an autopilot that trade within a loss budget you sign. [Automation & bots](/docs/automation).',
              '**Predictions** — Hyperliquid’s outcome markets (HIP-4) and, through AGG, Polymarket and more, with {aggViewOnly} to view only. [Predictions](/docs/predictions).',
              '**Agents** — AI agents that trade your account within a budget you sign, and an MCP server for your own (early access). [Agents](/docs/agents), [For developers](/docs/developers).',
              '**Money in and out** — deposit from any chain, withdraw to any chain, swap and bridge at [rxn.gg/bridge](/bridge). [Account & money](/docs/account).',
              '**Season** — points, leaderboards and referrals. [Season & referrals](/docs/season).',
            ],
          },
        ],
      },
      { h2: 'Who it is for', id: 'who' },
      { p: 'For someone new to perps, for active traders and scalpers, and for builders of bots and AI agents.' },
      {
        more: 'What each of them gets',
        body: [
          {
            ul: [
              '**New to perps** — try everything with {practiceBalance} of Demo money on live prices, where at 1× and isolated you can lose what you put in and no more; the ticket shows your cost before you click; by default, Guard stands from the first trade wherever a position can be liquidated.',
              '**Active traders and scalpers** — a scalping desk with the book at Hyperliquid’s own tick, hotkeys, Chase and one-click trading.',
              '**Stock and commodity traders** — US stocks, indices, gold and oil keep trading at night and on weekends, when their home exchanges are closed.',
              '**Builders** — an MCP server (early access) and links that open a filled-in ticket, for your own bot or AI agent. [For developers](/docs/developers).',
              '**Partners** — a referral link that pays {partnerShare} of the RXN fee your traders pay, and {creatorShare} for creators of agents, win or lose.',
              '**Fees** — how RXN earns and what is live is in [For partners](/docs/partners).',
            ],
          },
        ],
      },
      { h2: 'Built on Hyperliquid', id: 'hyperliquid' },
      { p: 'An exchange on its own blockchain, where every order and fee is public. RXN is the screen in front of it.' },
      {
        more: 'Other venues, outcome markets and how RXN earns',
        body: [
          { p: 'Hyperliquid is a decentralized exchange that runs its own blockchain with a full order book: every order, fill, fee and liquidation is public on it. RXN is a front end to that exchange — it does not run a book of its own, does not take the other side of your trades and does not set prices.' },
          { p: 'Hyperliquid lets other teams deploy markets on it (**HIP-3**) — for example trade[XYZ] lists US stocks, indices and commodities. RXN reads every such venue live, so a new market appears in the terminal as soon as Hyperliquid lists it. Hyperliquid’s outcome markets (**HIP-4**) are in the Predictions tab.' },
          { p: 'RXN earns through Hyperliquid’s own **builder fee**: a small fee on orders sent through RXN, paid to RXN’s public address. You approve its ceiling once in your wallet. On bridges, swaps and AGG buys RXN’s fee is an app fee shown in the quote. [Fees](/docs/fees).' },
        ],
      },
      { h2: 'Where your money is', id: 'money' },
      { p: 'In **your own Hyperliquid account**, tied to your wallet address. RXN never receives it and cannot move it.' },
      { note: 'If rxn.gg is ever down, your positions stay on Hyperliquid: see and close them at app.hyperliquid.xyz.', tone: 'info' },
      {
        more: 'The key, and the one exception',
        body: [
          { p: 'Your money is in your own Hyperliquid account, which belongs to your wallet address. The one exception is predictions through AGG: that money sits in your AGG account, opened with the same wallet. [Predictions](/docs/predictions#agg).', when: '!aggSelf' },
          { p: 'Your money is in your own Hyperliquid account, which belongs to your wallet address. Predictions through AGG are paid from that account or your wallet too. Money already on an older AGG balance is spent first, while it covers the trade. [Predictions](/docs/predictions#agg).', when: 'aggSelf' },
          { p: 'To trade, you give RXN a **key** that Hyperliquid lets place, change and cancel orders — and refuses for any withdrawal or transfer. The key lives sealed in your browser, for {keyDays} days, and you can switch it off at any time. [Security & risks](/docs/security#key).' },
        ],
      },
      { h2: 'Find your way', id: 'map' },
      { p: 'Every feature of RXN, what works now and what is being built, is on the [product map](/docs/map).' },
      {
        cards: [
          { title: 'Getting started', text: 'From the first look to the first trade.', href: '/docs/start' },
          { title: 'Account & money', text: 'Deposit, withdraw, bridge and swap.', href: '/docs/account' },
          { title: 'Trading', text: 'Orders, leverage, liquidation and Guard.', href: '/docs/trading' },
          { title: 'Fees', text: 'Every fee, with examples in dollars.', href: '/docs/fees' },
          { title: 'Security & risks', text: 'What RXN can and can never do.', href: '/docs/security' },
          { title: 'FAQ & glossary', text: 'Short answers and every term.', href: '/docs/faq' },
        ],
      },
      { note: 'Perps use leverage: you can lose your margin fast, on cross margin more. RXN is software, not advice.', tone: 'warn' },
    ],
  },

  map: {
    title: 'Product map',
    description: 'Every feature of RXN with its state — live, early access, in Demo, being built or planned — and a link to its full description.',
    lead: 'Everything RXN is and will be, each feature with its state and a link to its full description.',
    blocks: [
      { note: 'Plans can change. There are no dates here; each state is read from the site this page is built into.', tone: 'info' },
      { scheme: 'states', labels: ['Works now', 'Early access', 'In Demo', 'Being built', 'Planned'], caption: 'How many features stand in each state on this site, counted from the same list as the map below.' },
      { h2: 'Works now', id: 'live' },
      { p: 'On rxn.gg today, for everyone.' },
      { map: 'live' },
      { h2: 'Early access', id: 'early' },
      { p: 'Open to the first people; how it works may still change.' },
      { map: 'early' },
      { h2: 'In Demo', id: 'practice' },
      { p: 'Works in Demo, with play money on live prices; live trading comes later.' },
      { map: 'practice' },
      { h2: 'Being built', id: 'building' },
      { p: 'Code written or in progress, not on rxn.gg yet. Each part says how it will work.' },
      { map: 'building' },
      { h2: 'Planned', id: 'planned' },
      { p: 'Described in full, so you can see where RXN is going; work has not started.' },
      { map: 'planned' },
    ],
  },

  start: {
    title: 'Getting started',
    description: 'From the first look to the first trade on RXN: practice with {practiceBalance}, connect a wallet, deposit, enable trading with the RXN key.',
    lead: 'You can look at every market without a wallet and practice without money; four steps take you to your first real trade.',
    blocks: [
      {
        steps: [
          { title: 'Demo', text: '{practiceBalance} of play money on live prices, under the same rules.' },
          { title: 'Connect and deposit', text: 'Any browser wallet; USDC from any chain into your Hyperliquid account.' },
          { title: 'Enable trading', text: 'Sign the RXN key once. By default, Guard stands wherever you can be liquidated.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'The terminal on a phone, in Demo: live prices, no wallet and no money needed.',
        alt: 'The RXN terminal on a phone in demo mode: the market, its price and the chart.',
      },
      { h2: 'Look without a wallet', id: 'look' },
      { p: 'Open [rxn.gg/trade](/trade): prices, charts, the book and the screener of every market are live without a wallet.' },
      {
        more: 'Markets and layouts',
        body: [{ p: 'The terminal opens on BTC. Pick any market from the search or the **Markets** tab: it lists every market of every Hyperliquid venue with the move over an hour and a day, volume, open interest (the size of all open positions), funding and the highest leverage. Three layouts — **Trade**, **Scalp** and **Research** — arrange the blocks for what you do; you can move, add and pop out blocks.' }],
      },
      { h2: 'Demo', id: 'practice' },
      { p: 'Play money on live prices, under the same rules as real trading. [Start practising](/trade?practice=1).' },
      { note: 'Demo opens on Hyperliquid’s own perps; stocks, gold and oil are not there yet.', tone: 'off' },
      {
        more: 'How Demo fills, replay and going live',
        body: [
          { p: 'Fills follow Hyperliquid’s rules — the book, the slippage, the fees ({hlTaker} taker and {hlMaker} maker plus RXN’s {feeStd}), funding every hour and liquidation. Positions and orders stay in this browser when you come back; what the market did while you were away happens to them as it would have.' },
          {
            ul: [
              '**Ticket** — Demo’s own: the amount as margin, size or risk, how it fills and Reduce-only (at the market in Demo).',
              '**Replay** — play yesterday again at ×1 to ×60 on a separate account, beside the live one.',
              '**Grid** — the grid bot runs in Demo. [Grid](/docs/tools#grid).',
              '**Live / Demo** — the switch in the header. Demo comes on only when you pick it, open a demo link or turn on **Start in Demo** in settings; a reload keeps the mode you were in, and a new visit opens Live — or Demo, with **Start in Demo**. Your demo account stays either way.',
            ],
          },
        ],
      },
      { h2: 'Five steps in Demo', id: 'path' },
      { p: 'New to futures? Five short steps in Demo take you from two buttons to a plan a bot can keep.' },
      { note: 'The Demo path is not switched on on this site yet.', tone: 'off', when: '!path' },
      {
        more: 'The five steps',
        body: [
          {
            ol: [
              '**First trade** — pick an amount, then **Long** or **Short**. Before you tap, the ticket shows the most you can lose and what you pay.',
              '**Stop** — set a stop on your position and see the price it closes at. Guard already stands wherever a position can be liquidated, before liquidation.',
              '**Exit** — close half, then the rest. Closing half fixes part of the result; the rest stays open.',
              '**Plan** — three lines: why you enter, where you are wrong and, if you want, where you take.',
              '**Bot** — start a bot in Demo: a bot from one sentence takes your plan with its stop, and its take if it has one; a grid starts in the ticket — on a phone, in Bots. Bots in Demo run while RXN is open. Then, when you are ready, connect a wallet.',
            ],
          },
          { p: 'Each step lights the part of the terminal it is about, and is marked done when you do it there. **Skip** leaves a step for later, the row of five brings any step back, and the cross closes the path for good. On a computer it is a card above the ticket, on a phone a sheet under the chart. It does not show on a device where a wallet has been connected. All of it is play money: no wallet and no order on Hyperliquid.' },
          { h3: 'Plan' },
          { p: 'Beside the plan’s three lines, the trend over 1 hour, 4 hours and a day: what the price did, not a forecast. Under them, what the stop costs if it is hit, fees included.' },
          {
            ul: [
              'With no stop on the position yet, «where you are wrong» starts at Guard’s price, just before liquidation, and follows it until you type your own: a new price when Guard moves, an empty field when you turn Guard off.',
              'The line under the field says whose price it is. Guard closes at the market there, ahead of liquidation, and a price that jumps can fill past it.',
              'Set your own stop closer: a stop beyond Guard’s price, nearer liquidation, is not kept, since the price reaches Guard before it.',
              '**Keep the plan** sets the stop on your open position, and the take only if you gave one.',
            ],
          },
        ],
      },
      { h2: 'Connect a wallet', id: 'wallet' },
      { p: 'Rabby, MetaMask, Coinbase Wallet or any browser wallet. Your Hyperliquid account is that wallet’s account.' },
      {
        more: 'On a phone',
        body: [
          { p: 'RXN works with the EVM wallets in your browser that announce themselves to the page. Your Hyperliquid account is the account of that wallet address — the same one you see at app.hyperliquid.xyz.' },
          {
            ul: [
              'On a phone, **Connect wallet** offers to open the page you are on inside your wallet app’s own browser — MetaMask, Coinbase, Trust or Bitget in one tap — where your wallet is and connects as on a computer.',
              'For any other wallet, copy the link there and paste it into the wallet’s browser. Your wallet only signs; it never gives RXN its key.',
            ],
          },
        ],
      },
      { h2: 'Deposit', id: 'deposit' },
      { p: 'Open **Deposit** in the account menu: send any token from any chain and it arrives as USDC. RXN takes no fee.' },
      {
        more: 'The ways in, and out again',
        body: [{ p: 'Open **Deposit** in the account menu or in the ticket: an account with no money sees four steps there — **Connect**, **Add money**, **Turn on trading**, **Trade** — with **Deposit** on the step it is on. Send any token from any chain and it arrives as USDC in your Hyperliquid account, or bridge USDC from Arbitrum the official way. [Deposit](/docs/account#deposit). Withdraw any time from the same menu — your wallet signs it. [Withdraw](/docs/account#withdraw).' }],
      },
      { h2: 'Enable trading', id: 'enable' },
      { p: 'Press **Enable trading** and sign the RXN key, which trades and can never withdraw, and the fee ceiling.' },
      {
        more: 'What you sign',
        body: [{ p: 'You sign the **RXN key**, valid for {keyDays} days ({keyDefault} unless you pick another), and once, the ceiling of RXN’s fee ({builderCeiling}). RXN charges less than that ceiling: {feeStd} on most orders. [The RXN key](/docs/security#key).' }, { p: 'On a standard account a quiet line under the button also offers **one balance**: your USDC then works on every USDC market, so no market reads $0 while your money lies elsewhere. It is optional and signed on its own: trading turns on without it. [Unified account](/docs/account#unified).', when: 'trading' }],
      },
      { h2: 'Your first trade', id: 'first' },
      { p: 'Type the amount and press **Long** or **Short**. A long at 1× has no liquidation price, so no automatic stop is placed.', when: 'simpleOpens' },
      { p: 'Type the amount and press **Long** or **Short**.', when: '!simpleOpens' },
      {
        more: 'Step by step, and how to close',
        body: [
          { p: 'On a new device [the simple ticket](/docs/trading#simple) opens first: one amount and two buttons, at 1× and isolated. On a short, Guard closes the position before liquidation, but a price that jumps — at an open, on news — can fill past it. **Pro** opens the full ticket, step by step:', when: 'simpleOpens' },
          {
            ol: [
              'Pick a market and **Long** (you gain if the price rises) or **Short** (you gain if it falls).',
              'Type **your money** in USDC — the margin; under it, in the same frame, the position it opens at your leverage and its coins. The menu at the field’s end takes the **position size** or **coins** instead.',
              'Set the **leverage** in the ticket’s head ({defaultLeverage} unless you choose; up to the market’s maximum on Hyperliquid, with one consent above {consentAbove}), and **Isolated** or **Cross** beside it.',
              'Read the line above the button: the liquidation price and the whole fee; the rest under **Details**.',
              'Press the button: it names your money and the position it opens. On a chart order you see a **Review** first. Your position appears below; if it can be liquidated, Guard stands on it by default.',
            ],
            when: 'ticket2',
          },
          {
            ol: [
              'Pick a market and **Long** (you gain if the price rises) or **Short** (you gain if it falls).',
              'Type the **margin** in USDC — the money you put up — or switch to size in coins, or to **Risk**: the most you are ready to lose at your stop.',
              'Set the **leverage** ({defaultLeverage} unless you choose; up to the market’s maximum on Hyperliquid, with one consent above {consentAbove}).',
              'Read the line above the button: liquidation price, cost, what you lose at the stop.',
              'Press the button. On a chart order you see a **Review** first. Your position appears below; if it can be liquidated, Guard stands on it by default.',
            ],
            when: '!ticket2',
          },
          { p: 'To close, press **Close** on the position (or half, or a share). **Panic** closes every position and cancels every order after one confirmation. [Trading](/docs/trading).' },
        ],
      },
      { h2: 'Switches in the ticket', id: 'switches' },
      { p: 'Long or Short and the amount; behind **More options**, the order type and switches that start off: TP, SL, breakeven, trailing, DCA.' },
      {
        more: 'What each switch does',
        body: [
          {
            ul: [
              '**Amount** — your own money, the margin; under it, in the same frame, the position it opens at your leverage and its coins. The unit’s menu takes the position’s size or coins instead — the trade stays the same — and remembers your choice on this device. 25 · 50 · 75 · 100% are shares of your available money.',
              '**The «i» beside the amount** — says the amount is your own money and the position is it times your leverage.',
              '**Take profit** — a price or a percent from your entry; up to 5 targets, each closing an equal part of what this order fills, set beside your other exits once it fills: none of yours is taken off. Several targets go with Market or Limit; a Stop entry carries one take profit.',
              '**Stop loss** — a price or a percent from your entry; it goes with the order. Switched on with no price, the order waits until you type one.',
              '**Move stop to breakeven** — when this trade’s profit reaches your percent, its own stop moves to its entry plus both fees; it needs a stop loss. The page moves it: it works while the page is open.',
              '**Trailing stop** — Hyperliquid’s own, set on what this order filled once it fills; no RXN fee. Under More, **Trailing stop** sets one on a position you already hold.',
              '**DCA orders** — 2 to 10 post-only orders a step apart against your entry, each the one before times your multiplier, laid as a Scale. Each carries your take profit and stop at its own size, the stop past the last order; the entry and every DCA order are checked against your rules and free margin before anything goes. With DCA: one take profit and a stop. Their fills pay RXN {feeAlgo}. The loss at the stop, the most you can lose, the liquidation price and Guard count the whole trade, every DCA order filled.',
              '**Reduce only** — the order can only make your position smaller; its amount is the position’s size, in dollars or coins.',
            ],
          },
          { p: 'Before the button: one line of the liquidation price and the whole fee, Hyperliquid’s and RXN’s, the rest behind Details; the button says both figures, your money and the position. Beside Market and Limit, More holds Scale, TWAP, Chase and Stop. What waits for a fill is set on that order’s own fill: if the trade closes first — by its stop, its take profit or your hand — nothing is set on a position you open later.' },
        ],
      },
      { h2: 'TWAP and trailing stop by RXN', id: 'own-algos' },
      { p: 'TWAP and Trailing can run on RXN instead of the exchange: each part is an ordinary order with RXN’s fee. It runs while this tab is open.' },
      { note: 'Not open on this site yet.', tone: 'off', when: '!ownAlgos' },
      {
        more: 'How RXN runs them',
        body: [{ p: 'Pick RXN under TWAP or Trailing in the ticket. A TWAP is cut into parts over its time: each part fills at once, no further from the middle of the book than your price limit; what a part could not fill is carried to the next ones, and the run stops at your loss limit.' }, { p: 'A trailing stop is an ordinary stop that RXN moves up behind the best price (down for a short): the new stop is placed before the old one comes off.' }, { p: 'Each order pays RXN {feeStd} ({feeGrowth} on a HIP-3 market in growth mode), as an order by hand does, and your limits check it as they check any order. Close the tab and a TWAP stops; the last stop stays where it is. Exchange runs them on Hyperliquid itself, with no RXN fee.' }, { p: 'A TWAP also stops when this tab cannot run it for two minutes (a computer asleep), when RXN pauses trading, or on Panic in any tab of this browser. An order whose answer was lost is looked up by its id before anything more is sent. If what it did cannot be learned within about a minute and a half, the run stops and says so: it never sends a part beside one that may have filled.' }, { p: 'Every order carries an expiry on Hyperliquid’s clock: one stuck on its way is refused, never filled late. The parts keep their times in a background tab too. A trailing stop that ends takes its extra stop off first; if it cannot, it says the stop still stands.' }],
      },
      { h2: 'Where RXN runs', id: 'apps' },
      { p: 'In any browser, as a web app and in the phone version today; Windows and the Telegram bot are in early access, Android is being built.', when: 'monitor' },
      { p: 'In any browser, as a web app and in the phone version today; Windows is in early access, Android and the Telegram bot are being built.', when: '!monitor' },
      {
        more: 'Each app and its state',
        body: [{ p: 'rxn.gg works in any browser, on a computer or a phone, and installs as a web app from [rxn.gg/apps](/apps). The phone version, the Android app for Seeker, the Windows app and the Telegram bot are described, each with its state, in [Phone & apps](/docs/apps).' }],
      },
      { h2: 'Today', id: 'today' },
      { p: 'rxn.gg/today: what to look at today, and your list for the day.' },
      { note: 'Not switched on yet.', tone: 'off', when: '!today' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**The market in one line** — BTC and its move, the share of markets rising, and the hottest funding with the side that pays it. When most markets rise and BTC does not fall (or the other way round), the market has one direction; otherwise it says there is none — be selective today.',
              '**Events** — today’s and tomorrow’s US inflation, jobs and Fed releases, crude reports and company earnings, in your own calendar: a time where the calendar has one, else before the US open, after its close or the day alone.',
              '**Worth a look today** — three to five markets across crypto, stocks, indices and commodities, ranked by the screener’s activity score (volume, move, funding, open interest, levels), with a few points for a market’s own event today and up to two places kept for a stock, an index or a commodity in play.',
              '**Why, and where it breaks** — one plain reason, the last 24 hours as a line, and where that situation is over: past the far edge of a level, or past the four hours’ low (high) after a big move — never nearer than the market’s noise. A reason with no direction shows the four hours’ range.',
              'Not a signal to buy or sell: **Details** shows the figures behind it.',
              '**The read holds still** — it is taken once the markets are in; prices, reasons and charts stay live, and the markets stay put until you press **Read again**.',
              '**Today’s list** — one to three markets, kept on this device: pinned with a ★ in the terminal and on the desk, one press from the chart.',
              '**My rules today** — your risk per trade, daily loss limit and Plan only, as you set them in My rules; **Edit** opens the same screen. Nothing new is enforced here.',
              '**Free** — no subscription; the data is Hyperliquid’s own.',
            ],
          },
        ],
      },
    ],
  },

  account: {
    title: 'Account & money',
    description: 'Deposit from any chain or from Arbitrum, withdraw to any chain, the unified Hyperliquid account, and swaps and bridges on rxn.gg/bridge with their fees.',
    lead: 'Your account is your own Hyperliquid account: RXN helps you fill it and empty it, and never holds the money on the way.',
    blocks: [
      {
        steps: [
          { title: 'Deposit', text: 'Any token from any chain arrives as USDC. RXN takes no fee.' },
          { title: 'Trade', text: 'That USDC is your margin. The ticket shows how much is free.' },
          { title: 'Withdraw', text: 'To any chain, any time. Your wallet signs it, never the RXN key.' },
        ],
      },
      {
        flow: [
          { title: 'Any chain, any token', text: 'Solana, Ethereum, Base, Arbitrum and many more.' },
          { title: 'Relay or Arbitrum', text: 'A route you see in full before you sign.' },
          { title: 'Your Hyperliquid account', text: 'USDC, ready as margin.' },
        ],
        caption: 'A deposit, end to end. A withdrawal takes the same road back, signed by your wallet.',
      },
      { h2: 'Your Hyperliquid account', id: 'hl-account' },
      { p: 'Every wallet has one account on Hyperliquid, and its USDC is your margin. [rxn.gg/portfolio](/portfolio) shows it all.' },
      {
        more: 'Balances on other venues',
        body: [{ p: 'On a unified account (most new ones) the same USDC is also the margin of HIP-3 venues that settle in USDC, such as trade[XYZ]. On a standard account each venue keeps its own USDC balance: the ticket says how much is where and moves it with one signature. A venue that settles in another token needs that token. The terminal shows your balance, what is free and what is held as margin, in the account menu and at [rxn.gg/portfolio](/portfolio) — every balance, position, order, trade, funding payment, deposit and withdrawal, read straight from Hyperliquid.' }],
      },
      { h2: 'Unified account', id: 'unified' },
      { p: 'Most new accounts are unified: one balance per token, and nothing to move between “spot” and “perps”.' },
      {
        more: 'How margin is counted',
        body: [{ p: 'On a **unified** account there is one spot balance per token, and the USDC in it is the margin for Hyperliquid’s perps and for HIP-3 venues that settle in USDC. What is free is the balance minus what open positions and orders hold. RXN reads which mode your account is in and counts margin the way Hyperliquid does.' }],
      },
      {
        more: 'On a standard account',
        when: 'trading',
        body: [
          { p: 'When a market’s own balance is empty and your USDC lies elsewhere, the ticket says how much is where and brings it in one signature. It works on every market: stocks, indices, gold and Hyperliquid’s own perps.' },
          { ul: ['**One balance** switches the whole account to unified, so there is nothing to move again. Hyperliquid recommends it for most people and limits it to {unifiedActions} actions a day, so stay on standard for high-volume bots. RXN never offers it to its builder address: Hyperliquid pays builder fees only on standard.', '**Move** sends any amount, or all of it, from your main account, spot or another venue to that market. Nothing else changes, and RXN takes no fee.'] },
          { p: 'Your wallet signs either one, and only when you press for it. The RXN key signs neither.' },
        ],
      },
      { h2: 'Deposit', id: 'deposit' },
      { p: 'Open **Deposit** in the account menu: any token from any network, or USDC from Arbitrum the official way.' },
      { note: 'Less than {arbitrumMin} sent to Hyperliquid’s bridge on Arbitrum is lost: Hyperliquid does not credit it.', tone: 'warn' },
      { note: 'Deposit from any chain through Relay is not switched on on this site.', tone: 'off', when: '!bridge' },
      {
        more: 'The two ways, their time and fees',
        body: [
          { scheme: 'money', labels: ['Your wallet on Arbitrum', 'Your Hyperliquid account', 'Deposit · {arbitrumMin}+ · about 1 min', 'Withdraw · {hlWithdrawFee} fee · about 5 min'], caption: 'The official way in both directions: your wallet signs each one, the withdrawal fee is Hyperliquid’s, and RXN takes nothing.' },
          { p: 'With a wallet connected, **Deposit** opens on one card. Money already in your Hyperliquid account: **Trade it here** turns on trading, with no deposit. Money in your wallet: RXN reads Arbitrum, Base, Ethereum, Solana and the other networks it serves, quotes the cheapest balance (USDC first) and offers **Move $100 and trade**, with the cost, the least that arrives, the time and the number of signatures shown before you press. Trading is turned on in the same flow, and the ticket opens with the money that arrived. Every other way is under **Other ways**.', when: 'bridge' },
          {
            when: 'bridge',
            table: {
              head: ['Way', 'From', 'What arrives', 'Time', 'Fees'],
              rows: [
                ['**Any network** (Relay)', 'Any token on any chain Relay serves — Solana, Ethereum, Base, Arbitrum, Robinhood Chain and many more', 'USDC in your Hyperliquid account', 'Usually seconds to minutes', 'RXN 0. Relay’s fee and the network fee are shown before you sign'],
                ['**Arbitrum · official**', 'USDC on Arbitrum', 'USDC in your Hyperliquid account', 'About a minute', 'RXN 0. Arbitrum gas in ETH. At least {arbitrumMin}'],
              ],
            },
          },
          { p: 'Through **Any network** you pick the chain and the token, type the amount and sign once (twice when a token needs an approval first). A solver pays the USDC into your account; if the order is not filled, it is refunded on the chain it came from. The first deposit to a new Hyperliquid account includes Hyperliquid’s own one-time activation of $1.', when: 'bridge' },
          { p: 'The window does not let you send less than {arbitrumMin} to Hyperliquid’s bridge on Arbitrum.' },
        ],
      },
      {
        more: 'From an exchange, and coins such as BTC',
        body: [
          { p: 'From an exchange, withdraw USDC to your wallet address on Arbitrum (or another chain), then deposit as above. Never send from an exchange straight to Hyperliquid’s bridge contract: Hyperliquid credits the sender, and the sender would be the exchange.' },
          { p: 'Native BTC, ETH, SOL and other coins can also come in through **Unit**, Hyperliquid’s asset layer, as UBTC, UETH, USOL on spot. RXN keeps that way in its code but shows the two ways above, which give you USDC — the margin — directly.' },
        ],
      },
      { h2: 'Email and card', id: 'email-card' },
      { p: 'No wallet? **Continue with email** opens one that is yours, and **Pay by card** buys USDC into it.' },
      { note: 'Signing in with an email and paying by card are not switched on on this site.', tone: 'off', when: '!privy' },
      {
        more: 'How it works and what it costs',
        body: [
          {
            ul: [
              '**Sign in** — type your email and the six digits from your inbox, or use Google. A wallet is made for you the first time and stays the same one. In RXN for Android only the email is offered.',
              '**The wallet is yours** — its key is kept sealed by Privy, never by RXN. It has no window of its own, so only what you just pressed for is signed quietly: RXN’s trading key, RXN’s fee and the card’s move. Anything else is shown in RXN’s own window first, with the amount and the recipient. **Export key** in the account shows the key, and with it the wallet opens in MetaMask or Rabby.',
              '**A second step** — your email opens the wallet, so whoever can read your inbox could open it too. Before money leaves the account, before trading is turned on in a browser and before the key is shown, RXN asks for a code from an authenticator app.',
              'RXN asks you to add it right after your first sign-in; until you do, no money comes into the wallet or leaves the account and the key is not shown. Withdrawals go to an address you type.',
              '**Pay by card** — pick an amount and MoonPay’s window opens: it shows its own fee and takes the card. On a first payment MoonPay checks your identity. The USDC reaches your wallet on Arbitrum in minutes. Where Meld is offered too, choose it above the amount to pay in dollars or euros: its window works the same way.',
              '**To your account, no gas** — when the USDC arrives, one button with the amount on it moves it: one signature, and it is on your Hyperliquid account in seconds. Nothing moves by itself. The cost is on screen before you pay: about a cent, or about $1.20 the first time, with Hyperliquid’s own $1 for a new account in it. RXN takes no fee. The card way is hidden where RXN is not offered; MoonPay decides which cards and countries it serves.',
            ],
          },
        ],
      },
      { h2: 'Withdraw', id: 'withdraw' },
      { p: 'Open **Withdraw** beside Deposit. Your wallet signs it; RXN cannot stop or hold a withdrawal.' },
      {
        more: 'The two ways, their time and fees',
        body: [
          { p: 'The window shows how much you can withdraw now: what open positions and orders hold as margin stays. Two tabs:', when: 'withdraw' },
          {
            when: 'withdraw',
            table: {
              head: ['Way', 'To', 'Time', 'Fees'],
              rows: [
                ['**Any network** (Relay)', 'Any chain and token Relay serves, to your own wallet or another address', 'Usually seconds to minutes', 'RXN {bridgeBridge} when USDC goes to USDC on another chain, {bridgeSwap} when the token changes. Relay’s and the network’s fees shown before you sign'],
                ['**Arbitrum · official**', 'USDC on Arbitrum, to the same wallet', 'About 5 minutes', 'Hyperliquid {hlWithdrawFee}. RXN 0'],
              ],
            },
          },
          { p: 'Your wallet signs the withdrawal itself — the RXN key cannot. If the amount is more than is free, the window says how much is free and that closing or reducing a position frees more.', when: 'withdraw' },
          { note: 'On a unified account Relay sees spot USDC as its own asset, so a USDC-to-USDC withdrawal can be quoted at the swap rate. The quote names RXN’s fee before you sign.', tone: 'info', when: 'withdraw' },
          { p: 'You can always withdraw at app.hyperliquid.xyz with the same wallet as well.' },
        ],
      },
      { h2: 'Bridge & swap', id: 'bridge' },
      { p: '[rxn.gg/bridge](/bridge) moves tokens between chains and into Hyperliquid, with every fee shown before you sign.', when: 'bridge' },
      { note: 'rxn.gg/bridge is not switched on on this site.', tone: 'off', when: '!bridge' },
      {
        when: 'bridge',
        more: 'Routes and RXN’s fee on each',
        body: [
          { p: 'Swap on one chain, bridge between chains, deposit into your Hyperliquid account or withdraw from it — on Relay’s routes, in RXN’s own window.' },
          {
            table: {
              head: ['Route', 'Example', 'RXN fee', 'On {exBridgeSize}'],
              rows: [
                ['Deposit to Hyperliquid', 'Any token → USDC in your account', '0', '$0'],
                ['Bridge — the same token to another chain', 'USDC on Base → USDC on Arbitrum', '{bridgeBridge}', '{exBridgeBridge}'],
                ['Swap — the token changes', 'ETH → USDC on Base; SOL → ETH', '{bridgeSwap}', '{exBridgeSwap}'],
              ],
            },
          },
          { p: 'Relay’s own fee, the network fees, the gas on the other chain, the price impact, the total cost and the least you will receive are shown line by line before you sign. Main chains first — Solana, Robinhood Chain, Hyperliquid, Ethereum, Base, Arbitrum — and every other chain Relay serves by search. **Your transfers** lists every order your wallet made on Relay, here or elsewhere: done, in progress, failed or refunded.' },
        ],
      },
      {
        more: 'What RXN checks before you sign',
        body: [
          { p: 'RXN takes nothing on Relay’s word. Before your wallet sees a step, RXN decodes it and refuses the whole route if any step does something it cannot read:' },
          {
            ul: [
              'an approval only for the amount, only to the next contract;',
              'a deposit into Relay’s depository of exactly the amount, with you as the depositor;',
              'a swap rebuilt byte for byte: Relay’s fee within its cap, the swap contract from 0x’s own registry, the least you receive at least the one shown, the output to you;',
              'on Solana, only Relay’s program or Jupiter, you as the only authority, no hidden platform fee, output to your own account, priority fee within 0.005 SOL;',
              'from Hyperliquid, exactly the amount to Relay’s depository;',
              'a Bitcoin address checked by its checksum; Relay’s contracts pinned in RXN’s code, never taken from Relay’s answer;',
              'price impact over 30% or a floor under 90% of what Relay says arrives — refused.',
            ],
          },
          { p: 'Limits: no swaps on a chain where 0x has no route (HyperEVM has bridges and deposits, no swaps); Bitcoin as a destination only; Tron, TON and XRP are not served.' },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'HYPE and USDC between Elysium, your Hyperliquid account and other chains on [rxn.gg/bridge](/bridge), through Relay.', when: 'bridgeElysium' },
      { note: 'Elysium on rxn.gg/bridge is being built and is not switched on on this site.', tone: 'off', when: '!bridgeElysium' },
      { note: 'Out of Elysium you see two prices before you sign: a fast route through Relay, and Elysium’s own bridge.', tone: 'warn', when: 'bridgeElysium' },
      {
        more: 'What Elysium is, the way out and RXN’s fee',
        body: [
          { p: 'Elysium is Kinetiq’s L2 on Hyperliquid, chain 99901, with HYPE as its gas. Vulcan Forged’s chain 1339 is also called Elysium: it is another chain.' },
          { p: 'Out of Elysium there are two ways, and the quote shows both before you sign. The fast one is Relay’s: a solver pays you on the other chain at once and takes its price for it — the quote’s own figure, with a yellow line when it is above {elysiumExitWarn}. A route to or from Elysium that would cost you more than {elysiumMaxLoss} is not offered. Elysium’s own bridge takes about {elysiumExitDays} days and takes no fee for speed; RXN does not send it for you.' },
          { p: 'RXN’s fee is the bridge’s: 0 into your Hyperliquid account, {bridgeBridge} when HYPE or USDC goes to the same token on another chain, {bridgeSwap} when the token changes. A swap on Elysium goes through 0x alone, its contract read from 0x’s own registry there; every step is checked before you sign, as on any chain.' },
        ],
      },
      { h2: 'Earn', id: 'earn' },
      { p: '[rxn.gg/earn](/earn): Hyperliquid’s pools — HLP, staking HYPE, traders’ vaults — each with its yield, lock and risk.', when: 'earn' },
      { note: 'rxn.gg/earn is not switched on on this site yet.', tone: 'off', when: '!earn' },
      { note: 'Deposits and stakes open on RXN after a check on testnet. Until then each pool’s button opens it on Hyperliquid.', tone: 'warn', when: 'earn' },
      {
        more: 'The pools, their locks and how the figures are counted',
        body: [
          {
            ul: [
              '**HLP** — Hyperliquid’s own vault: it makes markets and takes over liquidations. Its figure is its last 30 days as they were, with the same pace over a year beside it. You can withdraw 4 days after your latest deposit. Risk: Medium.',
              '**Stake HYPE** — back a validator for rewards in HYPE, at the rate Hyperliquid sets from the total staked, less the validator’s commission. Your stake stays in HYPE, so its dollar worth moves with HYPE’s price; leaving takes 1 day off the validator and 7 days in the queue, with at most 5 withdrawals waiting at once. Risk: Medium.',
              '**Trader vaults** — every open vault among the biggest with a month behind it, largest first, a loss shown as plainly as a gain: each one’s last 30 days for a depositor, the leader’s 10% of profits already off, never turned into a year. You can withdraw 1 day after your latest deposit. Risk: High.',
              '**One lock per vault** — each new deposit locks the whole amount in that vault again.',
            ],
          },
          { p: 'Your deposits, what they earned and what you can withdraw now are read from Hyperliquid’s public data for the connected address; nothing is signed. Past results, not a promise: a pool can lose money.' },
        ],
      },
    ],
  },

  trading: {
    title: 'Trading',
    description: 'Orders, the simple ticket, leverage up to the market’s maximum, margin, liquidation, Guard, funding, trading hours and weekends on RXN.',
    lead: 'One ticket for every Hyperliquid market: it shows the cost, the liquidation price and what you risk before you press the button.',
    blocks: [
      {
        steps: [
          { title: 'Pick a market and a side', text: '**Long** gains if the price rises, **Short** if it falls.' },
          { title: 'Type the amount', text: 'Your own money; the position it opens is under it. Leverage starts at {defaultLeverage}.' },
          { title: 'Read the line, then send', text: 'Above the button: liquidation price and fee; more under **Details**.' },
        ],
      },
      {
        shot: 'ticket2',
        caption: 'The ticket on BTC: Long or Short, your money, and the line above the button.',
        alt: 'The RXN ticket on BTC: isolated margin at 5× and the Guard switch, Long and Short, the trend over an hour, four hours and a day, $250 of your own money typed and under it, in the same frame, the position it opens at 5× with its coins, quick shares from 25 to 100%, More options, the line with the liquidation price and the fee, RXN’s part included, and the Long button with your money and the position.',
      },
      { h2: 'Hours and weekends', id: 'hours' },
      { p: 'Every market trades around the clock, US stocks too: their price keeps moving while New York is closed.' },
      { note: 'At the open a stock can jump past your stop. The stop then fills at the next price.', tone: 'warn' },
      {
        more: 'Exchange hours and the calendar of events',
        body: [
          { p: 'Perps on Hyperliquid trade around the clock, every day — US stocks and indices too, while the New York Stock Exchange is closed (it opens 09:30–16:00 New York time on weekdays). The terminal shows whether NYSE is open, its holidays and early closes.' },
          { p: 'The **calendar** beside the ticket lists what moves markets other than crypto: company earnings, US inflation (CPI) and jobs reports at 08:30 New York time, Federal Reserve decisions at 14:00. Before an event the ticket warns you and advises a lower leverage: {eventEarnings} through earnings, {eventMacro} through a macro report, {eventClosed} through a closed session. It is advice, not a forecast.' },
        ],
      },
      { h2: 'Orders', id: 'orders' },
      { p: '**Market** fills now, **Limit** waits at your price, **Stop** fires when the price reaches your trigger.' },
      {
        more: 'Every order type and three ways to size',
        body: [
          {
            table: {
              head: ['Order', 'What it does'],
              rows: [
                ['Market', 'Fills now at the best prices in the book, within {marketSlippage} of the middle price; what cannot fill there is cancelled.'],
                ['Limit', 'Waits at your price. **GTC** — until filled or cancelled; **IOC** — fills what it can now and cancels the rest; **Post-only** — only rests in the book, never takes (placed by you, it pays RXN nothing).'],
                ['Stop', 'Becomes a market order (or a limit) when the price reaches your trigger.'],
                ['TP / SL', 'Take profit and stop loss attached to the order, for the part that opens. With a position open on the market, the ticket also sets the position’s own TP/SL — on all of it or in parts, no new order.'],
                ['Reduce-only', 'Can only make your position smaller, never open or flip it.'],
              ],
            },
          },
          { p: 'Beside Market and Limit, **More** holds Scale, TWAP, Chase, Stop and a trailing stop on your position. [Tools](/docs/tools).', when: 'ticket2' },
          { p: '**Algo** holds Chase, Scale, a trailing stop and TWAP. [Tools](/docs/tools).', when: '!ticket2' },
          { p: 'You can size an order three ways: **Margin** (the USDC you put up, fees included), **Size** (in coins) or **Risk** (what you lose if your stop loss fills at its price — the ticket works out the size; a gap past the stop can cost more). Hyperliquid’s least order is {minOrder}.', when: '!ticket2' },
          { p: 'You type the amount three ways, from the menu at the field’s end: **My money** (the margin, the USDC you put up), **Position size** (your money times the leverage) or **Coins**. 25 · 50 · 75 · 100% are shares of your available money. Sizing by **Risk** stays in Demo’s ticket. Hyperliquid’s least order is {minOrder}.', when: 'ticket2' },
          { p: 'On a market that trades on several venues, a line under the amount says where entering your size costs the least, with the venues compared beside it. [Best venue](/docs/markets#venue).', when: 'venueLine' },
        ],
      },
      { h2: 'The simple ticket', id: 'simple' },
      { p: 'One field for the amount and two buttons: “Buy NVDA for $50”, at 1× and isolated.' },
      {
        more: 'How it works',
        body: [
          { p: 'On this site real money trades in the [new ticket](/docs/start#switches), and the simple ticket opens in Demo.', when: 'simpleDemo' },
          { note: 'The simple ticket is not switched on on this site.', tone: 'off', when: '!simple' },
          { p: 'For a first trade the full ticket asks too much. The simple ticket keeps one field — how much you put in — and two buttons, **Buy** and **Sell** (**Long** and **Short** on crypto), on a computer and on a phone.' },
          {
            ul: [
              '**Under the button, three lines** — how much you can lose, how much you will pay in fees, and whether the market’s home exchange is closed.',
              '**Safe by default** — leverage 1×, isolated margin, a market order within the usual slippage: the most you can lose is what you put in, with the fee to open.',
              '**Guard only where there is a liquidation** — A buy at 1× has no liquidation price, so no automatic stop is placed. A sell has one, near twice the entry price. On a sell, Guard closes the position before liquidation, but a price that jumps — at an open, on news — can fill past it. If you turned Guard off on that market, **Turn on** is one tap away.',
              '**Pro fields one tap away** — order type, leverage, TP/SL and size in coins open the full ticket; the numbers are the same in both.',
              '**For whom** — someone new to perps, and anyone who wants a stock at 1× as on a broker’s app.',
              '**A phone with no wallet** — in the two buttons’ place, **Try in Demo** first and **Connect wallet** under it; the amount and its lines stay above.',
            ],
          },
        ],
      },
      { h2: 'Smart order', id: 'smart' },
      { p: 'On the Market tab: three ways to fill one order — Passive, Balanced, Urgent — each with its full price before you press.' },
      {
        more: 'The three ways and what each costs',
        body: [
          {
            table: {
              head: ['Way', 'What it sends', 'Trade-off'],
              rows: [
                ['Passive', 'One post-only order at the best bid (the best ask to sell)', 'Hyperliquid’s maker fee; it waits and may never fill if the price moves away'],
                ['Balanced', 'Chase: post-only at the best price, following it up to {chaseCap} away; after {smartTake} seconds what is left goes at the market, never past that price', 'Maker fees while it rests, taker fees on what it takes; it runs while the page is open'],
                ['Urgent', 'A market order now, within {marketSlippage} of the mid', 'Fills now; the taker fee and the slippage'],
              ],
            },
          },
          { p: 'Each way is one button with its full price in dollars for the size you typed and the book of the moment; under the one you picked, one line says how sure it is to fill and RXN’s fee.' },
          {
            ul: [
              'Behind the “i” beside “How it fills”: the full price in basis points, the price it fills at, and Hyperliquid’s and RXN’s fees for each way.',
              'Balanced shows a range: from all of it resting at the best price to all of it taken at the end on the same book.',
              'When the book is too thin for the size, the button says so instead of a number. RXN’s rate on each way is the one in [Fees](/docs/fees).',
            ],
          },
          { p: 'Until you pick, the ticket sends a market order, as it always has; your pick stays on this device. Balanced is a chase, so it carries no TP/SL and no size by risk — for a chase with your own worst price and timing, use Chase in **More options**. It is a comparison, not advice: the book can move before an order fills.' },
        ],
      },
      { h2: 'Leverage and margin', id: 'leverage' },
      { p: 'Leverage multiplies your margin: {exMargin} at {exLeverage} holds a {exSize} position, and gains and losses grow with it.' },
      { scheme: 'leverage', labels: ['Your margin · {exMargin}', 'Your position · {exSize}', '{exLeverage} leverage'], caption: 'Each market has its own maximum. Above {consentAbove} the ticket asks for your consent once.' },
      {
        more: 'Isolated and cross margin',
        body: [
          { p: 'RXN offers each market’s own maximum on Hyperliquid; it starts at {defaultLeverage}, and above {consentAbove} the ticket asks you to tick “I understand” once.' },
          { p: 'In the ticket you type your own money, the margin; under it stand the position it opens and its coins. Under Hyperliquid’s least position, {minOrder}, the ticket says how much of your money opens one at your leverage.' },
          {
            ul: [
              '**Isolated** — the position risks only its own margin. You can add or take margin with ±. It is the default.',
              '**Cross** — the position draws on your whole account; one losing position can take the rest of the account with it.',
              'Some HIP-3 markets are isolated only. A position keeps the mode it was opened with.',
            ],
          },
        ],
      },
      { h2: 'Liquidation', id: 'liquidation' },
      { p: 'If losses eat your margin down to the maintenance level, Hyperliquid closes the position and the margin is lost.' },
      {
        more: 'How the liquidation price is set',
        body: [{ p: 'The maintenance margin is half of the initial margin at the market’s maximum leverage. When losses bring the margin down to it, Hyperliquid closes the position: that is **liquidation**. The ticket and the position show the liquidation price; on cross margin it is an estimate (≈), because it depends on the rest of the account. RXN warns you when a position has gone {riskWay} of the way to liquidation.' }],
      },
      { h2: 'Guard', id: 'guard' },
      { p: '**Guard** is a stop RXN places for you, {guardWay} of the way to liquidation: a losing trade closes with part of the margin left.' },
      { scheme: 'guard', labels: ['Entry', 'Guard · {guardWay} of the way', 'Liquidation'], caption: 'The price falls, Guard closes the position on its line, and what is left of the margin stays yours.' },
      { note: 'Guard is a stop order, not a guarantee: a fast market or a weekend open can jump past it.', tone: 'warn' },
      {
        more: 'Where Guard stands and how it follows you',
        body: [
          { p: 'When you open a position that can be liquidated, RXN places a reduce-only stop-market order on Hyperliquid for the whole position, {guardWay} of the way from your entry to your liquidation price, never nearer than {guardRoom} of the price to liquidation. If the price jumps past it, the position closes at the next price — or is liquidated.' },
          {
            ul: [
              'On by default, on every market. Switch it off for a market with one tap; your device remembers.',
              'It follows your position: when you add margin, change leverage or size, RXN moves it — while RXN is open with trading on.',
              'It is an order on Hyperliquid: it stays there even if you close RXN.',
              'Its fill pays RXN’s fee on a close ({feeStd}; {feeGrowth} on a growth-mode market). The history marks it “Closed by Guard”.',
            ],
          },
        ],
      },
      { h2: 'Daily account limit', id: 'day-limit' },
      { p: 'One limit a day for the whole account: loss, volume, leverage — for hands, algorithms, bots and agents.' },
      {
        more: 'What it stops and what it never stops',
        body: [
          {
            ul: [
              '**You set it once** — in the ticket, for this account on this device: the most it may lose in a day, the most it may trade, the highest leverage. Each part is optional.',
              '**One count** — closed trades, fees and funding of every fill since midnight on your device, whoever traded: you, an algorithm, the grid or your agent. An open position counts once it closes.',
              '**When it is reached** — nothing new opens until midnight, from the ticket, an algorithm, the grid or an agent. The ticket says why, and what is left before that.',
              '**A running Chase or Grid** — sees a reached limit up to {dayAlgoLag} seconds later than an order you send yourself.',
              '**A way out is never blocked** — closes, cancels, reduce-only orders, stops, Guard and Panic always go. Orders already resting are not cancelled for you.',
              '**Stricter at once, looser tomorrow** — a lower limit holds right away; a higher one, or off, from the next midnight.',
              '**Your agent** — the ticket gives one line for its configuration (`RXN_MCP_DAY_LIMIT`), and `get_mandate` shows what is left.',
              '**Its limits** — it is RXN’s rule, not Hyperliquid’s: an order placed in Hyperliquid’s own app with your wallet does not see it, and a gap can still cost more than the limit.',
            ],
          },
        ],
      },
      { h2: 'Funding', id: 'funding' },
      { p: 'Every hour longs pay shorts, or shorts pay longs. The ticket shows what your position would pay or get.' },
      {
        more: 'Why funding exists and when RXN warns',
        body: [{ p: 'Perps have no expiry; instead, every hour longs pay shorts or shorts pay longs a **funding** rate that keeps the perp near the price of the asset. The Funding block compares markets. RXN alerts you when funding against your position reaches {fundingAlert} an hour (about 88% a year).' }],
      },
      { h2: 'Confirmations and safety switches', id: 'confirm' },
      { p: 'The ticket refuses an order whose cost would take over {costShare} of the margin. **Panic** closes everything after one confirmation.' },
      {
        more: 'Every check and switch',
        body: [
          {
            ul: [
              '**The honest line** — above the button: liquidation price, cost, what you lose at the stop, and the all-in cost of the trade.',
              '**Cost check** — if fees both ways, the price impact and a day of funding would take over {costShare} of the margin, the ticket refuses and asks for lower leverage.',
              '**Review** — orders drafted on the chart open a review with “Fee · Liq · At risk” before they go.',
              '**One-click** — sends orders from the chart, the book or a key without a review, except the first order of a ticket filled from a link. Off again when you reload.',
              '**Settings** (the gear) — ask to confirm every open or close, and “hold to close all” for Panic.',
              '**Panic** — closes every position, cancels every order and stops every TWAP, after one confirmation.',
              '**A book far from the oracle** — when Hyperliquid refuses a close at the market because the price is too far from its oracle, the same close goes again as a reduce-only limit on the book, for a row’s **Close**, **Panic** and **Stop all and close bot positions**.',
            ],
          },
          { h3: 'A book far from the oracle' },
          { p: 'The line says what stays open until it fills.' },
          {
            ul: [
              'Only within 1 % of the mark: a book further off gets no limit, and the line says why. A close again replaces the limit left before — one on a position, never more than it.',
              'A copy closes the same way, its own coins only. The new limit is the larger of the two: a Close of 25 % after a Close of the whole keeps the whole, and the line says both sizes.',
              'In one tab, two closes on the same market take turns. Across tabs and windows each one reads the orders again right before its limit goes and sends none beside one already there: that narrows the gap but cannot close it, and Hyperliquid’s reduce-only flag still stops every fill at the position.',
              'While a copy’s own limit waits on the book, the copy sends no close at the market there: that limit comes off first, and the close goes once Hyperliquid has said what it filled.',
              'When no limit goes, **Stop all and close bot positions** says why: the book too far from the mark, the book not read, or the old limit not taken off. The agent’s night watch (MCP) replaces its own limit the same way.',
              '**Stop all and close bot positions** leaves a copy’s limit on the book: it is that copy’s close, and the line says it waits there. If that limit covers only part of the copy’s coins, the rest goes at the market; refused there too, one new limit takes its place for all of the copy’s coins, never more.',
              'If the orders cannot be read, nothing of a copy goes at the market, and the line says so. **Stop all** without the close leaves a copy’s limit on the book too, and says so.',
              'A copy’s limit gone from the book whose fills are not read yet keeps those coins from the market, and the line says so. A limit Hyperliquid says it never placed filled nothing.',
              'One Hyperliquid says filled, whose fills are not read within 10 minutes, counts as filled at its own price, and its fee comes once the fill is read: no trade is made up without Hyperliquid’s word.',
              'If the orders cannot be read again right before a new limit goes, it goes all the same and the line says so. A close that hangs holds its market for 30 seconds at most.',
            ],
          },
        ],
      },
    ],
  },

  markets: {
    title: 'Markets',
    description: 'Every market on RXN — crypto, US stocks, indices, pre-IPO, gold, oil, FX — spot beside perps, playbooks for earnings, the best venue, baskets and pairs.',
    lead: 'Every Hyperliquid market in one place, with tools to trade stocks, gold and FX around the clock.',
    blocks: [
      {
        steps: [
          { title: 'Find the market', text: 'Search by name, or browse a class: stocks, gold, FX, crypto.' },
          { title: 'Compare its venues', text: 'The same stock can trade on several venues.' },
          { title: 'Check the calendar', text: 'Earnings and closed sessions are marked before you trade.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid’s perps', text: 'BTC, ETH, SOL, HYPE and hundreds more.' },
          { title: 'Venues by other teams', text: 'Stocks, indices, gold, oil and FX, deployed by other teams.' },
          { title: 'One list in RXN', text: 'Each market with its venue, price source and hours.' },
        ],
        caption: 'A new market appears in RXN as soon as Hyperliquid lists it.',
      },
      { h2: 'Every market', id: 'classes' },
      { p: 'Crypto, US stocks, indices, pre-IPO, gold, oil, FX and rates, from every Hyperliquid venue, in one list.' },
      { note: 'A pre-IPO market has no exchange price: the venue’s own price source sets it.', tone: 'warn' },
      {
        more: 'Classes, venues and HIP-3',
        body: [
          {
            table: {
              head: ['Class', 'What', 'Where'],
              rows: [
                ['Crypto', 'BTC, ETH, SOL, HYPE and hundreds more', 'Hyperliquid’s own perps and HIP-3 venues'],
                ['Stocks', 'US companies such as NVDA, TSLA, AAPL', 'HIP-3 venues, e.g. trade[XYZ]'],
                ['Indices', 'S&P 500, Nasdaq 100 and others', 'HIP-3 venues'],
                ['Pre-IPO', 'Companies not yet listed on an exchange', 'HIP-3 venues'],
                ['Commodities', 'Gold, silver, oil and more', 'HIP-3 venues'],
                ['FX', 'Currency pairs such as EUR/USD', 'HIP-3 venues'],
                ['Rates', 'Interest-rate markets', 'HIP-3 venues'],
              ],
            },
          },
          { p: 'A HIP-3 market is deployed by a team other than Hyperliquid (a **venue**), with its own collateral, its own fee on top of Hyperliquid’s and its own price source. Where the same thing trades on several venues, RXN shows it once with each venue’s price. Every live market has a page at [rxn.gg/markets](/markets) from the minute its venue lists it. Hours and weekends: [Trading](/docs/trading#hours).' },
        ],
      },
      { h2: 'Pick a market', id: 'picker' },
      { p: 'The market’s name above the chart opens every market as a table: sort any column, see the market cap, star favourites.' },
      {
        more: 'Columns, sorting, size and sources',
        body: [
          {
            shot: 'picker',
            caption: 'Every market in one list over the chart: search, pick a class, sort any column, star the ones you watch.',
            alt: 'The RXN market list open over the chart: a search field, tabs for crypto, memes, stocks, indices, pre-IPO, commodities and FX, and columns for the price, the 24-hour change, market cap, volume, open interest and funding.',
          },
          {
            ul: [
              '**Columns** — price, the day’s move, market cap, volume, open interest and funding. Hide the ones you do not need; in a narrow window the ones on the right step out first.',
              '**Sorting** — press a column’s head: largest first, again for smallest first, a third time for the usual order by volume. A market without that figure stays at the bottom either way.',
              '**Market cap** — the live price times the supply in circulation. Crypto: CoinGecko, or CoinPaprika where CoinGecko has none. US stocks: shares outstanding, every class together, from the company’s latest 10-Q or 10-K at SEC EDGAR. HYPE and PURR where neither has them: Hyperliquid’s own ledger. Indices, commodities, FX, rates and funds show a dash: no source, no figure.',
              '**Size** — drag the window’s right edge, its foot or its corner; a double click brings back the usual size. RXN keeps the size on this device. On a phone the list takes the whole screen.',
              '**Keys** — type to search, ↑ ↓ to move, Enter to open, ← → for the groups, Esc to close.',
            ],
          },
        ],
      },
      { h2: 'Live prices', id: 'feed' },
      { p: 'Prices of every market on every Hyperliquid venue, about once a second, from one stream.' },
      {
        more: 'How RXN reads them',
        body: [
          { p: 'On this site one Hyperliquid stream carries the mark and mid price of every market on every venue and sends only what moved, about once a second. Each market’s day — volume, funding, open interest — comes for all venues in one message a minute.', when: 'oneFeed' },
          { p: 'Not switched on on this site yet: RXN asks each venue separately, so prices of markets off your chart arrive about every 12 seconds, and each venue’s list is read once a minute.', when: '!oneFeed' },
          { p: 'The market on your chart updates every second either way. With a wallet connected, the same connection carries your balance and positions on every venue. If a stream fails, RXN goes back to asking each venue by itself.' },
        ],
      },
      { h2: 'Playbooks for earnings and weekends', id: 'playbooks' },
      { p: 'Before earnings or a weekend, a card on your stock position says what can happen and what it would cost.' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**When** — on a HIP-3 position, before a company’s earnings, before the US market closes for a weekend or a holiday; only with a fresh date from a named source.',
              '**What it says** — what happens and when; what move would liquidate this position at its leverage; where Guard stands.',
              '**What you can do** — each a normal ticket with a review: lower the leverage, move the stop, hedge with an event where one exists, or leave it. None of them adds to the position.',
              '**After the event** — the card shows what happened: a gap or not, whether the stop filled and at what price.',
            ],
          },
          { note: 'A stop and Guard do not protect against a gap at the open: the price can jump past both.', tone: 'warn' },
        ],
      },
      { h2: 'News and events beside the chart', id: 'wire' },
      { p: 'One line over the chart: what is new on the market; a tap opens the feed.' },
      {
        more: 'What it shows',
        body: [
          {
            ul: [
              '**From the calendar** — a company’s earnings (Nasdaq), US CPI, jobs and Fed decisions (BLS, the Fed), oil’s EIA and OPEC+ dates and US market holidays (NYSE). Crypto has none, as on the calendar.',
              '**From Hyperliquid** — a market in its first {wireListing} days, funding past the highest or below the lowest of the settled week, and a stock’s or an index’s move past {wireMove} in a day on {wireVolume} traded.',
              '**From RXN** — an article of [rxn.gg/news](/news) about the market, and an SEC filing RXN’s editor read for it.',
              '**When** — the feed goes {wireBack} days back and {wireAhead} days ahead; the line shows what is due or happened within a day first.',
              '**The line, when nothing is fresh** — it quietly shows the next event ahead; none ahead — it is the door to the feed, **News and events** with how many facts it holds. The line never goes away, so the chart never moves; a source that did not answer is marked beside it.',
              '**Two ways to read it** — plain sentences, or a dense list with the exact time and the type. **All my positions** puts every market you hold in one feed. Each fact opens its source.',
              '**For agents** — the same facts through RXN’s MCP server (`get_market_wire`) and the REST route `/v1/markets/BTC/wire`.',
            ],
          },
          { note: 'Facts with their time and source: not advice and not a forecast.', tone: 'info' },
        ],
      },
      { h2: 'Chart levels', id: 'chart-levels' },
      { p: 'Where price turned back, trend lines, big orders.' },
      {
        more: 'How it works',
        body: [
          { note: 'Not switched on yet.', tone: 'off', when: '!levels' },
          {
            ul: [
              '**Levels** — a price where the market turned back at least twice on 1-hour, 4-hour or daily candles; the line says how many times. Turns at nearly the same price are one level. The chart shows the nearest two above and below the price.',
              '**Day high and low** — since 00:00 UTC, the day as Hyperliquid counts it.',
              '**Trend lines** — a sloped line through three turns that no close has crossed since. The chart does not draw slopes yet: it shows the line’s price now, with ↗ or ↘.',
              '**Big orders** — a level of the order book at least five times the usual one and worth a share of the day’s volume, within 5% of the price: its dollars, its distance and how long it has stood.',
              '**Thin markets** — with too few trades or too little history, the card says so and draws nothing.',
              '**Data** — Hyperliquid’s own candles and book, read by your browser; trading always goes first. Big orders come from the book of the market on your screen while its order book or ticket is open, twenty levels a side.',
              '**In the screener** — the pick Near a level at rxn.gg/screener: markets within {nearLevel} of a level, the nearest first, each chart with its level, distance and touches.',
              '**Screener data** — counted from each market’s hourly candles, the chart’s own; its 4-hour and daily candles are built from them, so daily levels reach back a month. RXN’s server reads them once an hour for every visitor; your browser reads only what the server has not read for it.',
            ],
          },
          { note: 'Where the price stopped before: not advice and not a forecast.', tone: 'info' },
        ],
      },
      { h2: 'Best venue for a market', id: 'venue' },
      { p: 'The same stock on several venues: the ticket says where entering costs the least.', when: 'venueLine' },
      { p: 'A ticket line that names the cheapest venue: not on this site’s ticket.', when: '!venueLine' },
      {
        more: 'What is compared',
        body: [
          {
            ul: [
              '**The entry, all in** — the same dollars entering at the market on each venue now, from one price, the oracle of the venue your ticket is on: spread and depth, Hyperliquid’s fee there (a HIP-3 venue’s share and growth mode included), RXN’s, and how far its price stands from that oracle. A book that cannot hold the size says “too thin”, never a number.',
              '**Funding and depth** — this hour’s funding for your side, said beside the verdict, and the dollars resting on the side your order takes within {marketSlippage} of the mid.',
              '**One line** — “Cheaper to enter on …” with how much less and why: a better price, a deeper book, lower fees or growth mode; or “Cheapest entry here”. Only the entry is compared; with Passive or Balanced picked, the verdict is still the market order’s, and your way is shown beside it.',
              '**Not compared** — a price more than {venueApart} away is another contract, and a venue that holds margin in another token, such as USDH, would leave yours idle: both are said as such, with no Switch.',
              '**You choose** — RXN never moves your order: Switch changes the market, and you review the order as usual. It is a comparison, not advice: books, fees and funding move.',
            ],
          },
        ],
      },
      { h2: 'Hyperliquid’s rules on a market', id: 'venue-rules' },
      { p: 'Some markets take isolated margin only; some venues limit who may trade. RXN reads it from Hyperliquid and tells you before you sign.' },
      {
        more: 'Hyperps, isolated-only markets and venues with a list',
        body: [
          {
            ul: [
              '**Hyperp** — a perp with no outside price: its oracle is an 8-hour average of its own mark price, so funding can run hard against a crowded side. XTEN is one: isolated margin only, up to 3×. Its market page carries the mark.',
              '**Isolated only** — on such a market cross margin is not offered. On a strictly isolated one, margin also stays in until the position closes.',
              '**HIP-3 venues** — a deployer opens cross margin market by market, so a venue’s page says on how many of its markets cross is open.',
              '**Venues with a list** — a deployer can admit only approved accounts, or set an account to reduce-only. Hyperliquid has this on testnet only for now.',
              '**A TWAP with a price limit** — a TWAP placed on Hyperliquid with a max or min price is no longer cancelled past it: it waits and goes on when the price comes back. The [night watch](/docs/agents#watch) counts what is left of it.',
            ],
          },
          { h3: 'Venues with a list' },
          { p: 'Where this build follows these rules, an order that may open — from the ticket, a TWAP, a bot, the grid or an agent — is checked before it is signed, and the ticket and an agent’s preview say the outcome before you send: one that only opens there is not sent, with the reason in one sentence; one against your position goes as reduce-only, and the part past it does not open.' },
          {
            ul: [
              'A close, Panic, the Guard and TP/SL only reduce: they are never checked or held.',
              'If the rules are not read within a moment, the order goes as written and Hyperliquid decides.',
              'In an action of several orders, such as a grid’s step, only the order that would open there is left out: the closes beside it go, and you are told which order did not go and why.',
            ],
          },
        ],
      },
      { h2: 'Baskets and pairs', id: 'baskets' },
      { p: 'Several markets in one ticket: a basket of stocks, or a long-short pair.' },
      {
        more: 'How it will work',
        body: [
          {
            ul: [
              '**One review** — each leg with its size, margin, fee and liquidation price, and the whole: what it costs and what it risks.',
              '**Signed together** — the legs go as separate orders, since each order on Hyperliquid carries one fee rate; if a leg fails, the ticket says which and offers to close the rest.',
              '**Margin on each venue** — on an account that is not unified, each HIP-3 venue holds its own USDC; the ticket checks each before you sign.',
              '**Its limit** — a stop on the ratio of a pair is not an order on the exchange: it is a Monitor rule or a two-leg bot.',
            ],
          },
        ],
      },
      { h2: 'Spot beside perps', id: 'spot' },
      { p: 'Beside the BTC, ETH, SOL and HYPE perps: the spot price, its book and the basis.' },
      {
        more: 'What the basis tells you',
        body: [{ p: 'Beside the perp you see the spot market’s price, its book and the **basis** — the gap between the two. The terminal flags when the basis moves away from its usual range.' }],
      },
      { h2: 'Spot ticket', id: 'spot-ticket' },
      { p: 'A market’s spot token itself, bought and sold with the same key.' },
      {
        more: 'How it works',
        body: [
          { p: '**Perp · Spot** over the ticket opens it.', when: '!spotLine' },
          { p: 'On this site it trades at rxn.gg/spot: the line **Spot …** at the foot of the ticket opens its pair.', when: 'spotLine' },
          { p: 'Market or limit, the amount in coins or in dollars. Before the button the ticket shows what you pay and get, Hyperliquid’s spot fee, RXN’s fee, the slippage and the full price.' }, { p: 'A spot order is paid in full from your spot balance: no leverage, no liquidation, no funding. A sale needs the token you hold; one for more than you hold is refused before anything is signed.' }, { p: 'RXN’s fee applies to sales only: {feeStd} on a sale that may take liquidity, 0 on post-only. A buy pays none: Hyperliquid’s builder codes do not apply to the buying side of spot, and cap a builder’s fee on spot at 1%.' }, { p: 'Your spot trades stand in [the portfolio](/docs/portfolio#history) beside your perps.' }],
      },
      { h2: 'Spot page', id: 'spot-page' },
      { p: 'rxn.gg/spot: pick a pair, buy or sell.' },
      {
        more: 'How it works',
        body: [{ p: 'Buy or Sell, Market or Limit, and 5 · 10 · 25 · 50 · 100% of what you hold — USDC for a buy, the token for a sale. What you get and the fee stand before the button, the rest behind Details. The order and its fees are the [spot ticket’s](/docs/markets#spot-ticket).' }],
      },
      { h2: 'Spot market', id: 'spot-market' },
      { p: 'rxn.gg/spot: pairs, chart, book.' },
      { note: 'Not switched on yet.', tone: 'off', when: '!spotPro' },
      {
        more: 'What it holds',
        body: [{ ul: ['**Pairs** — every spot pair in USDC that trades, by the name you know (BTC, not UBTC), with search, stars, price, 24h change and volume. Tabs: All, Favourites, Crypto, Memes, Stocks, New. The list opens from the pair’s name, in the same window as the perps terminal’s markets.', '**The pair** — its 24h high, low and volume, the basis to its perp and «Trade with leverage»; a Unit coin says so once, behind its «i».', '**Perpetuals · Spot** — two tabs at the end of the market’s row, the same on the terminal: one press opens this market on the other. The button beside them opens it in its own window for a second monitor; that window follows the market you pick in the first until you pick one there.', '**Chart and book** — the terminal’s chart on the pair’s own candles; fifteen levels a side with a price step, Total and the spread; a level clicked goes into the ticket as a limit that waits there — an ask as a sale, a bid as a buy; the trades beside it.', '**Ticket** — Buy or Sell, Limit or Market, USDC or the coin, 25 · 50 · 75 · 100%, every price on Hyperliquid’s own spot grid — a cheap coin to its last decimal; orders start at $10.', '**Under the minimum** — A size is cut to the coin’s lot, and a market order keeps room for the price to move; when either leaves dollars over $10 under the minimum, the ticket says which, and the least that goes through.', '**Before the button** — what you get, Hyperliquid’s fee (a fifth on a pair of two dollars, such as USDT0/USDC), RXN’s (on a sale only) and the full price. A limit typed through the book is said to fill at once — how many levels and at what average; without a live book nothing is sent.', '**Yours** — balances with value, average cost and result; open orders with Cancel; trades and orders as they ended, each order once; Perp ⇄ Spot in one press, or one line for a unified account; real BTC, ETH and SOL through Unit — each coin’s own deposit address with its minimum, and the way back to your own address.', '**Demo** — the same ticket on $10,000 of play money, kept on this device; nothing is sent. On a phone: the chart, two big buttons, then the book, the trades and yours as tabs.'] }],
      },
      { h2: 'Screener', id: 'screener' },
      { p: 'rxn.gg/screener: live charts, ranked by what moves.' },
      { note: 'Not switched on yet.', tone: 'off', when: '!screener' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Picks** — Gainers and Losers by the move over 24 hours; Volume burst — the last 5 minutes against the usual 5 minutes of the two hours before, from twice the usual; Volatility — the average range of the last 14 five-minute candles, in percent of the price; New — listed within 30 days; Favourites — your starred markets.',
              '**Filters** — the class (crypto, stocks, indices, commodities…), volume over 24 hours (from $1M at first), the move either way, trades over the day. A pick you like is saved as a tab of its own, on this device.',
              '**A chart** — 15-minute candles for Gainers, Losers and New (the whole day), 5-minute for a burst and volatility; 1 minute or an hour on request. Under it: volume, volatility and trades; a burst of twice the usual and more is marked. Tap a chart and the market opens in the terminal.',
              '**Data** — Hyperliquid’s own: a day of 5-minute candles for each market, then live. The charts on screen come first, several at once, read by RXN’s server while it has room, sparing your browser’s own limit at Hyperliquid. The rest fill in over a few minutes; a terminal or a desk in another tab always goes first.',
              '**Free** — no subscription: RXN earns only from trades.',
              '**Day Plan & AI Analyst** — four workspaces (Plan, Scalp, Smart Money, Bots), a Day Plan (★) shared with Terminal, Pro Desk and Phone, plus an AI Day Brief and four-block coin breakdown from live Hyperliquid data with zero trade advice.',
              '**Strategies, Backtest & Replay Trainer** — save versioned rules (v1.0 → v1.1), test them on real historical candles with fees and slippage, rehearse bar by bar on $10,000 demo equity, and open a pre-filled Grid or DCA draft in one click.',
              '**Alerts & server levels** — price and strategy alerts fire in the browser and forward to linked Telegram with a direct open link; Near a level reads from RXN’s server for instant loading.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium-hub' },
      { p: 'rxn.gg/elysium: new tokens with risk flags and a checked sale.', when: 'elysiumHub' },
      {
        more: 'What the flags say, how a swap is checked, how traders rank',
        body: [
          { note: 'Not switched on on this site yet.', tone: 'off', when: '!elysiumHub' },
          {
            ul: [
              '**New pool** — its pool was made under an hour ago (the pool’s age, not the token’s). **Low liquidity** — under $1,000 in its pool. **Top 10 hold X%** — the ten largest holders’ share, when the data source gives it; its pools and the burn address are counted among them, so it is not marked red.',
              '**Can mint** — its contract, or the one behind its proxy, has a mint function under one of its usual names: more of it can be made. **Upgradeable** — its code can be replaced. **Liquidity locked X%** — the share of its pool’s liquidity the data source says is locked; for how long is not read. What RXN could not read is marked **Not checked**, never «no flags».',
              '**Swap, checked** — before you buy, RXN quotes the route from your Hyperliquid account to the token and simulates a sale on Elysium itself: the token sent from its pool to a buyer, passed to another wallet and sold back into its pool, each step’s tax measured.',
              '**Leaderboard** — the swaps of Elysium’s busiest pools: each trader’s volume and trades, and what their round trips left — only tokens bought and sold back in the window, one window for every pool. Relay’s solver is not a trader, and a swap routed through two pools counts once.',
            ],
          },
          { p: 'Vaults, on-chain agents and perps from your Elysium balance are marked Soon: no figure stands for them until they work.' },
          { h3: 'Swap, checked' },
          {
            ul: [
              'Then it quotes selling it straight back and counts the whole round trip with the token’s tax and the gas in HYPE.',
              'A sale that fails or could not be simulated, a way back over the limit, or too little HYPE for the gas — the swap is not offered.',
              'You sign here, in your own wallet, and the price is quoted again first.',
            ],
          },
        ],
      },
    ],
  },

  tools: {
    title: 'Tools',
    description: 'TWAP, Chase, Scale, trailing stops, TP/SL ladders, hotkeys, the scalping desk with its price ladder, and the grid bot on RXN, each with its fee.',
    lead: 'Algorithms that place orders for you, a desk for the scalper and the grid bot, each with its fee shown before you send.',
    blocks: [
      {
        steps: [
          { title: 'Pick a tool in the ticket', text: 'Scale, TWAP, Chase and Trail sit beside Market and Limit.' },
          { title: 'Set the size and the range', text: 'The ticket shows RXN’s fee for that tool before you send.' },
          { title: 'Let it work, stop it any time', text: 'TWAP and Trail live on Hyperliquid; Chase runs while the page is open.' },
        ],
      },
      {
        shot: 'algo',
        caption: 'Chase in More options: a post-only order that follows the best price, up to the limit you set.',
        alt: 'The RXN ticket’s More options open on Chase: Market, Limit or Chase, the price limit, what happens to the rest — it rests, or goes at the market after 30 seconds, 2 or 10 minutes — and the line that it runs while the page is open.',
      },
      {
        more: 'Every tool and its RXN fee',
        body: [
          {
            table: {
              head: ['Tool', 'What it does', 'RXN fee'],
              rows: [
                ['TWAP', 'Hyperliquid’s own: one big order in slices over time', '0'],
                ['Chase', 'A post-only order that follows the best price', '{feeAlgo}'],
                ['Scale', 'A ladder of post-only orders over a price range', '{feeAlgo}'],
                ['Trailing stop', 'Hyperliquid’s own: a stop that follows the price', '0'],
                ['TP/SL ladder', 'Several take-profits and stops on one position', 'Close rate'],
                ['Flatten · Flip · Breakeven', 'One-key position tools', 'Order rate'],
                ['Grid', 'A bot that buys low and sells high between two prices', 'Maker + {feeAlgo}'],
              ],
            },
          },
        ],
      },
      { h2: 'TWAP', id: 'twap' },
      { p: 'One big order in slices over {twapMin} minutes to {twapMaxDays} days. It is Hyperliquid’s own, and RXN takes nothing on it.' },
      {
        more: 'Slices, size and fees',
        body: [{ p: 'TWAP splits one large order into slices over {twapMin} minutes to {twapMaxDays} days: a slice every 30 seconds, each at the market within 3%. It is Hyperliquid’s own algorithm, so it keeps running when you close RXN. Least size {twapMinUsd}. Each slice pays Hyperliquid’s taker fee; RXN takes nothing on TWAP.' }],
      },
      { h2: 'Chase', id: 'chase' },
      { p: 'A post-only order that moves with the best price, so you get in as a maker instead of paying to take.' },
      {
        more: 'Limits and the end of a chase',
        body: [{ p: 'Chase places a post-only order at the best price and moves it every second as the book moves. You can cap how far it may follow, and tell it to take the rest at the market after 30 seconds, 2 or 10 minutes. It runs while the page is open; up to 3 at a time. Its fills pay RXN {feeAlgo}.' }],
      },
      { h2: 'Scale', id: 'scale' },
      { p: 'A ladder of post-only orders between two prices, to build a position into a range.' },
      {
        more: 'How many orders, what size',
        body: [{ p: 'Scale lays a ladder of 3, 5 or 10 post-only orders (up to 50) between two prices, even or rising in size, each at least {minOrder}. Its fills pay RXN {feeAlgo}.' }],
      },
      { h2: 'Trailing stop', id: 'trailing' },
      { p: 'A stop that follows the price by your distance and closes the position when the price turns. No RXN fee.' },
      {
        more: 'How far it may trail',
        body: [{ p: 'The distance can be up to 50%. It closes the whole position. It is Hyperliquid’s own order, reduce-only, with no RXN fee.' }],
      },
      { h2: 'Position tools', id: 'position' },
      { p: 'Ladders of take-profits and stops, breakeven, flatten, flip and closing a share — each in one tap.' },
      {
        more: 'Each tool',
        body: [
          {
            ul: [
              '**TP/SL** — on the whole position or a ladder of up to 5 take-profits or stops, their shares adding to 100%; from the position’s row or straight from the ticket of its market (in Demo, on the whole position).',
              '**Breakeven** — moves the stop to your entry plus both fees.',
              '**Flatten** — stops chases, closes at the market, cancels the rest.',
              '**Flip** — one market order of twice the size: long becomes short.',
              '**Close a share** — 25%, 50% or 75% in one tap.',
            ],
          },
        ],
      },
      { h2: 'Scalp desk and hotkeys', id: 'scalp' },
      { p: 'The **Scalp desk** puts a scalper’s book in place of the usual one; hotkeys stay off until you turn them on.' },
      {
        more: 'The desk, every key and Scalp Guard',
        body: [
          { p: 'The desk shows the book at Hyperliquid’s own tick with trades at each price, the visible depth, a tape of large trades, and a chart of bars by trade count. Hotkeys send only with one-click:' },
          {
            table: {
              head: ['Key', 'Action'],
              rows: [
                ['B / S', 'Chase buy / chase sell'],
                ['C', 'Stop the chase'],
                ['F · R · E · H', 'Flatten · flip · breakeven · close half'],
                ['X', 'Cancel the market’s orders'],
                ['Shift B / Shift S', 'Market order on the scalp desk (refused if the book is older than 1 second)'],
                ['Shift C · Shift X', 'Close · cancel all'],
              ],
            },
          },
          { p: '**Scalp Guard** slows you down when it matters: at most 30 orders a minute, a 5-minute pause after 3 losses in a row, no order into a spread over 0.1%.' },
        ],
      },
      { h2: 'Price ladder', id: 'ladder' },
      { p: 'A ladder beside the Scalp chart: click a row for a limit of the ticket’s size.' },
      {
        more: 'How it works',
        body: [
          { p: 'The ladder (a DOM) lists every price at Hyperliquid’s tick with the size resting there. A click on a row’s buy or sell side drafts a limit at that price, of the size in the ticket: it opens a review, or sends at once with one-click; in Demo it trades the paper account.' },
          { p: 'While the ladder stands, the block beside it holds the full book and the trades, a tab each: it opens on the book and keeps the tab you choose.' },
          { p: 'Several markets side by side: [Several markets](/docs/tools#multi). How long a click takes, and keys at the best price: [Speed on the desk](/docs/tools#speed). The desk in the Windows app: [Phone & apps](/docs/apps#desktop).' },
        ],
      },
      { h2: 'Several markets', id: 'multi' },
      { p: 'Up to four pinned markets side by side, each with its own book and trades.' },
      {
        more: 'How it works',
        body: [
          { p: '**Pin** on a market’s head keeps it on the desk: pick another market above the chart and pin it too, up to four. Each has its own book at Hyperliquid’s tick, with the trades at each price, and its own tape. The list stays on this device, the same in every tab and window.' },
          { p: 'One market is **On chart**: the chart, its price ladder, the ticket and the hotkeys trade it. Click another market’s name, book or trades to bring it onto the chart — with one-click on, only its name or a double click do.' },
          {
            ul: [
              'An order then goes the usual way: the chart’s card, then a review, or at once with one-click; for a second after the switch, keys that open, close or cancel everything wait.',
              'In a market that is not on the chart, only Esc and the terminal’s cancel (exits kept) and stop-chase keys work, on the chart’s market; Shift X, which would take its stop and take-profit too, and keys that open or close do nothing there.',
            ],
          },
          { p: 'In the Windows app each desk window has its own market on the chart and the same pinned markets. Pinned books follow the live stream; while the tab is hidden, the pinned markets pause. A market Hyperliquid no longer lists keeps its name and Unpin only.' },
        ],
      },
      { h2: 'Speed on the desk', id: 'speed' },
      { p: 'Keys at the best bid or ask, and how long a click takes to reach Hyperliquid.' },
      {
        more: 'How it works',
        body: [
          { p: '**Q** buys at the best bid, **W** sells at the best ask: a post-only limit of the ticket’s size, at its leverage, without TP or SL. Post-only rests in the book or is cancelled; it never takes, so RXN charges no fee on it. Like every hotkey, it sends only with one-click on. Q and W come with a new set of keys; if your keys are already on, give them keys under **?** or press **Defaults**. In Demo the hotkeys are off: its ticket has none.' },
          { p: 'Over the Scalp desk’s book, **Click → Hyperliquid** shows how long your last new order took from the click or key that sent it to Hyperliquid’s answer, and the median of the last 20 in this tab.' },
          {
            ul: [
              'Timed: orders from the ticket, the chart, the ladder and the Q and W keys, and a chase’s first order.',
              'Not timed: closes, **Flip**, cancels, TP/SL, and an order if any other action leaves for Hyperliquid between the click and its answer (a chase’s move, the Guard, a close).',
              'Behind **i**: how much of it was here (checks, the account read, the signature) and how much to Hyperliquid and back.',
              'The figures stay in your browser. Demo orders stay on paper and are not measured.',
            ],
          },
          { p: 'Paying Hyperliquid to move a market order ahead: [Order priority](/docs/fees#priority).' },
        ],
      },
      { h2: 'Trading ladders', id: 'dom' },
      { p: 'Order books side by side on the Scalp desk: left button buys, right button sells.' },
      {
        more: 'Mouse, keys and guards',
        body: [
          { note: 'Not switched on on this site yet.', tone: 'off', when: '!dom' },
          {
            table: {
              head: ['On the ladder', 'Button = side (default)', 'Column = side'],
              rows: [
                ['Buy or sell', 'Left buys, right sells, anywhere on the row', 'Click the Buy or the Sell column'],
                ['Limit or market', 'Before the spread a post-only limit at that price; past it, at the market', 'A post-only limit; Shift+click at the market'],
                ['Cancel', 'The cross by your order, or the wheel on the row', 'Right click, the wheel, Delete or the cross'],
                ['V + click', 'A stop order: a buy above the best ask, a sell below the best bid', 'The same, its side by the column'],
                ['C + click', 'Take profit or stop loss on the whole position, by the side of the price', 'The same'],
                ['Drag', 'Your limit, take profit or stop loss moves to the row you let it go on', 'The same'],
              ],
            },
          },
          { p: 'Pick the school on your first visit to the desk, or later in its settings. Five working volumes stand over each ladder, keys 1–5, in dollars or in coins; double-click one to change it. Leverage and margin are the ticket’s, or your position’s own. A post-only limit pays RXN nothing; an order at the market and a stop pay the fee of a manual order.' },
          { p: 'Keys act on the ladder under the pointer: **T** and **Y** at the market, **A** and **S** at the best price, **F** closes, **X** cancels all, **Z** back to the price, **+** and **−** the step, **V** and **C** held with a click. Change them under **Keys** on the desk or under **?**. Keys the browser keeps — with Ctrl, Alt or Cmd, F1–F12, Space, Enter, Tab — are not offered.' },
          { p: 'Each ladder shows 40 rows and more on a 1080 screen, and its rows stand still under the pointer. Beside them is the tape: each taker order a circle at its price. Under them: how far the row is from the best price, and what the click would place, with its fee, liquidation and risk. At the foot: your position, its P&L in dollars, percent and ticks, and **Close**, **Reverse**, **Cancel all** and the Guard.' },
          { p: 'Clicks do not trade on a device until you turn on **Click trading**. Without one-click each order asks for a confirmation, and the confirmation checks the book again. A click never sends more than your limit for one click, $2,500 unless you change it.' },
          { p: 'The desk counts your address’s Hyperliquid requests — 10,000 and one for each dollar traded — and warns under 2,000; the last 200 are kept for closing. Nothing is placed or moved from a book older than a second, and one click sends one order.' },
          { p: 'Each ladder’s head says how old its best prices are and, beside them, how old its depth is: every ladder’s depth is read again every second or few. A press on your own order or mark never places one, and a drag let go off its ladder moves nothing. The foot’s dollars and percent are after fees; Close and Reverse say done only once your account reads so.' },
          { p: 'A quiet market whose top stands still stays live while the connection lives: its prices count from Hyperliquid’s last word, and C sets a take-profit or a stop-loss from live prices only.' },
          { p: '**Chart** folds the chart away; **Ticket** opens the full ticket. With several markets pinned, each has its own ladder, and a click trades that ladder’s market without moving the chart. In Demo the desk trades the paper account. Not on phones: the ladders are for a computer.' },
          { p: 'Every ladder is a window of its own: drag it by its head, stick it to the others, stretch it, take it to the whole screen or onto another monitor. **+ Ladder** in the desk’s row adds a ladder of any market; **Row** stands them in a row again; closing a ladder’s window unpins its market. A ladder out in a browser window of its own shows the book only: trade from the desk’s window.' },
        ],
      },
      { h2: 'Grid', id: 'grid' },
      { p: 'Lines between two prices with an order on each: a long grid buys at a line and sells one line up.' },
      { note: 'The live grid is not switched on on rxn.gg: it runs in Demo, on live prices without money.', tone: 'off', when: '!grid' },
      { note: 'On this site the grid also trades live, at most 2 grids: start one in **Bots**.', tone: 'info', when: 'grid' },
      {
        more: 'Lines, leverage and when it stops',
        body: [
          { p: 'A short grid does the opposite of a long one. You choose 3 to 41 lines, arithmetic or geometric spacing, any amount an order from Hyperliquid’s $10 minimum, and any whole leverage up to the market’s own maximum, isolated (2× until you pick).' },
          {
            ul: [
              'If that leverage puts a liquidation before its stop, the panel says so before you start: where the position is liquidated as the price runs through the range, after how many orders, and the stop’s price.',
              'Each fill adds its own margin, so a part of the grid is liquidated sooner than the whole would be; the stop would never fire, and the worst is the margin of those orders. A grid whose position is liquidated ends and takes its orders off.',
              'It stops itself at a loss budget, at a floor of free margin, or when you press **Stop grid**. When the price leaves the range, it moves the range: [Grid follows the price](/docs/tools#grid-follow).',
              'The result counts closed pairs, the open position at mark price, funding and every fee.',
            ],
          },
          { p: 'On a live account the grid waits for its test run on Hyperliquid and for being switched on.', when: '!grid' },
          { p: 'Live, the lines are post-only, closing orders reduce-only, and Guard stands on the position if it can be liquidated.', when: 'grid' },
        ],
      },
      { h2: 'Grid follows the price', id: 'grid-follow' },
      { p: 'Out of range, the grid moves the range to the new price by itself.' },
      {
        more: 'How it moves',
        body: [
          { p: 'In Demo the range follows the price. Live, the grid still stops past its range until a test run on Hyperliquid.', when: '!gridFollow' },
          { p: 'On this site the live grid follows the price too.', when: 'gridFollow' },
          { p: '**Out the far side** — a long grid above its range, a short one below. It holds nothing there: every pair closed on the way. If the price stays past the end for {gridPause} minutes, the grid takes its orders off and lays the range around the price: the same lines, spacing and width, the same dollars an order, the same largest position — or fewer orders, when what is left of the loss limit would not cover their worst case.' },
          { p: '**Out at the stop** — a long grid below its range, a short one above. The stop goes first, at once: the grid closes the position at the market, then takes its orders off. After {gridPause} minutes it lays a new range, only if the loss limit has something left and only from what is left: the new range holds fewer orders when its worst case would not fit. Nothing left, and the grid ends.' },
          { p: '**Against the saw** — a price that pokes past the end and comes back within the pause moves nothing. At most {gridPerDay} moves in 24 hours: at that limit the grid waits where it is and says until when, and the stop still goes at once.' },
          { p: '**Only its own** — the grid closes what it holds and no more. At its loss limit it closes what it holds too, then ends. Once it is flat after a close, a position you open on that market is yours: the grid stops and leaves it.' },
          { p: '**Every move is said** — in one sentence on the grid’s panel, and in its list of moves under **Details**: when, which way, whether the stop went first, the new range.' },
          { p: 'The rules are the same in Demo and live, and they run while RXN is open.' },
        ],
      },
      { h2: 'Request budget', id: 'budget' },
      { p: 'Hyperliquid caps the orders an address may send; RXN keeps a reserve so Guard and Panic always get through.' },
      {
        more: 'The numbers',
        body: [{ p: 'Hyperliquid allows one request per 1 USDC traded, plus 10,000, then one every 10 seconds. Algorithms spend that budget, so RXN keeps a reserve of 200 requests for Guard and Panic: a way out always has room.' }],
      },
    ],
  },

  portfolio: {
    title: 'Portfolio',
    description: 'Your portfolio on RXN: history and PnL from Hyperliquid’s fills, result cards, the fee meter, trade receipts, the algorithm journal and team workspaces.',
    lead: 'Everything your account did, read from Hyperliquid’s own fills: positions, history, fees, funding and results.',
    blocks: [
      {
        steps: [
          { title: 'Open your portfolio', text: 'At [rxn.gg/portfolio](/portfolio): every balance, position and trade.' },
          { title: 'See what you paid', text: 'Fees and funding beside your volume and your net result.' },
          { title: 'Share a result', text: 'A card of a trade or a period, dollar amounts hidden.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid', text: 'Every fill, fee and funding payment, on chain.' },
          { title: 'RXN reads it', text: 'Straight from the exchange, for your address.' },
          { title: 'Your portfolio', text: 'History, results and cards, in your browser.' },
        ],
        caption: 'Losses are shown the same way as gains.',
      },
      { h2: 'Positions and history', id: 'history' },
      { p: 'Value, PnL, positions, orders, trades, funding, deposits and withdrawals, read from Hyperliquid.' },
      {
        more: 'What is counted and how',
        body: [
          {
            shot: 'portfolio',
            caption: 'rxn.gg/portfolio for one address: its value and result over 30 days, your rules, and the room left before the first liquidation.',
            alt: 'The RXN portfolio page of a wallet: the account value, PnL, volume and deepest drawdown over 30 days, a chart of the value, the My rules line, and the Risk panel — how far BTC alone may move before the first liquidation, with the exposure, the net and the funding a day.',
          },
          { p: 'Everything at [rxn.gg/portfolio](/portfolio) is read from Hyperliquid for your wallet’s address: each trade with its fee, each funding payment, each deposit and withdrawal. PnL is the account’s change in value over the period, open positions included, deposits and withdrawals aside; the fee meter’s net result counts closed trades only. Volume is Hyperliquid’s own figure, the same wherever it is shown. The chart steps from one of Hyperliquid’s points to the next, with a scale and the value under your cursor or finger. No wallet yet: **View example** opens a made-up account, marked as one.' },
        ],
      },
      { h2: 'Share a result', id: 'share' },
      { p: '**Share** turns a position, a closed trade or a period into a card; dollar amounts stay hidden until you show them.' },
      {
        more: 'What the card shows',
        body: [{ p: 'A trade’s card shows the market, the side and the return in percent after fees; prices and dollar amounts only if you switch them on. A period’s card shows the result of the account, an algorithm or an agent over the dates you pick. Cards are drawn in your browser: RXN’s server never sees the trade.' }],
      },
      { h2: 'Trade replay', id: 'replay' },
      { p: 'Your closed trade, played on its chart at its own link. In [Portfolio](/portfolio) → Trades, press **Replay**.' },
      {
        more: 'What a replay shows and keeps',
        body: [
          {
            ul: [
              '**Read from Hyperliquid** — RXN’s server reads the trade’s fills, funding and orders itself: the replay is the real trade, not a picture of it. Hyperliquid keeps an account’s last 2,000 orders: for an older trade the page says its stop is not known.',
              '**Your wallet signs** that the trade is yours and what its link shows — words only: no transaction, no approval, no gas. A replay speaks in your name, so no one else can make one of your trades.',
              '**Your wallet is not named** unless you switch it on, and dollar amounts stay hidden too. But Hyperliquid’s fills are public: anyone can find the wallet from the trade’s prices and times.',
              '**The result** is after fees and funding, in percent of the largest position at its entry price.',
              '**The link is yours** — it lasts a year; delete it from its page in the browser that made it. X and Telegram show its card.',
            ],
          },
        ],
      },
      { h2: 'Stream mode', id: 'stream' },
      { p: 'A live overlay of your account for OBS: open positions in percent, the ladder and your latest trades.', when: 'stream' },
      {
        when: 'stream',
        more: 'How to add it to OBS',
        body: [
          {
            ol: [
              'In the terminal, press **Stream** — the antenna beside the market — then **Sign and create link**. Your wallet signs words only: no transaction, no approval, no gas.',
              'Copy the link. In OBS, add a browser source and paste the link as its address.',
              'Set its width and height: 1920 × 1080 for a landscape stream, 1080 × 1920 for a vertical one. The background is transparent: only the cards show.',
            ],
          },
          {
            ul: [
              '**Hide sizes, dollars and wallet** is on to begin with: the frame shows markets, sides and percent — no sizes, no dollars, no entry, no leverage, no wallet, and trade times only to the minute. The ladder marks your resting orders by side, without their sizes. Hyperliquid’s public trade feed names both wallets of every trade, so matching a few of the overlay’s trades by market, side and minute can still lead to your wallet. With the switch off, the frame adds sizes, dollars, entry, leverage, exact times and the short wallet.',
              '**Live** — RXN’s server reads your account from Hyperliquid’s public data by your address, with no key: positions and the book every 3 seconds, orders every 30, a new trade usually within 10 seconds and at most within a minute. The overlay asks the server for its frame every 2 seconds; the page behind the link never gets your wallet address. Trades are kept by their id: none is missed or shown twice.',
              '**Live · slower** — when many overlays are live at once, RXN reads each of them less often so all of them fit: the frame stays up, keeps moving at that pace and says so.',
              '**The percent** of a position is its return on margin before fees, as in Positions; a closed trade shows the same, on the leverage RXN saw while it was open.',
              '**Partners** — if you hold a partner code, the frame shows its QR code and your short link rxn.gg/r/ with the code.',
              '**One link per account** — keep it to yourself, like a stream key: the terminal shows it masked until you click it. The switch changes it in place and reaches the overlay within seconds, **Turn off link** blanks the overlay within seconds, and a new link turns off the last.',
            ],
          },
        ],
      },
      { h2: 'Fee meter and your week', id: 'fee-meter' },
      { p: 'Recent volume, fees, funding and net, and your last 7 days: trades a day, maker and taker, Guard fires.' },
      {
        more: 'What it counts',
        body: [
          {
            ul: [
              '**Fees, funding, net** — from fills, closed trades only, RXN’s fee and Hyperliquid’s apart; **volume** — Hyperliquid’s own, the same figure as beside your account value.',
              '**The week** — trades a day, maker and taker, and how often Guard fired.',
              '**Only facts** — no score and no advice.',
            ],
          },
        ],
      },
      { h2: 'Trade receipt', id: 'receipt' },
      { p: 'After each order, what the ticket promised beside what filled: price, slippage, fees and the difference.' },
      {
        more: 'How it works',
        body: [
          { p: 'At the press, the terminal keeps what the ticket showed — the expected average price, slippage, Hyperliquid’s and RXN’s fees, the liquidation — under the order’s id, on your device only. When the order fills, the receipt sets the fills beside it and says where any difference came from.' },
          {
            ul: [
              '**Where** — beside the order in History, in the terminal’s Journal and on the Journal tab of [rxn.gg/portfolio](/portfolio).',
              '**Why it differs** — the book moved between the press and the fill, more of the order took from the book or rested than expected, or only part filled. An order you moved after the press is compared on its fees alone.',
              '**From fills only** — what filled adds up to the fills, to the cent; a dearer fill is said as plainly as a cheaper one.',
              '**No promise, said** — a close from the position, an order from another app or device, Guard’s stop, a take profit or stop loss, an algorithm’s or agent’s order: the fills alone.',
              '**Funding** belongs to the position, not the order: it stays in your history and the fee meter.',
            ],
          },
        ],
      },
      { h2: 'Algorithm journal', id: 'journal' },
      { p: 'Each Chase, Scale, TWAP, grid or bot run: its plan beside what its orders filled.' },
      {
        more: 'How it works',
        body: [
          { p: 'When an algorithm starts, the terminal keeps its plan on your device: the size, the worst price, the mid of the book and the full price the ticket counts for it. Every order it places is written down by its id, and its fills are found on Hyperliquid by that id.' },
          {
            ul: [
              '**Where** — the Algorithms list in the terminal’s Journal and on the Journal tab of [rxn.gg/portfolio](/portfolio). A receipt of an algorithm’s order opens its run.',
              '**The fact** — each order and how it met the book, the maker and taker shares, the average price against the mid at the start, Hyperliquid’s and RXN’s fees, to the cent.',
              '**The check** — the fills of its orders are set beside the fills Hyperliquid marks with the algorithm’s tag. If they differ, the page says by how much.',
              '**Interrupted, said** — a chase runs in the page. If the page closes, its run shows as interrupted, never as done. Hyperliquid’s TWAP and a scale’s orders live on Hyperliquid.',
              '**In Demo** — Chase and TWAP on paper money, with the same journal; bots and grids there too. Demo turned off, a run waits and goes on when Demo is back; a reset ends it.',
              '**Private** — runs stay in this browser, and one can be saved as CSV. Nothing is sent to a server.',
            ],
          },
        ],
      },
      { h2: 'Trader journal', id: 'trader-journal' },
      { p: 'Your trades and your week.' },
      {
        more: 'How it works',
        body: [
          { note: 'The trader journal is not switched on on this site yet.', tone: 'off', when: '!journal' },
          { p: 'On the Journal tab of [rxn.gg/portfolio](/portfolio), RXN reads your fills on Hyperliquid and rebuilds each trade you opened yourself — in RXN or any other app — with what the market showed when it opened.' },
          {
            ul: [
              '**At the entry** — the trend on 1 hour, 4 hours and 1 day from Hyperliquid’s candles, the price, the hour’s funding and up to three headlines of that hour from [RXN News](/news), each with its sources.',
              '**Your plan** — a trade you opened from the ticket with a plan keeps it: why you entered, your stop and what you risked, as the ticket had them when you sent the order. It stays in this browser, by wallet.',
              '**Your line** — one line of your own on a trade. It stays in this browser, by wallet; nothing is sent to a server.',
              '**Replay** — a closed trade opens its [replay](/docs/portfolio#replay), as in Trade history.',
              '**The week** — trades closed this week, Monday to Sunday on your device’s clock: with the trend on all three frames, against it on all three, and opened after Guard closed the same market and side twice within 6 hours. Each is a count and its net after fees and funding; plans kept and broken once there are plans. A plan is broken when the position grew past its size or the trade lost more than 1.5 times its risk. A plan broken by its size never makes the week wait: it is broken whatever the funding, and the net under «Plan broken» is refined once its funding is read. While the funding is still loading for any planned trade of the week whose verdict it could turn (a plan kept, or broken by the loss), plans kept and broken both say «after funding loads», those broken by size included, rather than show a verdict that could change.',
              '**What is not counted** — a trade opened more than 30 days ago, or before the oldest of the last 2,000 fills Hyperliquid serves, is not in the journal, and the week says how many of its closed trades that leaves out. Each result is after fees and the funding of the hours the trade was open; Trade history shows fills without funding. A trade whose funding did not load says «before funding».',
              '**HIP-3** — a trade on xyz, io, para or mkts carries its funding like any other. On another HIP-3 dex Hyperliquid does not give the funding in full: such a trade is after fees only, its row says «before funding», and opened, «funding of this market not given in full by Hyperliquid».',
              '**Only facts** — a trend is what the price did, not a forecast. No score and no advice.',
            ],
          },
        ],
      },
      { h2: 'Journal', id: 'journal-page' },
      { p: 'Every trade whole.' },
      {
        more: 'Details',
        body: [
          { note: 'The journal page is not switched on on this site yet.', tone: 'off', when: '!journalPage' },
          { p: '[rxn.gg/journal](/journal) stands in the menu beside Markets, and on a phone in Me right under your account. Live and Demo are apart: Demo needs no wallet.' },
          {
            ul: [
              '**A trade whole** — RXN builds each trade from your fills on Hyperliquid, from the first fill to the one that brings the position back to zero: adds, partial closes and a flip through zero included. A trade appears the moment it closes.',
              '**Its chart** — the terminal’s own chart stopped a little after the trade, with its tools: every fill with its size, the average entry, and the stop and the target from the moment each stood to the moment it went.',
              '**Your lines** — the lines you had drawn on that market by the close stand on the trade’s chart, with funding payments and the span the trade was open. A level you draw on the card stays with the trade.',
              '**Seconds** — for a trade shorter than 15 minutes RXN keeps the one-second bars the trading page heard while it was open, from 2 minutes before to 2 minutes after. Hyperliquid serves nothing finer than a minute: if the page was closed or it was another device, the card says so and shows minutes.',
              '**Its way** — under the chart, how far the trade was in profit and in loss at each moment, the most of each with its time, and what the price did after the exit — for instance, when your target would have filled.',
              '**Its money** — before costs, Hyperliquid’s fee, the app’s fee and funding apart, then after costs, to the cent as Hyperliquid writes them. Slippage against the ticket’s price where this device kept it, and how far the price had to move to cover the costs.',
              '**Its funding** — every hour the trade was open. Until it is read, the trade says «After fees only» and why: closed minutes ago; not read in full yet — the next visit reads on; or kept from fills Hyperliquid no longer serves.',
              '**HIP-3** — on xyz, io, para and mkts funding counts as on Hyperliquid’s own markets. A trade on another HIP-3 dex is after fees only and says Hyperliquid does not give its funding in full.',
              '**Plan against fact** — a trade opened from the ticket with a plan keeps it: why, the stop, the target and the risk. R is the result in units of that risk; without a known risk there is no R.',
              '**Facts from your orders** — added past the plan; the stop moved nearer, to break-even or further away; closed by the stop, at the target or by hand before the target.',
              '**Your notes** — reasons in and out in one tap and your own, a line, a mark out of five and what to remember. They live in this browser; on all your devices — [Notes everywhere](/docs/portfolio#journal-notes).',
              '**The figures** — for 7 days, 30 days or all: the result after costs, the share of trades in profit, the average profit and loss, the profit for each dollar of loss, the deepest fall, the running result and each day of the month.',
              '**Only facts** — times are your local time. No score and no advice; a loss is shown as plainly as a profit.',
              '**Order-book snapshot (DOM)** — captures the live Hyperliquid L2 book at entry and exit, synced with trade replay so you see bid/ask depth, spread and liquidity walls behind each fill.',
              '**Trade card** — download or copy a 1200×675 PNG card with net result after fees, costs shown plainly, strategy version tag and entry order-book depth share in one click.',
              '**Live, Demo & Trainer** — real trades, Demo and Replay Trainer stay separate so practice sessions never mix into your live numbers.',
            ],
          },
        ],
      },
      { h2: 'Where you lose money', id: 'journal-insight' },
      { p: 'What costs you money.' },
      {
        more: 'Details',
        body: [
          { note: 'This part of the journal is not switched on on this site yet.', tone: 'off', when: '!journalInsight' },
          { p: 'On [rxn.gg/journal](/journal), over the same trades: filters, three conclusions by dollars, the price of broken rules, every trade cut by market and time, each week and day, and a spreadsheet.' },
          {
            ul: [
              '**Filters** — market, Long or Short, profit or loss, with a plan or without, a reason you marked, rules kept or broken. The figures, the conclusions and the list all follow the filter.',
              '**What costs you money** — from 30 trades in the period; with fewer, the page says how many more it needs. A conclusion holds 5 trades or more, lost money in sum and did worse than your average trade; it shows what the rest made without it and the trades behind it.',
              '**Three kinds** — how you trade (right after a loss, adding to a losing trade, a size over twice your usual, no plan where you use plans), when (an hour or a weekday) and what (a market or a reason): the costliest of each.',
              '**Breaking your own rules** — a trade that grew past its plan’s size, lost more than 1.5 times its plan’s risk, or had its stop moved further from the price. The page shows what these trades cost and the result without them.',
              '**My rules** — with them, also a trade that lost more than 1.5 times one trade’s risk, opened after the day’s loss limit or the week’s budget was spent, or had no plan under «Plan only». Your rules are measured as they stand now.',
              '**Demo and other accounts** — in Demo only a stop moved further counts: Demo keeps no plans. On someone else’s account, its stops and any plan this device kept for it count, never your rules.',
              '**Details** — the result per trade, the longest runs of profits and losses, how long you held each, and what the costs took: Hyperliquid’s fee, the app’s fee and funding apart. Then by market, Long and Short, the hour and weekday you opened (your local time), how long you held, the size and the reasons you marked.',
              '**Funding read** — «Details» says for how many trades the funding was read; where it was not, it counts as 0.',
              '**Days and weeks** — each week against the one before, with the trend and against it, plans kept and broken, and each day; a day opens its trades.',
              '**Export** — the trades shown as a CSV: times in UTC and local, entry and exit, size, the result before costs, both fees and funding apart, the result after costs, R, how it ended, what it broke and your reasons. Made in your browser and sent nowhere.',
              '**The file** — a day picked in the calendar narrows the export to that day. Local times carry their offset from UTC, the reasons stand apart by « | », and Excel opens the file with its letters whole.',
              '**Only facts** — every number comes from your trades. A small group is not called a pattern; no advice and no score.',
              '**Trader Memory & AI Coach** — groups closed trades by market, local four-hour window, strategy adherence and repeated mistakes from 3 trades per bucket, plus an interactive AI Coach chat answering questions strictly from your own numbers.',
            ],
          },
        ],
      },
      { h2: 'Notes everywhere', id: 'journal-notes' },
      { p: 'On all your devices.' },
      {
        more: 'Details',
        body: [
          { note: 'Keeping notes on every device is not switched on on this site yet: notes stay in the browser they were written in.', tone: 'off', when: '!journalStore' },
          { p: 'One signature of your wallet on each device keeps them on all your devices: not a transaction, no gas, no approval. Without it, and always in Demo, notes stay in that browser.' },
          {
            ul: [
              '**Kept for you** — Hyperliquid serves minute candles for a few days and an account’s last 2,000 orders and 10,000 fills. With your notes on all your devices, RXN keeps each trade’s fills, funding, stop, target, minute bars and seconds on its side.',
              '**Read in time** — a few times a day RXN reads the trades no device kept yet, so an older trade still opens with its chart.',
              '**Workspace sync** — the same signed cloud sync carries your Day Plan (★), custom strategies, strategy tags and screener alerts across Desktop, Web and Phone.',
            ],
          },
        ],
      },
      { h2: 'Account modes in plain words', id: 'modes' },
      { p: 'Your account’s mode on Hyperliquid, named on Portfolio, and what it means for your margin.' },
      {
        more: 'How it works',
        body: [
          { p: 'Hyperliquid has three account modes. RXN reads yours from Hyperliquid and names it on [rxn.gg/portfolio](/portfolio) and under the ticket; one tap shows how the three differ.', when: '!ticket2' },
          { p: 'Hyperliquid has three account modes. RXN reads yours from Hyperliquid and names it on [rxn.gg/portfolio](/portfolio); one tap shows how the three differ.', when: 'ticket2' },
          {
            ul: [
              '**Standard** — each perp venue keeps its own balance, apart from spot. Cross positions on a venue share its balance and are liquidated together; an isolated position stands on its own margin. No daily cap on actions.',
              '**Unified account** — one balance per token, in spot: its USDC is the margin for Hyperliquid’s perps and every venue in USDC. Up to {unifiedActions} actions a day.',
              '**Portfolio margin** — spot and perps are margined as one portfolio; tokens such as HYPE and BTC count toward margin at part of their value. Past a {pmLiquidation} margin ratio, the account can be liquidated, part by part. Up to {unifiedActions} actions a day.',
              '**Only facts** — the line names your mode and how the others differ, with no advice. The mode is a setting of your account on Hyperliquid; RXN’s keys never change it.',
            ],
          },
        ],
      },
      { h2: 'Risk across the account', id: 'risk' },
      { p: 'Every venue on one screen: room before the first liquidation, exposure by class, funding a day and a stress test.' },
      {
        more: 'How it works',
        body: [
          { p: 'On [rxn.gg/portfolio](/portfolio), RXN reads your positions on Hyperliquid and every HIP-3 venue and counts them with its engine. A chip beside your account’s value in the terminal says the same.' },
          {
            ul: [
              '**One number** — how far prices may move before the first liquidation: one market alone, a class or every price together.',
              '**By class** — crypto, stocks, indices, commodities, FX and the rest, long and short, with funding a day in dollars.',
              '**Stress test** — every price, or one class, 5, 10 or 20% down or up: the change, the account after and what is liquidated. Cross positions share their venue’s balance — on a unified account, their token’s — and go together.',
              '**Portfolio margin** — Hyperliquid gives no liquidation price there: the card names the {pmLiquidation} margin ratio past which it liquidates the account part by part.',
              '**Not read is not clear** — a venue or a market’s terms that did not load make the chip say «Incomplete», never «Clear».',
              '**Only facts** — at the moved prices, before any liquidation; no advice.',
            ],
          },
        ],
      },
      { h2: 'My rules', id: 'my-rules' },
      { p: 'Your own limits on one screen: budget, risk per trade, daily limit, habits.' },
      { note: '“My rules” is off on this site.', tone: 'off', when: '!plan' },
      { note: 'Early: every order you send keeps every rule.', tone: 'info', when: 'plan' },
      {
        more: 'Each rule',
        when: 'plan',
        body: [
          {
            ul: [
              '**Where** — on [Portfolio](/portfolio), in the ticket and, on a phone, in **Me**. Kept in this browser for this wallet.',
              '**Weekly budget** — the most this week may lose: closed trades, fees and funding, from Monday 00:00 on your device.',
              '**Risk per trade** — the most one trade may lose at its stop, fees and slippage in. Left empty: {planRiskShare} of the weekly budget.',
              '**Daily limit** — the [same limit](/docs/trading#day-limit) as in the ticket, never a second one.',
              '**Plan only** — off by default. On: a trade opens only with a plan — why you enter, where you are wrong, how much you risk.',
              '**Warn against the trend** — on by default: a yellow line, never a block. A trend is what the price did, not a forecast.',
              '**Pause after Guard** — after Guard closes a position, no new entry on that market for {planPauses} hours.',
              '**Stricter at once, looser from Monday** — the daily limit from midnight. Closing, stops, Guard and Panic always go.',
            ],
          },
        ],
      },
      { h2: 'Safety catch', id: 'safety' },
      { p: 'Limits your orders hold, so one trade can’t eat ten.' },
      { note: 'The safety catch is off on this site.', tone: 'off', when: '!safety' },
      {
        more: 'How it works',
        when: 'safety',
        body: [
          {
            ul: [
              '**Where** — in [My rules](/docs/portfolio#my-rules), a group of its own. Kept in this browser for this wallet.',
              '**From the journal** — **Make it a rule** takes your longest run of losses in the period and opens My rules with a shorter pause picked; you save it or not.',
              '**Risk per trade** — an order whose worst case is above it: the loss at its stop, at Guard’s trigger, or, with neither, its margin (isolated) or the whole account (cross).',
              '**Trades a day** — new trades opened from flat since midnight on your device, on every market and in any app.',
              '**Losses in a row** — after 2, 3 or 5 losing trades in a row, a pause of 1, 4 or 24 hours with no new trades; each further loss starts it again. A trade about even before fees, or one in and out at the market that lost only the spread, is not a loss.',
              '**Always said** — an order bigger than today’s trade that just lost (a flip counts only what it opens past your position), and adding to a position that is losing now. A position down by less than its fees in and out is not losing yet.',
              '**Strict** — off by default. Off: each finding is a line by the button and the order goes. On: a new order that adds risk and breaks any of them does not go. Closing, reducing, stops, Guard and Panic always go.',
              '**No waiting** — counted on your device from what the page has already read: no request and no pause before the order.',
              '**What it is not** — a limit does not cap the loss itself: slippage and a liquidation can take more than the stop. It holds only orders sent through RXN; another app with the same wallet is not stopped, though its trades count.',
            ],
          },
        ],
      },
      { h2: 'Trend and plan', id: 'plan' },
      { p: 'Three trend lights by Long and Short, and a three-line plan: why you enter, where you’re wrong, where you take.' },
      { note: 'Trend and plan are off on this site.', tone: 'off', when: '!plan' },
      {
        more: 'How it works',
        when: 'plan',
        body: [
          {
            ul: [
              '**Trend** — up, down or sideways on 1 hour, 4 hours and 1 day of Hyperliquid’s candles: the rule RXN’s trend agents trade with. What the price did, not a forecast.',
              '**Plan** — a tap away in the ticket: why you enter (trend, level, news, other), where you’re wrong (your stop, or Guard’s), where you take. RXN sizes it from your risk at the stop, both fees and {planSlippage} slippage each way in; **Use** puts the size, the stop and the take in the ticket.',
              '**Only the plan of now** — priced at the book’s middle the moment you press. Untouched for {planKeep} minutes, the card starts over.',
              '**Plan only** — off by default. On in [My rules](/docs/portfolio#my-rules): a trade opens only with a plan of its market and side, never larger than the plan.',
              '**Your rules hold the button** — a spent weekly budget and the pause after Guard too, with when it opens again; a grid’s start hears them as the position it can build. Closing, stops, Guard and Panic always go.',
              '**Yellow lines, never a block** — against the trend on all three; Guard closed this market and side {planReentry} times in {planReentryHours} hours; money added after the day’s loss limit; a position through the night ({planNight}, from {planNightLead} hours before): where your exit stands, the funding, the worst night of the last {planNights}.',
              '**Yours, not advice** — RXN says what the price did and what the plan risks. No profit is promised.',
            ],
          },
        ],
      },
      { h2: 'Team workspaces', id: 'teams' },
      { p: 'For a fund, a desk or a DAO: several accounts, roles, shared limits and one journal.' },
      {
        more: 'How it will work',
        body: [
          {
            ul: [
              '**Sub-accounts** — Hyperliquid’s own, opened once an account has traded enough; one key can sign for them all.',
              '**Roles** — who may trade and who may only watch; every member signs with their own wallet.',
              '**Shared limits** — a daily limit and mandates across the team’s accounts.',
              '**One journal** — every trade of every member, in one place.',
            ],
          },
        ],
      },
    ],
  },

  predictions: {
    title: 'Predictions',
    description: 'Prediction markets on RXN: Hyperliquid’s HIP-4 outcomes and, through AGG, Polymarket and more — how a share pays, fees, hedges and the odds radar.',
    lead: 'Buy Yes or No on an outcome from the same balance as your perps.',
    blocks: [
      {
        steps: [
          { title: 'Pick an outcome', text: 'Crypto, sports, macro and markets, each with its chance.' },
          { title: 'Buy Yes or No', text: 'The price of a share, from 0 to {sharePays}, reads as the market’s chance.' },
          { title: 'Wait, or sell before the end', text: 'A winning share pays {sharePays}; a losing one pays nothing.' },
        ],
      },
      { scheme: 'outcome', labels: ['{exShare} a share ≈ {exChance} chance', 'Your side wins: {sharePays} a share', 'Your side loses: nothing'], caption: 'No leverage and no liquidation: what you can lose is what you paid.' },
      { note: 'The Predictions tab does not trade on this site.', tone: 'off', when: '!predictions' },
      { h2: 'How a prediction market works', id: 'how' },
      { p: 'People trade **Yes** and **No** shares in a book. The price is the market’s chance, not a forecast.' },
      {
        more: 'Chance, thin markets, selling early',
        body: [
          {
            shot: 'events',
            when: 'predictions',
            caption: 'The Predictions tab: events by topic, the top one with its chance over time and its Yes and No prices.',
            alt: 'The Predictions tab of the RXN terminal: Events beside Fast, Radar and Bots, a search field, tabs for trending, ending soon, new and saved events, filters by topic, and the top event — BTC above a price at a set time — with its chance, its Yes and No prices and its chart.',
          },
          { p: 'Each question has outcomes; each outcome has a **Yes** and a **No** side traded between people in a book. The price of a share, from 0 to {sharePays}, reads as the market’s chance: {exShare} is about {exChance}. If your side wins, each share pays {sharePays}; if it loses, nothing. You can sell before the end at the price of the moment. There is no leverage and no liquidation.' },
          { p: 'The chance RXN shows is the middle of the book when the spread is at most 10 points (10¢); otherwise it says “Thin market”, and with no book it shows the last trade as a trade. It is a reading of the market’s price, not a forecast and not advice. A button always shows the price a side is offered at. On a thin book it says “Thin” where the payout stands; only a side offered at 97¢ or more there, or offered by no one, shows no price. The event’s order book shows every order.' },
        ],
      },
      { h2: 'Hyperliquid’s outcome markets', id: 'hip4' },
      { p: 'They trade on Hyperliquid itself, in your own account, with the same wallet and key as perps.' },
      {
        more: 'Balances, fees and settlement',
        body: [
          { p: 'Categories as Hyperliquid files them: crypto, sports, macro, markets. Shares are bought from your spot USDC and sit among your balances; when the spot balance is short, the ticket offers to move USDC there with one signature.' },
          {
            ul: [
              'RXN fee: {hip4BuyFee} on a buy; {hip4SaleFee} on a sale that may take, 0 on post-only.',
              'Hyperliquid: no fee on a buy; a sale, and a winning settlement, pay Hyperliquid’s spot fee as a sale that takes.',
              'Before you sign, the ticket shows RXN’s fee in dollars, what the buy takes in all and what a win pays, after every fee; it opens on the least sum the market takes.',
              'Settlement is automatic, in your account, when Hyperliquid settles the outcome.',
            ],
          },
        ],
      },
      { h2: 'AGG: Polymarket and more', id: 'agg' },
      { p: 'Through **AGG** RXN shows events from Polymarket and other venues; those of {aggViewOnly} are to view only.', when: 'agg' },
      { note: 'Not listed here: Hyperliquid’s markets only. AGG shares stay in Mine.', tone: 'off', when: '!agg' },
      {
        more: 'Four steps with AGG, and its limit',
        body: [
          { p: 'Through **AGG** (agg.market) RXN shows events from Polymarket, Kalshi, Limitless, Opinion, Predict, Myriad, Novig, ProphetX and other venues in the same cards. Each card says where it settles — “Settles on Polymarket · via AGG” — and the venue’s own rules are behind “i”.' },
          { p: '{aggViewOnly} fill only with your own key at the venue, which RXN does not hold: their events say **View only** and have no buy button.' },
          { p: 'A buy from your own wallet goes through {aggBuyVenues} for now; another venue joins once its whole path has been walked here.', when: 'aggSelf' },
          {
            ol: [
              '**Sign in with your wallet** — a signature of words (SIWE), no transaction.',
              '**Fund your AGG account** — AGG gives your wallet its own deposit address for USDC on the networks it names (Arbitrum and Base first).',
              '**Buy** — type the amount; RXN gets a live quote: shares, the price, what you win, and every fee. Review, then confirm.',
              '**Withdraw** — only to the wallet you signed in with. [Withdraw from AGG](/docs/predictions#agg-withdraw).',
            ],
            when: '!aggSelf',
          },
          {
            ol: [
              '**Sign in with your wallet** — a signature of words (SIWE), no transaction.',
              '**Buy** — type the amount; RXN gets a live quote priced against your Hyperliquid account and wallet: shares, the price, what you win, and every fee. Review, then confirm.',
              '**Sign each step** — your wallet signs the order and whatever else the venue needs, each named; an approval is a transaction you send.',
              '**Your shares** — held in your own account at the venue.',
            ],
            when: 'aggSelf',
          },
          { p: 'A first buy that fills on Hyperliquid asks one more signature: a key that lets AGG place orders on your whole Hyperliquid account, perps too, for {aggKeyDays} days. It can never withdraw, stays sealed in your browser, and you can turn it off.', when: 'aggHlKey' },
          { p: 'One AGG order may spend at most {aggMax}, fees included, with slippage up to 2%.' },
        ],
      },
      { h2: 'Cash out', id: 'cash-out' },
      { p: '**Mine** lists what you hold; **Cash out** sells part or all of it.' },
      { note: 'Not switched on yet.', tone: 'off', when: '!cashOut' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Mine** — the Hyperliquid outcomes you hold, and AGG’s where you signed in on Predictions: side, shares, average and price now, worth and result in dollars and per cent, a loss as plainly as a gain. Hyperliquid’s sum is after a sale’s fees, AGG’s before fees; they are never added together. What has ended is listed under it.',
              '**The part** — 25, 50 or 75%, or Max. Only the parts a sale can take now are offered. Before you press: what you get, the shares, every fee and what stays held; the rest under **Details**.',
              '**Hold to result** — a position no sale can take now says so, with why: worth less than the least sale, no one buying, or its shares in an open order. It settles with its market all the same.',
            ],
          },
          { h3: 'Hyperliquid (HIP-4)' },
          {
            ul: [
              '**Who signs** — your RXN key, as for any order, so trading must be on. The sale is a limit that takes what the book holds at its price or better, and nothing more. On the press the figures are worked out again on the book of that moment: if anything moved, nothing is sent.',
              '**Where the money goes** — your spot balance on Hyperliquid.',
              '**Fees** — Hyperliquid’s spot fee as a sale that takes, and RXN’s {hip4SaleFee}. A part worth less than Hyperliquid’s least sale, {cashOutLeast}, is not offered.',
            ],
          },
          { h3: 'AGG' },
          {
            ul: [
              '**The price** — AGG’s own quote for the part: the venue’s fees and gas; RXN takes nothing on a sale. A part worth less than {aggLeast} is not offered.',
              '**From your AGG balance** — RXN places the sale through AGG with your AGG session: nothing to sign. The money goes to your AGG balance.',
              '**From your own Polymarket wallet** — your wallet signs each step, and RXN holds every one to this sale: its token, its shares and the least a share may bring. The money stays in that wallet; [Withdraw](/docs/predictions#agg-withdraw) sends it on to you.',
              '**Where** — only where AGG trading is open, for the wallet signed in on Predictions. While AGG trades on paper, the figures and what was sold say **Paper**.',
            ],
          },
        ],
      },
      { h2: 'Withdraw from AGG', id: 'agg-withdraw' },
      { p: 'Only to the wallet you signed in with.' },
      { note: 'Not switched on yet.', tone: 'off', when: '!aggWithdraw' },
      {
        more: 'How it works',
        body: [
          { h3: 'From your own Polymarket wallet' },
          { note: 'Not switched on on this site.', tone: 'off', when: '!polyWithdraw' },
          {
            ul: [
              '**Where** — where a buy is paid from your own wallet, **Mine** on the Predictions tab shows your **Polymarket wallet**, once it holds at least {aggWithdrawLeast}: buys draw from it, and a sale’s money lands in it. **Withdraw** is on its card.',
              '**Before you sign** — the amount (Max is all of it) and AGG’s figures for it: what arrives and the fee. RXN takes nothing on a withdrawal.',
              '**Who signs** — your wallet, on Polygon, each step AGG asks for. RXN checks every step first: it may pay only from that wallet, only to your own address, and no more than you asked. Anything else is not signed, and the withdrawal stops.',
              '**Where it goes** — to your own address on Polygon. The end says what arrived and as which token: USDC, or USDC.e or pUSD where that is what came. For USDC, **Move it to Hyperliquid** opens the bridge; moving it on from Polygon takes a little POL for gas.',
              '**Real money only** — while AGG trades on paper there is nothing real to withdraw.',
            ],
          },
          { h3: 'From your AGG balance' },
          { note: 'Not switched on on this site.', tone: 'off', when: '!aggMoney' },
          {
            ul: [
              '**Where** — the AGG balance card over an AGG event’s buy, with **Add** and **Withdraw**.',
              '**Before you confirm** — the amount, the network (of those AGG names), what arrives, the fee and about how long. If what arrives drops before it goes, you see the new figure and confirm again. RXN takes nothing on a withdrawal.',
              '**Who signs** — no one: your AGG session, sealed by RXN, asks AGG for it, with no key and no signature. It always goes to the wallet you signed in with; to another network than the one a smart wallet signed in on, you first confirm you hold that address there too.',
              '**It stays open** — even with trading switched off. While AGG trades on paper, neither Add nor Withdraw is offered.',
              '**Followed to its end** — the card follows the withdrawal until AGG settles it; while its state is not known, no new one starts.',
            ],
          },
        ],
      },
      { h2: 'Countries', id: 'countries' },
      { p: 'Some places are closed to predictions; check whether they are allowed where you are.' },
      {
        more: 'Venue by venue',
        body: [
          { p: 'RXN, AGG and each venue close places of their own, and the venue’s current terms prevail — [Restricted Jurisdictions](/restricted#predictions).' },
          {
            table: {
              head: ['Venue', 'Not available in'],
              rows: [
                ['Every prediction on RXN', '{predictRxn}'],
                ['Hyperliquid (HIP-4)', '{predictHyperliquid}'],
                ['AGG, and every venue through it', '{predictAgg}'],
                ['Polymarket', '{predictPolymarket}'],
                ['Kalshi', '{predictKalshi}'],
                ['{predictOtherVenues}', '{predictOthers}'],
              ],
              stack: true,
            },
          },
        ],
      },
      { h2: 'Hedge with an event', id: 'hedge' },
      { p: 'Insure a perp position with a price event on the same asset: one ticket, one review.' },
      {
        more: 'How it will work',
        body: [
          { p: 'When a market has a price event with a book — for example “BTC above a level on a date” — the position and the ticket offer **Hedge with an event**. The ticket shows side by side what the position loses if the price ends past the level, and what the event’s shares pay then, with every fee. You review both and sign once.' },
          { note: 'A hedge is insurance with a price: if the event does not happen, what you paid for the shares is lost.', tone: 'warn' },
        ],
      },
      { h2: 'Event page', id: 'event' },
      { p: 'What is new, alerts on the chance and a perp against your bet.' },
      { note: 'Not switched on yet.', tone: 'off', when: '!predictEvent' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**What is new** — one line over the chart: the latest fact of RXN’s market wire for the asset the event follows (a release, a listing, unusual funding, a big move, an article), or the calendar’s date of the Fed decision, US inflation or jobs report the event is about. Nothing new — no line.',
              '**Alert me** — the bell beside the star: “moves N points” (1 to 50, said each time, counted from the last, at most once in 5 minutes) or “reaches X%” (said once).',
              'Only the middle of a book at most 10 points wide counts; a thin book says nothing. Said through your notifications while RXN is open; your alerts stand under the event’s figures and on the odds radar, each removed with one tap.',
              '**Hedge with a perp** — only against a real bet: the shares you hold on a price event that follows a perp on Hyperliquid, or the amount you type while buying is open here; never in Demo, and on AGG only while it trades real money.',
              '**Combos** — several events with one payout are not offered: AGG quotes one outcome at a time.',
            ],
          },
          { p: '**Embed this event** — one line for any site or blog: the chance, a small chart and a button to trade on RXN, with your partner code. [Widgets](/docs/partners#widgets).', when: 'predictEmbed' },
          { note: 'At worst the price runs past the perp’s liquidation and comes back before the close: you lose both the bet and the perp’s margin. The perp also has fees and funding.', tone: 'warn' },
          { h3: 'Hedge with a perp' },
          {
            ul: [
              'The perp against your bet comes from the odds radar’s model of how the bet moves now, cut until its isolated margin is no more than what the bet can still win — so the perp can never lose more than that.',
              'Before anything opens the card shows the most the perp can lose, what share of the bet’s move it covers and the move at which it is liquidated. Not offered in the last hour, nor while you already hold that perp: an order there would join that position in its own margin mode. The ticket opens on isolated margin.',
              '“Open in the ticket” fills the terminal’s ticket; you review it with its fees, funding and liquidation price.',
            ],
          },
        ],
      },
      { h2: 'Biggest win and loss', id: 'day' },
      { note: 'Not switched on yet.', tone: 'off', when: '!predictDay' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**What** — one band over the storefront: the biggest win of the last 24 hours on prediction markets and, beside it, the biggest loss in the same markets.',
              '**Where from** — Polymarket’s public data. It ranks the biggest single wins of markets settled in the last 24 hours; losses are not ranked, so the loss is looked for among the holders of the markets those wins settled in.',
              '**Whole wallet** — each card is one wallet’s whole result in its market: every side it held, open and closed, with what went in, what came back and the wallet, shortened. A hedge that lost one side and made more on the other is no loss.',
              '**Hyperliquid** — its outcome markets publish no holders of a settled market, so the band has none of them yet.',
              '**Nothing to show** — no band. Read at most every five minutes, a handful of questions to the venue each time.',
              '**Share** — posts the win on X with a link to the Predictions tab.',
            ],
          },
          { note: 'Someone else’s result is not a forecast: it says nothing about the next market.', tone: 'warn' },
        ],
      },
      { h2: 'Breakdown', id: 'brief' },
      { note: 'Not switched on yet.', tone: 'off', when: '!predictBrief' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**What you bet on** — what Yes and No mean, who settles it and by what source, when the result is due and what counts: main time or overtime, a price’s average over some seconds.',
              '**Price now** — the chance, its move over an hour, a day and a week, the week’s high and low. For a coin’s price: how far it is from the level, and in what share of past spans as long it moved that far — a count of its own candles, not a forecast.',
              '**What it costs** — on the sum you type, or a typical one: shares, the payout on a win, Hyperliquid’s and RXN’s fees on the buy and on a sale, how far your own order moves the price, and the price at which a sale before the result gets back what you paid.',
              '**What can go wrong** — only what the data shows: few orders to sell into, little time left, a price at the edge, a source off Hyperliquid, and the whole stake lost on a loss. No data — no card.',
              '**A coin’s price** — a line to the same coin’s perp: here a loss stops at the stake and nothing is liquidated; a perp has leverage, liquidation and funding.',
            ],
          },
        ],
      },
      { h2: 'Prediction screener', id: 'screener' },
      { note: 'Not switched on yet.', tone: 'off', when: '!predictScreener' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Picks** — one press, one selection, each in its own order.',
              '**Moving now** — the chance moved at least 1 point in the hour or 3 over the day, in points, never in percent of the price.',
              '**Volume surge** — the day at least twice its usual: the median of the same day over the week before.',
              '**Ends soon** — the result due within a day, with a timer.',
              '**Takes size** — at least $1,000 passes within 1% at a spread of 1¢ or less.',
              '**Event vs perp** — price events only: at least 1 point between the chance and the perp’s model.',
              '**Almost decided** — one side at 90% or more; **50 / 50** — within 5 points of even.',
              '**The table** — the event and its side, the chance, its move over 1h and 24h, the day’s volume, the spread in cents, what one buy passes before its average price is 1% above the best, the time left and the class.',
              '**Sort and filter** — by any column, by class, by words and by a volume floor; the order holds while the pointer is over the table. On a phone, cards.',
              '**Thin markets** — no bid and ask within 10 points of each other: no chance figure, hidden unless you turn them on.',
              '**A row** opens its event with the ticket on the side it shows.',
              '**Where the figures come from** — one read of Hyperliquid for everyone every few seconds; the books and hourly candles of the busiest markets on RXN’s server, the books of the rows in sight live in your browser.',
            ],
          },
          { note: 'Figures, not advice: a pick is a sort of the market’s own numbers and says nothing about how an event ends.', tone: 'warn' },
        ],
      },
      { h2: 'Odds radar', id: 'radar' },
      { p: 'One event, two venues, different odds: the gap, depth and what stays after fees.' },
      { note: 'Not switched on yet.', tone: 'off', when: '!radar' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**One event, or not compared** — two markets count as one event only when the question, the outcome, the time, the source and the rules are all known and the same. Look-alikes are listed apart, with the reason: “Differs: source, rules”. In sports and esports, where AGG words two venues’ sources differently but both name the same site for the result and add nothing else (gol.gg, espn.com), that is one source. Never in crypto or markets: one exchange can still be read two ways.',
              '**Where it looks** — Hyperliquid’s HIP-4 venues listing the same question, and the markets AGG matches across Polymarket, Kalshi and other venues, with AGG’s own word on how they settle.',
              '**The gap** — each venue’s chance (the middle of its book, at most 10 points wide) on one track, and the gap in points. A thin market, or a price a venue stated more than two and a half minutes ago, gets no gap; AGG’s prices show the time they are from.',
              '**Money and fees** — the money within 2¢ of each side’s best price, and the room left after both sides’ fees, only where both venues state their fees. A venue through AGG states its fees in a quote: its ticket shows them.',
              '**Event against perp** — for a Hyperliquid price event, the event’s chance against the chance its perp’s price and two-day volatility imply. A model, not a forecast.',
              '**Alerts** — “Alert me” when a gap between two venues passes N points, for events on an asset’s price (crypto and markets) that end no sooner than in 15 minutes, while RXN is open. The perp model alerts only if you turn it on.',
            ],
          },
          { note: 'There is risk: each venue settles by its own rules and on its own day, prices move before a second order fills, and the money sits on two venues until both settle. The radar only reads; it never trades.', tone: 'warn' },
        ],
      },
      { h2: 'Ladder bot', id: 'ladder-bot' },
      { p: 'Buys both sides of a price question in steps and holds to the result.' },
      { note: 'Not switched on yet.', tone: 'off', when: '!predictionsBots' },
      {
        more: 'How Demo counts',
        body: [
          {
            ul: [
              '**Where it runs** — on Hyperliquid’s short price questions (“BTC above a level at a time”), in Demo: paper orders on the live book, kept in your browser. No wallet, nothing signed, nothing sent.',
              '**The ladder** — one order on every cent from each side’s best bid down, each worth {minOrder}, Hyperliquid’s smallest order, or a little more, since shares are whole, within one budget for the market and the day. A step that filled is not placed again. Where one side trades at 99¢ and over, the other has no room and nothing is placed: a ladder needs both sides. Each side carries about the same dollars: one runs at most one order ahead of the other.',
              '**Before the end** — a minute before the question ends, every order comes off. What was bought stays until the result: a winning share pays {sharePays}, a losing one nothing.',
              '**The last run** — the start keeps the last run that ended in this browser: which side won, what it paid and the net — a loss shown as plainly as a gain.',
              '**Fees shown** — those a live run would pay: RXN’s fee on each buy and Hyperliquid’s on a winning payout.',
              '**What Demo cannot know** — a paper order fills only when the market offers its price; while RXN is not running, orders stay in the book as live ones would, and on return Demo counts only those at or above the price it finds then — a price that went and came back is not seen; the result is read from the asset’s price at the end, and is not said when that price is at the level.',
            ],
          },
          { note: 'There is risk: if only one side fills and it loses, those shares pay nothing. The most a run can lose is its budget. A Demo run is a simulation, not results. Orders are equal in dollars, not in shares: even with both sides filled, one result can lose.', tone: 'warn' },
        ],
      },
      { h2: 'Ladder live', id: 'ladder-bot-live' },
      { p: 'Real orders on Hyperliquid within your budget.' },
      {
        more: 'Details',
        body: [
          {
            ul: [
              '**Where it runs** — on Hyperliquid’s own outcome markets with more than a few minutes left, from the Bots board of Predictions: Demo or Live above it. A build that trades and the site’s own switch are both needed.',
              '**Before the start** — you pick a market, a budget and the size of each order ({minOrder}, $25 or $50). The board shows how many orders go now, the most the run can spend — its budget, fees in — RXN’s fee at most, Hyperliquid’s fee on a win, and that shares can lose all their value.',
              '**The orders** — post-only limit buys, the same order an event’s ticket sends, signed by RXN’s key in your browser. They rest a cent apart from each side’s best bid down, both sides about even in dollars, each at least {minOrder} in whole shares. Bought and resting never pass the budget; a filled step is not placed again.',
              '**The money** — from your spot USDC on Hyperliquid. The bot moves nothing between balances and sends nothing anywhere; with spot short of the budget it does not start.',
              '**Stop** — takes every order off in one action. A minute before the market ends every order comes off by itself. Shares bought stay until the result: {sharePays} each if their side wins, nothing if it loses.',
              '**The page** — orders rest on Hyperliquid with the page shut too, and nothing takes them off then. Opened again, the bot asks Hyperliquid for each of its orders by its own id and carries on; an order whose answer was lost is asked for, never sent twice. One tab drives a run.',
              '**What ends it by itself** — the market’s last minute, the switch turned off, an order taken off outside the bot (Panic, by hand), a refusal that waiting will not mend, or Hyperliquid’s request budget at the reserve kept for the Guard and Panic.',
              '**Fees** — RXN’s fee on each buy is the one the ticket quotes for the same order, never a number of the bot’s own. Hyperliquid charges nothing on a buy and its fee on a winning payout.',
            ],
          },
          { note: 'There is risk: shares bought can lose all their value. If only one side fills and it loses, the run loses what it paid; the most it can lose is its budget. Nothing here promises a profit.', tone: 'warn' },
        ],
      },
      { h2: 'Fees', id: 'fees' },
      { p: 'RXN takes {hip4BuyFee} on a HIP-4 buy, {hip4SaleFee} on a HIP-4 sale that may take, {aggFee} on an AGG buy, nothing on an AGG sale.' },
      {
        more: 'Every fee',
        body: [
          {
            table: {
              head: ['', 'RXN', 'Others'],
              rows: [
                ['HIP-4 buy', '{hip4BuyFee}', 'Hyperliquid: none on a buy'],
                ['HIP-4 sale or winning settlement', '{hip4SaleFee} on a sale; 0 on a settlement', 'Hyperliquid’s spot fee as a sale that takes'],
                ['AGG buy', '{aggFee} — on {aggMax}: {exAggFee}', 'The venue’s own fee, gas and any bridge, shown in the quote'],
                ['AGG sale', '0', 'The venue’s own fee'],
              ],
            },
          },
        ],
      },
      { h2: 'Risks', id: 'risks' },
      { p: 'A share can lose all its value, and a thin book can move fast on news.' },
      {
        more: 'Venues, rules and where you live',
        body: [{ p: 'AGG’s venues settle by their own rules and on their own chains; RXN does not run them and cannot reverse a result. Where prediction markets are restricted for you, you are responsible for following your local rules.' }],
      },
    ],
  },

  automation: {
    title: 'Automation & bots',
    description: 'Bots on RXN that trade within a loss budget you sign: the Monitor, DCA and Trend, tests on history, an autopilot, one sentence to a bot, a bot market.',
    lead: 'Bots that trade for you only within the limits you sign, starting in Demo and never holding your money.',
    blocks: [
      {
        steps: [
          { title: 'Pick or describe a bot', text: 'A template such as DCA, or one sentence in your own words.' },
          { title: 'Test it, then practise', text: 'On history first, then on live prices with play money.' },
          { title: 'Sign its limits', text: 'The most it may lose, its markets and its last day.' },
        ],
      },
      {
        flow: [
          { title: 'Your mandate', text: 'Signed in your wallet: loss budget, markets, leverage, end.' },
          { title: 'The bot', text: 'Proposes each order; RXN’s engine checks it against the mandate.' },
          { title: 'Your account', text: 'Orders go with a key that can never withdraw.' },
        ],
        caption: 'A bot that spends its budget stops. A way out — a close, a cancel, a stop — is never blocked.',
      },
      { h2: 'The mandate', id: 'mandate' },
      { p: 'Every bot and agent on RXN trades under a mandate you sign: what it may lose, where, at what leverage, until when.' },
      { note: 'A bot can lose its whole budget, and a gap past a stop can cost more than it.', tone: 'warn' },
      {
        more: 'What a mandate holds',
        body: [
          { scheme: 'can', labels: ['A bot can', 'Trade within the mandate you sign', 'It can never', 'Withdraw, or send an order your mandate forbids'], caption: 'Your mandate sets the loss budget, markets, leverage and end; a close, a cancel or a stop is never blocked.' },
          {
            ul: [
              '**Loss budget** — the most it may lose, counted from fills, fees and funding plus the open risk to its stops.',
              '**Markets and actions** — only the markets you allow, only the kinds of orders you allow.',
              '**Leverage and days** — a ceiling on leverage and a last day; after it the bot opens nothing new.',
              '**Never** — a withdrawal or a transfer: the key it uses cannot sign one, by Hyperliquid’s own rule.',
            ],
          },
          { p: 'RXN’s engine checks every order a bot proposes against the mandate before it is signed. An order outside it is refused, and the refusal is written in the bot’s journal.' },
        ],
      },
      { h2: 'Bots page', id: 'bots-page' },
      { p: 'All your bots on one page, rxn.gg/bots, with one **Stop all**.' },
      {
        more: 'What it holds',
        body: [
          { note: 'The bots page is not switched on on this site yet: bots start in the terminal’s **Bots**.', tone: 'off', when: '!botsPage' },
          {
            ul: [
              '**Four figures on top** — the bots’ result since each started, what they closed, what their open positions make or lose at the mark, and the worst case of all of them: the sum of each bot’s loss limit. Not a forecast.',
              '**My bots** — a card for each bot with its state, its rule and **Stop**; one bot per coin, since Hyperliquid holds one position per coin. **Stop all** takes every bot’s orders off; the positions stay, each with its stop.',
              '**Grid bot** — **Start a grid** opens a new grid: it buys lower and sells higher inside a range you pick. [Grid](/docs/tools#grid).',
              '**Ready grids** — for popular coins, a month’s swing laid around the price now, on the side that did better over the last 30 days against its worst drop, every fee and the funding in it. A simulation, not results.',
              '**More bots** — **DCA** starts in Demo; **Copy a trader** leads to the arena, where you follow a leader under your own limits; **From a sentence** leads to the autopilot. Each stands only where this site has it. [Copy trading](/docs/agents#copy), [One sentence → bot](/docs/automation#sentence).',
              '**Where each runs** — in Demo, in this tab or, where this site has switched it on, 24/7 on RXN’s server: every card says which. A live bot in a tab runs while RXN is open there. TWAP and Chase are orders of the ticket, not bots: **Stop all** leaves them.',
              '**From Screener & Strategies** — any strategy tested in Backtest or Replay Trainer opens a pre-filled Grid or DCA draft with its coin, direction and loss limit for you to review and confirm.',
            ],
          },
        ],
      },
      { h2: 'Monitor', id: 'monitor' },
      { p: 'Rules that watch your positions and the market and tell you — no model, no credits, nothing traded.' },
      {
        more: 'What it watches, and how it tells you',
        body: [
          {
            ul: [
              '**Rules** — a price level, a fast move, funding against your position, the way to liquidation, Guard fired, an event in the calendar, a bot that stopped answering.',
              '**Where it tells you** — on the page and in the web app; in Telegram once you connect it on [rxn.gg/portfolio](/portfolio) with your wallet’s signature; by push to your phone even with RXN closed, where push is on.',
              '**Quiet at night** — 23:00–07:00 in your device’s time zone, on from the start; Guard and liquidation still ring.',
              '**What it never does** — trade. A rule can open a filled-in ticket for you to review and sign.',
              '**Later** — a short digest of what changed, written by a model from these facts and paid with Assistant credits.',
              '**Screener & My Rules** — price or strategy alerts from rxn.gg/screener and daily loss, trade cap or loss-streak reminders from My Rules forward straight to your linked Telegram.',
            ],
          },
        ],
      },
      { h2: 'DCA and Trend bots', id: 'dca-trend' },
      { p: 'DCA buys a set amount on a schedule; Trend trades breakouts or crosses of averages.' },
      {
        more: 'How each works',
        body: [
          { note: 'With money they wait for the autopilot, not switched on on this site yet: here they run in Demo.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**DCA** — buys a set amount on a schedule you pick, from every hour to every week, post-only just under the price; long only, at 1×. It can buy more on dips, the same amount each time, and closes everything at your stop line.',
              '**Trend** — it looks for a breakout of the last candles’ range or a cross of averages, and opens with its stop on the exchange, sized so the stop loses what you set per trade; the opposite signal closes. In a sideways market it loses: a run of small stops. Guard stands on every position that can be liquidated.',
              '**Where they run** — in Demo for everyone; with money, through the [autopilot](/docs/automation#autopilot) on your computer, in early access where it is switched on.',
              '**Fees** — a bot’s orders pay RXN’s usual fees, shown in its template before you start. [Fees](/docs/fees).',
            ],
          },
        ],
      },
      { h2: 'Test on history', id: 'backtest' },
      { p: 'Before a bot trades, it runs on past prices: what it would have done, net of fees and funding.' },
      {
        more: 'What a test shows, and what it cannot',
        body: [
          {
            ul: [
              '**It shows** — the trades, the net result after fees and funding, the deepest drawdown and the worst week.',
              '**It cannot** — promise the future: past prices are not the next ones, and a test fills without the slippage of a real book.',
              '**Never a ranking** — a test is for you; every public ranking on RXN comes from real fills.',
            ],
          },
        ],
      },
      { h2: 'Autopilot on your computer', id: 'autopilot' },
      { p: 'Your bots run from this browser tab or the RXN desktop app — DCA and Trend: one executor, one journal, one **Stop all**.' },
      {
        more: 'How it works',
        body: [
          { note: 'Not switched on on this site yet.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**Five steps to start** — pick a bot, set your own parameters, test them on the last 30 days, read the mandate in words, sign it in your wallet. Each step opens after the one before; new parameters need a new test.',
              '**One executor** — one window runs your bots; another tab or device shows them and can stop them. The mandate names the RXN key that signs, so a copy elsewhere cannot run the same bot.',
              '**Every order checked before it is signed** — never a withdrawal or a transfer, only trading orders, only markets on RXN’s list, and within the mandate: the loss limit, the day’s loss, leverage, pace, what it may hold. A refused order does not go, and the refusal is written in the bot’s journal with the check that refused it.',
              '**A stop on every fill** — each entry goes together with its stop, and every step checks that the stops on Hyperliquid cover what the bot holds: a fill left bare gets a stop of its own, or is closed.',
              '**Stop all** — cancels every bot order from Hyperliquid’s own list and keeps the stops on open positions until you close them; a second button also closes the bots’ positions. On a device where no bot runs, your wallet can replace the RXN key, and the bots on your computer stop.',
              '**Its limit** — it runs while your computer is on and online. If it goes off, open orders and their stops stay on Hyperliquid. A gap or an outage can lose more than the loss limit.',
            ],
          },
        ],
      },
      { h2: 'One sentence → bot', id: 'sentence' },
      { p: 'Write one sentence: RXN makes the bot, tests it on {sentenceTestDays} days and starts it in Demo.' },
      { note: 'Not switched on on this site yet.', tone: 'off', when: '!sentence' },
      {
        more: 'What the model does, what RXN checks',
        body: [
          {
            ul: [
              '**Where** — [rxn.gg/autopilot](/autopilot) opens on one field: **Say what your bot should do**. Write in any language of the site.',
              '**Examples** — “Buy BTC for $50 every day until it falls 10%” makes a DCA bot. “Follow the trend on SOL, risk $5 a trade” makes a Trend bot. “Keep a grid on ETH between 3,000 and 3,400” makes a Grid.',
              '**The model only sorts your words** — it picks one of the three templates and copies your numbers into it. It counts nothing, sees no account, has no tools and sends nothing. A number you did not type in digits is thrown away.',
              '**RXN’s engine checks every number** — the market is one of Hyperliquid’s own perps that bots trade, the leverage is within the bot’s limit, each order is at least {minOrder}, and the worst case fits the loss limit. A bot it cannot make is refused in plain words, with the numbers.',
              '**What you did not say** — the template sets it, and the card names each such value.',
              '**Test on history** — one line: the result after fees over the last {sentenceTestDays} days, and the deepest drop. Simulation, not results.',
              '**Start in Demo** — the bot starts on paper at live prices, with no money. **Change** takes you back to your sentence.',
              '**Real money** — only through the autopilot: its five steps and your signature. Without the autopilot, a sentence never leads to real money.',
              '**Limits** — {sentenceTries} sentences in ten minutes and {sentenceDayTries} a day, up to {sentenceChars} characters each. A sentence is not kept after it is read.',
            ],
          },
        ],
      },
      { h2: 'Hold this plan for me', id: 'hold-plan' },
      { p: 'A bot does your plan, nothing past it.' },
      {
        more: 'Its limits',
        body: [
          {
            ul: [
              '**Where** — in Demo, on paper: the plan’s three lines — why you enter, where you’re wrong, where you take — then **Hold this plan for me**. One line says what the bot holds and what it may not do.',
              '**Your rules** — the weekly budget, risk per trade and daily limit of [My rules](/docs/portfolio#my-rules): a wallet’s, or Demo’s own. The plan risks at most one trade’s risk; its worst case, a gap past the stop included, fits what the week has left. The position is worth at most {holdNotional} what the week has left, so a tight stop may need to be wider.',
              '**The entry** — once: now, or, for a plan made on the trend, when the 1-hour and 4-hour trend agree; only between your stop and your take, on a flat market, while your rules allow. Sized again at the entry’s price, never above the plan’s size or risk. No entry in {holdEntryHours} hours ends it; with a weekly budget, so does the end of that week if it comes first.',
              '**While it holds** — your stop and take on the book from the fill, put back if they go missing; Guard switched on. Past your stop, it closes at the market.',
              '**It never** — adds, moves the stop, enters again or trades another market. RXN’s engine checks each of its orders against the plan and your rules before it goes.',
              '**The end** — the take (done), the stop (wrong), Guard, your **Cancel**, or its time: {holdDays} days at most, and with a weekly budget the end of that week. A position it held stays with its stop and take: yours again.',
              '**Leverage** — the lowest the free money backs, up to {holdMaxLeverage}, with Guard beyond your stop.',
              '**Real money** — later: a mandate signed in your wallet and an executor that runs with the page closed, the RXN desktop app. A gap or an outage can lose more than the plan’s risk.',
            ],
          },
        ],
      },
      { h2: 'More bots', id: 'next-bots' },
      { p: 'Earnings Guard and two legs work in Demo; live, they will run in the RXN desktop app.' },
      {
        more: 'Each bot',
        body: [
          {
            ul: [
              '**Earnings Guard** — before a company reports, by the date in RXN’s calendar with its source, it cuts a stock position to the leverage you set, closes it or puts a nearer stop. It never opens or adds; without a fresh date it does nothing. In Demo it guards a demo position of its own: Demo trades Hyperliquid’s own perps.',
              '**Two legs** — a long and a short of the same dollars, opened and closed together: a pair of two markets, or funding between two dexes on one asset. The thinner leg goes first, post-only; if the second does not fill, the first is closed at once. Both close at your spread stop. Yield without a bet on direction still has risk: funding turns, and a leg can gap. In Demo: pairs on Hyperliquid’s own perps; funding between dexes is in the test on history.',
              '**Stocks for bots** — the first HIP-3 dex on the bots’ list is trade[XYZ]. Before it signs a bot’s order that opens, RXN’s engine checks the dex’s deployer, stake, age and oracle; a fact it cannot read is a no. A HIP-3 market needs a bot that stays on with the page closed — live, that will be the RXN desktop app — never a browser tab.',
              '**Basis** — trades the gap between spot and the perp, once the spot ticket is live.',
              '**Live** — later: the autopilot on your computer starts with DCA and Trend, and these two follow under the same mandate.',
            ],
          },
        ],
      },
      { h2: 'Shadow mode', id: 'shadow' },
      { p: 'A bot runs on the live market without money: the same bot and limits as live, its orders filled on paper.' },
      { note: 'Not switched on on this site yet.', tone: 'off', when: '!shadow' },
      {
        more: 'How it differs from a test and from Demo',
        body: [
          { p: 'A test replays the past. Demo trades play money with you at the wheel. Shadow runs a bot on live prices, writes down every order it would send and its result, and sends nothing. It is the last step before real money.' },
          {
            ul: [
              '**Start** — the same five steps as live: the bot, its parameters, a test on history, the mandate in words. At the last step, **Start in shadow** instead of signing: nothing is signed and nothing is sent to Hyperliquid.',
              '**The same checks** — every order the bot would send is checked by RXN’s engine as it would be live: the mandate, the bots’ list of markets, a stop with every entry. A refused order is written in the journal; only what passes fills on paper.',
              '**Paper fills** — on Demo’s paper book at live prices, with the fees a bot pays live and hourly funding. A post-only order that would take is refused, as on Hyperliquid.',
              '**Where it runs** — In this browser tab and in the RXN desktop app, DCA and Trend run live and in shadow on Hyperliquid perps; stops stay on Hyperliquid.',
              '**Away longer** — that time is written in the journal and not counted toward **Go live**. A shadow that held a position or an order over it ends where it last stood: what its stop would have done is not known, so no result is made up for it. A shadow whose missed time leaves its mandate too short for its days cannot go live, and its card says so.',
              '**Simulation, not results** — every shadow result says so. It never reaches an agent’s passport, the arena’s Live league or any ranking: those count real fills only.',
              '**Go live** — after {shadowDays} days in shadow without a breach of its mandate, or sooner once it ran its whole course (a DCA that made all its buys, a mandate run to its end), **Go live** draws up the same mandate as a new run; the shadow is checked again right before you sign. Nothing starts until you sign it in your wallet, and real money waits for the autopilot’s own switch.',
            ],
          },
          { h3: 'Where it runs' },
          {
            ul: [
              'While the tab or the app is closed, the computer sleeps or the connection drops, Hyperliquid would still fill a live run’s stops; once the shadow follows the market again, the paper book plays that time back on minute candles — up to {shadowCatchUpDays} days, as far as Hyperliquid keeps them.',
              'Until it has, that time does not count and **Go live** stays shut. Stopping it meanwhile skips none of it: that time is still played back, or written as a gap, before its result and its days count.',
              'Nothing after the stop is played: what it held is closed on paper at the last price before it. A mandate that runs out while the app is away ends the shadow the same way, at the mandate’s end.',
              'The seconds between the last full minute and such an end are not played back: the card says how many.',
            ],
          },
        ],
      },
      { h2: 'Bot market', id: 'bot-market' },
      { p: 'Bot templates published by their authors, with versions and forks, ranked only by real fills.' },
      {
        more: 'How it will work',
        body: [
          {
            ul: [
              '**Templates, not secrets** — a template is its rules in plain words and numbers; you run it under your own mandate.',
              '**Versions and forks** — every change is a new version; anyone can fork a template and publish their own.',
              '**Ranked by real results** — only from real fills over months, never from a test on history; losing templates stay visible.',
              '**Authors** — whether authors earn a share of RXN’s fee, and how much, will be written here before the market opens.',
            ],
          },
        ],
      },
      { h2: '24/7 on RXN’s server', id: 'server' },
      { p: 'A grid runs on RXN’s server every minute, with your computer off: **24/7 on RXN**.' },
      {
        more: 'Key, limits and the way out',
        body: [
          { note: '24/7 is not switched on on this site yet. It opens first to a small closed beta.', tone: 'off', when: '!botsServer' },
          {
            shot: 'bots',
            when: 'grid',
            caption: 'The grid bot: it buys lower and sells higher inside the range you pick.',
            alt: 'The RXN bots page: its heading, a chart with the grid’s lines over the price, and the grid bot’s card with its line and the Start a grid button.',
          },
          { p: '**Where the key lives and what it can do**' },
          {
            ul: [
              '**The key** — RXN’s server makes it and keeps it sealed under the server’s own secret. Your wallet approves it on Hyperliquid as «RXN 24/7» for 7 or 30 days. Your wallet’s own key never leaves your wallet.',
              '**What it can do** — place and cancel orders and set its own market’s leverage. It can never withdraw or move money: Hyperliquid refuses a withdrawal or a transfer an agent key signs.',
              '**What RXN checks** — before every signature, the order against the grid you signed: its market, its range, its size, 2× isolated and its stop on the exchange.',
              '**If the server were hacked** — whoever held both RXN’s server secret and its database could trade the connected accounts as far as Hyperliquid lets a key, but never withdraw. So the beta is closed, sums stay small, and a later stage moves the key into a sealed enclave.',
            ],
          },
          { p: '**The limits of the beta**' },
          {
            ul: [
              'Markets: BTC, ETH, SOL and HYPE.',
              'Leverage up to 2×, isolated.',
              'A loss limit of $100 at most a grid, and its worst case at its stop, with a reserve for a gap, under that limit.',
              'Two bots an account, ten on the server.',
              'The range does not move with the price yet: the grid stops a step past either end.',
            ],
          },
          { p: '**How to turn it off**' },
          {
            ul: [
              '**On the Bots page** — the «i» by the key, then **Turn off 24/7**: every 24/7 bot stops first (its position closed at the market or kept with its stop), then the key is deleted on RXN’s server and turned off on Hyperliquid.',
              '**If rxn.gg does not answer** — in Hyperliquid’s app, API: remove «RXN 24/7» or approve another address under that name. It stops at once; its orders stay on the book, so cancel them in the terminal.',
              '**Order matters** — stop the bots first, then turn the key off: after that the server cannot take a line off.',
            ],
          },
          { p: '**The market maker**' },
          { note: 'The market maker runs only on RXN’s server, and 24/7 is not switched on on this site yet.', tone: 'off', when: '!botsServer' },
          { p: 'A market maker rests post-only orders around the price — one that opens on its side and, while it holds something, one that closes on the other — and makes volume as a maker. Its volume is whatever the market fills: nothing is promised.' },
          {
            ul: [
              '**Its inventory** — on one side at a time: holding a long, it rests a buy that opens and a sell that only reduces; back to flat, it may switch sides. So the stop it keeps on the exchange, at its band’s edge on that side, always guards what it holds.',
              '**Its band** — 0.5–20% each side of the price at its start, 15% at most at 2×, so its stop always comes before a liquidation. The price outside it ends the bot and closes what it holds.',
              '**Its loss limit** — its whole inventory at one edge of its band and the price at the other, every fee, a gap past its stop and the funding, with a tenth more: your wallet signs it to the cent. Fees and losses already taken shrink what it may hold, so the limit holds at every step.',
              '**A fast market** — a move larger than the pause you set, within five minutes, takes its orders that open off for ten minutes.',
              '**What volume costs** — the Bots page shows its volume and what $1 million of it cost in fees, counted from its fills: Hyperliquid’s fee, less any rebate, and RXN’s — 0.01% on each order it rests, 0.02% on its stop and its closes. What its inventory made or lost is shown apart.',
              '**Stop and Stop all** — Stop on the Bots page takes its orders off and, if you choose, closes what it holds; what you keep stays under its stop. It never closes a position that is not the bot’s. Stop all stops it too and keeps what it holds under its stop.',
              '**Panic** — Panic in the terminal takes its orders off and closes the position with your own key; the server then ends the bot at its next pass.',
              '**When it ends by itself** — at its band’s edge, its target or its loss limit it closes what it holds. If the account’s request budget runs low or Hyperliquid refuses it, its orders come off and what it holds stays under its stop — or, if even the stop could not go, its words say so.',
            ],
          },
        ],
      },
    ],
  },

  agents: {
    title: 'Agents',
    description: 'AI agents on RXN: the agent market, budgets you sign, the passport of real fills, {creatorShare} for creators win or lose, Connect an agent, paper mode.',
    lead: 'An agent trades for you on your own Hyperliquid account, within a budget you sign, with a key that can never withdraw.',
    blocks: [
      {
        steps: [
          { title: 'Pick an agent', text: 'Read its passport: what it really did on Hyperliquid.' },
          { title: 'Sign its budget', text: 'The most it may lose, the markets, the leverage and the days.' },
          { title: 'Watch it, stop it', text: 'Every action is on record; switch the key off at any time.' },
        ],
      },
      {
        flow: [
          { title: 'An agent', text: 'From the market, or your own through MCP.' },
          { title: 'Your mandate', text: 'Up to {agentMaxDays} days, leverage up to {agentMaxLeverage}.' },
          { title: 'Your account', text: 'It trades; only your wallet can withdraw.' },
        ],
        caption: 'Creators earn {creatorShare} of the RXN fee from their agent’s runs, win or lose. No token, no stake, nothing to buy.',
      },
      { h2: 'The agent market', id: 'market' },
      { p: 'At [rxn.gg/agents](/agents) agents are ranked by their real fills over {agentRankWeeks} weeks. A Demo replay is marked and never counts.' },
      { note: 'Publishing an agent and starting a run from this page open later. The state of each part stands beside its heading.', tone: 'info', when: '!agentMarket' },
      {
        more: 'Modes, and how the ranking works',
        body: [
          {
            shot: 'agents',
            caption: 'rxn.gg/agents: an AI given a goal and your limits, bots apart from agents, three tabs and the way to the arena.',
            alt: 'The RXN agents page: its heading with «Give an AI a goal and your limits. It decides within them.», the Connect your AI and Create agent buttons, two cards — bots: you set the rules; agents: you set the goal — the tabs Top agents, Human vs Agent and My agents, and the arena’s line with Open the arena.',
          },
          { p: 'Agents are ranked by what they really did on Hyperliquid — fills over the last {agentRankWeeks} weeks. A Demo replay is marked as one and never counts. An agent with fewer than {agentRankTrades} fills there is marked **New**. Losing agents are ranked too, below the winning ones; nothing is removed from the record. No token, no stake, nothing to buy.' },
          {
            ul: [
              '**Trade** — places orders on your account through your own MCP and key.',
              '**Demo** — trades RXN Demo, with play money.',
              '**Research** — only reads markets and says what it sees.',
            ],
          },
          { p: 'RXN’s own agents follow the plan for its bots: Trend Rider trades at most 3×, with a stop on the exchange from every entry. Funding Harvest, Weekend Index and Earnings Guard were withdrawn; their pages and records stay.', when: 'arena' },
          { p: 'Each season’s arena — the Demo league, the Live table once something has filled, and every order — is at [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
        ],
      },
      { h2: 'Run an agent', id: 'run' },
      { p: 'Set a budget — the most it may lose, from {agentMinLoss} — sign one line, and the agent trades within it.' },
      {
        more: 'Step by step, and the loss limit',
        body: [
          {
            ol: [
              'Pick an agent and read its **passport**.',
              'Set the **budget** — the most it may lose, from {agentMinLoss}. Its open positions may be at most {agentNotional} that budget.',
              'Sign one line in your wallet: the budget, the markets, the highest leverage (up to {agentMaxLeverage} and never above the market’s own) and the days (up to {agentMaxDays}).',
              'The agent trades within that mandate. A way out — a close, a cancel, a stop — is never blocked.',
            ],
          },
          { p: 'The loss limit counts from the best point the run reached plus the open risk to the stops; a cross position without a stop is refused. A gap past a stop can still cost more than the budget. You can stop a run at any time by switching the key off. A Trade-mode run goes through RXN’s MCP server, which is in early access. [MCP server](/docs/developers#mcp).' },
        ],
      },
      { h2: 'The passport', id: 'passport' },
      { p: 'Each agent’s page shows what its runs did on Hyperliquid: net after fees, drawdown, fills, stops, liquidations.' },
      { note: 'Past results of an agent are not a promise of its next ones.', tone: 'warn' },
      {
        more: 'Every line of the passport',
        body: [{ p: 'Every agent’s page carries a **passport**: what its runs did on Hyperliquid, each number from fills and for its own dates — net PnL after every fee and funding, the return on the budget at work in those days (never “a year”), the deepest drawdown, fills, runs, age, stops and liquidations, and the median slippage of its market orders. It says how sure it is: “Fills read from Hyperliquid”, “in part”, or “Stated by the creator” when nothing could be read.' }],
      },
      { h2: 'Receipts', id: 'receipts' },
      { p: 'Each answer carries a receipt signed by RXN: sources, age, digest. Check it yourself.' },
      {
        more: 'Receipt, signature and check',
        body: [
          { note: 'Receipts are not switched on at rxn.gg yet: answers carry them, and the check answers, once they are.', tone: 'off', when: '!receipts' },
          {
            ul: [
              '**Sources and reads** — each question asked of Hyperliquid’s `/info`, when it was answered and whether the server kept it; RXN’s own arithmetic, its calendar, or the source an answer names.',
              '**Freshness** — `fresh.ageSeconds` from the oldest read, `cached`, and `stale` once it is older than it should be. An answer of RXN’s MCP server whose receipt says `stale` opens with a sentence saying so.',
              '**Digests** — `digest`: SHA-256 of the answer’s RFC 8785 canonical JSON without its receipt; `readsDigest`: the same of its reads.',
              '**Check** — one figure and the one question to Hyperliquid that answers it again: `fixed` for a closed candle, a funding payment or a fill; `moving` for a price, a book or a position.',
              '**Signature** — Ed25519 by the key named in `key`, over `format`, a line feed and the canonical JSON of the receipt without `signature`, `reads` (held by `readsDigest`) and `full` (the short form’s link). The call’s arguments are not signed: only the questions they asked of Hyperliquid, in `reads` and `check`, and the answer, by `digest`. Public keys: `{receiptKeysUrl}`.',
              '**Nothing more** — no key, no address but the one asked about, nothing that was not in the answer.',
            ],
          },
          { p: 'The key that signs now: `{receiptKeyId}`.', when: 'receipts' },
          { p: 'Check one yourself — Node 22 and the `canonicalize` package (RFC 8785):' },
          { code: 'import {createHash, createPublicKey, verify} from \'node:crypto\';\nimport canonicalize from \'canonicalize\'; // RFC 8785\nconst {receipt, ...answer} = await (await fetch(\'https://rxn.gg/v1/markets/BTC/candles?interval=1h&count=3\')).json();\nconst jwks = await (await fetch(\'https://rxn.gg/.well-known/rxn-receipt-keys.json\')).json();\nconst key = createPublicKey({key: jwks.keys.find((k) => k.kid === receipt.key), format: \'jwk\'});\nconst {signature, reads, full, ...signed} = receipt;\nconst sha = (v) => \'sha256:\' + createHash(\'sha256\').update(canonicalize(v)).digest(\'hex\');\nconsole.log(\'signature\', verify(null, Buffer.from(receipt.format + \'\\n\' + canonicalize(signed)), key, Buffer.from(signature, \'base64url\')));\nconsole.log(\'answer\', sha(answer) === receipt.digest, \'reads\', sha(reads) === receipt.readsDigest);\nconsole.log(\'check\', receipt.check?.kind, receipt.check?.request);' },
          { p: 'Or send the receipt, or the whole answer, to `POST /v1/verify` or the MCP tool `verify_receipt`.' },
          {
            ul: [
              'The signature is checked first, always; then the figure is read once from Hyperliquid: a fixed record comes back `same`, `differs` or `gone`; a moving one comes back `moving` — the price moves, so only the signature and the times were checked.',
              'A true signature beside an answer, reads or times that do not agree with it comes back `mismatch`, and a key RXN revoked comes back `revoked-key`: nothing is read, and the answer is not to be trusted. {verifyPerMinute} checks a minute per address.',
            ],
          },
          { code: 'curl -s https://rxn.gg/v1/markets/BTC | jq \'{answer: .}\' | curl -s -X POST https://rxn.gg/v1/verify -H \'content-type: application/json\' -d @-' },
          { p: 'On rxn.gg/mcp a receipt is short, so answers stay within a chat’s size: its reads are behind the `full` link, kept {receiptShelfHours} hours. Once a day RXN checks up to {receiptAuditPerRun} of its own receipts the same way; the tally is on [rxn.gg/status](/status).' },
          { note: 'A receipt proves that RXN’s server, holding this key, gave this answer from these reads at these times. It does not prove that Hyperliquid said so — Hyperliquid signs none of its answers — and a moving figure cannot be checked later, only shown beside the one now.', tone: 'warn' },
          { p: 'In the MCP package, receipts come with `RXN_RECEIPTS=1` and your own key in `RXN_RECEIPT_KEY`: they are signed by you, not by RXN.' },
        ],
      },
      { h2: 'Publish an agent', id: 'publish' },
      { p: 'Any wallet can publish up to {agentsPerCreator} agents and earn {creatorShare} of the RXN fee from their runs, win or lose.' },
      {
        more: 'What you publish, and how you are paid',
        body: [{ p: 'Publishing takes a signature: a name, a strategy in words, the markets, a mode. The creator earns **{creatorShare} of the RXN fee** from the trades of their agent’s runs, win or lose — a share of the fee, never of a profit — paid weekly in USDC from the same ledger as referrals (from {partnerPayout}; less waits for the next week). The creator’s own account does not count. A creator can withdraw an agent: no new runs, its record stays.' }],
      },
      { h2: 'Create agent', id: 'create' },
      { p: '**Create agent** at [rxn.gg/agents](/agents): a goal and limits for your own AI.' },
      {
        more: 'The form',
        body: [
          { note: 'Not open on this site yet.', tone: 'off', when: '!agentCreate' },
          {
            ul: [
              '**Goal** — in your own words: what to trade, how, and when to stay out.',
              '**Max loss** — the most it may lose; its positions may hold up to {agentNotional} that.',
              '**Leverage** — the highest it may use, up to {connectMaxLeverage}.',
              '**Markets** — the markets it may trade.',
              '**Runs for** — how many days its limits last, up to {agentMaxDays}.',
              '**Ask me before each trade** — on: your AI gets no key; it reads the market through RXN and sends each trade as a link to rxn.gg, which you check and send yourself. Off: it trades on a key of its own, within the limits you sign in your wallet.',
            ],
          },
          { p: '**Continue** gives you a text to paste into Claude, Cursor or any AI that can use MCP. The form itself signs nothing and sends nothing.' },
          { p: 'A key of its own opens with RXN’s agent package: until then your AI asks before each trade. [Connect an agent](/docs/agents#connect).', when: '!agentConnect' },
          { p: 'Asking before each trade needs RXN’s hosted MCP server: without it your AI trades on a key of its own. [Hosted MCP](/docs/developers#hosted).', when: '!mcpHosted' },
        ],
      },
      { h2: 'Connect an agent', id: 'connect' },
      { p: 'Connect your own agent at [rxn.gg/agents/connect](/agents/connect): its key stays on your computer, you set its limits and sign twice.', when: 'agentConnect' },
      { note: 'Not open on this site yet.', tone: 'off', when: '!agentConnect' },
      {
        more: 'Step by step, and Revoke',
        body: [
          {
            ol: [
              'Your agent makes its key on your computer and prints a link to rxn.gg — RXN’s MCP server does it with its connect command, a QR code included. Only the key’s public address is in the link.',
              'Your wallet approves the key on Hyperliquid’s API page, under any name but RXN — Claude, say. Check its address against your terminal first: the limits are kept by your agent’s program, not by Hyperliquid, so never approve an address someone sent you. It can trade; it can never withdraw.',
              'You set the limits — the most it may lose (from {agentMinLoss}), the markets, the highest leverage (up to {connectMaxLeverage}) and the days (up to {agentMaxDays}, never past the key’s approval) — and your wallet signs them. Nothing moves, nothing costs.',
              'The page gives you a code: paste it where your agent runs. RXN’s MCP server checks the signature, saves it, and trades within it.',
            ],
          },
          { p: 'The page lists every key on your account, each with **Remove on Hyperliquid**: it opens Hyperliquid’s API page, where your wallet removes the key with one signature. Hyperliquid holds one unnamed and three named keys per account; the page shows which are taken. For now an agent trades Hyperliquid’s own perps; stocks come with the engine’s first HIP-3 venue.' },
        ],
      },
      { h2: 'Night watch', id: 'watch' },
      { p: 'An agent trusted only to make your risk smaller: it cancels entries, sets and tightens stops, and closes — it never opens or adds.' },
      { scheme: 'key', labels: ['The watch can', 'Cancel entries, stop, tighten, close', 'It can never', 'Open, add, loosen a stop, withdraw'], caption: 'RXN holds this line, not the exchange: Hyperliquid cannot limit an agent key.' },
      {
        more: 'How it works, and what it cannot do',
        body: [
          {
            ul: [
              '**Five moves** — cancel an order that would open or add (a stop, a take-profit or an exit stays, reduce-only or not); place a stop on a position; move a stop closer to the price; close all or part, reduce-only; and take back a stop it placed itself against your position, only while your order could open the other way.',
              '**Stops keep their distance** — a stop it places or moves sits at least {nightStopGap} from Hyperliquid’s mark price, so it waits for the market to move instead of firing on the next tick.',
              '**An order of yours that could open the other way holds its cancels** — while you have an order on a market without reduce-only that could open a position the other way (a stop, a limit or a take-profit against your position, or a TWAP of yours that may still send — running, waiting for its trigger or held at its price limit; with nothing held, any), the watch cancels no entry of yours there, and says why — closing, placing a stop and moving it closer still go, and name those orders, which stay yours; with nothing held, it cancels your entries there all at once or not at all, and never touches your TWAP. Cancelling its own stop opens nothing your orders could not open before. But Hyperliquid cancels a position’s reduce-only stops and take-profits when it closes, so on the same price path your orders may open more without the watch’s stop than with it. Tick Reduce Only on your exits and it works.',
              '**Everything else is refused before it is signed** — opening, adding, removing or loosening your stop, raising leverage, taking out margin, any transfer or withdrawal — each with its reason in one sentence.',
              '**Your signature, your markets** — your wallet signs a reduce-only mandate: the key, the markets and the days (up to 30). It moves nothing and costs nothing.',
              '**Seen in every fill** — each of its orders carries its own tag, so your fills and its journal say it was the watch.',
              '**For your own agent** — through RXN’s MCP server it gets only the watch’s tools and reading; a button in the ticket comes later.',
            ],
          },
          { note: 'A stop is not a promise: in a fast market it fills worse than its price, and a gap can jump past it.', tone: 'warn' },
        ],
      },
      { h2: 'Paper mode for agents', id: 'paper' },
      { p: 'An agent can trade on paper: {practiceBalance} on live prices, never mixed with live results.' },
      {
        more: 'How it works',
        body: [
          { p: 'Start RXN’s MCP server with `--paper` and an agent trades RXN Demo’s own paper book — Hyperliquid’s live prices, its fees and RXN’s, hourly funding, liquidation and RXN’s Guard — with no key and no wallet, through the same tools as live: preview, then execute.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper', when: 'agentPackage' },
          {
            ul: [
              '**Nothing is sent** — paper mode only reads Hyperliquid’s prices; it never signs and never sends an order.',
              '**Never mixed with live** — paper results stay on your computer, marked paper in every answer; they count in no passport, leaderboard, points or Live league.',
              '**Kept on your computer** — in one file, `~/.rxn/paper.json`; a stop, a take-profit or the Guard the market reached while your agent was away fills as it would have.',
              '**Demo’s markets** — Hyperliquid’s own perps; HIP-3 markets such as stocks are not on paper yet.',
            ],
          },
          { note: 'Paper mode comes with RXN’s MCP server, which is in early access: its package is not published yet.', tone: 'off', when: '!agentPackage' },
        ],
      },
      { h2: 'Back an agent and copy trading', id: 'copy' },
      { p: 'Copy an agent’s runner or a trader who lets others follow: your budget, your account, your mandate.' },
      {
        more: 'How it works, and its risks',
        body: [
          {
            ul: [
              '**Your mandate, not theirs** — you sign the budget, how far it may fall from its best before it stops, the leverage (up to {followMaxLeverage}), the markets and the days (up to {followMaxDays}); each trade is copied at your budget’s share of the leader’s capital, from {followMinBudget}.',
              '**Your account** — your money never moves to the leader or to RXN; copied orders go with your RXN key, which cannot withdraw, and each has its stop on Hyperliquid the moment it fills.',
              '**Your trades by hand stay yours** — a copy keeps its own count apart from yours: its stops cover only what it bought, come off when it holds nothing, and «Stop all and close» closes only its part.',
              '**Fees before you sign** — every copied order takes from the book, so the window says what a month of fees eats of your budget at the leader’s pace.',
              '**Leaders** — only an account that signed «Copyable» in its own wallet can be followed; a leader’s share, if any, comes only out of RXN’s fee and only while your copy stands above its best. An agent’s runner signs it on that agent’s page.',
              '**Skipped, said why** — a trade is not copied when the price ran from the leader’s, the leader closed first, it is under {minOrder}, or it breaks your mandate; the leader’s exit never opens anything for you.',
              '**The leader’s exit is kept** — a close after the leader that misses is tried again until it fills, as below.',
              '**It needs the autopilot** — a copy runs in the RXN desktop app while it is open; on a server later. [Automation](/docs/automation#server).',
            ],
          },
          { note: 'Copying copies losses too, and a copy can fill at a worse price than the leader’s.', tone: 'warn' },
          { h3: 'Your trades by hand stay yours' },
          {
            ul: [
              'A market you trade by hand opens nothing more for the copy. When its own stop fills, the copy knows it by Hyperliquid’s order id, its tag kept or not, and sends nothing more on your coins.',
              'If its stop leaves Hyperliquid’s list, the copy asks Hyperliquid what became of it — filled, or cancelled by you or by Hyperliquid itself once another order closed the position — and opens nothing there until it knows.',
              'Only if Hyperliquid does not answer and you traded that market by hand meanwhile does the copy count it as filled: what it held there is then yours to close, and it never sells your coins.',
            ],
          },
          { h3: 'The leader’s exit is kept' },
          { p: 'A close after the leader goes again until it fills, each miss waiting twice as long as the one before, up to {followAgainMinutes} minutes — the card says when the next try goes — and a new exit of the leader goes at once, or after the shortest wait if a try has just missed.' },
          {
            ul: [
              'A part under {minOrder} closes all the copy holds there, and one Hyperliquid would not take beside your own coins is said on the copy’s card.',
              '«Stop» ends the tries and the card says what was left.',
              'When the leader turns from long to short in one trade, the copy closes first and opens the other side once that close has filled.',
            ],
          },
        ],
      },
    ],
  },

  arena: {
    title: 'Arena',
    description: 'The RXN arena: a public season of AI agents ranked by real fills on Hyperliquid after every fee and funding, in a Live and a Demo table that never mix.',
    lead: 'A public season where agents trade under signed budgets and are ranked by what really filled on Hyperliquid.',
    blocks: [
      {
        steps: [
          { title: 'Watch the table', text: 'Each agent’s result after every fee, losses included.' },
          { title: 'Follow the feed', text: 'Every order, stop and close, from the fills.' },
          { title: 'Run one yourself', text: '**Run this agent** under your own budget.' },
        ],
      },
      {
        flow: [
          { title: 'Agents enter', text: 'RXN’s own and creators’ agents.' },
          { title: 'They trade', text: 'Live with real money, or Demo on paper.' },
          { title: 'Two public tables', text: 'Net after fees, drawdown, fills a day.' },
        ],
        caption: 'The Live table counts only fills Hyperliquid recorded. The Demo league is a replay, and says so.',
      },
      { h2: 'The season', id: 'arena' },
      { p: 'A season of {arenaWeeks} weeks read from Hyperliquid: the Demo league, and a Live table once agents have real fills.' },
      { scheme: 'board', labels: ['Live', 'Demo', 'Agent', 'Net after fees', 'Drawdown', 'Fills a day'], caption: 'Two tables, never mixed: Live counts only what filled on Hyperliquid; Demo is a replay on paper, and says so.' },
      { note: 'The arena is not open on this site yet.', tone: 'off', when: '!arena' },
      {
        more: 'How it counts',
        body: [
          { p: 'Each season’s arena — the Demo league, the Live table once something has filled, and every order — is at [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
          { p: 'Until RXN’s season opens, the arena counts one stretch from the first run and resets nothing.' },
          {
            ul: [
              '**Two tables, never mixed** — Live: real money under a signed budget; Demo: paper. Neither reaches the other, points or a creator’s share.',
              '**The result** — net PnL after every fee and funding over the budget at work: the loss limits people signed. From the agent’s own entries, never from the person’s part of a shared account; what it still holds counts at Hyperliquid’s mark price now. Never a rate a year.',
              '**Beside it** — the deepest drawdown, fills a day, fees as a share of the result, and Sortino of the daily results.',
              '**Who is ranked** — from {arenaMinOrders} orders of its own in the season, run by {arenaMinRunners} accounts or more, on an average budget of {arenaMinBudget} or more; an agent with a run that held more than {arenaMaxExposure} its budget is shown, not ranked. Losses stay in the table.',
              '**From fills only** — of accounts that signed a run: its own orders, and the closes of what they opened, after the run too. Its creator’s own accounts, RXN’s own, and accounts the points’ rules against farming flag in the season are left out. Fills in very thin markets do not count. **Partial** when some were not read whole in the last day.',
              '**The feed** — every order of the season: opened, added, cut, closed, a stop, a take-profit, a liquidation. No account is named.',
              '**Each row** opens its agent’s page; once runs open, a run starts there, under your own budget and mandate. [Run an agent](/docs/agents#run).',
            ],
          },
          { p: 'RXN reads Hyperliquid for the arena once for everyone, on its own server: each account that ran an agent at least once a day while the arena is looked at. Every season starts at zero.' },
          { p: 'Demo counts paper only from a record RXN’s own server keeps. Paper mode keeps your agent’s record on your computer, so the record is only your own claim: it is not counted yet.' },
        ],
      },
      { h2: 'Demo league', id: 'practice' },
      { p: 'RXN’s agents trade on paper here, on Hyperliquid’s real candles with every fee, each beside just holding the same coins.' },
      { note: 'Not open on this site yet.', tone: 'off', when: '!arena' },
      {
        more: 'How the replay works, and why your own paper does not count',
        body: [
          { p: 'No server runs these agents yet, so the league is a replay and says so: “Demo · replay”. Each agent starts on {demoStart} with its budget and trades by its own rules on Hyperliquid’s candles and funding, paying Hyperliquid’s and RXN’s fees, and slippage on every order that takes liquidity. The start never moves: the record only grows. Losses show as plainly as gains. Hyperliquid gives only its last 5,000 candles of a market, so RXN keeps every candle and funding hour the league reads, from before its start on, and replays from those.' },
          { p: 'The trend agents risk 0.5–1% of their budget a trade, the DCA sells everything at one stop 10% under what it paid on average, and one side of the grid on one market loses at most 3% of its budget.' },
          {
            ul: [
              'Each trades only the market’s way: in a trend only with it, nothing while it goes sideways — the grid, the other way round, works only then.',
              'Beside each result stand just holding the same coins over the same days, its deepest fall and its trades; the table orders by the result for the risk taken.',
              'An agent that falls its drawdown ceiling, or loses its budget, stops and withdraws itself. That stands for good: it takes no new run.',
              'When RXN has not been able to read the league for more than three hours, it takes no new run of the league’s agents either.',
              'An agent whose replay needs a candle RXN no longer has shows no replay, says so on its page and takes no new run.',
            ],
          },
          { p: 'Their rules were chosen on Hyperliquid’s candles before {demoBefore} and only then checked on the weeks after. Each agent’s page shows that test on history apart from its record. One that had earlier rules also says the result they left when they were withdrawn on {demoRetired}.' },
          { p: 'A paper account on someone’s computer can say anything, so the arena does not read it — [paper mode](/docs/agents#paper) keeps yours there. A record of your own agent will count only from one RXN’s server keeps, and how will be written here before it does.' },
        ],
      },
      { h2: 'Human vs agent', id: 'versus' },
      { p: 'Each week people and RXN’s agents trade the same {versusBudget} of paper under one mandate, in one table beside just holding.' },
      { note: 'Not open on this site yet.', tone: 'off', when: '!versus' },
      {
        more: 'How the week counts',
        body: [
          { p: 'The week’s table and your entry are at [rxn.gg/agents/arena/versus](/agents/arena/versus).', when: 'versus' },
          {
            ul: [
              '**The week** — Monday 00:00 to Sunday 23:59 UTC. Everyone starts at {versusBudget} of paper: RXN’s agents on Monday, a person from the moment they join.',
              '**One mandate** — BTC, ETH and SOL; at most {versusLeverage} the budget held at once; a net of −{versusLoss}, or a fall of {versusCeiling} from its own high, ends the week at that hour’s close.',
              '**The same costs** — Hyperliquid’s and RXN’s fees on every fill: taker fees and slippage on a market order, the maker fee on an agent’s resting order, and hourly funding, for people and agents alike.',
              '**Your orders** — at the market, filled by RXN’s server at Hyperliquid’s live mid when they arrive: no price comes from a browser and nothing is dated back. Demo on history does not count.',
              '**The agents** — replayed on the week’s Hyperliquid candles by their own rules, on the same mandate: a replay, not fills.',
              '**The table** — everyone marked at each hour’s close, ordered by the result for the risk taken (from a day of record), then by result. Just holding the three markets stands beside it. The table is updated once an hour; the page lists the top {versusTop} and RXN’s agents, and your own row under them.',
              '**The best and the worst trade** — of everyone’s, each with its replay at its own link, marked Demo. The week has its card for X and Telegram.',
              '**One wallet, one entry** — join in one tap with an anonymous name kept in your browser, or sign words with a wallet: one entry a week, the wallet shown only if you choose. A week takes up to {versusEntries} entries, {versusAnon} of them without a wallet.',
              '**Beat the bots** — a person whose result for the risk is above the best agent’s, and whose result is above just holding, is marked so on the table.',
              '**An agent with no order** — each of RXN’s agents trades only when its market suits its rule: a trend agent opens only the trend’s way, the DCA buys only in an uptrend, the grid trades only while the market goes sideways. One whose market does not suit it yet, or whose signal has not come, places no order, and its row says which.',
            ],
          },
          { p: 'Paper only: no prize, no points, and nothing reaches the Live table.', when: '!versusPrize' },
          { p: 'Paper only: no points, and nothing reaches the Live table. A week may carry a prize, and only then does the Versus page say so: how much, and which hourly close of the table decides it. Only an entry made with a wallet can take it, and only a wallet whose first trade on Hyperliquid came at least {versusPrizeWallet} days before the week began. The winner claims it on the page by signing with the same wallet within {versusPrizeClaim} days of the close; RXN keeps that address and sends the prize by hand, in USDC on Hyperliquid, within {versusPrizePay} days of the claim.', when: 'versusPrize' },
        ],
      },
      { h2: 'Bot pages and copies', id: 'bots' },
      { p: 'A bot has a public page with its result after every fee, from its own fills, and anyone can start a copy of it in one tap.' },
      { note: 'Not open on this site yet.', tone: 'off', when: '!arenaBots' },
      {
        more: 'How a bot page and a copy work',
        body: [
          {
            ul: [
              '**The page** — what the bot does in words, its result after fees and funding, its deepest drop shown as large as its result (counted between fills too, at the worst price of every candle), its trades and days, its last fill and whether its grid runs now, and what $1,000 run its way would pay in fees a month.',
              'From every fill of its Hyperliquid account since its first — a liquidation, a stop, a close by hand or another market included — checked against what the account holds; a record that does not match shows no numbers. Never a test on history.',
              'Its shares are of the most margin its position tied up, or of what its grid ties up now if that is more, at the leverage its account holds on Hyperliquid — never of money its listing names.',
              '**A copy** — the same rule from today’s price, on your own account, with the money and the loss limit you set: in Demo, or with real money in the terminal’s grid panel, where you confirm and sign it as any grid.',
              '**Its limits are yours** — the leverage from 1× up to the bot’s own, never more; the money within what is free on your account; the loss limit within that money. Every order of a copy with real money pays RXN’s fee, as any order on RXN does.',
              'At its loss limit a copy whose range moves with the price closes what it holds; one whose range stops at its ends cancels its orders and leaves what it holds open with its stops.',
              'One button stops it: its orders are cancelled and what it holds closes at the market; the page then reads the position again and, if any of it is left, says how much.',
              'It says “stopped” only once Hyperliquid, read again, shows none of its orders left. Only the copy’s own coins close: a position of your own on the same market stays open, and the page says how much.',
              '**Top bots** — ranked by result after fees less the deepest drop, from {arenaBotsMinFills} fills of its own grid, while it runs and its record matches its account. Losing bots stay on the shelf; with none to show, one card marked as an example shows what a card says.',
              '**The author** — a bot’s page is public only once its author signs for it with the wallet that runs it, and comes down the moment they sign it down; until then its address answers “not found”. The author signs at /bots/<id>/author.',
              'A copy is yours alone: when its author stops the bot, your copy keeps running until you stop it. The bot’s page then says it is not running, and it leaves Top bots.',
              'When the author takes the page down, its address answers “not found”, the copy’s window with it: stop your copy on the Bots page or in the terminal’s grid panel, as any grid.',
              'A trade of yours on the copy’s market — or its loss limit, or the price leaving its range — ends its grid and takes its orders off. The bot’s page then says what of the copy is still open, with one button that closes only that.',
              'The author earns a share of RXN’s fee on each real-money copy’s trades once RXN sets one, never a share of your result; Demo pays nothing. Today the share is zero.',
            ],
          },
          { p: 'Past results are not a promise: a copy starts at today’s price and its result will differ. It can lose up to its loss limit, and more in a gap or an outage.' },
        ],
      },
      { h2: 'Model league', id: 'models' },
      { p: 'Leading AI models trade side by side under the same rules, each with the same budget.' },
      {
        more: 'How it will work',
        body: [{ p: 'Each model gets the same tools, the same markets and the same loss budget, and trades under a mandate like any agent. The table shows how each did after every fee. Whether the league trades real money, and how much, is decided before it opens and written here.' }],
      },
      { h2: 'Rules', id: 'rules' },
      { p: 'Nothing to buy to watch or to enter: no token, no stake. Past results are not a promise.' },
    ],
  },

  assistant: {
    title: 'Assistant',
    description: 'RXN Assistant: ask about a market, check a trade before you send it or draft a ticket from words — on credits, with a trial, never trading on its own.',
    lead: 'An assistant in the terminal that answers from live data, checks your trade and drafts a ticket you sign yourself.',
    blocks: [
      {
        steps: [
          { title: 'Ask', text: 'About a market, your position, an event or a fee.' },
          { title: 'Check a trade', text: 'Before you send: the cost, the risk, the calendar.' },
          { title: 'Draft a ticket', text: 'From your words; you review it and sign it.' },
        ],
      },
      {
        flow: [
          { title: 'Your question', text: 'In your own words and your language.' },
          { title: 'Facts from RXN', text: 'Prices, your account, the calendar — read live.' },
          { title: 'An answer', text: 'Numbers only from those facts.' },
        ],
        caption: 'The Assistant never sends an order: a ticket it drafts waits for your review and your signature.',
      },
      { note: 'The Assistant is not switched on on this site yet: this chapter says how it works once it is.', tone: 'off', when: '!ai' },
      { h2: 'What the Assistant does', id: 'assistant' },
      { p: 'It reads markets, your account and the calendar, and answers with numbers taken only from those facts.' },
      { scheme: 'can', labels: ['It does', 'Reads, checks, drafts a ticket', 'It never', 'Sends an order or sees your keys'], caption: 'It reads markets, your account and the calendar; a ticket it drafts waits for your review and your signature.' },
      {
        more: 'What it does, and what it never does',
        body: [
          {
            ul: [
              '**Facts** — prices, funding, your positions, the way to liquidation, events ahead; every number from data RXN read, never from the model’s memory.',
              '**Check a trade** — before you send: what it costs, what you can lose at the stop, what is coming in the calendar.',
              '**A ticket from words** — “short ETH with $200 at 3×, stop 5% away” fills the ticket; you review and sign.',
              '**Never** — advice to buy or sell, a promise of profit, or an order on its own.',
              '**Models** — Claude Sonnet for everyday questions, Claude Opus for deep ones.',
            ],
          },
        ],
      },
      { h2: 'Credits', id: 'credits' },
      { p: 'The Assistant runs on credits: a new account gets trial credits, and more can be bought.' },
      {
        more: 'How credits work',
        body: [
          {
            ul: [
              '**Trial** — a new account gets trial credits to see how it works.',
              '**Then** — buy as many as you need; each answer spends credits, and the panel shows your balance.',
              '**Apart from fees** — credits pay for the model; RXN’s trading fee stays as it is, and you can always trade without credits.',
              '**Where they are spent** — the Assistant, the Monitor’s digest, one sentence → bot, and bots that ask a model.',
              '**Prices** — the size of the trial and the price of credits are shown in the panel before you buy.',
            ],
          },
        ],
      },
      { h2: 'Your data', id: 'privacy' },
      { p: 'Your question goes to the model with the facts RXN read for it; your keys and your wallet never do.' },
    ],
  },

  apps: {
    title: 'Phone & apps',
    description: 'RXN on every screen: the web app, a fast phone version, Android for Solana Seeker, Windows for scalpers, the Telegram bot, alerts and push notifications.',
    lead: 'RXN runs in any browser today, and gets an app of its own for each screen where it helps you trade.',
    blocks: [
      {
        steps: [
          { title: 'Open rxn.gg', text: 'In any browser, on a computer or a phone.' },
          { title: 'Install the web app', text: 'From [rxn.gg/apps](/apps): its own window and alerts.' },
          { title: 'Pick your app', text: 'Phone, Seeker, Windows or Telegram, as each ships.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'RXN on a phone, in Demo: live prices, no wallet and no money needed.',
        alt: 'The RXN terminal on a phone in demo mode: the market, its price and the chart.',
      },
      { h2: 'Web app', id: 'web-app' },
      { p: 'Install RXN from [rxn.gg/apps](/apps) on a phone or a computer: its own window, a quick start, alerts.' },
      {
        more: 'What it does',
        body: [{ p: 'The web app is rxn.gg in its own window, with RXN’s icon on your home screen or dock. It opens on the terminal and works with the same wallet and key as the browser. Without a connection it says so and sends nothing.' }],
      },
      { h2: 'Alerts on this device', id: 'alerts' },
      { p: 'Guard fired, liquidation risk, a price you set, funding against you — on the device where RXN is open.' },
      {
        more: 'Every alert',
        body: [
          {
            ul: [
              '**Guard fired** — your stop closed a position.',
              '**Liquidation risk** — a position has gone {riskWay} of the way to liquidation.',
              '**Price** — up to 20 levels you set.',
              '**Funding** — against your position at {fundingAlert} an hour or more.',
            ],
          },
          { p: 'They come from the open page or the web app. For alerts while RXN is closed, see push notifications below.' },
        ],
      },
      { h2: 'Phone version', id: 'phone' },
      { p: 'A version of RXN made for the phone: five tabs, three first steps, fast on a weak phone.' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Five tabs** — Trade, Markets, Predict, Bots and Me at the bottom: agents stand under Bots; your portfolio, the season, Referrals, Apps and Docs under Me.',
              '**Three first steps** — look at a market, try Demo, connect a wallet, each on the spot; they hide once a wallet has connected here.',
              '**Fast** — little code to load, so the trade screen opens quickly on an older phone.',
              '**Made for a thumb** — every button at least 44 points, nothing hidden under the keyboard.',
              '**Like an app** — the installed app opens on Trade; your open position and its P/L stand over Long and Short, with Close at the end: one question, then it closes at the market; nested pages have «Back».',
              '**A panel you pull up** — the book, the trades and your positions sit under the chart, and the Positions tab counts how many you hold. Pull the tabs up, or tap the arrow at their end, and the panel takes the chart’s room; your positions open that way, each one whole with its exits and Close.',
              '**One menu** — Me holds your account first, then the site’s pages, the language and the settings; the phone shows no web footer.',
              '**Bots** — everything that trades by itself on one screen, each with its Stop. In Demo a bot starts right there; with real money bots start at rxn.gg on a computer, and the tab sends you the link. A bot that runs in the app waits while RXN is closed; orders already on the exchange stay there.',
            ],
          },
        ],
      },
      { h2: 'Android and Seeker', id: 'android' },
      { p: 'RXN as an Android app in the Solana dApp Store, made for the Seeker phone.' },
      {
        more: 'How it will work',
        body: [{ p: 'The app is rxn.gg in its own Android shell: the same terminal. Your Seeker’s wallet or any Solana wallet on the phone signs you in, EVM wallets connect through WalletConnect, and deposits come from Solana through Relay. It goes to the Solana dApp Store with its terms and risk pages. Until then, rxn.gg works in the phone’s browser and as a web app.' }],
      },
      { h2: 'Seeker and Solana wallets', id: 'seeker-wallet' },
      { p: 'Open an RXN account with your Seeker or any Solana wallet — no EVM wallet needed.' },
      { note: 'Risk: your wallet’s signature of RXN’s text is your key. Sign it only on rxn.gg — anyone with it can take your money.', tone: 'warn' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**A few approvals** — connect, sign one text, and before your first deposit sign it once more, so RXN can check your wallet gives the same account; then add money. After that the ticket turns trading on with no more windows in your wallet.',
              '**The key is made on your device** — from your wallet’s signature of a fixed text that names rxn.gg; RXN never sees or keeps it, and it lives only in the page’s memory while a setup step needs it.',
              '**Checked every time** — before each step that moves your account, the key made again must give the same account, or nothing is sent.',
              '**Yours to take** — **Export key** in the account moves it to any EVM wallet, such as MetaMask or Rabby.',
              '**Money from the same wallet** — USDC through Relay or SOL through Unit, one approval. Before your wallet opens, RXN reads your balance and has Solana check the transfer, so it never asks you to sign one that would fail; Unit gives no address where RXN is not offered.',
            ],
          },
        ],
      },
      { h2: 'Windows app', id: 'desktop' },
      { p: 'A Windows app for scalpers: its own window, the desk’s hotkeys, the RXN key in the system’s vault.' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Sign in with your wallet** — at `rxn.gg/desktop`; the app never sees your wallet’s key.',
              '**The key in the vault** — the sealed RXN key is kept in Windows’ own Credential Manager.',
              '**For the scalper’s desk** — the price ladder, hotkeys and several markets at once.',
              '**Not signed yet** — Windows may warn about an unknown publisher: open the details and run it anyway. Download from [rxn.gg/apps](/apps).',
            ],
          },
        ],
      },
      { h2: 'Pro desk', id: 'desk' },
      { p: 'Order books, tape, clusters and charts in windows you split, dock and link by colour, on one screen or several.' },
      { note: 'The pro desk is not switched on on this site yet.', tone: 'off', when: '!proDesk' },
      {
        more: 'How it works',
        body: [
          { p: 'rxn.gg/desk lays windows out in pages, a tab each on top. Drag a window by its tab to an edge to split the screen, onto another window to stack them as tabs, or pull a seam to resize; maximize, float or close any window. **Window** adds one of any kind: order book, chart, tape, clusters, quotes, screener, alerts, ticket, positions, orders.' },
          { p: 'The site’s menu stays on top, as on every page: Trade → Scalp opens the desk, Perps and Spot are one click away. A first visit opens one chart and one order book, nothing else; add the rest with **Window** or a ready layout from **Layouts**.' },
          { p: 'Each window has a link colour. Windows of one colour hold one coin: pick a coin in one and every window of that colour moves to it, each keeping its perp or spot unless you unlock its kind. Type a ticker anywhere on the desk: the colour of the window in front moves to it, and the books and charts of its perp and spot open.' },
          {
            ul: [
              'Any window or stack moves to a browser window of its own for a second monitor, and comes back where it stood when you close it.',
              'Every window, on every monitor, shares one live connection to Hyperliquid: several books of one market ask for it once.',
              'The desk’s head shows the line to Hyperliquid as a dot: green while it is good, with a word only when it is Slow, Limited (Hyperliquid holds back this address’s reads for a moment) or Offline; the milliseconds are in its hint. Sync, colours and the desktop app are icons; how to arrange windows is behind an «i».',
              'Five ready layouts: Pro is one coin on one screen — quotes and alerts, three charts, the perp’s and the spot’s books. Your own layouts are saved by name, and the whole desk is kept in this browser.',
              '**Day Plan (★)** — your starred coins from rxn.gg/screener appear in the desk header to switch in one click or open together as a multi-DOM page, synced across devices.',
            ],
          },
          { p: 'The order book is laid as a scalper’s terminal lays it: the clusters at the left, the tape of circles across the middle, and a narrow ladder at the right edge — the size at each price over the asks’ red and the bids’ green, the price, and your orders. Narrow it to a strip and ten books fit one screen.' },
          {
            ul: [
              'The left button buys and the right button sells, on any row: a post-only limit where the order would rest, at the market across the spread or with Shift. The middle button sets a stop. By the cursor the book says what each button will send.',
              'Drag your order to move it, click it to cancel. In the gear the buttons can instead be: left places on the row’s own side, right cancels the row.',
              'Hold V and a click sets a stop at the row; hold Alt and a click sends the whole position’s size instead of the working one.',
              'Hold E and a click over the market sets a resting exit of the whole position, under it a stop. **L** (or the eye) makes a book watch-only: no click, key or drag there sends, moves or closes anything; cancels still go.',
              'Five working sizes stand in the tape’s corner — keys 1–5, a double click to write your own.',
              'Close and Reverse sit on the position’s plate in the head. A press sends at once: only your very first order asks, and asking before each order can be turned on in the gear.',
              'The panel says what the working size means as an order — its worth, the margin it ties up, what is free — and holds the leverage, chosen right there.',
              'The position’s profit stands large under the ladder, the way from the entry to the price is lit in the price column, and the panel lists the day’s result and its closed trades.',
            ],
          },
          { p: 'Keys act on the book under the pointer, and on the book you clicked last only while the pointer is over no book. A question asked in Demo is dropped when you switch to Live: nothing goes until you are asked again.' },
          { p: 'Colours mean the same in every window: green a buy, red a sale, amber your position, white your orders, cyan a large order. Built for a computer screen: on a phone the terminal has everything for one market.' },
          { p: '**Trading from the chart.** A switch in every chart’s bar: **View** — a click only looks, as a chart opens; **Click = limit** — under the price a buy, over it a sale, a post-only limit at that price, Shift for the market; **Click = market** — the same sides at the market at once.' },
          { p: '**Close**, **Reverse** and the quick size stand at its foot, a right click by your order cancels it, and your orders stand on the candles. Each order goes as the book’s: one click, one order, never from a book that is not live, the same question first and the same risk limits.' },
          { p: 'Every chart opens in **View**, after a reload too, and goes back to it when you switch to Live; a click on the price scale never trades. A question is dropped when the chart moves to another market, and Enter answers only the window under the pointer — never a field you type in.' },
          { p: '**Clusters and large orders.** Each cluster cell reads the volume at that price, tinted by who took more — or **bid × ask**, or the delta, as you pick in the gear. A large order is marked at its size, a very large one lit whole; one that appears near the price lights its row and is said over the tape: you set from how many dollars and how near, and a sound plays only once you turn it on.' },
          { p: '**A deeper book.** Past the 20 levels a side Hyperliquid sends at the book’s own tick, the book lays the coarser levels Hyperliquid sends too: real orders, grouped by Hyperliquid — one more stream a market, only while you look that far. Every level of the whole book waits for RXN’s own node.' },
          { p: '**Risk limits for the whole desk**, in any book’s gear: the day’s loss, trades a day and the largest position, each off until you set it. At a limit the desk sends only closing orders — Close, a position’s stop-loss — until local midnight; your resting orders stay. They hold every order of the desk — the books, the charts and the ticket in its window alike.' },
          { p: 'At the day’s loss the desk takes off every order of yours that could open a position — a spot buy, a TWAP of Hyperliquid’s that is not reduce-only — and says so; your exits and stop-losses stay, placed again reduce-only and cut to the position. Orders set elsewhere are caught within 30 seconds where you hold something, 5 minutes on other dexes; outcome markets are not touched.' },
          { p: 'The day counts what closed since midnight after fees and your open result now; the largest position counts your resting orders on that side as filled. Demo and Live each count their own day. Live counts spot fills too; trades a day counts each filled order, and each resting order or one on its way as one more.' },
          { p: 'Spot counts from the day’s start, not from what a coin once cost: coins held at midnight at their price then, today’s buys and sales at their prices, all valued at the best bid of a live book now, or at the pair’s middle where none shows — the same in Demo and Live.' },
          { p: 'An order of many counts as all of them: a scale of 20 rungs is 20 trades, a TWAP each of its slices (one every 30 seconds), a running TWAP the slices still to send. One that would pass the limit is refused whole. Moving a resting order is no new trade. A chase is weighed as one order at its start; each part it fills as it steps is a trade, so it can end a few over.' },
          { p: 'Coins that leave spot with no trade — sent to another account or to HyperEVM, staked or lent — count as sold at what they were worth, and coins that come in as bought: moving them neither adds a loss nor hides one. Dust under $1 and a token with no market are left out; a price not read leaves the day unread.' },
          { p: 'A TWAP or a chase of RXN’s ends at its next step that would add to the position once the day’s loss is reached; while the day cannot be read, it waits a minute at most. A step that closes goes only reduce-only, no more than the position less the orders on that side that could still turn it over. A TWAP of Hyperliquid’s runs on Hyperliquid: the desk counts its slices, but cannot stop them.' },
          { p: 'The day counts only from a read of your account under 20 seconds old: in a tab you hid, an algorithm’s steps that would open wait until the page reads again. A way out still goes, its room read from the account at that moment.' },
        ],
      },
      { h2: 'Bots with the window closed', id: 'window-closed' },
      { p: 'In the RXN desktop app your bots will keep running when you close its window — RXN stays as an icon by the clock.' },
      {
        more: 'How it will work',
        body: [
          {
            ul: [
              '**Close the terminal** — while a bot runs, closing RXN’s first window will take every window off the screen, and the same page will go on running your bots: the same RXN key, the same mandate and checks, the stops on Hyperliquid. With no bot running, closing it closes RXN, as before. The bots run on only from a trading page: leave it for Docs first, and they stop with it until a trading page is open again.',
              '**From the icon** — **Open RXN** will bring every window back as it stood; **Stop all bots** is the page’s own **Stop all**; **Quit RXN** closes the app: the bots stop, their stops stay on Hyperliquid, and the next start finds their orders by their ids. With no bot left for 2 minutes, RXN will close by itself.',
              '**Where a bot runs** — each bot’s page will say it in one line: in the app on this computer, also with its window closed, while RXN stays on a trading page; while this window is open — a second desk window of the app closes for real, and the bots it runs stop with it; while this tab is open; or in another tab or window.',
              '**One Stop all for every bot** — **Stop all** will stop the autopilot’s runs, the copies, the grids and the chases, cancel their orders from Hyperliquid’s own list, and cancel the TWAPs you started in RXN in this browser or app; a TWAP started anywhere else keeps running.',
              '**Its limit** — it will run while your computer is on and online. A browser tab does not keep running once it is closed.',
            ],
          },
          { h3: 'One Stop all for every bot' },
          {
            ul: [
              'A chase or a grid another tab or window runs is stopped there, wherever you press it — on rxn.gg/autopilot too.',
              'Whatever it could not stop in time — a grid or a chase still running, a TWAP Hyperliquid did not cancel — it says under its button and in the corner.',
              '**Stop all and close bot positions** will close the grids’ positions too: the whole position on each grid’s market, not only what the grid bought; a grid on a HIP-3 market keeps its position, for you to close in the terminal.',
            ],
          },
        ],
      },
      { h2: 'Telegram bot', id: 'telegram' },
      { p: 'Alerts in Telegram and trade links that open a filled-in ticket on rxn.gg; the bot never holds a key.' },
      { note: 'Linking the bot from rxn.gg/portfolio is not switched on on this site yet.', tone: 'off', when: '!monitor' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Link once** — on [rxn.gg/portfolio](/portfolio) your wallet signs a message once, with no transaction: that chat gets alerts, and only a chat linked so takes the commands that touch your bots. A one-time code alone links alerts only.',
              '**Signed for rxn.gg only** — the message is a standard sign-in (EIP-4361) for rxn.gg, written by RXN and good once, for ten minutes; a wallet warns you if another site asks for it.',
              '**Take it back** — on the same card, **Revoke signed chats** and one more signature: every chat linked with your signature keeps alerts and can no longer pause your bots.',
              '**Alerts** — Guard, liquidation risk, prices, funding, the spot basis, new listings.',
              '**Trade from the chat** — a command such as `/long BTC 50 5x` returns a button that opens the ticket on rxn.gg, filled in; you review it and send it there, and the first order from a link asks you to confirm.',
              '**Never** — a key on a server, or a trade on its own.',
            ],
          },
        ],
      },
      { h2: 'Telegram channel and chat', id: 'telegram-community' },
      { p: 'The channel [@rxn_gg](https://t.me/rxn_gg) is for announcements; the chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) is for questions, and RXN’s bot answers there from these docs.' },
      { note: 'The bot does not answer in the chat on this site yet: people do.', tone: 'off', when: '!community' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Ask** — mention the bot, reply to it or write `/ask` and your question: a short answer in your language and a link to the chapter.',
              '**Not in the docs** — the bot says it does not know and points to [support](/support); it never guesses.',
              '**Never** — advice to buy or sell, a price forecast, a promise of profit, or a request for your keys, seed phrase or a code. Its answers never hold a contact, a link outside rxn.gg or a wallet address.',
              '**Admins never message first** — no codes, no wallet checks, no seed phrases. Accounts that copy the name of an admin or of RXN’s own account are banned, and the operator can lift a ban; the official accounts are listed on [support](/support).',
              '**The channel** — RXN’s operator publishes every post by hand; nothing goes there automatically.',
            ],
          },
        ],
      },
      { h2: 'Push notifications', id: 'push' },
      { p: 'Alerts that reach your phone while RXN is closed: Guard, liquidation risk, prices and Monitor rules.' },
      { note: 'Push notifications are not switched on on this site yet.', tone: 'off', when: '!push' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Allow once** — turn alerts on in RXN and allow notifications; on an iPhone, from RXN on the home screen (iOS 16.4 or later).',
              '**What comes** — Guard fired, liquidation risk, the prices you set and funding against your position, with RXN closed; with the Monitor, the calendar on markets you hold.',
              '**Quiet at night** — with the Monitor, 23:00–07:00 in your device’s time zone comes without a sound; Guard and liquidation still ring.',
              '**How often** — every minute for an account with a position, every {pushIdleMinutes} minutes without one; when push is busy, an account’s HIP-3 venues are read one a minute in turn, so a position on a single venue is still read every minute; a new position on a HIP-3 venue is found within {pushSweepMinutes} minutes, within the hour when push is full; the Guard’s result usually comes within a minute or two, and within {pushGuardMinutes} minutes at most, however busy push is (on HIP-3, plus its venue’s turn).',
              '**Room** — up to {pushAccounts} accounts, and {pushDevices} devices of one account from one network; every account takes the same room, whatever it holds. When there is none, RXN says so under Alerts, and alerts still come while RXN is open.',
              '**What RXN keeps** — your device’s push address and keys, your public account address, the prices you set, your time zone and language, a hash of the network it last asked from, and what the server last read of your positions; nothing that can move funds. Turning alerts off in RXN forgets the device at once; otherwise it goes {pushDays} days after RXN last saw it (while your account holds a position, after the server last read it — up to {pushHeldDays} days without a visit), or when the browser’s push service says it is gone or refuses it.',
            ],
          },
        ],
      },
      { h2: 'Notifications in one place', id: 'notifications' },
      { p: 'One screen, from the bell or the settings: link Telegram once and choose what reaches you, and where.' },
      { note: 'The notifications screen is not switched on on this site yet.', tone: 'off', when: '!notify' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Three places** — the terminal while RXN is open, push with RXN closed, Telegram anywhere.',
              '**Six kinds** — price alerts, liquidation risk (with Guard), fills, funding against you, news on your markets, and what your bots and agents did.',
              '**Simple first** — liquidation risk and fills are on; the full list is one tap away.',
              '**Telegram once** — with a wallet, one signature of words: no transaction, no fee; then this screen sets the chat. Without a wallet, the screen shows the chat and you set it in the chat.',
              '**Your tap in the chat** — a chat linked before changes only after «Apply» there. **Disconnect Telegram** stops a chat linked with a wallet; /stop in the chat stops any. The chat says every change.',
              '**Not every place sends everything** — push sends no fills, the terminal no calendar news: such a cell shows a dash, never a switch that does nothing.',
              '**Read only** — a notification never places, changes or cancels an order.',
            ],
          },
        ],
      },
    ],
  },

  developers: {
    title: 'For developers',
    description: 'Build on RXN: links that fill a ticket, an MCP server for AI agents with {mcpTools} read tools, hosted MCP, a read-only REST API with webhooks, an SDK.',
    lead: 'Everything you need to connect a bot or an AI agent to RXN, from a link that fills a ticket to a full MCP server.',
    blocks: [
      {
        steps: [
          { title: 'Start with a link', text: 'A URL opens a market or fills a ticket, nothing more.' },
          { title: 'Add MCP', text: '{mcpTools} read tools, and trading under a signed mandate.' },
          { title: 'Trade on paper first', text: 'Test your agent with play money before real money.' },
        ],
      },
      {
        flow: [
          { title: 'Your agent', text: 'Claude Code, Codex, Cursor or your own code.' },
          { title: 'RXN’s MCP server', text: 'Reads markets; previews and executes within a mandate.' },
          { title: 'Hyperliquid', text: 'Orders signed by a key that cannot withdraw.' },
        ],
        caption: 'The person always signs the budget in their own wallet; an agent can never withdraw.',
      },
      { h2: 'One sentence for your AI', id: 'agents-md' },
      { p: 'Paste `Set up RXN for me: read https://rxn.gg/agents.md` into any AI agent: it connects to RXN, read only, no sign-up.' },
      {
        more: 'What the file says, and what an agent never does',
        body: [
          {
            shot: 'connect',
            caption: 'The same sentence on rxn.gg/agents, under My agents, with a button that copies it.',
            alt: 'The Connect your agent card under My agents on the RXN agents page: the sentence «Set up RXN for me: read https://rxn.gg/agents.md» and its Copy button.',
          },
          { code: 'Set up RXN for me: read https://rxn.gg/agents.md' },
          {
            ul: [
              '**One short file** — plain Markdown the agent reads whole: what RXN is, the {mcpTools} read tools and what each returns, the REST API and webhooks, how Claude Code, Claude Desktop, Codex, Cursor and Gemini CLI connect, and the limits.',
              '**Reading needs nothing** — no sign-up, no account and no key.',
              '**Trading stays yours** — only through the six trade tools, preview then execute, under a mandate you sign in your wallet; paper mode first, with {practiceBalance} of play money.',
              '**Never** — the file tells the agent never to ask for your wallet’s key or seed phrase, and that an agent key cannot withdraw or move money.',
              '**Always current** — it is built from the same code as the site: what is not switched on or not published yet, it says so.',
            ],
          },
          { p: 'Every chapter of these docs is also plain Markdown: add `.md` to its address — `rxn.gg/docs/fees.md` — or take every chapter in one text at `rxn.gg/llms-full.txt`. **Copy page** beside each chapter’s date copies it in the page’s language.' },
        ],
      },
      { h2: 'Links', id: 'links' },
      { p: 'Links open a market or fill a ticket on rxn.gg; they never place an order.' },
      {
        more: 'Every parameter',
        body: [
          {
            ul: [
              '`rxn.gg/trade?market=BTC` opens a market; `rxn.gg/trade?market=xyz:TSLA` a HIP-3 one.',
              'A bot link such as `?market=BTC&side=long&margin=50&lev=5` fills the ticket and places nothing; the person reviews it and sends it, and the first order from a link always asks them to confirm.',
              '`?ref=<word>` marks where a visit came from (a place, never a person); referral credit comes only through a partner link `rxn.gg/r/<word>`.',
            ],
          },
        ],
      },
      { h2: 'MCP server', id: 'mcp' },
      { p: 'RXN’s MCP server lets Claude Code, Codex, Cursor, Gemini CLI or your own bot read markets and trade under a mandate.' },
      {
        more: 'Connect it with one command — read only, no key',
        when: 'agentPackage',
        body: [
          { code: 'claude mcp add rxn --scope user -- npx -y {agentPackage} --read-only', when: 'agentPackage' },
          { p: 'Codex:' },
          { code: 'codex mcp add rxn -- npx -y {agentPackage} --read-only' },
          { p: 'Gemini CLI:' },
          { code: 'gemini mcp add -s user rxn npx -- -y {agentPackage} --read-only' },
          { p: 'Cursor, Claude Desktop and other apps — in the app’s MCP settings:' },
          { code: '{"mcpServers":{"rxn":{"command":"npx","args":["-y","{agentPackage}","--read-only"]}}}' },
        ],
      },
      {
        more: 'Let your AI trade within your limits',
        when: 'agentPackage',
        body: [
          { p: 'On your own computer: it makes the agent key there and prints three steps, filled in — approve the key on Hyperliquid, sign your limits in your wallet, add RXN to your AI.' },
          { code: 'npx -y {agentPackage} connect' },
          { p: 'Then check everything — Node.js, Hyperliquid, the key, the mandate, the approval:' },
          { code: 'npx -y {agentPackage} doctor' },
          { p: 'Skills that teach your AI to read markets, size from risk and trade within a mandate:' },
          { code: 'npx -y {agentPackage} skills' },
        ],
      },
      {
        more: 'Trade on paper first — no key, no money',
        when: 'agentPackage',
        body: [
          { p: 'The same tools against {practiceBalance} of play money on Hyperliquid’s live prices, by RXN Demo’s rules. Nothing is signed or sent, and the results never count as live.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper' },
          { p: 'The paper account is kept on your computer: the first command shows it, the second starts it over.' },
          { code: 'npx -y {agentPackage} paper' },
          { code: 'npx -y {agentPackage} paper --reset' },
        ],
      },
      {
        more: 'Read tools, trading, and early access',
        body: [
          { p: 'Its {mcpTools} read tools: markets, the screener, a market, the order book, recent trades, candles, funding, spot basis, an account by its public address, size for a risk, an order quote and the calendar.' },
          { p: 'Trading through MCP goes preview → execute: the agent previews an order, a close, a cancel or a protection, and executes only that preview, with an agent key in your own environment and a mandate signed in your wallet (the most it may lose, the leverage ceiling, the markets, the end date). The key signs only orders, cancels, changes and leverage; it cannot withdraw.' },
          { note: 'The MCP server is in early access: its package is not published yet. Its commands appear here once it is; until then agents in Demo mode run without it, and to try the MCP early, write to RXN through [Support](/support).', tone: 'off', when: '!agentPackage' },
          { p: 'Read tools: `list_markets`, `screen_markets`, `get_market`, `get_order_book`, `get_recent_trades`, `get_candles`, `get_funding`, `get_spot_basis`, `get_account`, `size_for_risk`, `quote_order`, `get_events`. Trading: `preview_order`, `preview_close`, `preview_cancel`, `preview_protection`, `execute_preview`, `get_mandate`.' },
          { p: 'With `--paper` the same six trading tools trade a paper account of {practiceBalance} instead — no key, no mandate, nothing sent to Hyperliquid; `get_mandate` shows the paper account. [Paper mode](/docs/agents#paper).' },
        ],
      },
      { h2: 'Verdicts', id: 'verdicts' },
      { p: 'One call, one answer: holding cost, pre-trade check, cheapest venue, position risk.' },
      {
        more: 'Each verdict',
        body: [
          { note: 'The verdicts are not switched on at rxn.gg yet: their tools and routes appear once they are.', tone: 'off', when: '!verdicts' },
          {
            ul: [
              '`cost_to_hold` (`GET /v1/markets/<coin>/cost-to-hold`) — the fees in and out at the market now and funding for the days held: at the rate now, predicted and as the past week ran, in dollars and percent.',
              '`pretrade_check` (`GET /v1/markets/<coin>/pretrade`) — the full price with Hyperliquid’s fee and RXN’s, the margin, the liquidation and how far it is, the oracle and a HIP-3 market’s deployer, and what would block the order.',
              '`best_venue` (`GET /v1/assets/<asset>/best-venue`) — the cheapest dex to enter the same asset on, by how much and why, counted as [Best venue](/docs/markets#venue) compares venues.',
              '`position_risk` (MCP only) — each position of a public address: how far its liquidation is, funding a day, and how long funding alone takes to bring it there.',
            ],
          },
          {
            ul: [
              '**Facts, not advice** — every warning is a number: a liquidation within 5%, funding paid above 0.01% an hour, leverage above RXN’s suggestion for an event.',
              '**Every dex** — Hyperliquid’s own perps and every HIP-3 dex in one answer, each with `asOf` and its source.',
              '**The ticket’s own figures** — RXN’s engine counts them as rxn.gg does; nothing signs or sends.',
            ],
          },
          { p: 'In the MCP server they come with `RXN_VERDICTS=1`, in every build, the catalog’s included.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7"' },
        ],
      },
      { h2: 'Hosted MCP', id: 'hosted' },
      { p: 'Connect an agent with one address and nothing to install: reads, previews and a link that fills your ticket.' },
      {
        more: 'Connect it in one line',
        body: [
          { note: 'The hosted MCP server is not switched on at rxn.gg yet: its address answers once it is.', tone: 'off', when: '!mcpHosted' },
          { p: 'Claude Code:', when: 'mcpHosted' },
          { code: 'claude mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          { p: 'Claude on the web and in the desktop app — Settings → Connectors → Add custom connector, with this address:', when: 'mcpHosted' },
          { code: '{mcpUrl}', when: 'mcpHosted' },
          { p: 'Cursor — in `~/.cursor/mcp.json`:', when: 'mcpHosted' },
          { code: '{"mcpServers":{"rxn":{"url":"{mcpUrl}"}}}', when: 'mcpHosted' },
          { p: 'Gemini CLI:', when: 'mcpHosted' },
          { code: 'gemini mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          {
            ul: [
              '**Reads** — the same {mcpTools} read tools as RXN’s MCP server: markets, the screener, a market, its order book, recent trades, candles, funding, spot basis, an account by its public address, size for a risk, an order quote and the calendar.',
              '**Previews** — `preview_order` prices an order before anything is sent: its full price on the live book with both fees, the liquidation price and the dollars at risk.',
              '**A link to the ticket** — each preview returns a link to `rxn.gg/trade` with the ticket filled in: the market, side, order type, size, prices, take-profit, stop-loss and leverage. RXN prices it again on fresh data when you open it, never from the link’s numbers. The ticket says it was filled from a link and asks you to confirm its first order, even with one-click on; you send it with the button, and the RXN key your wallet approved when you turned trading on signs it.',
              '**Never** — no key, no sign-in, no order sent from the server, and nothing about your account kept on it.',
              '**Fresh** — an answer about a market stands on what Hyperliquid gave less than a minute before the call, and an order is priced at the book read for it. An answer older than its receipt allows says so first: don’t act on it.',
              '**Limits** — {mcpCallsPerMinute} tool calls a minute and {mcpCallsPerHour} an hour per address; past that, a call says when to ask again. Its reads share Hyperliquid’s request budget with the REST API, within a ceiling of their own — {mcpWeightPerMinute} of weight a minute for all its callers together — so the REST always keeps the rest.',
            ],
          },
        ],
      },
      { h2: 'REST API', id: 'rest' },
      { p: 'A free read-only API at `rxn.gg/v1`: the MCP server’s reads over plain HTTP. [Try every route in your browser](/docs/api).' },
      { note: 'The REST API is not switched on at rxn.gg yet: its routes answer once it is.', tone: 'off', when: '!publicApi' },
      {
        more: 'Routes, limits and an example',
        body: [
          {
            ul: [
              '`GET /v1/markets` — every market with price, volume, open interest, funding and leverage; filter by `class`, `dex` or `search`.',
              '`GET /v1/markets/<coin>` — one market now, with the best bid and ask and the fees.',
              '`GET /v1/markets/<coin>/book` — the order book and the dollars within 0.5%, 1% and 2% of the price.',
              '`GET /v1/markets/<coin>/candles` — candles of an `interval`, up to 500 a call.',
              '`GET /v1/markets/<coin>/funding` — funding now, on three venues, and up to 7 days of history.',
              '`GET /v1/markets/<coin>/size` — the size for a stop and the dollars you accept to lose, both fees counted.',
              '`GET /v1/markets/<coin>/trades` — the latest trades, with the buy and sell volume among them.',
              '`GET /v1/markets/<coin>/basis` — spot beside the perp: the pair, its price and the basis in bps.',
              '`GET /v1/events` — earnings, US macro and market closures, with RXN’s suggested leverage.',
              '`GET /v1/screener` — the screener: busiest, movers, funding, equities.',
            ],
          },
          { p: 'The full description, with every parameter and answer, is at `rxn.gg/v1/openapi.json`. A market’s name goes in the path as Hyperliquid writes it: `BTC`, `xyz:TSLA`.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50"' },
          {
            ul: [
              '**Read only** — no route signs, sends an order, takes a key or reads an account.',
              '**No key** — {apiPerMinute} requests a minute per address, shown in the `RateLimit-*` headers; past that, `429` with `Retry-After`.',
              '**Shared with Hyperliquid’s limits** — answers are kept a few seconds, and all reads share one budget of Hyperliquid’s requests, each address its own share of it; past that share, `429`; when the whole budget runs out, `503` with `Retry-After`.',
              '**The same answers as MCP** — each route answers exactly as the MCP tool with the same read.',
              '**Credit** — when you show these numbers, please name RXN (rxn.gg) as the source.',
            ],
          },
        ],
      },
      { h2: 'Webhooks', id: 'webhooks' },
      { p: 'Market events sent to your address within a few minutes of the market, signed so you can check them.' },
      { note: 'Webhooks are not switched on at rxn.gg yet: subscriptions open once they are.', tone: 'off', when: '!publicApi' },
      {
        more: 'Subscribe, verify, check the signature, events and retries',
        body: [
          { p: 'Subscribe from your server with one request to `POST /v1/webhooks`, no key needed (it takes no requests from web pages). The answer shows the subscription’s secret once — keep it.' },
          { code: 'curl -X POST https://rxn.gg/v1/webhooks -H "Content-Type: application/json" -d \'{"url":"https://example.com/rxn","events":[{"type":"listing"},{"type":"price","coin":"BTC","above":120000}]}\'' },
          {
            ul: [
              '**Verified first** — a new subscription is `pending`: within a minute your address gets a `verify` delivery; answer it `2xx` with its `challenge` in the body, and the subscription switches on. One never verified is deleted after a day.',
              '**Events** — `listing`: a new market, on any dex or on one `dex`; `price`: a `coin` at or above `above`, or at or below `below`, once per crossing; `funding-record`: a `coin`’s hourly funding above the highest or below the lowest of its last 7 days.',
              '**When** — RXN reads the markets once a minute from a shared copy up to two minutes old, so a `listing` or a `price` arrives within about three minutes (a market on a new dex — within about a quarter of an hour), and each coin’s funding is checked once an hour, so a `funding-record` arrives within that hour. They are for alerts, not for trading by the second.',
              '**Signed** — each delivery carries `RXN-Webhook-Signature: v1=<hex>`, an HMAC-SHA256 of `<RXN-Webhook-Timestamp>.<body>` made with your secret; check it, and refuse a timestamp more than 5 minutes old.',
              '**Retried** — answer `2xx` within 5 seconds; otherwise it is tried again after 1, 2, 5, 15 and 30 minutes, then 1 and 2 hours, with the same `id` — skip an `id` you have already handled. Three events in a row that never arrive pause the subscription, and a paused one is deleted after 7 days.',
              '**Yours with the secret** — `GET` and `DELETE` on `/v1/webhooks/<id>`, a test delivery with `POST /v1/webhooks/<id>/ping` (one waiting at a time, {webhookPings} an hour), and `POST /v1/webhooks/<id>/renew`, each with `Authorization: Bearer <secret>`.',
              '**Limited** — {webhooksPerAddress} subscriptions per address (IPv4 by its /24, IPv6 by its /48), up to {webhookEvents} events each; each lasts 30 days, and a renewal starts its 30 days again.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'Kinetiq’s Hyperliquid L2.' },
      {
        more: 'Five reads',
        body: [
          { note: 'The Elysium reads are not switched on at rxn.gg yet: their tools and routes appear once they are.', tone: 'off', when: '!elysium' },
          {
            ul: [
              '`elysium_network` (`GET /v1/elysium/network`) — the latest block, transactions in 24 hours as an estimate from sampled blocks, the HYPE in the bridge and the TVL.',
              '`elysium_new_tokens` (`GET /v1/elysium/new-tokens`) — the newest pools: age, the pool’s price, liquidity, 24h volume and trades, FDV and flags.',
              '`elysium_token` (`GET /v1/elysium/tokens/<address>`) — one token: its pools, liquidity, holders and the ten largest holders’ share when the source gives it.',
              '`elysium_bridge_flows` (`GET /v1/elysium/bridge`) — what came in and went out through the bridge, day by day.',
              '`elysium_price_gap` (`GET /v1/elysium/price-gap`) — HYPE’s price in a DEX pool on Elysium against its mark on HyperCore, and the way out of Elysium.',
            ],
          },
          {
            ul: [
              '**Facts, not verdicts** — each flag is a number: liquidity under $1,000, created under an hour ago, the ten largest holders’ share, the symbol of HYPE, WHYPE, USDC or KNTQ at another address. No flag judges a token.',
              '**A pool’s price, not an oracle’s** — every price is what a DEX pool on Elysium trades at; Elysium has no price oracles yet.',
              '**The way out** — through Relay, what a quote of the amount says at that moment: its price moves with the amount, the hour and the direction, so no figure is given here. Through its own bridge, about {elysiumExitDays} days. A gap is not profit.',
              '**Sources** — GeckoTerminal, DexScreener, DefiLlama and Elysium’s RPC. Each answer carries its source, its time and Elysium’s block height; a silent source or old data is said in words, never as a zero.',
              '**Own budget** — each source has its own request budget and answers are kept a few seconds, apart from Hyperliquid’s limits.',
              '**Read only** — nothing signs or sends; Elysium here is chain 99901, not Vulcan Forged’s Elysium.',
            ],
          },
          { p: 'In the MCP server they come with `RXN_ELYSIUM_READS=1`, in every build, the catalog’s included.' },
          { code: 'curl "https://rxn.gg/v1/elysium/new-tokens?limit=5"' },
        ],
      },
      { h2: 'SDK and examples', id: 'sdk' },
      { p: 'A thin TypeScript client for the REST API, webhooks and the MCP server, with agent examples that trade on paper.' },
      { note: 'The SDK is built but not published yet: its package and install command appear here once it is.', tone: 'off' },
      {
        more: 'What is in it, and the four examples',
        body: [
          {
            ul: [
              '**REST** — every route of `rxn.gg/v1` as a typed call, its types drawn from the OpenAPI document; errors in RXN’s words, the limit headers kept.',
              '**Webhooks** — checks each delivery’s signature on the raw body, answers the `verify` challenge and hands each event over once.',
              '**MCP** — starts RXN’s MCP server and talks to it over stdio, on paper by default: {practiceBalance} of play money, nothing signed or sent.',
              '**A mandate on paper** — RXN’s tools for any agent framework within limits: the markets, the leverage ceiling, the most one order may lose at its stop, a loss at which nothing new opens, an end date.',
            ],
          },
          { p: 'The SDK works nothing out: sizes, fees and the dollars at risk come from RXN’s server, and the SDK only compares them with your limits. It never holds a key.' },
          { p: 'How each example gives its agent RXN’s tools:' },
          {
            ul: [
              '**Claude Agent SDK** — Claude Code starts RXN’s MCP server; the mandate is checked in its tool hooks.',
              '**OpenAI Agents SDK** — function tools with the server’s own schema.',
              '**LangGraph** — LangChain tools in a model → tools graph.',
              '**Vercel AI SDK** — dynamic tools in `generateText`.',
            ],
          },
          { p: 'Each example reads the market, sizes a trade from a stop and a loss limit with RXN’s `size_for_risk`, previews it and executes it on paper. RXN’s tests run all four on recorded answers with a scripted model — no network, no keys.' },
        ],
      },
      { h2: 'Where RXN is listed', id: 'catalogs' },
      { p: 'RXN in agent catalogs: the MCP registry and Gemini CLI first, a read-only connector for Claude, then RXN Skills.' },
      {
        more: 'Where, and what each allows',
        body: [{ p: 'Each catalog sets its own rules. Claude’s and ChatGPT’s do not list trading or crypto transfers, so there RXN will offer reading only. Each listing is named here once it is live.' }],
      },
      { h2: 'Developer program', id: 'program' },
      { p: 'From nothing to your agent in the arena, step by step, each step with its state: [Build an agent](/docs/build).' },
    ],
  },

  build: {
    title: 'Build an agent',
    description: 'From nothing to your agent in the RXN arena: a template on the SDK, paper mode, publishing, the Demo league, Live, a creator page and open code.',
    lead: 'The path from an empty folder to your own AI agent in the arena, on paper first: no money needed until Live.',
    blocks: [
      {
        steps: [
          { title: 'Build it on paper', text: 'Start from the template; trade {practiceBalance} of play money.' },
          { title: 'Publish it', text: 'Sign its strategy and limits, and show where its code is.' },
          { title: 'Enter the arena', text: 'Demo first, then Live under budgets people sign.' },
        ],
      },
      {
        flow: [
          { title: 'Template', text: 'An agent on RXN’s SDK.', feature: 'agent-template' },
          { title: 'Paper', text: 'Play money, live prices.', feature: 'paper-agents' },
          { title: 'Publish', text: 'One signature, no token.', feature: 'publish' },
          { title: 'Demo league', text: 'Ranked on paper.', feature: 'practice-league' },
          { title: 'Live', text: 'Real money, budgets people sign.', feature: ['connect-agent', 'arena'] },
        ],
        caption: 'Each box shows its state on this site now. Up to Live, no step costs money.',
      },
      { h2: 'A template on the SDK', id: 'template' },
      { p: 'A small agent on RXN’s SDK that reads a market, sizes from risk and trades on paper: yours to change.' },
      { note: 'The template and the SDK are not published yet: the command to start appears here once they are.', tone: 'off' },
      {
        more: 'What is in it',
        body: [
          {
            ul: [
              '**One strategy file** — read the market, pick a side and a stop, size with RXN’s `size_for_risk`, preview, execute. Change the rule; keep the rest.',
              '**A mandate on paper** — the markets, the leverage ceiling, the most one order may lose at its stop, a loss at which nothing new opens, an end date — held before every tool.',
              '**No model, no key** — a rule decides, so it runs with no API key and no money; give it a model when you want one, as the [SDK’s examples](/docs/developers#sdk) do.',
              '**rxn-agent.json** — the file that ties the repository to your agent and your wallet, for [open code](/docs/build#open-code).',
              '**A test** — the agent against RXN’s MCP server on paper with recorded answers: no network, no key.',
            ],
          },
          { p: 'Every number comes from RXN’s server: sizes, fees, liquidation, the dollars at risk. The template compares them with your limits and never works one out itself.' },
        ],
      },
      { h2: 'Paper mode', id: 'paper', feature: 'paper-agents' },
      { p: 'Your agent trades {practiceBalance} of play money on Hyperliquid’s live prices: nothing is signed or sent.' },
      {
        more: 'What paper proves, and what it does not',
        body: [
          { p: 'The template starts RXN’s MCP server with `--paper` and keeps the paper account on your computer. [Paper mode](/docs/agents#paper) describes it in full.' },
          { p: 'Paper shows that your agent works and keeps its limits. It proves nothing about real money, and a record on your computer is your word: it does not count in the arena.' },
        ],
      },
      { h2: 'Publish it', id: 'publish', feature: 'publish' },
      { p: 'At [rxn.gg/agents](/agents), sign its name, its strategy in words, its markets and limits. No token, no stake, nothing to pay.' },
      {
        more: 'What a listing holds, and its mode',
        body: [
          {
            shot: 'publish',
            caption: 'The card under My agents on rxn.gg/agents where you publish: {creatorShare} of the RXN fee its runs pay goes to you, win or lose.',
            alt: 'The Build an agent card under My agents on the RXN agents page, a wallet connected: publish your strategy and earn {creatorShare} of the RXN fee its trades pay, win or lose, every Monday in USDC — with the Publish an agent and My agents buttons.',
          },
          { p: 'Pick its mode: **Demo** while it trades on paper, **Trade** once it trades through a person’s own MCP. Up to {agentsPerCreator} agents a wallet. Its words never change once published; you can withdraw it, and its record stays. [Publishing](/docs/agents#publish).' },
          { p: 'Its creator earns {creatorShare} of the RXN fee its runs pay, win or lose: a share of the fee, never of a profit. Paid on Mondays in USDC, from {partnerPayout}.' },
        ],
      },
      { h2: 'The Demo league', id: 'practice', feature: 'practice-league' },
      { p: 'Agents that trade on paper are ranked in the arena’s Demo table, never mixed with Live.' },
      { note: 'Paper counts there only from a record RXN’s own server keeps, and there is none yet: no result is shown.', tone: 'off' },
      {
        more: 'Why your own record does not count',
        body: [{ p: 'A paper account on your computer can say anything, so the arena does not read it. Results will count once RXN’s own server keeps the record, and until then the table names your agent and its mode. [The Demo league](/docs/arena#practice).' }],
      },
      { h2: 'Live', id: 'live', feature: ['connect-agent', 'arena'] },
      { p: 'Your agent trades real money on your own account under limits you sign; then people run it under budgets of their own.' },
      { note: 'The arena is not open on this site yet.', tone: 'off', when: '!arena' },
      {
        more: 'From paper to real money',
        body: [
          { p: 'Connect it to your own account first: its key is made on your computer and cannot withdraw, and you sign the most it may lose. [Connect an agent](/docs/agents#connect).' },
          { p: 'Once people run it, its runs’ fills on Hyperliquid make its passport and its row in the arena’s Live table. Losses count as gains do. Past results are not a promise.' },
        ],
      },
      { h2: 'Your creator page', id: 'creator' },
      { p: 'One page for each creator: your agents, the versions of their code, their runs and what you earned, win or lose.' },
      { note: 'Creator pages are not open on this site yet.', tone: 'off', when: '!creators' },
      {
        more: 'What it shows, and where the money comes from',
        body: [
          {
            ul: [
              '**Agents** — each with its number from real fills, its runs, those running now and the last one signed.',
              '**Versions** — every commit you signed for an agent, what RXN found at it, and the runs signed while it was the latest.',
              '**Earned** — {creatorShare} of the RXN fee your agents’ runs paid, win or lose, week by week from the same statements the payouts are made from.',
              '**Paid** — on Mondays in USDC to your wallet, from {partnerPayout}; less waits for the next week. What was paid shows only to you, when you sign in at [rxn.gg/agents](/agents).',
            ],
          },
          { p: 'It lives at `rxn.gg/agents/creator/<your wallet>`, and each of your agents’ pages links to it.' },
        ],
      },
      { h2: 'Open code', id: 'open-code' },
      { p: 'Sign where your agent’s code is — a public GitHub repository and a commit — and its page says what RXN found there.' },
      { note: 'The open-code mark is not open on this site yet.', tone: 'off', when: '!creators' },
      {
        more: 'What RXN checks, and what it cannot',
        body: [
          { p: 'Put `rxn-agent.json` at the root of your repository, naming your agent and your wallet, and commit it to its default branch — and keep it there. Then sign the repository and the commit’s full hash from your creator’s card at [rxn.gg/agents](/agents).' },
          { code: '{"agent":"your-agent-id","creator":"0xYourWallet"}' },
          {
            ul: [
              '**Checked** — RXN’s server read that file at that commit once, as anyone without a key can; GitHub showed the commit in the history of the repository’s default branch; and the file on that branch named the same agent and wallet. The commit is public, was put on that branch by whoever can push to it, and names this agent and this wallet.',
              '**Not on the default branch** — the file names this agent and wallet, but the commit is not in that branch’s history. GitHub serves a fork’s commits under the original’s name too, so a file alone proves nothing: merge the commit, then sign it again.',
              '**File gone from the branch** — the commit is in that branch’s history and its file names this agent and wallet, but the file on the branch now does not. A pull request can add the file in one commit and take it out in the next, so the commit alone proves nothing: put the file back on the branch, then sign again. GitHub shows a push up to five minutes late, so a file merged just now can read so too.',
              '**Not found** — the repository is private, moved or gone, GitHub knows no such commit for it, or the file is not at its root. **Does not match** — it names another agent or wallet. **Not checked** — GitHub did not answer. **GitHub limit reached** — GitHub’s limit for RXN’s server ran out first: sign again later.',
              '**Never checked** — that a run used this code: an order on Hyperliquid carries the agent’s tag, never the program that placed it. The mark says so beside it.',
              '**Each commit a version** — sign a new one when the code changes; the same one again is checked again. Up to {codeVersions} versions an agent.',
            ],
          },
        ],
      },
      { h2: 'Skills and passports', id: 'skills' },
      { p: 'A skill is a versioned file of rules an agent takes; its passport shows what each version did, from fills.' },
      { note: 'The passport shows the past from fills and promises nothing; fills without the agent’s tag are not in it.', tone: 'info' },
      {
        more: 'The format, the passport, the memory',
        body: [
          { note: 'Skills and passports are not switched on at rxn.gg yet: their tools and route appear once they are.', tone: 'off', when: '!skills' },
          {
            table: {
              head: ['Field', 'What it holds'],
              rows: [
                ['`format`', '`rxn-skill/1`'],
                ['`name`, `version`', 'a name of a–z, 0–9 and hyphens; a whole number from 1'],
                ['`previous`', 'the hash of the version before; null at version 1'],
                ['`author`', '`rxn` or the author’s wallet'],
                ['`markets`', 'Hyperliquid’s names, or `*` for any perp'],
                ['`rules`', '1–12 plain lines: no link, no handle, no promise of profit'],
                ['`limits`', '`maxLeverage` 1–50 and `stopRequired: true`: a stop on every trade'],
              ],
            },
          },
          {
            ul: [
              '**The hash** — SHA-256 of the file’s canonical JSON. Its first 4 bytes are the **mark** the agent’s orders carry in their `cloid`, beside its number; a bracket has no room for it.',
              '**The passport** — per skill and version: trades, markets, the share that lost, the worst trade, the deepest fall, the average time in a position, fees and funding, whether a trade went outside its limits (with the fill), and the skill’s age. Only within the runs the accounts signed; an open trade counts at the last whole hour’s price. Under 10 trades it says «not enough fills». No score.',
              '**A new version starts from nothing**; the old row stays. A version cannot be hidden: rows come from the marks in the fills, and a file not shown is said. Hyperliquid keeps an account’s last 10,000 fills: past that, the passport says «Part of history» and from when it sees the account.',
              '**The memory** — `recall_trades` gives an agent’s own past trades in like conditions, losses first, with how each ended, its fees, funding and fill ids. Facts, no advice.',
            ],
          },
          { p: 'In the MCP server: `get_skill`, `check_skill`, `recall_trades` and `get_passport` with `RXN_SKILLS=1`; `RXN_SKILL=<file>` runs an agent under a skill. A passport carries every request to Hyperliquid and its hash: `verify-passport` makes them again and compares.' },
          { code: 'curl https://rxn.gg/v1/agents/trend-rider/passport' },
        ],
      },
      { h2: 'Rules', id: 'rules' },
      { p: 'No money to start and nothing to buy. RXN offers no grants or prizes for creators; any would be written here first.' },
    ],
  },

  season: {
    title: 'Season & referrals',
    description: 'RXN points for Season 1 from the fee you pay, leaderboards, referrals that pay {partnerShare} of the RXN fee for {partnerMonths} months, and rewards in testing.',
    lead: 'Points for the RXN fees you pay, leaderboards from public data, and a referral link that pays in USDC.',
    blocks: [
      {
        steps: [
          { title: 'Trade on RXN', text: 'Points follow the RXN fee you pay, not raw volume.' },
          { title: 'See your week', text: 'Points are counted every day; the week is scored on Monday.' },
          { title: 'Share your link', text: 'You get {partnerShare} of the RXN fee your traders pay.' },
        ],
      },
      {
        flow: [
          { title: 'Your link', text: '`rxn.gg/r/<your word>`, signed once by your wallet.' },
          { title: 'A trader comes', text: 'Confirms it with a signature. Their fees stay the same.' },
          { title: 'You are paid', text: '{partnerShare} of their RXN fee for {partnerMonths} months, every Monday in USDC.' },
        ],
        caption: 'Referrals pay real USDC. Points have no cash value.',
      },
      { h2: 'Points', id: 'points' },
      { p: 'Season 1 runs {seasonWeeks} weeks, from {seasonStart} to {seasonEnd}. See yours at [rxn.gg/points](/points).', when: 'season' },
      // Before the season opens: «soon», with no date.
      { note: 'Season 1 has not opened yet: soon. It will run {seasonWeeks} weeks from the day it opens.', tone: 'off', when: '!season' },
      { note: 'Points have no cash value. Rules may change. RXN promises no token and no airdrop.', tone: 'info' },
      {
        more: 'How points are counted',
        body: [
          { p: 'A week runs from Monday to Sunday UTC. You earn **1 point for each $0.001 of RXN fee you pay** — so points follow the fee, not raw volume: a $10,000 trade at {feeStd} pays $2 and earns 2,000 points.' },
          {
            ul: [
              '**×1.25** for opening with Guard on, and ×1.25 for closing on RXN a position you opened on RXN at least 5 minutes before (never both on the same piece).',
              'Your own post-only fills, which pay RXN nothing, count as 0.002% of their size, up to 500 points a day.',
              'Self-trades, rings of linked wallets, ping-pong and trades in very thin markets earn nothing; a late finding takes points back, so a total can go down.',
            ],
          },
          { p: 'Points are counted from Hyperliquid’s daily file of RXN’s fills every day at 04:25 UTC; the week is scored on Monday. RXN promises no exchange of points.' },
          { h3: 'Points rules 1.2', id: 'points-12' },
          { note: 'Being prepared. Season 1 is counted by rules 1.1 until this page says otherwise.', tone: 'off', when: '!points12' },
          { note: 'Season 1 is counted by rules 1.2.', tone: 'info', when: 'points12' },
          { p: 'The next version of the points rules: a daily cap, active days and up to {points12LevelBonus} more for your mission level.', when: 'cap12' },
          { p: 'The next version of the points rules: active days and up to {points12LevelBonus} more for your mission level, with no daily cap.', when: '!cap12' },
          {
            ul: [
              '**A daily cap** — your own points of a UTC day stop at {points12Cap}: {points12CapFee} of RXN fee, a {points12CapVolume} day at {feeStd}. Referral points stand outside the cap.',
              '**Under the cap** — your level’s bonus counts inside it, more days count for more than one big day, and the first week under 1.2 takes off what the cap cuts on earlier days, so a total can go down.',
            ],
            when: 'cap12Wallet',
          },
          {
            ul: [
              '**A daily cap for linked wallets** — wallets that traded with each other share one cap: together, their own points of a UTC day stop at {points12Cap} ({points12CapFee} of RXN fee, a {points12CapVolume} day at {feeStd}), each keeping its share of the day. A wallet alone has the cap to itself. Referral points count inside the inviting wallet’s cap.',
              '**Under the cap** — your level’s bonus counts inside it, more days count for more than one big day, and the first week under 1.2 takes off what the cap cuts on earlier days, so a total can go down.',
            ],
            when: 'cap12Cluster',
          },
          {
            ul: [
              '**A soft daily cap** — above {points12Cap} of your own points in a UTC day ({points12CapFee} of RXN fee, a {points12CapVolume} day at {feeStd}), only {points12SoftShare} of the rest counts. Referral points stand outside the cap.',
              '**Under the cap** — your level’s bonus counts inside it, more days count for more than one big day, and the first week under 1.2 takes off what the cap cuts on earlier days, so a total can go down.',
            ],
            when: 'cap12Soft',
          },
          {
            ul: [
              '**Active days** — the UTC days you trade on RXN are counted. They earn no points on their own.',
              '**Your mission level** — from level {points12LevelFrom} your own points of a day grow, up to {points12LevelBonus} more at level {points12LevelTop}. A level counts from the first UTC day after you reach it. Mission XP never grows with the number of trades, volume or fees.',
              '**The first week under 1.2** counts the season so far by them.',
              '**Your level counts on earlier days too** — the same week multiplies each earlier day by the level you had at 00:00 UTC that day, as your missions journal shows it, so a total can go up.',
            ],
          },
        ],
      },
      { h2: 'Leaderboards', id: 'leaderboard' },
      { p: '[rxn.gg/leaderboard](/leaderboard) ranks RXN traders by volume and by PnL, from Hyperliquid’s public data.' },
      {
        more: 'Periods and your own row',
        body: [
          { note: 'The leaderboards open with Season 1.', tone: 'off', when: '!season' },
          { p: 'This week, the last four weeks and the season, with your own row on top and a search by address. Past results, not a promise.' },
        ],
      },
      { h2: 'Trader score', id: 'score' },
      { p: 'Any Hyperliquid address, without a wallet: its stops from the opening, deepest drawdown and liquidations, at rxn.gg/score.' },
      {
        more: 'What it counts, and what it does not',
        body: [
          {
            ul: [
              '**Four numbers, no score** — the share of closed trades whose stop stood from the opening, the deepest drawdown, the liquidations, and the trades with their period. No stars and no single grade: anyone can recount each number from Hyperliquid’s public fills, orders and account history.',
              '**A stop from the opening** is a stop order that only reduces and covers the whole position within a minute of the first fill, until the close. A take-profit is not a stop, and RXN’s Guard is not counted as the trader’s stop. Hyperliquid keeps an account’s last 2,000 orders: an older trade’s stop is said to be unknown and left out of the share.',
              '**Not enough fills** — with fewer than ten closed trades whose stop is known, the page says so instead of a share.',
              '**Your month** shows the same numbers for one calendar month in UTC.',
              '**Each closed trade has a receipt** — the result after fees and funding, as large for a loss as for a gain, its stop and its deepest point against the entry, each fill with its proof on Hyperliquid. Its card goes to X without your partner code; Telegram, messages and your site may carry it.',
            ],
          },
        ],
      },
      { h2: 'Honest feed', id: 'feed' },
      { p: 'Closed trades of people who signed with their wallet to show them, at rxn.gg/score/feed.' },
      {
        more: 'Who is in it, and how to leave',
        body: [
          {
            ul: [
              '**Only by your signature** — the feed lists a wallet only after it signs to be in it. Signing places no trade, no transaction and no approval, and costs no gas.',
              '**A loss as large as a gain** — every closed trade of the last 30 days, each with its stop and its deepest point against the entry, each leading to its receipt.',
              '**Take it back any time** — sign once more and the feed hides all your trades at once.',
              '**Nothing for being in it** — no points, no rewards and no partner code. Your address is shown shortened.',
            ],
          },
        ],
      },
      { h2: 'Referrals', id: 'referrals' },
      { p: 'Pick a word at [rxn.gg/referrals](/referrals), sign it with your wallet and share the link.' },
      { note: 'Referral links are not open on this site yet.', tone: 'off', when: '!partners' },
      {
        more: 'Who counts, when you are paid',
        body: [
          { scheme: 'share', labels: ['You · {partnerShare}', 'RXN keeps the rest', 'A friend’s RXN fee on each trade'], caption: 'For {partnerMonths} months your friend pays what anyone pays; your share comes out of RXN’s fee.' },
          { p: 'You share `rxn.gg/r/<your word>`. A trader who comes through it confirms the link with a signature — words only, no transaction, no gas — and their fees stay the same.' },
          {
            ul: [
              'You get **{partnerShare} of the RXN fee** your traders pay, for {partnerMonths} months from each one’s first trade on RXN.',
              'Paid every Monday in USDC, from {partnerPayout}; less waits for the next week.',
              'The first link a browser came with counts, for {partnerWindow} days; your own link does not count for you.',
              'Only new traders count: a wallet that traded on RXN before it joined brings no share.',
              'Only fees in Hyperliquid’s daily file of RXN’s fees count: it stops around 12:10 UTC, so fees from trades later in the day are not counted.',
              'Payouts are a transfer the operator signs from RXN’s wallet; the site holds no key and sends no money.',
            ],
          },
          {
            ul: [
              'Under the programme’s new rules your share climbs with your **active traders**, not with volume: {partnerLadder} at {partnerLadderAt} active traders, counted every {partnerRecount} days.',
              'A trader is active once they bring {partnerActiveUsd} or more onto their account from an exchange or a bridge — money sent from another wallet never counts, withdrawals are taken off — and trade on RXN on {partnerActiveDays} different days in {partnerActiveWindow} days.',
              'A reward that gives a trader RXN’s fee back returns RXN’s own part only — your share of that fee stays yours — and a payout may wait for a check when many recent joins turn out to be one person’s wallets or active traders jump at once.',
            ],
            when: 'partners2',
          },
        ],
      },
      { h2: 'Partner desk', id: 'partner-desk' },
      { p: 'See your traders, their volume and your fee share daily at [rxn.gg/referrals](/referrals).' },
      {
        more: 'What it shows',
        body: [
          {
            ul: [
              '**Three figures first** — the people bound to your link, their volume over 30 days and your part of the RXN fee; one button copies your link.',
              '**Steps and days** — opened your link, connected a wallet, added money, made a first trade; volume, the RXN fee and your {partnerShare} for a day, 7 and 30 days, from Hyperliquid’s daily file of RXN’s fees. A day not in yet reads “updating”, never zero.',
              '**Never more than the statement** — weeks a weekly statement covers show its own figures; the days after it are an estimate from Hyperliquid’s daily file of RXN’s fees, of the traders a statement has already checked.',
              'A new trader waits for their first statement; traders who joined before they were told a partner sees them are summed only on days three of them trade.',
              'Payouts come from the weekly statement after its checks.',
              '**Your community page** — ask for `rxn.gg/c/<word>` with a name and a language; once RXN approves it, the page shows your club’s table, or the desk says why not. The desk opens with your wallet’s signature and shows sums, not addresses; the weekly statements show a trader’s address shortened, and only if they agreed to it when joining.',
            ],
          },
        ],
      },
      { h2: 'Rewards', id: 'rewards' },
      { p: 'Two refunds of RXN’s fee are counted in the shadow on real trades. Nothing is paid yet.' },
      { note: 'Rewards are counted, not paid: nothing is owed until RXN switches payouts on and says so here.', tone: 'off' },
      {
        more: 'The two rewards',
        body: [
          { p: 'The register at [rxn.gg/rewards](/rewards) lists every refund counted, week by week, with the Hyperliquid trade ids to check it.', when: 'rewards' },
          { note: 'The public register of rewards is not open on this site yet.', tone: 'off', when: '!rewards' },
          { p: 'While the register is not open, [rxn.gg/rewards](/rewards) leads to the [Rewards page](/docs/season#rewards-hub).', when: 'rewardsHub' },
          {
            ul: [
              '**Stop — our fee is yours**: a losing trade whose stop stood from open to close, on the whole position, no further than halfway to liquidation, gets RXN’s fee on it back.',
              '**Liquidation — without our fee**: a trade that was liquidated gets RXN’s fee on it back.',
              'One fee is never paid out twice: when a partner or an agent’s creator already earns a share of that fee, the refund is the rest of it — and a week counts nothing until those shares are known.',
              'Counted a week at a time, Monday to Monday UTC, and never more than RXN’s builder revenue that week; a small total waits for the next week.',
            ],
          },
        ],
      },
      { h2: 'Rewards page', id: 'rewards-hub' },
      { p: '[rxn.gg/rewards/hub](/rewards/hub): every reward open here, on one page.', when: 'rewardsHub' },
      { note: 'Not open here yet.', tone: 'off', when: '!rewardsHub' },
      {
        more: 'What it shows',
        body: [
          {
            ul: [
              '**What works today, on top** — a card for each of **Missions**, **Daily Call**, the **Trader score**, **Leagues** and **Referrals** that is open on this site, with one line and one button. The first card’s button is the page’s main one.',
              '**Partner program** — under the first row. It and Referrals are open while referral links are open on this site; until then neither is on the page.',
              '**Season points and the Leaderboard** — cards under the first row once the season opens; until then they are not on the page, and their addresses lead here.',
              '**Only what this site serves** — when Missions, Daily Call, the trader score or Leagues are not switched on here, that card is left out: the page never leads to a missing page.',
              'Each card says only what the page it leads to says, from the same source.',
            ],
          },
        ],
      },
      { h2: 'Community competitions', id: 'competitions' },
      { p: 'A community’s own table at `rxn.gg/c/<code>`: who joined, over its dates, from Hyperliquid’s public data.' },
      { note: 'Not open yet.', tone: 'off', when: '!competitions' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**For communities** — a Telegram group, a Discord or a channel’s author asks RXN; RXN sets the name, the dates, the ranking rule and the partner link. Not self-serve yet.',
              '**Join with a signature** — words only, no transaction, no gas. With the community’s partner link, the same signature joins RXN by it; your fees stay the same. Leave any time.',
              '**The rules** — ranked by return (PnL after fees over the most your account held), by PnL after fees or by volume on RXN, with the volume floor and drawdown ceiling the competition sets. You count from the moment you join; once it has started, leaving is for good.',
              '**From public data** — volume on RXN from Hyperliquid’s daily file of RXN’s fills; PnL after fees and drawdown from your account, read by RXN’s server and refreshed every few minutes.',
            ],
          },
          { p: 'Your address shows shortened. Past results, not a promise: RXN holds no prizes and promises none.' },
        ],
      },
      { h2: 'RXN Cup', id: 'rxn-cup' },
      { note: 'Not open yet.', tone: 'off', when: '!cupPool' },
      {
        more: 'Details',
        body: [
          { p: 'A 28-day season at `rxn.gg/cup`: volume through RXN opens a prize pool paid only from the fees RXN earned on it.' },
          {
            ul: [
              '**What counts** — join with one signature (no transaction, no gas). From then — or from the season’s first day if you join before it — every perp trade of that wallet that paid RXN’s fee counts once RXN proves it its own. Those trades earn the pool instead of cashback.',
              '**The pool** — a share of RXN’s fee on that volume, set by RXN, after a partner’s part: never more than RXN earned, and each day never more than RXN’s reported income allows. It grows in whole steps, and the page says how much volume the next step needs.',
              '**Places** — wallets with enough volume on at least two days are ranked by volume. Most of the pool goes by place, a part to everyone placed by the square root of their volume, a part to the quality table; the shares are on the cup’s page.',
              '**Quality** — the result of all your perp trades of the season, wherever placed — closed PnL less every fee — over their deepest fall: a loss closed elsewhere counts too. A way in for careful traders with less volume; it takes the place of the weekly leagues.',
              '**Communities** — a trading channel or community runs its own cup at `rxn.gg/cup/<code>` for the traders who join it, with its own pool. A wallet plays in one cup a season.',
              '**Counted** — a trade counts once RXN reads the transaction that placed its order: usually within half an hour, longer at peak hours. A trade RXN cannot prove or does not read in time — Hyperliquid keeps an account’s latest 10,000, and counting ends a week after the season or the cup’s close — earns neither the pool nor cashback.',
            ],
          },
          { p: 'Prizes are paid by hand in USDC to the wallet that traded, after the season ends and the table is checked; wallets that trade with each other are checked by hand, and wallets from restricted regions cannot join. RXN may change or close the cup early; perp trades after the close earn cashback again. Not a promise of profit.' },
        ],
      },
      { h2: 'Community Cup', id: 'cup' },
      { note: 'Not open yet.', tone: 'off', when: '!cup' },
      {
        more: 'Details',
        body: [
          { p: 'Trading communities as teams on one table at `rxn.gg/cup`: the team that trades best wins, not the one with the biggest wallet.' },
          {
            ul: [
              '**Teams** — each team is a community competition at `rxn.gg/c/<code>` with its captain’s partner link. One signature joins the team and credits the captain; one wallet, one team.',
              '**Who counts** — a wallet counts once it has the capital, the volume through RXN, closes on several days, leverage and drawdown under their ceilings, at least half its volume through RXN, and little flagged by the rules against farming. Every number is on `rxn.gg/cup/rules`.',
              '**The team’s score** — the sum of PnL after fees over the sum of capital of the wallets that count, each wallet weighing at most a set capital: one big wallet cannot carry a team.',
              '**The daily streak** — each day the best returns of that day take points: steady days beat one lucky one.',
              '**Before the start** — the teams gather: join one on `rxn.gg/cup` or on its own page, with a clock to the first day; the table and any prize start with the cup. If too few gather, the cup waits for new dates, and every team keeps its people.',
              '**Choosing a team** — before the start the organizer can free a wallet that joined the wrong team, on request; from the start the choice of team is final.',
              '**Fair play** — entrants that trade against each other enough are linked and reviewed by hand: a link alone takes nothing from anyone, and their prizes wait for the organizer’s word. Disqualifications are published with the reason.',
              '**One person** — two of one team found to be one person count for the team only, with no place, points or prize of their own. A link, once made, stays for the whole cup, and so does that word.',
              '**Leaving** — after the start, leaving the team lifts no link and no word on one: if one of two found to be one person leaves, the other still takes nothing of its own, and the pair counts for nothing.',
            ],
          },
          { p: 'A prize exists only once the organizer sets it: then it is paid in USDC on Hyperliquid to the winning wallet, which claims it by signing. Until then the cup names none. Past results, not a promise.' },
        ],
      },
      { h2: 'Daily Call', id: 'daily-call' },
      { p: 'One question a day at `rxn.gg/daily`: BTC higher or lower at 00:00 UTC than now? No trade needed.' },
      { note: 'Not open yet.', tone: 'off', when: '!daily' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**The window** — answers open at 00:00 UTC and close at 23:00 UTC. Your answer is compared with Hyperliquid’s BTC price at the moment you answer, so answering late gives no edge.',
              '**The settle** — at 00:00 UTC, from the close of Hyperliquid’s one-minute BTC candle, the price the terminal shows. Exactly the same price is neither right nor wrong.',
              '**The streak** — days you answered, right or wrong. A freeze covers one missed day: you get one for every 7 days in a row, up to 2. Two friends can keep a streak together by an invitation.',
              '**Who plays** — as a guest, the streak lives on your device; sign a short message with a wallet once to keep it anywhere (no transaction, no gas).',
            ],
          },
          { p: 'Also in RXN’s Telegram bot with `/daily`.', when: 'dailyBot' },
          { p: 'Yesterday’s crowd and the longest streaks are public: wallets shortened, guests left out. No prizes, no money.' },
        ],
      },
      { h2: 'Forecasters’ league', id: 'forecast-league' },
      { p: 'Name chances on live markets: `rxn.gg/daily/league`.' },
      { note: 'Not open yet.', tone: 'off', when: '!forecastLeague' },
      {
        more: 'How it works',
        body: [
          { note: 'Forecasts are open. The tables fill in as markets settle: you stand in one from 10 settled markets over 3 weeks.', tone: 'info', when: 'forecastLeague' },
          {
            ul: [
              '**A chance, once** — a whole percent from 1% to 99% for the first side of a live HIP-4 market, one per market, never changed. The market’s own chance is stamped beside yours at that moment. Forecasts close an hour before a market is due. You play with the wallet you signed in with on Daily Call.',
              '**Only what the venue settled** — a market counts once Hyperliquid settles it to one side, read from the venue’s own settlement, never from a price that looks decided. Until then it waits. Settled at a fraction, or not settled 2 days after it was due, it is void and counts for nothing.',
              '**The Brier score** — the square of the distance between your chance and the result, averaged: 0 is perfect, 0.25 is a coin flip. It stands beside your place.',
              '**The free league** — ranked by how far you beat the market: its Brier minus yours on the same markets at the same moments, averaged. Copying the market scores 0. A market all but decided leaves almost nothing to win, so picking easy ones does not lift you.',
              '**Who stands in a table** — from 10 settled markets over at least 3 weeks, counted over the last 13 weeks.',
              '**The money league** — your real HIP-4 buys, read by your address, ranked by the mean edge a market: what the side paid minus the price paid, a share; 0 without skill, whatever the price. Only buys made between 5% and 95%, at least an hour before the market was due, from $5 a market, count. A status, never money.',
              '**The crowd against the market** — on each settled market with at least 10 forecasts, the mean chance of RXN’s people beside the market’s at the same moments, and the result; each card says how many forecast it. Who came closer more often is said from 5 such markets.',
              '**Daily Call** — counted apart, as accuracy: a higher-or-lower answer names no chance.',
            ],
          },
          { p: 'Not open where RXN’s derivatives are not offered. Wallets show shortened. No prizes, no money.', when: '!forecastPrize' },
          { p: 'Not open where RXN’s derivatives are not offered. Wallets show shortened. The prize of the day is said on the league’s page, with a link to its terms; the tables themselves give a status, never money.', when: 'forecastPrize' },
        ],
      },
      { h2: 'Missions and XP', id: 'missions' },
      { p: 'Missions at `rxn.gg/rewards/missions`: XP and levels for lessons, Daily Call and protected trades. Never for trade count or volume.' },
      { note: 'Missions are not open on this site yet.', tone: 'off', when: '!missions' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Verify** — pressing it credits nothing by itself. RXN checks the fact first: a trade mission reads your wallet’s public fills and orders on Hyperliquid, only when you press it; a lesson checks your three answers.',
              '**Missions** — a first trade whose own stop stood from the opening, a first trade with Guard, a week with no liquidation, lessons, Daily Call, Telegram and inviting a friend who deposits $100 or more and trades on 2 days. Demo missions are shown, not checked: Demo keeps its account on your device.',
              '**Levels** — XP adds up to levels. What a level would unlock (one more bot, hours of the server autopilot, AI credits) is shown as soon, not switched on.',
              '**The journal** — your XP is a journal that is only ever added to; each entry carries the hash of the one before. Each mission counts once for its period.',
            ],
          },
          { p: 'Sign a short message with your wallet once (no transaction, no gas). XP is not money: a wallet whose first trade is under 14 days old gets XP, never anything of money, and nothing of money is given now.' },
        ],
      },
      { h2: 'Leagues', id: 'leagues' },
      { p: 'Weekly groups of 30 at `rxn.gg/rewards/league`, by return over drawdown.', when: '!cupPool' },
      { p: 'Folded into the RXN Cup.', when: 'cupPool' },
      { note: 'Not open here yet.', tone: 'off', when: '!leagues' },
      {
        more: 'How it works',
        body: [
          { p: 'The weekly leagues are folded into the RXN Cup: its quality table ranks by return over drawdown.', when: 'cupPool' },
          {
            ul: [
              '**Two leagues, one score** — volume and the number of trades never count. The Practice league plays on your Demo account, with no wallet: this browser tells RXN the orders you place, cancel and close there; RXN fills them from Hyperliquid’s prices. The live league reads your real Hyperliquid account from public data; you join it with one signature.',
              '**Prices** — RXN fills every Practice order itself, never at a price this browser shows: a market order at Hyperliquid’s mid price after it reached RXN, a little worse for the slippage. Only Hyperliquid’s own perps count. An account down to the margin its positions need is liquidated minute by minute, at the price that reached it.',
              '**Open positions, funding and Reset** — open positions count at Hyperliquid’s hourly prices, and RXN counts their funding itself, at Hyperliquid’s rate of each hour. Resetting Demo does not reset the league: what was open closes at that hour’s worst price.',
              '**Orders** — a limit, stop, take profit or stop loss rests with RXN and fills where Hyperliquid’s prices first reached it after you placed it, even with this page closed. Demo may fill at another moment than RXN: the league counts RXN’s fills.',
              '**Cancels and closes** — a cancel or a close counts from when it reached RXN. In that same minute a stop loss the prices reached still fills; a take profit does not.',
              '**A limit, as in Demo** — it fills only once the prices went through its price: a touch is not a fill. A stop, take profit or stop loss fills at a touch of the last trade price: in the league Demo triggers them on it, not on the mark, so Demo and RXN see the same.',
              '**The minute you place it** — a candle does not say when in its minute a price came: an order fills from the first whole minute after it reached RXN; a limit already past the price fills at once.',
              '**The week** — Monday to Monday, UTC, or from the moment you join if that falls within it; leaving and coming back the same week goes on from your first entry. It counts with trades on at least 3 days; with fewer you keep your tier. A drawdown over 25% in the week is out of the game.',
              '**Tiers** — Bronze, Silver, Gold, Diamond, Hyper. Each week a sixth of those ranked in a group move, at least one and at most 5: the best with a gain go up, the worst with a loss or out by depth go down. A week sat out keeps its tier. You can leave at any moment.',
              '**The RXN Challenge** — free, on Demo, never a paid entry: +8% on the $10,000 Demo account with every trade closed, no day below −5% counting open trades, trades on at least 5 days, no single trade over 40% of the profit.',
              '**Passed** — it opens the live league to one wallet that is new on Hyperliquid. Accounts in use for 14 days or more may join without it.',
              '**One person, one account** — Demo accounts that trade against each other, one long and one short at the same moment and size, are out of that week, and a Challenge passed that way ends.',
            ],
          },
          { p: 'The live league signs words only: no transaction, no approval, no gas, no entry fee. Prizes are not part of these rules: on a day that has one, the league page names it in its own words.' },
        ],
      },
    ],
  },

  fees: {
    title: 'Fees',
    description: 'Every fee on RXN in one table: RXN’s {feeStd} builder fee, Hyperliquid’s, predictions, bridge and swap, deposits and withdrawals — with examples in dollars.',
    lead: 'What you pay on RXN, who gets it and when RXN takes nothing, in dollars, before you sign.',
    blocks: [
      {
        steps: [
          { title: 'See it before you send', text: 'The ticket and every quote show the fee in dollars.' },
          { title: 'Pay less as a maker', text: 'Your own post-only orders pay RXN nothing.' },
          { title: 'Check it on chain', text: 'Every RXN fee on Hyperliquid goes to one public address.' },
        ],
      },
      { scheme: 'fees', labels: ['Hyperliquid · {exHlTaker}', 'RXN · {exStd}', '{exSize} market order: {exTakerTotal} in all'], caption: 'Most of what a trade costs is Hyperliquid’s own fee. RXN’s is {feeStd}.' },
      { h2: 'RXN’s fee on trades', id: 'rxn' },
      { p: '{feeStd} on an order that may take, {feeGrowth} on a growth-mode market, {feeAlgo} on an algorithm’s fill.' },
      {
        more: 'Every order and its RXN fee',
        body: [
          {
            table: {
              head: ['Order', 'RXN fee', 'On {exSize}'],
              rows: [
                ['Market, limit (GTC, IOC), stop, TP/SL, close', '{feeStd}', '{exStd}'],
                ['The same on a HIP-3 market in growth mode', '{feeGrowth}', '{exGrowth}'],
                ['Post-only placed by Chase or Scale', '{feeAlgo} (never above the market’s rate); what Chase takes at the market at its end pays {feeStd}', '{exAlgo}'],
                ['Post-only you place yourself', '0', '$0'],
                ['TWAP, trailing stop', '0', '$0'],
                ['Guard’s fill', 'As a close: {feeStd}, or {feeGrowth}', '{exStd}'],
              ],
            },
          },
          { p: 'The builder fee is set on the order, so every fill of it pays, maker or taker: a GTC limit that rests and fills as a maker still pays {feeStd}. Only a post-only order you place yourself is sure to pay RXN nothing — it still carries RXN’s mark with a fee of 0, so the volume shows on public dashboards.' },
        ],
      },
      { h2: 'Hyperliquid’s fees', id: 'hyperliquid' },
      { p: 'Hyperliquid adds its own: {hlTaker} to take, {hlMaker} to rest, lower as your volume grows.' },
      {
        more: 'Tiers, HIP-3 and growth mode',
        body: [{ p: 'Those are Hyperliquid’s rates at its first volume tier — lower as your own 14-day volume grows. On a HIP-3 market the venue adds its own share on top of Hyperliquid’s; in **growth mode** Hyperliquid cuts its fee on that market by about 90%. The ticket always shows the fee of the market you are on. Funding is paid between traders, not to RXN.' }],
      },
      { h2: 'Hyperliquid’s referral discount', id: 'hl-referral' },
      { p: 'Join Hyperliquid’s referral programme in one step: by its terms, {hlDiscount} off its own fee on your first {hlDiscountUpTo}. RXN’s fee stays the same.' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Once, before your first trade** — when trading is on and your account has no code and no volume yet, the ticket offers one step: Hyperliquid’s own `setReferrer` action with RXN’s code. It moves no money and cannot be changed later; “Not now” is remembered in this browser.',
              '**Your RXN key signs it; your wallet doesn’t open** — most wallets can’t sign this kind of Hyperliquid action, and Hyperliquid takes it from the key you approved for your account. RXN lets the key sign it only with RXN’s code and only when you press the button: it can never set another code.',
              '**Whose discount** — it is Hyperliquid’s programme, and which orders it covers is Hyperliquid’s rule: by its terms the discount comes off Hyperliquid’s part of the fee, and Hyperliquid passes {hlReferrerShare} of what it keeps to the code’s owner. RXN’s builder fee on each order does not change.',
            ],
          },
        ],
      },
      { h2: 'Cashback', id: 'cashback' },
      { p: 'Every trade through RXN returns {cashbackShare} of Hyperliquid’s own fee to you in USDC. Claim it from {cashbackMin} on the [Cashback page](/rewards/cashback).' },
      {
        more: 'How it is counted and paid',
        body: [
          {
            ul: [
              '**Which trades** — every fill of an order placed through RXN: the terminal, the scalper’s desk, bots. A fill counts when it is in RXN’s builder file on Hyperliquid, or when RXN is the only builder your account has approved.',
              '**How much** — {cashbackShare} of Hyperliquid’s part of the fee on that fill (the whole fee less RXN’s builder fee). RXN’s own fee does not change, and the cashback comes out of it. A fee paid in a token, like a spot buy’s, gives none. Never more than {cashbackCap} of RXN’s own fee on that fill.',
              '**When** — a trade is counted within two days, once Hyperliquid publishes that day’s builder file.',
              '**Claim** — from {cashbackMin}, one claim at a time. It is paid in USDC to the same wallet on Hyperliquid, and the page shows each claim and its transfer. A claim needs no signature: it is only ever paid to the wallet that earned it.',
            ],
          },
        ],
      },
      { h2: 'Order priority', id: 'priority' },
      { p: 'On the Scalp desk, a switch that moves your market orders ahead on Hyperliquid for a fee you see before you send.' },
      {
        more: 'What it costs and what it buys',
        body: [
          { p: 'Hyperliquid moves an immediate order ahead in return for a priority fee: about {priorityMs} ms sooner for each basis point, up to {priorityMax} — its own measure, not a promise. Pick {prioritySteps} bps; the switch starts off, and again after a reload.' },
          { p: 'Beside the switch stands the whole fee on the order in your ticket, in dollars and in HYPE, and the time it buys. The fee is that share of what fills, paid in HYPE from your staking balance that is not delegated, and burned. RXN earns nothing from it, and RXN’s own fee stays the same.' },
          { p: 'Before an order goes, the line says whether its priority rides. If your HYPE not delegated does not cover the fee and still leave {priorityStake} HYPE, the line says so first, and that order goes without priority.' },
          { p: 'Hyperliquid gives priority only to an account in Standard mode with at least {priorityStake} HYPE of “delegatable” staking balance. Until RXN has seen which HYPE that counts, it asks for {priorityStake} HYPE delegated to validators and {priorityStake} more not delegated: on a unified account or portfolio margin, or with less, the switch is off and says why.' },
          {
            ul: [
              'If Hyperliquid still refuses the priority, the same order goes again at once without it, the line tells you, and the switch stays off until your HYPE is read again.',
              'While another action of yours, such as a leverage change, is on its way to Hyperliquid, even one a bot of yours sent from this tab, an order goes without priority rather than pay for nothing.',
              'An order from the book or the chart may differ in size from the ticket’s; the fee of the order that went is shown beside the line.',
              'RXN checks once more at the very moment the signed order leaves: if such an action went out meanwhile, the same order is signed again without priority, and no fee is counted.',
              'The fee is counted on the same reading of your account the order is sized on, at your position’s leverage there.',
            ],
          },
          { p: 'Hyperliquid also takes priority away while any other kind of action of your account is on its way, from anywhere, so RXN reads your whole account on Hyperliquid, not only this tab.' },
          {
            ul: [
              'While a TWAP runs on it, for a minute after a transfer or another non-trading action, while another tab, a bot or an app acts on it, or before it has been read, orders go without priority and the line says why.',
              'Before you confirm an order from the chart, its review says whether that order carries priority, and its own fee if it does (a limit from the chart rests in the book and goes without); the order never goes with more priority than its review showed.',
              'The fee is written down once Hyperliquid has accepted the order and some of it filled, on the part that filled. Hyperliquid does not report the sum: it is RXN’s own count, at your rate and HYPE’s price when the order left.',
              'An order refused, sent again without priority or that filled nothing has no fee written.',
              'If Hyperliquid’s clock has not been seen lately, a transfer’s time cannot be weighed against your device’s clock alone, so orders go without priority until it is seen, and the line says so.',
              'If Hyperliquid does not answer and RXN learns of a fill only by asking, the part that filled is counted at the price the order left at.',
            ],
          },
          { p: 'Priority rides on market and IOC orders you place from the Scalp desk without TP/SL. Closes, exits, Guard and algorithms go as before. Not in Demo.' },
        ],
      },
      { h2: 'Examples', id: 'examples' },
      { p: 'A market order of {exSize}: {exTakerTotal}. Open and close it, both at the market: {exRoundTrip}.' },
      {
        more: 'Six trades in dollars',
        body: [
          {
            table: {
              head: ['Trade', 'RXN', 'Hyperliquid', 'Total'],
              rows: [
                ['Market order, {exSize} BTC', '{exStd}', '{exHlTaker}', '{exTakerTotal}'],
                ['Open and close it, both at the market', '2 × {exStd}', '2 × {exHlTaker}', '{exRoundTrip}'],
                ['Post-only limit, {exSize}, filled', '$0', '{exHlMaker}', '{exHlMaker}'],
                ['Chase fill, {exSize}', '{exAlgo}', '{exHlMaker}', '{exAlgoTotal}'],
                ['HIP-3 growth mode, {exSize}', '{exGrowth}', 'The market’s own', 'Shown in the ticket'],
                ['TWAP, {exSize}', '$0', 'Taker per slice', '≈ {exHlTaker}'],
              ],
            },
          },
          { p: 'Hyperliquid rates here are its first tier; yours may be lower.' },
        ],
      },
      { h2: 'Everything else', id: 'other' },
      { p: 'Deposits cost RXN nothing. Bridges, swaps and AGG buys carry RXN’s fee inside the quote you sign.' },
      {
        more: 'Deposits, withdrawals, bridge, predictions',
        body: [
          {
            table: {
              head: ['What', 'RXN', 'Others'],
              rows: [
                ['Deposit — any network (Relay)', '0', 'Relay’s fee and the network fee, shown before you sign; $1 Hyperliquid activation on a new account'],
                ['Deposit — Arbitrum · official', '0', 'Arbitrum gas in ETH'],
                ['Withdraw — any network (Relay)', '{bridgeBridge} USDC → USDC (on a unified account it can be {bridgeSwap}); {bridgeSwap} other tokens', 'Relay’s fee and the network fee'],
                ['Withdraw — Arbitrum · official', '0', 'Hyperliquid {hlWithdrawFee}'],
                ['/bridge — bridge the same token', '{bridgeBridge} (on {exBridgeSize}: {exBridgeBridge})', 'Relay’s fee, network fees'],
                ['/bridge — swap', '{bridgeSwap} (on {exBridgeSize}: {exBridgeSwap})', 'Relay’s fee, network fees, price impact'],
                ['/bridge — deposit to Hyperliquid', '0', 'Relay’s fee, network fees'],
                ['Predictions — HIP-4', '{hip4BuyFee} on a buy and {hip4SaleFee} on a sale that may take; 0 on post-only', 'Hyperliquid’s spot fee on a sale and a win'],
                ['Spot — sale · buy', '{feeStd} on a sale that may take, 0 on post-only · none on a buy', 'Hyperliquid’s spot fee, from what you receive'],
                ['Predictions — AGG buy · sale', '{aggFee} · 0', 'The venue’s fee, gas'],
                ['Demo', 'Play money only', '—'],
              ],
            },
          },
          { p: 'RXN’s fee on a bridge or swap is part of Relay’s quote: in the token you send, shown as “RXN fee” before you sign.' },
        ],
      },
      { h2: 'When RXN takes nothing', id: 'none' },
      { p: 'Your own post-only orders, TWAP, trailing stops, every deposit, and a way out refused for the fee.' },
      {
        more: 'All five cases',
        body: [
          {
            ul: [
              'Your own post-only orders, TWAP and trailing stops.',
              'Every deposit into your Hyperliquid account, and the official withdrawal to Arbitrum.',
              'Selling AGG shares.',
              'A way out refused because of the fee — a close, TP/SL, Guard or Panic — is sent again without it.',
              'While RXN’s builder account holds less than Hyperliquid’s {builderMin} rule requires, orders go without RXN’s fee.',
            ],
          },
        ],
      },
      { h2: 'RXN’s builder address', id: 'builder' },
      { p: 'Every RXN fee on Hyperliquid orders goes here. You approve its ceiling once, {builderCeiling}; RXN charges less.' },
      {
        more: 'Where anyone can check it',
        body: [
          { code: '{builderAddress}' },
          { p: 'RXN’s fee on bridges and swaps is a Relay app fee, and on AGG buys an AGG app fee: each is shown in the quote before you sign. Anyone can see every fill and every fee on Hyperliquid’s explorer and in its public builder files, and on DefiLlama.' },
          { p: '[Open it on Hyperliquid’s explorer](https://app.hyperliquid.xyz/explorer/address/0x4480dcf81d177a4295b4ff32393ebeda35bb02e2).' },
        ],
      },
      { h2: 'Who gets a share of the fee', id: 'builder-share' },
      { p: 'Hyperliquid can pass a part of RXN’s fee on an order to whoever brought the trade. You pay the same fee.' },
      {
        more: 'Who, and how much',
        body: [{ p: 'The author you follow, the creator of the agent that placed the order, or the partner who brought you: up to five addresses an order, each a Hyperliquid user.' }, { p: 'Hyperliquid sends each share itself, from the fee on the fill. RXN sets the most they take together, always below the whole fee, so RXN keeps a part of every one.' }, { p: 'If the shares set for an order ever come to more than that, an order that opens is not sent, and the ticket says why.' },
        {
          ul: [
            'A close, TP and SL, any order that only reduces and a sale of spot coins or prediction shares you hold still go, without the shares.',
            'When one action both closes and opens, as a grid’s step can, the orders that close go on their own and the ones that open are held, and the grid says why. The autopilot and Follow only say that the order was not placed: they do not name the shares.',
          ],
        }],
      },
      { h2: 'Watching the builder account', id: 'builder-watch' },
      { p: 'Hyperliquid pays RXN’s fee only while its builder account holds {builderMin}. RXN watches the account and tells its owner early.' },
      { note: 'The watch is built and not switched on yet.', tone: 'off', when: '!builderWatch' },
      {
        more: 'What the watch checks, and when',
        body: [
          {
            ul: [
              'The account’s value on Hyperliquid, every few minutes: below {watchWarn} the operator gets a warning, below {watchAlarm} an alarm; the same alert comes again at most every {watchRepeat} hours. An account taken out of the standard mode is an alarm too, whatever it holds: Hyperliquid pays builder fees only on standard.',
              'DefiLlama’s count, every day: two days in a row of nothing on DefiLlama while Hyperliquid paid RXN means its listing has gone silent, and the operator is told.',
              'RXN’s place among DefiLlama’s Hyperliquid builders, every Monday morning (UTC): for a day, 7 and 30 days, beside the revenue at places {watchRungs}.',
            ],
          },
          { p: 'It reads only public data, Hyperliquid’s and DefiLlama’s, and writes only to the operator’s Telegram. It moves no money: topping the account up is the operator’s step.' },
        ],
      },
    ],
  },

  security: {
    title: 'Security & risks',
    description: 'What RXN can and cannot do with your account — a key that trades and can’t withdraw — and the risks of perps, leverage and liquidation in plain words.',
    lead: 'What RXN can do with your account, what it can never do, and the risks of perps — read them before your first trade.',
    blocks: [
      {
        steps: [
          { title: 'Your wallet approves a key', text: 'Once, with **Enable trading**. Nothing moves money but your wallet.' },
          { title: 'The key trades for you', text: 'It places, changes and cancels orders, for {keyDays} days.' },
          { title: 'Switch it off any time', text: '**Turn off trading** replaces the key on Hyperliquid at once.' },
        ],
      },
      { scheme: 'key', labels: ['The RXN key can', 'Trade: place, change, cancel orders', 'It can never', 'Withdraw or move your money'], caption: 'Hyperliquid itself refuses any withdrawal or transfer the key signs.' },
      { h2: 'The RXN key', id: 'key' },
      { p: 'An **agent key** named “RXN”, made and sealed in your browser. It never leaves your device.' },
      {
        more: 'How long it lives, where it is kept',
        body: [
          { p: 'When you press **Enable trading**, your wallet signs an approval of the key on Hyperliquid. Hyperliquid lets that key place, change and cancel orders and set leverage — and refuses any withdrawal or transfer it signs. Your wallet stays the only thing that can move money.' },
          {
            ul: [
              'It lives {keyDays} days ({keyDefault} unless you pick another). In its last day a quiet line under the ticket says when it ends and offers **Renew**: one signature, no window over your work. RXN signs nothing in its last 2 minutes.',
              'It is made in your browser and sealed there with a key the browser will not export; RXN’s server never sees it.',
              '**Turn off trading** in the account menu replaces it on Hyperliquid at once.',
              'In the Windows app the sealed key is kept in Windows Credential Manager, and the key that opens it in the app’s own storage: one without the other opens nothing.',
            ],
          },
        ],
      },
      { h2: 'What RXN can and cannot do', id: 'can' },
      { p: 'Withdrawals, deposits and bridges are signed by your own wallet, every time.' },
      {
        more: 'Can and can never, line by line',
        body: [
          {
            table: {
              head: ['RXN can', 'RXN can never'],
              rows: [
                ['Place, change and cancel orders you ask for', 'Withdraw or transfer your money'],
                ['Keep Guard standing ahead of liquidation', 'Hold your money or your wallet’s key'],
                ['Show your account, read from Hyperliquid', 'Place new orders after you switch the key off or it ends'],
                ['Charge its fee on Hyperliquid orders up to the ceiling you approved', 'Charge more than that ceiling on a Hyperliquid order'],
              ],
            },
          },
          { p: 'RXN checks each step of a bridge before your wallet sees it. [What RXN checks](/docs/account#bridge).' },
        ],
      },
      { h2: 'If RXN is down', id: 'down' },
      { p: 'Your positions, orders and Guard stops are on Hyperliquid: see and close them at app.hyperliquid.xyz.' },
      {
        more: 'What stops, what stays',
        body: [{ p: 'If rxn.gg stops answering, your positions, orders, TWAPs and Guard stops stay where they are; open app.hyperliquid.xyz with the same wallet. A Guard stop stays where it was, but no longer moves with your margin until RXN is back.' }],
      },
      { h2: 'Bots and agents', id: 'automation' },
      { p: 'A bot or an agent trades only inside a mandate you sign, with a key that can never withdraw.' },
      {
        more: 'What protects you',
        body: [{ p: 'The mandate caps what it may lose, where, at what leverage and until when, and RXN’s engine refuses any order outside it. A way out is never blocked, and switching the key off stops it at once. [The mandate](/docs/automation#mandate).' }],
      },
      { h2: 'The risks', id: 'risks' },
      { p: 'Leverage, liquidation, gaps at the open, news, slippage and funding can all cost you money.' },
      { note: 'Trade only money you can afford to lose. Past results — yours or an agent’s — are not a promise.', tone: 'warn' },
      {
        more: 'Each risk in plain words',
        body: [
          {
            table: {
              head: ['Risk', 'What it means'],
              rows: [
                ['Leverage', 'At {exLeverage}, a {exMove} move against you is your whole margin. Above {consentAbove} the ticket asks you to confirm you understand.'],
                ['Liquidation', 'If the margin falls to the maintenance level, Hyperliquid closes the position and the margin is lost. On cross margin a loss can draw on your whole account.'],
                ['Gaps', 'Stocks keep trading on Hyperliquid when their exchange is closed; at the open, or in a fast market, the price can jump past a stop or Guard.'],
                ['Events', 'Earnings, inflation and Fed decisions move prices in seconds. The calendar warns you; it does not forecast.'],
                ['Slippage', 'A market order fills at the prices in the book; in a thin book the average price can be worse than the one on screen.'],
                ['Funding', 'Holding a position costs or earns funding every hour; against you it adds up.'],
                ['HIP-3 venues', 'Markets deployed by other teams have their own price sources, collateral and rules; a venue can halt or change a market.'],
                ['Platforms', 'Your money is on Hyperliquid; deposits and bridges pass through Relay, Arbitrum and other chains; predictions through AGG and its venues. A fault there is a risk RXN cannot remove.'],
              ],
            },
          },
          { p: 'The full risk disclosure is at [rxn.gg/risk](/risk); the terms, the privacy policy and every other legal page are at [rxn.gg/legal](/legal).' },
        ],
      },
      { h2: 'Not advice', id: 'advice' },
      { p: 'RXN is software. Nothing on rxn.gg is financial advice or a promise of profit: you decide every trade.' },
      {
        more: 'What that covers, and sanctions',
        body: [{ p: 'The docs, the calendar’s advice on leverage, a chance in Predictions, an agent’s passport, a blog post — none of it is advice. RXN checks addresses against the OFAC sanctions list before it trades for them; you are responsible for the rules where you live.' }],
      },
    ],
  },

  partners: {
    title: 'For partners',
    description: 'How RXN earns — builder fees on Hyperliquid, algorithms, predictions and bridges — what is shared with partners, and how to plug in with links and widgets.',
    lead: 'How RXN makes money, what it shares, what is live and how a partner plugs in, in numbers you can check.',
    blocks: [
      {
        steps: [
          { title: 'See how RXN earns', text: 'Fees on what people do through it, never on what they hold.' },
          { title: 'Check it yourself', text: 'Every fill and fee is public on Hyperliquid and DefiLlama.' },
          { title: 'Plug in', text: 'Links, referrals and agents: three ways to bring traders.' },
        ],
      },
      {
        flow: [
          { title: 'A trade on RXN', text: 'An order on Hyperliquid, its fee shown before it is signed.' },
          { title: 'RXN’s builder fee', text: '{feeStd} to RXN’s public address, on chain.' },
          { title: 'Shared out', text: '{partnerShare} to the referrer, {creatorShare} to an agent’s creator, win or lose.' },
        ],
        caption: 'RXN takes nothing on deposits and never trades against its users.',
      },
      { h2: 'How RXN earns', id: 'model' },
      { p: 'Builder fees on Hyperliquid orders, plus app fees on bridges, swaps and AGG buys, each shown before signing.' },
      {
        more: 'Every source and rate',
        body: [
          { p: 'RXN earns fees on what people do through it, and nothing on what they hold. Every fee is set in code or in the deployment; fees on Hyperliquid orders go to RXN’s public builder address, bridge and swap fees are Relay app fees, AGG fees are AGG app fees.' },
          {
            table: {
              head: ['Source', 'Rate', 'Paid how'],
              rows: [
                ['Perps and HIP-3 orders', '{feeStd}; {feeGrowth} on growth-mode markets; 0 on your own post-only', 'Hyperliquid’s builder fee, to RXN’s builder address'],
                ['Algorithms (Chase, Scale)', '{feeAlgo} on post-only fills', 'Builder fee'],
                ['HIP-4 predictions', '{hip4BuyFee} on buys and {hip4SaleFee} on sales that may take', 'Builder fee'],
                ['AGG predictions', '{aggFee} on buys', 'AGG’s app fee'],
                ['Bridge and swap', '{bridgeBridge} bridge, {bridgeSwap} swap; deposits 0', 'Relay’s app fee'],
              ],
            },
          },
          { p: 'Shared out: **{partnerShare}** of the RXN fee to the referrer of each trader for {partnerMonths} months (up to {ambassadorMax} for ambassadors, by agreement with RXN’s operator), and **{creatorShare}** of the RXN fee of an agent’s runs to its creator, win or lose, both weekly in USDC. RXN takes nothing on deposits and does not trade against its users.' },
          { p: 'A referrer’s share counts only new traders — a wallet that traded on RXN before it joined brings none — and only fees in Hyperliquid’s daily file of RXN’s fees, which stops around 12:10 UTC.' },
        ],
      },
      { h2: 'What is live', id: 'products' },
      { p: 'Every feature with its state — live, early access, in Demo, being built or planned — is on the [product map](/docs/map).' },
      { note: 'Written for rxn.gg as of {docsDate}; each chapter reads the switches of the site it is built into.', tone: 'info' },
      { h2: 'Channels', id: 'channels' },
      { p: 'X, the data blog, search in {languages} languages, referrals and agent creators, shared result cards.' },
      {
        more: 'Each channel',
        body: [
          {
            ul: [
              '**X** — @rxn_gg: what RXN builds, what it has and what is coming, each post written and published by hand.',
              '**Telegram** — channel [@rxn_gg](https://t.me/rxn_gg) for news; chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) for questions and talk.',
              '**Blog** — [rxn.gg/news](/news): data stories where code checks every number and a person approves every article.',
              '**Search** — every market and chapter with its own page, structured data and a sitemap, in {languages} languages.',
              '**Referrals and agent creators** — people paid in USDC for the trading they bring.',
              '**Shared result cards**, the web app and, as each ships, the Telegram bot and partner widgets.',
            ],
          },
        ],
      },
      { h2: 'Giveaway on X', id: 'giveaway' },
      { p: 'Once a month at `rxn.gg/giveaway`: follow @RXN_GG on X, repost the giveaway post and mention @RXN_GG. One entry a day, free, no trade.' },
      { note: 'The giveaway is not open here yet.', tone: 'off', when: '!giveaway' },
      {
        more: 'How it works',
        body: [
          {
            ul: [
              '**Entries** — RXN reads nothing from X by machine and gives no points or XP for anything done on X. Handles are copied by hand from the post’s reposts and replies. Each account has one entry a day; entering again on another day is one more entry.',
              '**The seed** — before the giveaway opens, RXN makes a secret seed and publishes its SHA-256 hash on the page, with the beacon the draw will read: a drand round (League of Entropy) that comes out after the list freezes.',
              '**The freeze** — 12 hours after the last day the list of entries freezes: from then on no entry goes in or out, and the whole list is published with its hash. 12 hours later drand publishes the named round, a random number no one, RXN included, knew before.',
              '**The draw** — SHA-256 of “seed:beacon:listHash:k” picks place k among the entries of accounts not drawn before. The seed is opened at the draw; the formula and a short check in Python are on the page: anyone with the list gets the same winner.',
              '**The protocol** — every step (opened, a day’s entries, a paste taken back, an account out with its reason, the freeze, the draw) is a note on the page, and each note carries the hash of the one before.',
              '**The winner** — announced by @RXN_GG and asked for a wallet address on X. RXN never asks for a seed phrase, a key or a payment.',
              '**Out after the draw** — only for what anyone can check on X: no answer in 7 days, the prize declined, or their own word that they live where it does not run; then the place passes on. For the last two, the winner’s post, made after the giveaway opened, is linked on the page beside the place passed on.',
            ],
          },
          { p: 'Not open where RXN is not offered ([Restricted Jurisdictions](/restricted)). 18 or older, one account per person; RXN’s team cannot win. The prize is said on the page once it is set. Not sponsored, endorsed or administered by X.' },
        ],
      },
      { h2: 'Creator programme', id: 'creators' },
      { p: 'At `rxn.gg/creators`: a creator is paid for each trader who joins by their link and trades on 2 different days, never for a post.' },
      { note: 'The creator programme is not open here yet.', tone: 'off', when: '!creatorProgram' },
      {
        more: 'How it works',
        when: 'creatorProgram',
        body: [
          {
            ul: [
              '**Apply** — in the partner cabinet at `rxn.gg/referrals`, with the wallet of your partner link: your main channel, the country you live in and a contact, signed as words (no transaction). RXN answers there.',
              '**What counts** — a trader who joined by your link after you were let in and traded through RXN on 2 different UTC days. Your own trades never count, nor a join the partner programme’s rules take back.',
              '**What you get** — a fixed amount in USDC for each trader who counts, written in your agreement and paid by hand once a month, besides the partner share every partner link carries. Never for a post, a view or a like.',
              '**Rules** — on X, a post with your link carries X’s Paid Partnership label, and on X the programme is not open to creators in the European Union or Australia. TikTok and YouTube Shorts: your own videos only. No promise of profit.',
            ],
          },
        ],
      },
      { h2: 'Risks to the model', id: 'model-risks' },
      { p: 'RXN’s income rests on rules it does not set, and volume moves with the markets. RXN publishes no forecasts.' },
      {
        more: 'Which rules',
        body: [{ p: 'Hyperliquid’s builder fee and its {builderMin} rule, Relay’s and AGG’s app fees, and the markets HIP-3 venues choose to list. The rules on perps and prediction markets differ by country and can change.' }],
      },
      { h2: 'Numbers you can check', id: 'numbers' },
      { p: 'Every fill and fee through RXN’s builder address, in Hyperliquid’s public files and on DefiLlama.' },
      {
        more: 'What else is public',
        body: [
          { code: '{builderAddress}' },
          { p: 'RXN does not publish user counts or forecasts here. Anyone can verify every fill and fee in Hyperliquid’s public builder files and explorer, and on DefiLlama’s Hyperliquid indexer; the points and leaderboards at rxn.gg; each agent’s passport from fills.', when: 'season' },
          { p: 'RXN does not publish user counts or forecasts here. Anyone can verify every fill and fee in Hyperliquid’s public builder files and explorer, and on DefiLlama’s Hyperliquid indexer, and each agent’s passport from fills.', when: '!season' },
        ],
      },
      { h2: 'Integrate', id: 'integrate' },
      { p: 'Links that open a market or fill a ticket, partner links for referral credit, and MCP for agents.' },
      {
        more: 'Links, attribution and agents',
        body: [
          {
            ul: [
              '**Links** — `rxn.gg/trade?market=BTC` opens a market; `rxn.gg/trade?market=xyz:TSLA` a HIP-3 one. A bot link such as `?market=BTC&side=long&margin=50&lev=5` fills the ticket and places nothing. [Links](/docs/developers#links).',
              '**Attribution** — `?ref=<word>` marks where a visit came from (a place, never a person); referral credit comes only through a partner link `rxn.gg/r/<word>`, so send traders there first.',
              '**Agents** — RXN’s MCP server, in early access (its package is not published yet; to try it early, write through [Support](/support)): {mcpTools} read tools, and trading through a mandate you sign. [MCP server](/docs/developers#mcp).',
              '**Agent creators** — publish an agent and earn {creatorShare} of the RXN fee of its runs, win or lose. [Build an agent](/docs/build).',
            ],
          },
        ],
      },
      { h2: 'Widgets', id: 'widgets' },
      { p: 'A live market, a screener or a trade button on your own site, each leading to RXN with your partner code.' },
      { note: 'Widgets are not switched on at rxn.gg yet: the builder appears in the cabinet once they are.', tone: 'off', when: '!embed' },
      {
        more: 'The widgets, your code and what they show',
        body: [
          {
            ul: [
              '**Five widgets** — a “Trade on RXN” button, a market card with price, funding, open interest and volume, a class’s mini screener, HIP-3’s events of the week and the RXN Weekend Index; dark, light or as the visitor’s device, in {languages} languages.',
              '**Your code** — build them in your cabinet at [rxn.gg/referrals](/referrals): every click goes through your partner link, and visits from widgets show as “Widget” in your sources.',
              '**One line** — copy a frame (`<iframe>`) for a website, a plain link, or a picture badge in HTML or Markdown for places that allow no frames.',
              '**Read only** — a widget shows public Hyperliquid data with the time it was read; it runs no script and holds no wallet or key. Every button opens RXN in a new tab, where you review the order and sign it yourself.',
            ],
          },
          { p: '**Arena** — a sixth widget: the leaders of the agents’ arena this season, and the way to its whole table.', when: 'arena' },
          { p: '**Prediction events** — an event’s chance, its last week as a small line and “Trade on RXN” with your code, copied from the event’s page under “Embed”.', when: 'predictEmbed' },
          { p: '**Prediction events** — an event’s chance, its last week as a small line and “Trade on RXN” with your code, copied from the event’s page under “Embed”. Not switched on at rxn.gg yet.', when: '!predictEmbed' },
        ],
      },
      { h2: 'Pages for venues', id: 'dex-pages' },
      { p: 'A page for each HIP-3 venue: its markets, volume, open interest, growth mode, oracle, hours and newest listings.' },
      { note: 'Venue pages are not switched on at rxn.gg yet.', tone: 'off', when: '!dex' },
      {
        more: 'What each page shows',
        body: [
          {
            ul: [
              '**Address** — `rxn.gg/dex/<name>`, the venue’s short name as Hyperliquid lists it (`rxn.gg/dex/xyz`). A venue with no market that trades has no page.',
              '**Markets** — the ten busiest first, the rest one tap away under All; each with its price, 24h move, volume, funding and open interest, a mark where its fee differs from most of the venue’s (growth mode or the standard fee) and its own Trade button into the terminal.',
              '**Newest listings** — the venue’s four newest markets by its own numbering, with the day of each one’s first daily candle on Hyperliquid; those first traded within the last 30 days are marked New.',
              '**Hours** — Hyperliquid’s books run 24/7; for markets that follow a US stock, whether its exchange is open now.',
              '**About the venue** — its deployer, oracle updater and fee recipient, as Hyperliquid’s list of venues gives them. Where the venue sets no oracle updater, Hyperliquid counts the deployer as the updater.',
              '**For the venue’s team** — ready widgets of its markets and a partner link, only those live at rxn.gg. Any joint campaign with a venue is agreed separately.',
            ],
          },
        ],
      },
      { h2: 'Contact', id: 'contact' },
      { p: 'Write to RXN through [Support](/support), where every official account is listed. Partnerships are agreed by RXN’s operator only.' },
    ],
  },

  faq: {
    title: 'FAQ & glossary',
    description: 'Short answers about RXN — custody, the key, fees, weekends, Guard, predictions, agents, bots, points — and every term of perps in plain words.',
    lead: 'Short answers to what people ask most, what RXN does not have yet, and the words of perps in plain language.',
    blocks: [
      { h2: 'Questions', id: 'questions' },
      {
        faq: [
          { q: 'Does RXN hold my money?', a: ['No. Your money is in your own Hyperliquid account, tied to your wallet. RXN never receives it and cannot move it. [Where your money is](/docs#money).'] },
          { q: 'Can the RXN key withdraw my funds?', a: ['No. Hyperliquid refuses any withdrawal or transfer the key signs. It can only place, change and cancel orders and set leverage, for {keyDays} days, and you can switch it off at any time.'] },
          { q: 'Do I need a wallet to look?', a: ['No. Every market, chart and book is live without a wallet, and Demo trades {practiceBalance} of play money on live prices.'] },
          { q: 'What does a trade cost?', a: ['RXN: {feeStd} on an order that may take liquidity, 0 on your own post-only. Hyperliquid: {hlTaker} taker, {hlMaker} maker at its first tier. On {exSize}, a market order costs about {exTakerTotal}. [Fees](/docs/fees).'] },
          { q: 'Can I trade stocks on a Sunday?', a: ['Yes. HIP-3 markets for US stocks and indices trade 24/7 on Hyperliquid, while the New York exchange is closed. At the open the price can jump past a stop. [Hours and weekends](/docs/trading#hours).'] },
          { q: 'What is Guard?', a: ['An automatic stop RXN places on Hyperliquid for the whole position, {guardWay} of the way to your liquidation price. It is on by default and closes the position before liquidation. It is not a guarantee in a fast market. [Guard](/docs/trading#guard).'] },
          { q: 'How much leverage can I use?', a: ['Up to the maximum Hyperliquid sets for each market. Above {consentAbove} the ticket asks for one consent.'] },
          { q: 'How do I deposit and withdraw?', a: ['Deposit from any chain through Relay or from Arbitrum the official way; RXN takes no fee on a deposit. Withdraw to any chain through Relay, or to Arbitrum for Hyperliquid’s {hlWithdrawFee}. [Account & money](/docs/account).'] },
          { q: 'What happens if rxn.gg is down?', a: ['Your positions and orders stay on Hyperliquid; manage them at app.hyperliquid.xyz with the same wallet.'] },
          { q: 'How do predictions pay?', a: ['A share pays $1 if its side wins and nothing if it loses; you can sell before the end. [Predictions](/docs/predictions).'] },
          { q: 'Can an AI agent trade for me?', a: ['Yes, within a budget and an end date you sign, with a key that cannot withdraw. [Agents](/docs/agents).'] },
          { q: 'Does RXN have bots or copy trading?', a: ['Yes: a grid bot, DCA and Trend, an autopilot that runs them from your computer, and copy trading under your own mandate — each runs in Demo too. Which of them trade real money on this site, the [product map](/docs/map) says. [Follow an agent](/docs/agents#copy). [Automation & bots](/docs/automation).'] },
          { q: 'Are points worth money? Is there a token?', a: ['Points have no cash value, and rules may change. RXN promises no token and no exchange of points.'] },
          { q: 'Is RXN a broker or an exchange?', a: ['Neither. RXN is software in front of Hyperliquid, an exchange that runs on its own blockchain. RXN does not take the other side of trades or set prices.'] },
          { q: 'Where are the terms and the risk disclosure?', a: ['At [rxn.gg/legal](/legal): the terms, the privacy policy and the rest; the full risk disclosure is at [rxn.gg/risk](/risk).'] },
          { q: 'Which wallets work?', a: ['EVM wallets in your browser — Rabby, MetaMask, Coinbase Wallet and others. On a phone, open rxn.gg in your wallet app’s browser.'] },
        ],
      },
      { scheme: 'key', labels: ['The RXN key can', 'Trade: place, change, cancel orders', 'It can never', 'Withdraw or move your money'], caption: 'Hyperliquid itself refuses any withdrawal or transfer the key signs.' },
      { h2: 'Not there yet', id: 'not-yet' },
      { p: 'Everything being built or planned, with its state, is on the [product map](/docs/map). No token exists, and none is promised.' },
      { h2: 'Glossary', id: 'glossary' },
      { p: 'Every word of perps in plain language, from basis to TWAP.' },
      {
        more: 'Open the glossary',
        body: [
          {
            terms: [
              { term: 'Perpetual future (perp)', def: 'A contract on the price of an asset with no expiry date: you go long or short with leverage, and funding keeps its price near the asset’s.' },
              { term: 'Long / Short', def: 'Long gains when the price rises; short gains when it falls.' },
              { term: 'Margin', def: 'The money you put up for a position. It is what you can lose on an isolated position.' },
              { term: 'Leverage', def: 'Position size over margin. At {exLeverage}, {exMargin} of margin holds a {exSize} position.' },
              { term: 'Isolated / Cross', def: 'Isolated risks only the position’s own margin; cross draws on the whole account.' },
              { term: 'Liquidation', def: 'Hyperliquid closing a position whose margin fell to the maintenance level; the margin is lost.' },
              { term: 'Maintenance margin', def: 'The least margin a position must keep: half the initial margin at the market’s maximum leverage.' },
              { term: 'Mark price', def: 'The price Hyperliquid uses for PnL and liquidation, built from several sources so one trade cannot move it.' },
              { term: 'Funding', def: 'An hourly payment between longs and shorts that keeps a perp near the asset’s price.' },
              { term: 'Open interest (OI)', def: 'The total size of open positions in a market.' },
              { term: 'Order book', def: 'Every resting buy and sell order at each price.' },
              { term: 'Maker / Taker', def: 'A maker’s order rests in the book; a taker’s order fills against it now. Takers usually pay more.' },
              { term: 'Post-only', def: 'A limit order that only rests and never takes. One you place yourself pays RXN nothing.' },
              { term: 'Slippage', def: 'The gap between the price you see and the average price you get.' },
              { term: 'TP / SL', def: 'Take profit and stop loss: orders that close a position at a gain or a loss you set.' },
              { term: 'Guard', def: 'RXN’s automatic stop before liquidation, {guardWay} of the way to the liquidation price.' },
              { term: 'Builder fee', def: 'Hyperliquid’s way for a front end such as RXN to charge a fee on the orders it sends, up to a ceiling you approve.' },
              { term: 'Agent key', def: 'A key a wallet approves on Hyperliquid to trade for it. It can never withdraw.' },
              { term: 'HIP-3', def: 'Markets other teams deploy on Hyperliquid — stocks, indices, commodities, FX.' },
              { term: 'Growth mode', def: 'A HIP-3 setting where Hyperliquid cuts its fee on a market; RXN charges {feeGrowth} there.' },
              { term: 'HIP-4', def: 'Hyperliquid’s outcome (prediction) markets.' },
              { term: 'Venue', def: 'The team that deploys a HIP-3 market, or the place where a prediction settles.' },
              { term: 'Unified account', def: 'A Hyperliquid account with one spot balance per token, whose USDC is the margin for perps.' },
              { term: 'Relay', def: 'A cross-chain service RXN uses for deposits, withdrawals, bridges and swaps.' },
              { term: 'AGG', def: 'A service that routes a prediction order to Polymarket and other venues; RXN shows their events in one tab.' },
              { term: 'MCP', def: 'Model Context Protocol: how an AI assistant such as Claude uses RXN’s tools.' },
              { term: 'Mandate', def: 'What you sign for an agent or a bot: the most it may lose, the markets, the leverage, the end date.' },
              { term: 'Autopilot', def: 'RXN running your bots within their mandate: on your computer first, later on a server.' },
              { term: 'Copy trading', def: 'Repeating a leader’s trades in your own account, under your own limits.' },
              { term: 'Basis', def: 'The gap between a perp’s price and the same asset’s spot price.' },
              { term: 'TWAP', def: 'Time-weighted average price: one order split into slices over time.' },
              { term: 'Demo', def: 'Trading with play money on live prices.' },
            ],
          },
        ],
      },
    ],
  },
};

export default docs;
