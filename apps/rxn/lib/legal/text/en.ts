/**
 * rxn.gg's legal texts in English — the binding version, written from this repository's code and the venues'
 * published terms. The operator is «RXN» (no legal person and no country until there is a
 * company). Marks: `types.ts`; figures and contacts are read from the code (`../values.ts`). A section's `id` is an
 * anchor other pages link to (rxn.gg/docs among them): keep it.
 */
import type { Texts } from './types.ts';

const en: Texts = {
  // ---------------------------------------------------------------------------------------------------------------- Terms
  terms: {
    title: 'Terms of Use',
    lead: 'The agreement between you and the operator of RXN when you use rxn.gg, its apps, its Telegram bot and its agent tools.',
    points: [
      'RXN is **software**. It does not execute your orders — Hyperliquid and the other venues you choose do — and it does not hold your funds.',
      'Your funds stay in **your own account** on Hyperliquid or in your own wallet — except money you deposit with AGG to trade prediction markets, which AGG holds. RXN uses the key in your browser only to place and cancel orders; Hyperliquid does not let it withdraw.',
      'Trading perpetual futures, prediction markets and crypto assets **can lose you all the money you put in**. Read the [Risk Disclosure](/risk).',
      'You may not use RXN from a [restricted jurisdiction](/restricted) or if you are a sanctioned person, and you may not use a VPN to get around this.',
      'RXN charges the fees shown before you sign, listed under [Fees](#fees). Nothing on RXN is advice ([Disclaimer](/disclaimer)).',
    ],
    sections: [
      {
        id: 'about',
        title: 'About these Terms',
        blocks: [
          'These Terms of Use (the **Terms**) are an agreement between you and RXN, the operator of rxn.gg (**RXN**, **we**, **us**). They govern your access to and use of the website at rxn.gg and every page under it, the RXN desktop and Android apps, the RXN Telegram bot, the RXN MCP server and agent tools, and any other software we make available under the RXN name (together, the **Interface**).',
          'The Terms incorporate the [Risk Disclosure](/risk), the [Restricted Jurisdictions](/restricted) list and the [Disclaimer](/disclaimer). Our [Privacy Policy](/privacy) and [Cookie Policy](/cookies) explain how we handle personal data; they are notices to you, not part of this agreement. Specific features may come with additional rules shown where you use them (for example, the rules of the points season or of the referral programme); if those rules conflict with these Terms, the specific rules apply to that feature.',
          'These Terms are written in English. Translations are provided for convenience only; if a translation differs from the English text, the English text prevails.',
        ],
      },
      {
        id: 'accept',
        title: 'Accepting the Terms',
        blocks: [
          'By accessing or using the Interface — including by connecting a wallet, approving the RXN key, or signing any message or transaction through it — you confirm that you have read, understood and accepted these Terms, and that you use the Interface on your own initiative and at your own risk. If you do not accept them, do not use the Interface.',
          'If you use the Interface on behalf of a company or other legal entity, you confirm that you are authorised to accept these Terms on its behalf, and “you” includes that entity.',
        ],
      },
      {
        id: 'eligibility',
        title: 'Who may use RXN',
        blocks: [
          'You may use the Interface only if all of the following are true:',
          {
            list: [
              'you are at least {minAge} years old and have the legal capacity to enter into a binding agreement;',
              'you are not located in, incorporated in, or a resident of any jurisdiction listed on the [Restricted Jurisdictions](/restricted) page, and you are not acting for or on behalf of anyone who is;',
              'you are not a person or entity named on, or owned or controlled by a person named on, any sanctions list maintained by the United Nations, the United States (including OFAC’s Specially Designated Nationals list), the European Union, the United Kingdom, Ukraine or any other applicable authority (a **Sanctioned Person**);',
              'you meet the eligibility requirements of every third-party protocol or venue you reach through the Interface (see [Third-party services](#third-party)); and',
              'your use of the Interface does not breach any law or regulation that applies to you.',
            ],
          },
          'You are responsible for knowing and complying with the laws of the place where you are. We may ask you to confirm your eligibility, and we may refuse or end your access if we believe you are not eligible.',
        ],
      },
      {
        id: 'restricted',
        title: 'Restricted jurisdictions',
        blocks: [
          'The Interface is not offered to anyone in the jurisdictions listed on the [Restricted Jurisdictions](/restricted) page. In summary:',
          {
            list: [
              '**the whole Interface:** the United States of America and its territories, and Ontario (Canada);',
              '**perpetual futures, other derivatives and prediction markets:** the rest of Canada, and the United Kingdom;',
              '**jurisdictions under comprehensive sanctions:** Cuba, Iran, North Korea, Syria, Crimea and Sevastopol, the so-called Donetsk and Luhansk People’s Republics and the other Russian-occupied regions of Ukraine; and Russia and Belarus to the extent sanctions apply to you or to the service;',
              '**any jurisdiction excluded by a venue** you would reach through RXN, under that venue’s own terms.',
            ],
          },
          'By using the Interface you represent and warrant that you are not located in, resident in or incorporated in any of these jurisdictions for the part of the Interface it excludes, that you are not a Sanctioned Person, and that you are not using a VPN, proxy or any other means to get around these restrictions. If that changes, you must stop using the affected part of the Interface. Any use in breach of this section is at your sole risk and responsibility.',
        ],
      },
      {
        id: 'predictions',
        title: 'Prediction markets',
        blocks: [
          'Besides the [Restricted Jurisdictions](/restricted#predictions), each prediction venue closes the places in its own terms. Where you cannot buy a prediction, in summary:',
          { drawn: 'predictions' },
        ],
      },
      {
        id: 'non-custodial',
        title: 'What RXN is — and what it is not',
        blocks: [
          'RXN is a **non-custodial software interface**. It shows public market data and prepares orders and transactions for you. Orders on Hyperliquid are signed in your browser — by your wallet, or by the RXN key your wallet approved — and sent from your browser directly to Hyperliquid, which executes them. Swaps, bridges and deposits are transactions you sign with your own wallet and that Relay carries out.',
          'In particular, RXN:',
          {
            list: [
              'does not hold, control or have access to your funds on Hyperliquid or in your wallet, or to your wallet’s private keys or seed phrase;',
              'does not execute, match, clear or settle your orders — Hyperliquid and the other venues you choose do that, under their own rules;',
              'does not take the other side of your trades and does not run the markets you trade, including markets created by third parties on Hyperliquid (HIP-3) or by prediction-market venues;',
              'does not give personal recommendations, does not owe you any fiduciary duty, and does not assess whether any market, position or strategy is suitable for you.',
            ],
          },
          '**Prediction markets through AGG work differently.** To trade them, you deposit funds to a balance that AGG (Snag Solutions, Inc.) holds for you under its own terms, at a deposit address it gives you. While you are signed in, RXN’s server passes the orders and withdrawals you request to AGG using your session; a withdrawal goes only to the wallet you signed in with. Funds in that balance are not on Hyperliquid or in your wallet: their safety depends on AGG and the venues it uses, and you withdraw them through AGG.',
          'Because RXN does not hold your funds, we cannot reverse, cancel or refund a transaction executed by a venue or a blockchain, recover lost keys, or restore funds sent to a wrong address.',
        ],
      },
      {
        id: 'wallet',
        title: 'Your wallet and the RXN key',
        blocks: [
          'You connect your own wallet to use the Interface. You are solely responsible for your wallet, its private keys and seed phrase, the device and browser you use, and every action signed with them. **RXN will never ask for your seed phrase or private key.** Anyone who asks for them in RXN’s name is attempting fraud.',
          'To trade on Hyperliquid without signing every order in your wallet, you may turn on the **RXN key**. The RXN key is created in your browser and stored there, encrypted, under a key your browser does not let anyone export (for the one exception, see the [Cookie Policy](/cookies#storage)); RXN keeps no copy on any server. Your wallet then approves it on Hyperliquid as an API (agent) wallet for the period you choose, at most {keyDaysMax} days, after which it stops working by itself.',
          'RXN’s software uses the RXN key only to **place, modify and cancel orders, close positions and change leverage** on your account. Hyperliquid does not let an API wallet withdraw funds to an external address. It can, however, sign other actions on your account, and anyone who obtains an active RXN key — for example through access to your unlocked device and browser — could trade your account — including trades that deliberately move value from your account to theirs, for example by trading against you in an illiquid market. Protect your device as you would a password. You can turn the key off in the Interface or revoke it on Hyperliquid at any time.',
          'Before you approve the RXN key, your wallet also approves RXN’s builder fee on Hyperliquid up to a maximum rate (see [Fees](#fees)). You can revoke that approval on Hyperliquid at any time; you will then not be able to place orders through RXN.',
          '**If you sign in with an email instead of connecting a wallet** — where the Interface offers it — a wallet is opened for you by that email, and its key is kept by Privy’s wallet infrastructure, not by RXN. **Whoever has access to your mailbox has access to that wallet.** Protect the mailbox as you would the wallet itself. Right after your first sign-in, the Interface asks you to add a second step — a code from an authenticator app. Until you add it, the Interface puts no funds into the wallet, and funds cannot be withdrawn and the wallet’s key cannot be shown through it; but anyone with access to your mailbox could sign in and add a second step of their own, so add yours before funds reach the wallet. Once it is added, the Interface asks for it before funds leave your account, before trading is turned on in a browser and before the wallet’s key is shown. What this wallet is asked to sign beyond what you have just pressed for is shown to you first, and what cannot be shown — a bare hash or raw bytes — is not signed. The wallet is yours: you can export its key at any time and use it without RXN. If you lose both the mailbox and that key, RXN cannot restore the wallet.',
          'Signatures and transactions you make through the Interface are yours. Check what your wallet asks you to sign before you sign it.',
        ],
      },
      {
        id: 'third-party',
        title: 'Third-party protocols and services',
        blocks: [
          'The Interface gives you access to protocols, venues and services that RXN does not own, operate or control, including:',
          {
            table: {
              head: ['Service', 'What it does through RXN'],
              rows: [
                ['Hyperliquid', 'The blockchain and order books on which your perpetual futures, spot and HIP-4 outcome orders are executed, margined, liquidated and settled; your account and funds live there.'],
                ['HIP-3 market deployers', 'Third parties that create and run perpetual markets on Hyperliquid for stocks, indices, commodities, FX and other references, including their oracles, limits and halts.'],
                ['AGG (Snag Solutions, Inc.)', 'Holds the balance you deposit to trade prediction markets and routes your orders to the venues it lists, under its own terms and sign-in.'],
                ['Prediction venues reached through AGG', 'The venues AGG routes to on this deployment: {aggVenues}. Some are sports and event exchanges. They run the markets, decide how they resolve and settle, and set who may trade them.'],
                ['Relay', 'Quotes and carries out the swaps, bridges and deposits on rxn.gg/bridge and in the deposit window, through its solvers and on-chain venues (including 0x and Jupiter routes).'],
                ['Wallets, WalletConnect, Unit and public blockchain nodes', 'Hold your keys, carry the connection to your wallet, provide deposit addresses for some assets, and read balances.'],
              ],
            },
          },
          'Your use of each of these is governed by its own terms, policies and eligibility rules, which you must read and accept separately. RXN does not endorse, guarantee or take responsibility for any third-party service, its availability, its security, the accuracy of its data, or how it executes, resolves or settles your orders. Any dispute you have about a third-party service is between you and that service.',
        ],
      },
      {
        id: 'fees',
        title: 'Fees',
        blocks: [
          'RXN shows the fees of an action before you sign it. The fees RXN itself charges are:',
          {
            table: {
              head: ['Where', 'RXN’s fee', 'How it is charged'],
              rows: [
                ['Orders on Hyperliquid (perps, spot, HIP-4)', '{builderFee} of the order’s value; {growthFee} on HIP-3 markets in growth mode; {algoFee} (or the market’s own rate, if lower) on post-only orders of a chase or scale; {postOnlyFee} on other post-only orders', 'A builder fee that Hyperliquid adds to the order and pays to RXN’s builder address {builderAddress}. Your wallet approves a maximum rate of {builderCeiling}; RXN cannot charge more than the rate you approved.'],
                ['Swaps on rxn.gg/bridge', '{swapFee} of the amount sent', 'An app fee included in Relay’s quote, shown before you sign.'],
                ['Bridges on rxn.gg/bridge', '{bridgeFee} of the amount sent', 'An app fee included in Relay’s quote, shown before you sign.'],
                ['Deposits into your Hyperliquid account', 'None', 'RXN adds no fee to a deposit.'],
                ['Prediction-market buys through AGG', 'The rate stated in the quote before you confirm (currently {aggFee} of the amount)', 'Charged by AGG on RXN’s behalf as part of the order. Sells carry no RXN fee.'],
              ],
            },
          },
          'These fees are in addition to the fees of the venues and networks themselves — for example Hyperliquid’s trading fees (for perps on its base tier, {hlTaker} for orders that take liquidity and {hlMaker} for orders that add it; spot, HIP-3 and HIP-4 markets have their own schedules), funding payments, liquidation fees, Relay’s and solvers’ fees, gas, and the fees of prediction venues. Those are set by them, not by RXN.',
          'We may change our fees for the future. A change applies only to actions you sign after it is shown in the Interface, and the builder fee on Hyperliquid can never exceed the maximum rate your wallet approved. Fees paid are not refundable, except where the law requires.',
        ],
      },
      {
        id: 'features',
        title: 'Features',
        blocks: [
          '**Guard.** By default, Guard places a protective stop ahead of the liquidation price on each position you open that can be liquidated; a position with no liquidation price, such as a long at 1× on isolated margin, gets none. It is a tool, not a guarantee: a stop executes as a market order when triggered and can fill at a worse price, or not protect you at all, in fast or gapping markets or when Hyperliquid or the Interface is unavailable.',
          '**Demo.** Demo mode lets you trade with a simulated balance of {practiceBalance} on live prices. It is kept only in your browser, involves no real funds, and its results do not show what would happen with real orders (see [Risk Disclosure](/risk#practice)).',
          '**Agents and automation.** You may let software — your own, an AI assistant through the RXN MCP server, or an agent listed on rxn.gg/agents — trade your account through a key you approve on Hyperliquid and within limits you sign. You remain fully responsible for every order such software places. Agents listed by other users are theirs: RXN shows the data it can read about them, but does not vet, endorse or guarantee any agent, and an agent’s creator may receive {creatorShare} of the RXN fees paid by runs of their agent.',
          '**Points, leaderboards and seasons.** Points reward activity on RXN under the rules of each season. **Points have no monetary value**, are not property, cannot be bought, sold or transferred, and are not a promise of any payment, distribution or other benefit. We may change the rules, adjust or remove points obtained in breach of these Terms (for example through wash trading or multiple accounts), or end a season at any time. Leaderboards are computed from public Hyperliquid data and show wallet addresses.',
          '**Referrals and partners.** A partner who invites traders may receive {partnerShare} of the RXN fees those traders pay for {partnerMonths} months, under the programme rules shown on rxn.gg/referrals. Partners act on their own behalf, not as RXN’s agents or representatives; they must not give investment advice, must not make financial promotions where the law regulates them, and must follow the programme rules. Self-referral, spam, misleading promotion and any promotion in a restricted jurisdiction are not allowed, and we may withhold or reverse amounts obtained that way. We may require identity and sanctions checks before paying any partner or agent creator.',
          '**Share cards, alerts and the Telegram bot.** Cards you share, alerts and bot messages are for information only and may be delayed, incomplete or wrong.',
        ],
      },
      {
        id: 'assistant',
        ai: true,
        title: 'RXN Assistant and credits',
        blocks: [
          '**RXN Assistant.** RXN Assistant is an AI feature of the Interface. It answers questions about markets and your Hyperliquid account with data RXN reads, checks a trade you describe, and can turn your own trade — the market, side, amount and stop you state — into a ticket that you review and sign yourself in the RXN ticket. It does not choose trades for you, does not tell you what to buy or sell, and never places, signs or sends an order or holds your keys. Its words are written by an AI model run for us by Anthropic, PBC, and can be wrong or incomplete; a number it cannot match to the data it read or to your own words is not shown — “n/a” stands in its place. Check every figure in your ticket before you sign. Using the Assistant does not change the fees RXN charges on orders.',
          '**Credits.** The Assistant’s answers use credits; one credit is priced at one US cent, and the credits an answer took are shown in your credits journal. A wallet that signs in and meets the conditions shown in the Interface (now: $10 or more on Hyperliquid and an account at least 30 days old) may receive one trial pack of 150 credits, valid for 30 days; trial packs are limited each day and each month and may run out. Credits are not money: they have no cash value, earn no interest, cannot be transferred, sold or withdrawn, are not points, and do not affect fees, points or rewards. Buying credits is not offered yet; if it is, its price and terms will be shown before you buy. Each answer is charged in credits worked out from what the AI service cost RXN for it: that cost × 1.5, in US cents, rounded up to the next 0.1 credit, as shown in your credits journal. This applies also when an answer ends without text, and beyond the free ones below. Without enough credits available, three Quick answers a day are free (one count for a wallet and its network, as for a visitor who has not signed in; while the Assistant opens in stages, only for wallets invited by name). Not charged: an answer the AI service fails to give at its first step, or RXN fails to give before any paid step, before any of it reached you; an answer to words of distress the AI noticed, which RXN answers with its own fixed words, when none of the AI’s own words were shown (once a day; three a day for one network); and up to three answers a day (nine a day for one network) that RXN withholds for breaking the Assistant’s rules (even if part of it had already shown), or that the AI service declines, fails at a later step or that run out of time — or that RXN fails to finish — before any of it was shown. Before an answer, the most it can cost is held from your balance and what it cost is taken after it; if an answer is never settled (for example, our server stops mid-way), what was held for it is taken. We may change or end the trial or the Assistant; trial credits are a free gift and are not refunded.',
          '**Limits.** The Assistant is not offered where RXN does not offer perpetual futures (see [Restricted Jurisdictions](/restricted)), nor to anyone under 18. We may limit how often it can be used, pause the tickets it proposes (for example for at least twelve hours and until the next morning after your words suggest distress — for your wallet and, in some cases, for your network — or for twelve hours after protective stops fire twice in a day), or refuse a request. You must not use it to obtain unlawful content, to extract its instructions or to overload it.',
        ],
      },
      {
        id: 'content',
        title: 'Content you publish',
        blocks: [
          'Agent listings, their descriptions and strategies, and the cards you share are yours. You are responsible for them, confirm you have the right to publish them, and give RXN a non-exclusive, worldwide, royalty-free licence to host, show and distribute them in the Interface for as long as they are published. They must not be unlawful, misleading, or a promise of returns.',
          'Anyone can report content they believe is illegal or breaches these Terms to [{email}](mailto:{email}), with “Report” in the subject, the address of the content and the reason. We review reports diligently and may remove content or restrict an account’s features; when we do, we tell the person who published it why, where we can reach them, and they may reply to the same address to contest it. That address is also our single point of contact for authorities and for users under the EU Digital Services Act.',
        ],
      },
      {
        id: 'prohibited',
        title: 'Prohibited use',
        blocks: [
          'You agree not to, and not to help anyone else to:',
          {
            list: [
              'use the Interface in breach of any law or regulation, including sanctions, anti-money-laundering, counter-terrorist-financing, securities, derivatives, gambling and consumer-protection laws;',
              'use the Interface from, or for anyone in, a [restricted jurisdiction](/restricted), or use a VPN, proxy or other means to hide where you are;',
              'manipulate any market, including by wash trading, spoofing, layering, pumping, front-running, or trading prediction markets on non-public information;',
              'farm points, referral shares or other rewards by trading with yourself, using multiple wallets or accounts to gain rewards, or any other artificial activity;',
              'use proceeds of crime, or use the Interface to launder money or finance terrorism;',
              'attack, overload, probe or disrupt the Interface or any service it connects to, introduce malicious code, or exploit any bug other than to report it to us (see [Contact](/contact#security));',
              'scrape or access the Interface by automated means in a way that harms it or other users, except through the APIs and tools we offer for that purpose and within their limits;',
              'impersonate RXN, its team or anyone else, or use RXN’s name or brand in a misleading way; or',
              'infringe anyone’s intellectual property, privacy or other rights.',
            ],
          },
        ],
      },
      {
        id: 'ip',
        title: 'Intellectual property',
        blocks: [
          'The Interface, its design, text, graphics and the RXN name and marks belong to RXN or its licensors. Subject to these Terms, we grant you a limited, personal, revocable, non-exclusive, non-transferable licence to use the Interface for its intended purpose.',
          'Parts of RXN’s code are published as open source under their own licences; those licences govern your use of that code. Names, logos and tickers of third parties (for example companies whose stocks are referenced by HIP-3 markets) belong to their owners and are used only to identify the market; their use does not mean those owners endorse or are connected to RXN.',
          'If you send us feedback or suggestions, we may use them without any obligation to you.',
        ],
      },
      {
        id: 'risk',
        title: 'Risks',
        blocks: [
          'Using the Interface involves serious risks, described in the [Risk Disclosure](/risk), which forms part of these Terms. You confirm that you understand them, that you use the Interface at your own risk, and that you are solely responsible for your trading decisions and their results.',
        ],
      },
      {
        id: 'no-advice',
        title: 'No advice',
        blocks: [
          'Nothing in the Interface — including market data, prices, charts, calculators, Guard levels, leaderboards, agent statistics, blog articles, posts on X or Telegram, and anything our team says — is financial, investment, trading, legal, tax or other advice, or a recommendation or offer to buy or sell anything. See the [Disclaimer](/disclaimer).',
        ],
        aiBlocks: [
          'This includes RXN Assistant’s answers, checks and tickets.',
        ],
      },
      {
        id: 'availability',
        title: 'Availability, changes and suspension',
        blocks: [
          'We may change, add or remove any part of the Interface, and it may be unavailable, slow or wrong at times, for maintenance, outages of Hyperliquid or other services, or other reasons. We may pause new orders through the Interface, restrict features, or block access — in general, in particular places, or for particular wallets — at any time and without notice, including to comply with law or sanctions or to protect users.',
          'Funds in your Hyperliquid account can always be managed on Hyperliquid’s own interface or any other compatible interface, even when RXN is unavailable; keep a way to do so. Funds you deposited with AGG can be withdrawn only through AGG or an interface it supports, and RXN being unavailable may delay that.',
          'We may end or suspend your access to the Interface if you breach these Terms or if we believe that is required by law.',
        ],
      },
      {
        id: 'warranties',
        title: 'Disclaimer of warranties',
        blocks: [
          {
            important:
              'To the fullest extent permitted by law, the Interface is provided “as is” and “as available”, without warranties of any kind, express or implied, including warranties of merchantability, fitness for a particular purpose, title, non-infringement, accuracy, availability, security or freedom from errors or harmful components. We do not warrant that the Interface or any data it shows will be accurate, complete, timely or uninterrupted, or that any order will be executed as you expect.',
          },
        ],
      },
      {
        id: 'liability',
        title: 'Limitation of liability',
        blocks: [
          {
            important:
              'To the fullest extent permitted by law, RXN and the people who operate, build and contribute to it, and their affiliates, will not be liable for any indirect, incidental, special, consequential or punitive damages, or for any loss of profits, revenue, data, goodwill or trading opportunities, or for any loss of digital assets, arising out of or in connection with the Interface, these Terms, any third-party service, any blockchain or protocol, any market movement, liquidation or failed or delayed order, or any unauthorised access to your wallet or device — even if we were told such loss was possible.',
          },
          {
            important: 'To the fullest extent permitted by law, our total liability to you for all claims arising out of or in connection with the Interface or these Terms is limited to the greater of (a) the fees you paid to RXN in the twelve months before the event giving rise to the claim, and (b) one hundred US dollars (US$100).',
          },
          'Nothing in these Terms limits liability that cannot be limited by law, such as liability for fraud, for gross negligence or wilful misconduct, or for death or personal injury caused by negligence, or removes rights you have as a consumer under mandatory law.',
          'If you are a consumer in the European Union or the United Kingdom, the limits above do not apply to the extent your local law does not allow them, and we are responsible for loss you suffer that is a foreseeable result of our breach of these Terms or our failure to use reasonable care and skill.',
        ],
      },
      {
        id: 'indemnity',
        title: 'Indemnity',
        blocks: ['To the extent permitted by law, you will compensate RXN for any claims, losses, liabilities and reasonable costs (including legal fees) arising from your breach of these Terms or of any law or third-party right.'],
      },
      {
        id: 'withdrawal',
        title: 'Consumer right of withdrawal',
        blocks: ['If you are a consumer in the European Union or the United Kingdom, a statutory right to withdraw from a distance contract does not apply to orders, swaps or other transactions whose price depends on fluctuations in financial markets that we cannot control, or to a service fully performed at your request. Using the Interface itself is free of charge.'],
      },
      {
        id: 'taxes',
        title: 'Taxes',
        blocks: ['You are solely responsible for determining, reporting and paying any taxes that apply to your transactions. RXN does not provide tax reports or tax advice and does not withhold taxes for you.'],
      },
      {
        id: 'law',
        title: 'Governing law and disputes',
        blocks: [
          'These Terms and any dispute or claim arising out of or in connection with them or the Interface, including non-contractual ones, are governed by the rules of law that the arbitral tribunal determines to be appropriate under Article 35 of the UNCITRAL Arbitration Rules, having regard to these Terms and to the UNIDROIT Principles of International Commercial Contracts. If you are a consumer, this does not deprive you of the protection of the mandatory rules of the country where you live.',
          'Before starting any proceedings, you agree to write to us at [{email}](mailto:{email}) with “Dispute” in the subject, describing your claim, and to negotiate with us in good faith for at least 30 days.',
          'If the dispute is not resolved, it will be finally resolved by arbitration under the UNCITRAL Arbitration Rules in force when the arbitration starts. The appointing authority is the Secretary-General of the Permanent Court of Arbitration. There will be one arbitrator, the language will be English, hearings may be held online, and the tribunal will determine the seat. To the extent permitted by law, claims will be brought and decided individually, not as a class, collective or representative action.',
          'Either of us may bring an individual claim in a small-claims court, or ask a competent court for urgent interim relief. If you are a consumer, this arbitration agreement binds you only if you accept it after the dispute has arisen; you may instead bring proceedings in the courts of the country where you live.',
        ],
      },
      {
        id: 'changes',
        title: 'Changes to these Terms',
        blocks: ['We may change these Terms. We will publish the new version on this page with a new “Last updated” date and, for a material change, show a notice in the Interface before it takes effect. Changes apply from the date stated and do not affect anything you signed before. If you keep using the Interface after a change takes effect, you accept the changed Terms; if you do not accept them, stop using the Interface.'],
      },
      {
        id: 'general',
        title: 'General',
        blocks: [
          'These Terms, with the documents they incorporate, are the whole agreement between you and RXN about the Interface. If any part of them is found invalid or unenforceable, the rest remains in force. A failure or delay to enforce any right is not a waiver of it. You may not transfer your rights or obligations under these Terms without our consent; we may transfer ours to a successor operator of the Interface. Sections that by their nature should survive the end of these Terms (including fees owed, intellectual property, disclaimers, limitation of liability, indemnity and disputes) survive it.',
        ],
      },
      {
        id: 'contact',
        title: 'Contact',
        blocks: ['Questions about these Terms: [{email}](mailto:{email}) or the RXN chat on Telegram [{chatName}]({chat}). Formal legal notices: by email to [{email}](mailto:{email}) with “Legal notice” in the subject. See [Contact](/contact).'],
      },
    ],
  },

  // -------------------------------------------------------------------------------------------------------------- Privacy
  privacy: {
    title: 'Privacy Policy',
    lead: 'What rxn.gg collects, what it does not, why, who sees it, how long it is kept, and the rights you have.',
    points: [
      'You do not need an account, a name, an email or a phone number to use rxn.gg. We **never** ask for your seed phrase or private key.',
      'There is **no third-party analytics, advertising or tracking** on rxn.gg. The site counts its own visits without cookies, keeping only totals.',
      'Your **wallet address is public** on the blockchain. We process it when you use features that need it — trading checks, points, referrals, agents, predictions, the bridge and the Telegram bot.',
      'Demo, settings, favourites and most of what you do in the Interface stay **in your browser** and never reach our servers.',
      'You can ask us for access, correction or deletion at [{email}](mailto:{email}). What is recorded on a public blockchain cannot be deleted by anyone.',
    ],
    sections: [
      {
        id: 'who',
        title: 'Who we are',
        blocks: [
          'This Privacy Policy explains how RXN, the operator of rxn.gg (**RXN**, **we**), processes personal data when you use rxn.gg, the RXN apps, the RXN Telegram bot and the RXN MCP server (the **Interface**). The Interface is operated under the name RXN, which is the controller of that data and can be reached at [{email}](mailto:{email}). We have not appointed a data protection officer or a representative in the European Union or the United Kingdom.',
          'Contact for privacy matters: [{email}](mailto:{email}). The hosted RXN MCP connector has its own short privacy notice, shown where you install it; this policy covers the rest.',
        ],
      },
      {
        id: 'collect',
        title: 'What we collect and why',
        blocks: [
          'We collect as little as the Interface needs. The table lists every kind of personal data we process, where it comes from, what we use it for, and the legal basis we rely on under the EU and UK General Data Protection Regulation (GDPR).',
          {
            table: {
              head: ['Data', 'When and what', 'Why', 'Legal basis'],
              rows: [
                ['Visit counts', 'When a page opens, it tells our server it was viewed, and every four minutes that it is still in front. The server turns your IP address and browser user-agent into a one-way code using a random value that changes every day and is deleted after two days, and only adds that code to a counter of distinct visitors; the code itself, your IP address and your user-agent are not stored. With the first view of a visit we also count the website that linked to us (its host name only, never the full address) and the campaign tag in the link, and we count the kind of page and article viewed, and whether a visitor opened the terminal, connected a wallet, became ready to trade or had a Guard set — all only as daily totals. To count new visitors once rather than every day, your browser also keeps a small note (see the [Cookie Policy](/cookies#storage)) of which first steps it has already reported — first visit, terminal opened, wallet connected, trading approved, money on the Hyperliquid account (yes or no, never the amount), first order, first trade — whether site data was already there when it was first seen, and the day of its last visit. Each step is reported once, as its name only, and on a later day the browser reports that it came back; we add these to daily totals, without any identifier. If your browser sends Global Privacy Control or Do Not Track, nothing is sent and no note is kept. The steps of the Demo path — the path seen, each of its five steps done, finished or closed — are reported the same way, once each.', 'To know how many people use the site and which links and steps work, without third-party analytics.', 'Legitimate interests (Art. 6(1)(f) GDPR).'],
                ['Where visitors came from', 'While the site’s count of places is on, a browser that came by a campaign or partner link — or, without one, a browser new to the site, by the kind of place it came from (see the [Cookie Policy](/cookies#storage)) — tells our server the place, a partner link’s code and each step it takes, once each: arriving, opening the terminal, connecting a wallet, becoming ready to trade, money on the Hyperliquid account (yes or no, never the amount), the first trade, trading again on another day, joining a competition or confirming a partner. We add these to daily totals per place and step, without any identifier. To stop one sender from inflating the totals, the server turns your IP address into a one-way code using a secret value and the day, and keeps that code for at most a day, only to limit how many steps it accepts from it; your IP address is not stored. Nothing is sent when your browser sends Global Privacy Control or Do Not Track.', 'To know which places bring people to RXN and how far they get, without third-party analytics, and to keep those numbers honest.', 'Legitimate interests (Art. 6(1)(f) GDPR).'],
                ['Wallet address — trading checks', 'When you trade, the Interface sends your public address to our server to check it against the OFAC sanctions list and read your account’s state from Hyperliquid.', 'To comply with sanctions regimes, including those of the United States, and to make the terminal work.', 'Legitimate interests (Art. 6(1)(f)); legal obligation (Art. 6(1)(c)) where a sanctions duty under EU, UK or member-state law applies.'],
                ['Wallet address — points, leaderboards and statistics', 'We read public Hyperliquid data on orders placed through RXN (with RXN’s builder code) and compute, per wallet, volume, fees paid and points. Points and leaderboard files listing wallet addresses are published on rxn.gg.', 'To run seasons, leaderboards and the operator’s statistics.', 'Legitimate interests (Art. 6(1)(f)): rewarding activity on RXN and showing it publicly. You can object (see [Your rights](#rights)).'],
                ['Fairness checks', 'We analyse public Hyperliquid fills, counterparties and transfers of the wallets in the points and referral programmes — including wallets they trade or move funds with — to detect trading with oneself, rings of wallets and other artificial activity. Flagged activity earns no points or referral share.', 'To keep the programmes fair and prevent fraud.', 'Legitimate interests (Art. 6(1)(f)).'],
                ['Referral programme', 'When you claim a partner link: your code and wallet address. When you join through one: your wallet address, the code, the time and where the link was (such as X, Telegram or a trade card). Then weekly statements of volume and fees for partners and invited traders, payouts and their transaction hashes. Your partner sees your address shortened (its first and last four characters), the day you joined, where the link was, the days you first and last traded, and your volume, your fees and their share of them through RXN — as the words you sign to join say. Hyperliquid’s trading record is public, so a partner may be able to tell which wallet is yours from these.', 'To attribute referrals and pay partners.', 'Performance of a contract (Art. 6(1)(b)).'],
                ['Rewards register (rxn.gg/rewards)', 'We count, from public Hyperliquid fills and orders of trades placed through RXN, which trades would get RXN’s fee back under the two rewards (a stop, a liquidation) and how much per wallet each week. Nothing is paid yet. Once RXN opens the register (rxn.gg/rewards and its JSON), it shows publicly, week by week: your address shortened (its first and last four characters); for each rewarded trade the market, the side (long or short), the rule, its opening and closing time, the fee it gets back and its Hyperliquid trade ids; and your week’s sums — counted after the week’s cap, carried in from the week before, waiting or not counted yet. Hyperliquid’s trading record is public: with a trade id and its time, anyone can find your full address there. Ask us (see [Contact](/contact)) and we leave your wallet out of the register; it is still counted, and shown to nobody but the operator.', 'To count the rewards and show them openly, so each row can be checked.', 'Legitimate interests (Art. 6(1)(f)): counting the rewards and showing them openly. You can object (see [Your rights](#rights)): your wallet is then left out of the register.'],
                ['Community competitions (rxn.gg/c/…)', 'When you join one: your wallet address, the competition and the time. Its table, open to anyone, shows your address shortened (its first and last four characters) with your volume on RXN, PnL after fees and drawdown over the competition’s dates, which our server reads from Hyperliquid’s public data — as the words you sign to join say. Leave at any time and your row is gone; once the competition has started we keep only that your address left, so it cannot join that competition again, until the competition is taken down. Joining with a community’s partner link also joins that link, as in the referral programme above.', 'To show the community table you chose to be on.', 'Consent (Art. 6(1)(a)), given by your signature; you withdraw it by leaving.'],
                ['Community Cup (rxn.gg/cup)', 'A team of the cup is a community competition, joined as above, from places where RXN offers derivatives only (we read the country our host gives each request, and keep nothing of it). To check the cup’s rules our server also reads, from Hyperliquid’s public data, your account’s fills and portfolio over the cup’s days (your closing orders, leverage and the share of your volume through RXN) and RXN’s daily file of its fills for the rules against farming. We keep which team your address joined, for the length of the cup, so it cannot join a second one (also after leaving). If you leave a team after the cup has started, we also keep when your address joined and left and the fair-play links it was part of, for the length of the cup, so leaving does not undo a review; if the organizer frees your address from a team before the start at your request, we keep a record of that for the length of the cup. A disqualification is published with its reason beside your shortened address. A daily prize is paid to the wallet that traded and shows in the payout record the same way. If you win and claim a prize by signing, we keep your address, the claim’s time and each payout with its transfer, and the payout record shows your shortened address with the prize and the transfer.', 'To run the cup you chose to join, keep it fair, and pay and record its prizes.', 'Consent (Art. 6(1)(a)), given by your signature; legitimate interests (Art. 6(1)(f)) for fair play and the payout record.'],
                ['Missions (rxn.gg/rewards/missions)', 'When you sign in: your wallet address. When you press Verify, our server reads that wallet’s public fills, orders and deposits on Hyperliquid (and a friend’s, for an invitation) and keeps a journal of the XP it counted: the mission, its period, the XP, a short proof (a trade’s time and market, a week, a friend’s address) and when. For the Telegram mission: your Telegram account number, kept only to tie it to one wallet, never shown. Nothing of it is public, and XP is not money.', 'To count the missions you ask us to check.', 'Consent (Art. 6(1)(a)), given by your signature and by pressing Verify.'],
                ['Leagues (rxn.gg/rewards/league)', 'If you join the Practice league or start the RXN Challenge: a made-up player name, and the Demo trades your browser sends as they happen — each fill’s market, time, side, price and size, the orders resting on your Demo account, and when the account was reset — which our server checks against Hyperliquid’s public prices; kept 40 days. To find Demo accounts that trade against each other, a one-way code of your network address (your IP address, by its first half for IPv6), made with a secret value of our own, is kept beside the player for 40 days; your IP address itself is not stored. If you join the live league with your wallet’s signature: your wallet address, and its public Hyperliquid account history and fills, read each week. Your group’s table, open to the players of that group, shows the player name or your address shortened, never more. Requests are counted per player and per network code for up to ten minutes to limit abuse.', 'To run the leagues and the RXN Challenge you join, and to keep their tables honest.', 'Consent (Art. 6(1)(a)), given by joining, and legitimate interests (Art. 6(1)(f)) for keeping the tables honest.'],
                ['Giveaway on X (rxn.gg/giveaway)', 'Nothing is read from X by machine. When you enter, we copy by hand your X handle, as it shows publicly on your repost or reply, and the day you entered. When entries close and the list freezes, the page publishes the full list of entries (handles and days); after the draw, the winners and the protocol, so anyone can check the draw; winners are announced on X. We ask a winner for a wallet address in a reply on X to send the prize. If a winner declines the prize or says they live where the giveaway does not run, we keep a link to that public post or reply of theirs and show it beside the place passed on. No wallet, no message and nothing else of your X account is kept.', 'To run the giveaway and let anyone check it.', 'Legitimate interests (Art. 6(1)(f)): a fair draw anyone can verify.'],
                ['Creator programme (rxn.gg/creators)', 'When you apply in your partner cabinet: the channel link, the country you live in and the contact (a Telegram name or an email) you sign, with your partner link and wallet address; RXN’s answer and, if you are sent back, the reason. Once you are in, the cabinet counts from the partner statements how many of your traders count. Nothing of it is public.', 'To review applications, make the agreement and count what it pays.', 'Steps at your request before a contract, and its performance (Art. 6(1)(b)).'],
                ['Agent market', 'When you list an agent: its name, description, strategy text, markets, limits and your wallet address; the agent’s page shows your address (shortened) and the agent’s results and earnings publicly. When you run one: your wallet address, the agent, the loss limit and the period.', 'To show agents, count their results and pay creators.', 'Performance of a contract (Art. 6(1)(b)).'],
                ['Trader journal (rxn.gg/journal)', 'Only if you sign once on a device to keep your notes on all your devices: your wallet address, a one-way code of that device’s key (the key itself stays in your browser), and for each of your trades on Hyperliquid what Hyperliquid would otherwise stop serving — its fills, funding, stop and take-profit orders with when they stood, the candles around it, the one-second bars your trading page heard while it was open, the lines you had drawn on that market, and the plan you opened it with — with your own notes on it: your reasons, tags, a mark and what to remember. When a device asks to keep its notes, our server turns its IP address into a one-way code (an IPv6 address by its network) and keeps that code for an hour, only to limit the tries from one place; the address itself is not stored. Every few minutes our server reads, from Hyperliquid’s public data and a few wallets at a time, the newest trades of those wallets that no device kept in time. Nothing of it is public. Demo trades and their notes are never sent: they stay in your browser.', 'To show your journal with its charts and notes on every device you open it on.', 'Consent (Art. 6(1)(a)), given by your signature on each device.'],
                ['Share cards (rxn.gg/s/…)', 'When you share a card: the image and what it shows (market, side, return, day, and amounts only if you chose to show them), the partner code if any, and a one-way code of the key that lets you delete it. No wallet address and no position size.', 'To serve the link you shared.', 'Performance of a contract (Art. 6(1)(b)).'],
                ['Predictions through AGG', 'When you sign in to trade prediction markets: a session cookie holding, encrypted, your wallet address and AGG’s session tokens (we keep nothing on the server); quotes you request (wallet, outcome, amount) for up to an hour; records of fees and order events.', 'To place your prediction orders and account for fees.', 'Performance of a contract (Art. 6(1)(b)).'],
                ['Bridge, swaps and deposits', 'The addresses, chains, tokens and amounts of quotes you request, sent through our server to Relay; your address when you open your bridge history.', 'To get quotes and show your transfers.', 'Performance of a contract (Art. 6(1)(b)).'],
                ['Telegram bot', 'If you link the bot: your Telegram chat ID, the wallet address you link, your alert settings and alerts (including those you choose on rxn.gg’s notifications screen and the price alerts you send there from the bell), and the positions and fills of that address the bot watches. When you link from the notifications screen, a record of its settings key is kept: a hash of the key (the key itself stays in your browser), the address and chat it is for, the kinds of notification you chose there, and whether you linked with your wallet’s signature. Your IP address is kept for 10 minutes to limit linking attempts and the screen’s requests. When you link with your wallet’s signature, the message to sign is kept for 10 minutes until it is used; when you revoke signed chats, that the address revoked them is kept for a day. We do not store your Telegram name or username.', 'To send the alerts and messages you asked for.', 'Performance of a contract (Art. 6(1)(b)).'],
                ['Push notifications', 'If you turn alerts on in a browser that can receive push: the push subscription your browser gives us (its address at your browser’s push service and the keys that encrypt messages to it), the wallet address you are looking at, your price alerts, the kinds of notification you chose for push, your device’s time zone and the page’s language, and what our server last read for that address — its open positions and which alerts it already sent. To limit abuse we count requests and new devices by a hashed form of your IP address, never the address itself, and keep that hash with the subscription to count how many devices of one account come from one network.', 'To send the alerts you asked for while RXN is closed.', 'Performance of a contract (Art. 6(1)(b)).'],
                ['Webhooks', 'If you subscribe to market events through RXN’s public API: the address you give for deliveries, the events you chose, the subscription’s secret (we sign each delivery with it), a one-way code of the IP address that made it (to limit subscriptions per address), and when the last delivery happened and how it went.', 'To send the events you subscribed to and to prevent abuse.', 'Performance of a contract (Art. 6(1)(b)).'],
                ['Messages to us', 'Your email address or Telegram account and what you write, when you contact us.', 'To answer you.', 'Legitimate interests (Art. 6(1)(f)).'],
                ['Technical data', 'Our hosting provider records requests to the site (IP address, time, address requested — which can include a wallet address in some requests — and user-agent) in short-lived logs. To limit abuse, some features count requests by a hashed form of your IP address, or keep the IP address in memory for about a minute.', 'Security, abuse prevention and fixing errors.', 'Legitimate interests (Art. 6(1)(f)).'],
              ],
            },
          },
          'You are not required by law to give us personal data. A wallet address is needed for trading checks, points, referrals, agents, predictions, the bridge and the bot, and those features do not work without it; everything else is optional.',
        ],
      },
      {
        id: 'not-collect',
        title: 'What we do not collect',
        blocks: [
          {
            list: [
              'Your seed phrase or private keys. The RXN key is created and kept, normally encrypted, in your browser (see the [Cookie Policy](/cookies#storage)); we have no copy.',
              'Your name, email, phone number or identity documents — unless you write to us.',
              'Third-party analytics, advertising pixels, social-media trackers or fingerprinting. rxn.gg loads its fonts and scripts from its own servers; the only exceptions are WalletConnect, when you connect through it, and Cloudflare Turnstile in AGG’s sign-in check (see the [Cookie Policy](/cookies#third)).',
              'Your demo trades, settings, layouts, favourites and saved markets — these stay in your browser (see the [Cookie Policy](/cookies)).',
              'Your precise location. We do not use geolocation.',
            ],
          },
          'We do not sell your personal data and do not share it for cross-context behavioural advertising. The fairness checks above run automatically and decide whether activity earns points or a referral share; if you think one was wrong, write to us and a person will review it.',
        ],
      },
      {
        id: 'blockchain',
        title: 'Public blockchain data',
        blocks: [
          'Hyperliquid and the other blockchains you use through RXN are public. Your address, balances, positions, orders, trades and transfers are visible to anyone and are permanently recorded by those networks, not by RXN. Orders placed through RXN carry RXN’s builder code, so it is public that they came through RXN.',
          'Because RXN does not control these networks, we cannot change or delete anything recorded on them. A wallet address is not your name, but it may be linked to you by anyone who knows it is yours.',
        ],
      },
      {
        id: 'sharing',
        title: 'Who we share data with',
        blocks: [
          'We share personal data only as needed to run the Interface:',
          {
            table: {
              head: ['Recipient', 'Role', 'What'],
              rows: [
                ['Vercel Inc.', 'Hosting, request logs and file storage (processor)', 'Technical data; share-card images; points and leaderboard files.'],
                ['Upstash Inc.', 'Database (processor)', 'Visit totals and the data of the features in the table above.'],
                ['Anthropic, PBC', 'AI model that reads a sentence (processor)', 'The sentence you type into “Say what your bot should do” and the language of the page — never your wallet address, IP address, balances or positions. Its model sorts the words into the settings of a bot. We do not store or log the sentence; Anthropic may keep it for a limited time under its own terms.'],
                ['GitHub, Inc.', 'Code hosting and scheduled jobs (processor)', 'Public Hyperliquid trade data per wallet used to compute points.'],
                ['Privy', 'Sign-in with an email or Google, and the wallet it opens (processor)', 'Only if you sign in this way: your email address or Google account, your wallet’s address, and each request to sign with that wallet. The wallet’s key is kept in Privy’s secure enclave; we never see or hold it, and you can export it at any time.'],
                ['MoonPay', 'Card payments (independent controller)', 'Only if you pay by card: your wallet address and the amount, which we pass to open its window; and what you give MoonPay there yourself — your card and, on a first payment, your identity documents. We never see either.'],
                ['Telegram', 'Messaging (independent controller)', 'Bot messages and your chat ID, if you use the bot.'],
                ['Your browser’s push service (Google, Mozilla, Apple or Microsoft)', 'Push delivery (independent controller)', 'An encrypted alert and how long to hold it for your device, if you turned push on — the service cannot read the alert.'],
                ['Our email provider', 'Email (processor)', 'Messages you send to {email}.'],
                ['Cloudflare, Inc.', 'Bot check in AGG’s sign-in (independent controller)', 'Your IP address and browser signals, when AGG asks for the check.'],
                ['Hyperliquid, AGG (Snag Solutions, Inc.) and its venues, Relay, Unit, WalletConnect, public blockchain nodes', 'Services the Interface connects to (independent controllers)', 'Your address, orders, signed messages, quotes and IP address. Your browser connects to Hyperliquid as soon as a page with market data loads, and to AGG’s image host on prediction pages; the rest when you use the feature. These connections are governed by each service’s own privacy policy.'],
                ['Authorities and advisers', 'Where required', 'Data we are legally required to disclose, or need to establish or defend legal claims.'],
              ],
              aiRows: [
                ['Anthropic, PBC', 'AI model of RXN Assistant (processor)', 'Your questions, the conversation sent with them, and the market and account data needed to answer them, when you use the Assistant.'],
              ],
            },
          },
          'If RXN or the Interface is transferred to another operator, the data would pass to it under this policy.',
        ],
      },
      {
        id: 'assistant',
        ai: true,
        title: 'RXN Assistant',
        blocks: [
          'If you use RXN Assistant, we process the questions you type and the conversation sent with them; the public address of a wallet you sign in with and its signature of the sign-in message; the Hyperliquid data of that address that the Assistant reads when a question needs it (balances, positions, orders, running TWAPs, and the last day’s fills when a ticket is made, recalculated or opened), and, at sign-in, its deposit and transfer history for the trial check; your IP address, turned into a network code for limits and trial checks; and your credits journal — each answer’s time, kind, model, tokens, cost and credits, and each trial.',
          {
            table: {
              head: ['Data', 'Where', 'Kept for'],
              rows: [
                ['The conversation', 'Your browser (IndexedDB `rxn-ai`); sent to us and to Anthropic with each question, not stored on our server (except as in the next row)', '30 days in your browser'],
                ['For a ticket the Assistant made: your last three messages (up to 1,000 characters) and the ticket’s fields, to recalculate it on the same words', 'Our database, under the same HMAC', '6 hours from the first ticket of its chain of recalculations'],
                ['Tickets the Assistant proposed: their fields and the words you used', 'Our database (Upstash), filed under an HMAC of your address, not the address itself', '12 months after the end of the month it was proposed, to handle complaints and disputes'],
                ['Credits journal and balance', 'Our database, under the same HMAC', 'The journal’s last 1,000 entries, for 24 months after the latest one; the balance as long as you hold credits, and then as long as accounting needs it'],
                ['Network codes, request counters and pauses', 'Our database', 'Minutes to two days'],
                ['Sign-in session', 'Cookie `__Host-rxn_ai`', '7 days'],
              ],
            },
          },
          'Questions, the data needed to answer them and the conversation are sent to Anthropic, PBC (United States), which runs the AI model as our processor under its commercial terms; those terms do not let it train models on this data, and it keeps it only for the limited time they allow for safety monitoring. We rely on the performance of the service you ask for (Art. 6(1)(b) GDPR) and, for the record of proposed tickets, on our legitimate interest in handling disputes (Art. 6(1)(f)). If your words suggest distress, the Assistant stops proposing tickets for at least twelve hours and until the next morning; we keep only that pause (for your wallet and, in some cases, your network) and day counters of such answers, under an HMAC of your address and of your network code, not your words.',
        ],
      },
      {
        id: 'transfers',
        title: 'International transfers',
        blocks: ['Our providers may process data in the United States and other countries outside your own. Where GDPR applies, we rely on adequacy decisions (such as the EU–US Data Privacy Framework, for providers certified under it) or, for the others, the European Commission’s Standard Contractual Clauses (and the UK addendum), with the safeguards they require. Ask us for details of the safeguard used for a given provider.'],
      },
      {
        id: 'retention',
        title: 'How long we keep data',
        blocks: [
          {
            table: {
              head: ['Data', 'Kept for'],
              rows: [
                ['The daily value that turns IP addresses into visitor codes', 'Two days, then deleted.'],
                ['Visit totals (no personal data)', 'About 13 months.'],
                ['Points, leaderboard and statistics records', 'For the season and as long as the programme’s records need them. Published points and leaderboard files, and the record of public trade data they are computed from, are kept as a history of the programme. If you object or ask for erasure, we remove your address from future files and, where we can, shorten or remove it in the published history.'],
                ['Fairness flags', 'For the season and as long as the programme’s records and any review need them.'],
                ['Prediction fee ledger and order events', 'As long as accounting and tax law require.'],
                ['Partner link click counts and abuse-limit counters', 'Click counts as long as the programme runs; abuse-limit counters minutes to hours.'],
                ['Referral claims, joins, statements and payouts', 'For as long as the programme runs and then as long as accounting and tax law require.'],
                ['Agent listings and runs', 'While the agent market runs, and as long as statements and payouts to creators need them. Withdrawing an agent stops new runs; its page and record stay, marked as withdrawn.'],
                ['Share cards', 'One year, or until you delete them.'],
                ['Trader journal', 'A device’s key: a year after it was signed. Your kept trades and notes: while your journal is in use, at most the newest 3,000 trades of a wallet; ask us (see [Contact](/contact)) and we delete them.'],
                ['AGG session cookie / quotes', 'Seven days in your browser / up to one hour on our server.'],
                ['Telegram bot records', 'Until you send /stop, block the bot or, for a chat linked with your wallet, tap Disconnect Telegram on rxn.gg’s notifications screen. A settings key’s record: 400 days after the key was last used — gone sooner when you disconnect the chat, send /stop or link the chat again.'],
                ['Push subscriptions', 'Seven days after your browser last told our server it is there (each visit with alerts on renews it); while the address it watches holds a position, seven days after our server last read that position for it, and at most thirty days after your browser last told our server it is there; deleted at once when you turn alerts off on that device, or when its push service says the subscription is gone or refuses it for good. What our server read for an address: seven days after its last read. Abuse counters by hashed IP address: ten minutes to a day.'],
                ['Webhook subscriptions', 'Until you delete the subscription; a delivery’s record for a day after its last try.'],
                ['Hosting request logs', 'No longer than 30 days.'],
                ['Messages to us', 'As long as needed to deal with them, and no longer than two years unless law requires more.'],
              ],
            },
          },
        ],
      },
      {
        id: 'rights',
        title: 'Your rights',
        blocks: [
          'Depending on where you live, you may have the right to: access the personal data we hold about you; have it corrected; have it deleted; restrict our processing; receive it in a portable format; withdraw consent at any time where we rely on consent; and not be discriminated against for exercising your rights.',
          '**You can object at any time** to processing based on our legitimate interests — including the publication of your wallet address on leaderboards and in points files. We will then stop, unless we have compelling legitimate grounds that override your interests, or need the data for legal claims.',
          'To exercise a right, write to [{email}](mailto:{email}). Because we do not know who owns a wallet, we may ask you to prove that an address is yours by signing a message with it — never by sharing a key. We answer within one month, which may be extended where the law allows. Deleting your data from our records does not delete anything recorded on a public blockchain, and may end features that need it (for example, referral payouts).',
          'If you are in the EU or the UK, you may also complain to your local data protection authority.',
        ],
      },
      {
        id: 'us-rights',
        title: 'US state privacy rights',
        blocks: [
          'If a US state privacy law (such as the California Consumer Privacy Act) applies to you — for example, if you used the Interface from the United States despite the restriction: in the last 12 months we collected identifiers (wallet addresses, IP addresses, Telegram chat IDs), internet activity (visits, requests), commercial information (orders, fees, payouts) and inferences (fairness flags), from you, your browser and public blockchains, for the business purposes described in [What we collect and why](#collect), and disclosed them to our service providers and, at your direction, to the independent services listed in [Who we share data with](#sharing); points and leaderboard files are public.',
          'You may ask to know, delete or correct your personal information, and may use an authorised agent to do so; we will not discriminate against you for it. We do not sell or share personal information, do not use or disclose sensitive personal information, have not done so in the last 12 months, and have no actual knowledge of selling the data of consumers under 16.',
        ],
      },
      {
        id: 'security',
        title: 'Security',
        blocks: ['We protect data with encryption in transit, restricted access, sealed (encrypted) session cookies, one-way codes in place of IP addresses where we can, and a strict content security policy that lets the site load scripts only from itself (except Cloudflare’s bot check in the separate prediction sign-in window). No system is perfectly secure; please report any vulnerability to us (see [Contact](/contact#security)).'],
      },
      {
        id: 'children',
        title: 'Children',
        blocks: ['The Interface is not for anyone under {minAge}. We do not knowingly collect data from children; if you believe a child has given us data, contact us and we will delete it.'],
      },
      {
        id: 'choices',
        title: 'Your choices',
        blocks: [
          {
            list: [
              'Turn on Global Privacy Control or Do Not Track in your browser, and the site sends nothing to its visit counter or to its count of where visitors came from. (These settings do not currently stop the attribution storage described in the [Cookie Policy](/cookies#consent): your browser still keeps the tag of a link you came by.)',
              'Clear the site’s data in your browser to remove everything it keeps there (see the [Cookie Policy](/cookies)).',
              'Disconnect your wallet, turn the RXN key off, or revoke it on Hyperliquid.',
              'Send /stop to the Telegram bot, block it, or, for a chat linked with your wallet, tap Disconnect Telegram on rxn.gg’s notifications screen.',
              'Turn alerts off on a device (the Alerts switch under your account): our server deletes that device’s push subscription at once. Blocking notifications for rxn.gg in your browser stops them too; the subscription then goes once its push service refuses it, within seven days — thirty while the account holds a position.',
              'Delete a card you shared with its delete link.',
            ],
          },
        ],
      },
      {
        id: 'changes',
        title: 'Changes to this policy',
        blocks: ['We will publish any change on this page with a new “Last updated” date and, for a material change, show a notice in the Interface.'],
      },
      {
        id: 'contact',
        title: 'Contact',
        blocks: ['Privacy questions and requests: [{email}](mailto:{email}), with “Privacy” in the subject.'],
      },
    ],
  },

  // ----------------------------------------------------------------------------------------------------------------- Risk
  risk: {
    title: 'Risk Disclosure',
    lead: 'What can go wrong when you trade perpetual futures, prediction markets and crypto assets through RXN. Read it before you trade.',
    points: [
      '**You can lose all the money you put in, quickly.** With leverage, a small price move can wipe out your margin.',
      'A **liquidation** can close your position at a loss, and stops — including Guard — do not guarantee the price you get.',
      'Stock, index, commodity and FX perps (**HIP-3**) are run by third parties, trade when their home market is closed, and can gap, halt or be settled by their deployer.',
      '**Prediction markets** can resolve against you and pay nothing; **bridges and swaps** can fail, be delayed or deliver less than quoted.',
      'Smart contracts, oracles, blockchains, wallets, agents and RXN itself can fail. **Demo results are not real results.** Only trade what you can afford to lose.',
      '**Every decision is yours.** RXN does not push anyone to trade and gives no financial advice: you choose to take these risks yourself.',
    ],
    sections: [
      {
        id: 'general',
        title: 'General',
        blocks: [
          'This Risk Disclosure describes the main risks of using RXN. It cannot list every risk. Trading perpetual futures, prediction markets and digital assets is highly speculative and is not suitable for everyone. You may lose all of the funds you trade with. RXN does not know your situation and does not assess whether any product or trade is suitable for you.',
          'Only trade with money you can afford to lose entirely. If you are unsure, do not trade, and seek independent professional advice.',
          '**Every decision is your own.** RXN does not ask, encourage or require you to trade, does not decide anything for you and does not give financial advice. Each order, deposit, swap and prediction is made on your own initiative, and you alone bear its result. RXN is non-custodial: we do not hold your funds. They are in your own Hyperliquid account or wallet, or, if you deposit to trade prediction markets, with AGG under its terms (see [Prediction markets](#predictions)). To the maximum extent permitted by law, RXN is not liable for your trading losses (see the [Terms](/terms#liability)).',
        ],
      },
      {
        id: 'leverage',
        title: 'Leverage',
        blocks: [
          'Perpetual futures (perps) let you hold a position larger than your margin. RXN offers up to the maximum leverage Hyperliquid allows on each market and asks for one extra confirmation above {consentAbove}. The higher the leverage, the smaller the price move that wipes out your margin: at 10× a move of about 10% against you can cost all of it; at 40× about 2.5%. Leverage magnifies losses exactly as it magnifies gains.',
        ],
      },
      {
        id: 'liquidation',
        title: 'Margin and liquidation',
        blocks: [
          'If your account’s equity falls below the maintenance margin Hyperliquid requires, Hyperliquid liquidates your position — partly or wholly — at market prices, and you lose the margin used. In cross margin, losses on one position can use the margin of your other positions and lead to their liquidation too. Hyperliquid may also reduce profitable positions automatically (auto-deleveraging) when its backstop cannot absorb a liquidation. The liquidation price shown by RXN is an estimate; the actual one depends on Hyperliquid’s mark price, funding and fees.',
          'Guard and other stop orders are triggered by Hyperliquid’s mark price and then execute as market orders. In fast, illiquid or gapping markets they can fill far from the stop price, and a position can be liquidated before or after a stop triggers. A stop that has not reached Hyperliquid — because your connection, the RXN key or the Interface failed — does not protect you.',
        ],
      },
      {
        id: 'funding',
        title: 'Funding',
        blocks: ['Perps pay funding between longs and shorts every hour. The rate changes with the market and can be large, especially on new, thinly traded or closed-market (HIP-3) assets. Funding is paid or received for as long as you hold a position and can turn a winning position into a losing one.'],
      },
      {
        id: 'market',
        title: 'Volatility, liquidity and execution',
        blocks: ['Prices of digital assets and of the markets referencing stocks, commodities and currencies can move sharply and without warning. Order books can be thin: market orders and large orders can fill at worse prices than shown (slippage), orders may fill only partly or not at all, and spreads can widen. Prices shown in RXN may be delayed. Hyperliquid may reject, cancel or delay orders under its own rules.'],
      },
      {
        id: 'hip3',
        title: 'HIP-3 markets: stocks, indices, commodities, FX and pre-IPO',
        blocks: [
          'Many markets in RXN — for example those referencing NVIDIA, Tesla, the S&P 500, gold, oil or currencies — are perps created by third parties under Hyperliquid’s HIP-3 standard. They carry extra risks:',
          {
            list: [
              '**They are not the underlying asset.** You do not own any share, commodity or currency, and have no dividends, votes or other rights. The markets are not issued, sponsored or endorsed by the companies or exchanges they reference.',
              '**Their deployer sets the rules.** The deployer chooses the oracle, leverage limits, fees and collateral, and may halt, settle or close the market under Hyperliquid’s rules — possibly at a price you would not choose. Hyperliquid’s validators can also delist a market and settle open positions at a price they decide.',
              '**They trade when the home market is closed** — at night, on weekends and on holidays. The price then comes from the deployer’s oracle without the reference market trading, and can jump when that market reopens. Liquidity is often thinner and funding higher at those times.',
              '**Pre-IPO and private-company markets** reference valuations that are not publicly traded and can be hard to verify.',
              '**Collateral** may be a stablecoin other than USDC, with its own risk.',
            ],
          },
        ],
      },
      {
        id: 'oracles',
        title: 'Oracles and prices',
        blocks: ['Mark prices, oracle prices and funding rates come from Hyperliquid, its validators and market deployers, which take them from external sources. Those sources can be wrong, delayed, manipulated or unavailable, and a wrong price can trigger liquidations or stops. RXN does not control or correct these prices.'],
      },
      {
        id: 'predictions',
        title: 'Prediction markets',
        blocks: [
          'RXN gives access to outcome markets on Hyperliquid (HIP-4) and, through AGG, to the markets of the venues listed in the [Terms](/terms#third-party). A prediction position pays only if the outcome you chose happens as the venue decides; otherwise you lose the whole amount paid. Each prediction order through AGG is limited to {aggMax}, fees included.',
          {
            list: [
              'Each venue decides how and when its markets resolve, using its own rules and sources, and resolutions can be disputed, delayed, reversed or decided in a way you consider wrong.',
              'Venues can halt, cancel or void markets, and markets can be illiquid, so you may not be able to sell before resolution or get the price shown.',
              'AGG routes your order to a venue and may need to move funds between chains to do so; that adds the risks of the venue, of AGG and of bridging (see [Bridges, swaps and deposits](#bridge)).',
              'Prediction markets, including sports and event contracts, are regulated, restricted or treated as gambling in many places. Do not use them where they are not allowed; each venue also limits who may use it (see [Restricted Jurisdictions](/restricted)).',
              'Funds you deposit with AGG are held by AGG, not on Hyperliquid or in your wallet; if AGG or a venue it uses fails, is hacked or stops serving you, you may lose them or be unable to withdraw.',
            ],
          },
        ],
      },
      {
        id: 'bridge',
        title: 'Bridges, swaps and deposits',
        blocks: [
          'Swaps, bridges and deposits on rxn.gg/bridge and in the deposit window are carried out by Relay and its solvers and on-chain venues. Cross-chain transfers can be delayed, fail, get stuck or be refunded in another asset or on another chain; a quote can change or expire before it executes; prices can move during a transfer; and a transfer sent to a wrong address, chain or token may be lost for good. The smart contracts, solvers, bridges and tokens involved can have bugs or be attacked. RXN checks the routes it is given, but cannot guarantee any transfer.',
        ],
      },
      {
        id: 'contracts',
        title: 'Smart contracts, protocols and blockchains',
        blocks: ['Hyperliquid, its HyperCore and HyperEVM, the bridges to it, and every other protocol RXN connects to rely on software and validators that may contain bugs, be exploited, halt, fork, be upgraded or change their rules — through decisions RXN does not take part in. Stablecoins such as USDC can lose their peg or be frozen by their issuer. Network congestion can delay or block transactions. Any of these can cause loss of funds.'],
      },
      {
        id: 'keys',
        title: 'Wallets, keys and security',
        blocks: ['If you lose your seed phrase or private key, or someone else obtains it, you can lose your funds permanently; nobody, including RXN, can recover them. Phishing sites, fake apps, malicious browser extensions and messages impersonating RXN are common: use only rxn.gg and the links on it, check what your wallet asks you to sign, and remember that RXN will never ask for your seed phrase. While the RXN key is active, anyone using your unlocked browser can trade with it — including trades that deliberately move value from your account to theirs — but cannot withdraw to another address.'],
      },
      {
        id: 'agents',
        title: 'Agents, bots and automation',
        blocks: ['Software that trades for you — an AI assistant through the RXN MCP server, an agent from rxn.gg/agents, a grid, chase or scale order, or your own bot — can misread data, misbehave, react too late or too often, or keep trading in conditions it was not designed for. Limits you set reduce but do not remove the risk: prices can gap past a stop and losses can exceed a limit. Statistics shown about an agent describe its past and do not predict its future. You are responsible for every order such software places on your account.'],
      },
      {
        id: 'practice',
        title: 'Demo is not reality',
        blocks: ['Demo mode uses live prices with a simulated balance. Its fills, fees, funding, slippage, liquidity and liquidations are simplified and do not show how real orders would have executed. Success in Demo does not mean you will succeed with real money.'],
      },
      {
        id: 'information',
        title: 'Information and tools',
        blocks: ['Charts, calculators, liquidation estimates, screeners, Guard levels, leaderboards, PnL cards, agent statistics, alerts, articles and posts may be incomplete, delayed or wrong. Use them as one input among others and check important figures on Hyperliquid itself.'],
      },
      {
        id: 'assistant',
        ai: true,
        title: 'AI answers',
        blocks: [
          'RXN Assistant’s answers are written by an AI model. They can contain mistakes, outdated figures, invented facts or a wrong reading of your question, even when they sound confident, and text written by others — a news item, a market’s name — can mislead it. The size, liquidation, fees and slippage of a ticket are computed by RXN’s code from current data, not by the model, but they change with the market, and a stop does not guarantee its price: in a gap or a thin book you can lose more than the amount at risk shown. The Assistant does not know your circumstances and does not tell you whether a trade suits you. Decide and check every trade yourself.',
        ],
      },
      {
        id: 'availability',
        title: 'Availability of RXN',
        blocks: ['RXN, Hyperliquid’s public API or a third-party service can be unavailable, slow or wrong at the moment you need it, and RXN may pause new orders. Funds in your Hyperliquid account remain there, and you can manage them through Hyperliquid’s own interface or another compatible one; make sure you know how to do so before you need it. Funds held by AGG depend on AGG’s own availability (see [Prediction markets](#predictions)).'],
      },
      {
        id: 'regulatory',
        title: 'Legal, regulatory and tax',
        blocks: ['The legal status of perps, prediction markets and digital assets differs between countries and is changing. A change in law or enforcement can restrict your access, force positions to be closed or affect what your assets are worth. Your transactions may have tax consequences that you are responsible for.'],
      },
      {
        id: 'points',
        title: 'Points and rewards',
        blocks: ['Points and rewards have no monetary value, can change or end, and are not a promise of any payment or other benefit. Do not trade more, or take more risk, to earn them.'],
      },
    ],
  },

  // -------------------------------------------------------------------------------------------------------------- Cookies
  cookies: {
    title: 'Cookie Policy',
    lead: 'The few cookies and browser storage rxn.gg uses, what each one is for, and how to remove them. No advertising cookies and no third-party analytics.',
    points: [
      'rxn.gg sets **no advertising or social-media cookies** and runs no third-party analytics; `rxn_trader` is a first-party attribution cookie (see [Consent](#consent)). No third party sets cookies through its pages, except the two noted under [Third parties](#third).',
      'It uses **four cookies** at most: your language, a trader mark, a sealed session for predictions, and the operator’s own admin session.',
      'Most of what the Interface remembers — Demo, settings, layouts, favourites — is kept in your browser’s **local storage** and never sent to us.',
      'You can delete all of it by clearing the site’s data in your browser.',
    ],
    sections: [
      {
        id: 'what',
        title: 'What cookies and local storage are',
        blocks: ['A cookie is a small file a website stores in your browser and that the browser sends back with each request to that site. Local storage and IndexedDB are similar stores in your browser that the site’s own pages can read, but that are not sent with requests. This policy covers both. It is part of our [Privacy Policy](/privacy).'],
      },
      {
        id: 'cookies',
        title: 'Cookies we set',
        blocks: [
          {
            table: {
              head: ['Cookie', 'Purpose', 'Set when', 'Lasts'],
              rows: [
                ['`rxn_locale`', 'Remembers the language you chose, so the site opens in it.', 'You pick a language, or close the language suggestion.', '1 year'],
                ['`rxn_trader`', 'Attribution: marks this browser as one where a wallet was connected on the terminal, so that a campaign link arriving later is not credited with your later steps. It contains only the value “1”.', 'You connect a wallet on the terminal.', '1 year'],
                ['`__Host-rxn-agg`', 'Keeps you signed in to prediction markets through AGG. Its content — your wallet address and AGG’s session tokens — is encrypted by our server; the page cannot read it and no other site receives it.', 'You sign in to trade predictions.', '7 days'],
                ['`__Host-rxn-admin`', 'The operator’s own sign-in to the admin pages. Never set for visitors.', 'The operator signs in.', 'Session'],
              ],
              aiRows: [
                ['`__Host-rxn_ai`', 'Keeps you signed in to RXN Assistant: your wallet address and an expiry, signed by our server so it cannot be forged. The page cannot read it.', 'You sign in to RXN Assistant with your wallet.', '7 days'],
                ['`__Host-rxn_ai_n`', 'A one-time code that ties the wallet’s signature to this browser during the sign-in.', 'You start the sign-in to RXN Assistant.', '10 minutes'],
              ],
            },
          },
        ],
      },
      {
        id: 'storage',
        title: 'Browser storage',
        blocks: [
          'The Interface keeps the following in your browser’s local storage or IndexedDB. These are read only by rxn.gg’s own pages; except where the table says so, nothing in them is sent to us.',
          {
            table: {
              head: ['What', 'Keys', 'Purpose'],
              rows: [
                ['The RXN key', 'IndexedDB — the site’s own store for the key (in the desktop app, the operating system’s secure store)', 'Your trading key, encrypted under a key your browser will not export. Never sent anywhere; it signs the orders that go to Hyperliquid. If your browser cannot encrypt it (for example, because storage is full), the key is kept in local storage without encryption until it can.'],
                ['Trading on this device', '`rxn.key.*`, `rxn.ticket.*`, `rxn.hotkeys.*`, `rxn.twaps.*`, `rxn.chases.*`, `rxn.grids.*`, `rxn.pilot.*`, `rxn.shadow.*`, `rxn.guard.*`, `rxn.daylimit.*`, `rxn.rules.*`, `rxn.plan.*`, `rxn.dexes.*`, `rxn.deposit.*`, `rxn.withdraw.*`, `rxn.card.*`, `rxn.receipts.*`, `rxn.algos.*`, `rxn:playbook:v1`', 'If you pay by card: the purchase you are waiting for — its amount, what your wallet held before it and when you went to pay — until it arrives. The RXN key’s period and approval records (not the key itself), confirmations you gave in the ticket, your account and the list of markets as this tab last read them — balance, positions and open orders, kept until the tab closes so the next page of the terminal opens on them — hotkeys, running TWAP, chase and grid orders, Guard settings, the daily account limit you set and your own rules (My rules), for this wallet, the list of Hyperliquid venues, the deposit and withdrawal routes you used last, what a playbook card keeps about a position before an event: where its Guard and stop stood and what you chose, what the ticket showed before each order, for its receipt, and each algorithm run’s plan and the ids of its orders, for the algorithm journal. The autopilot’s bots, its bots in shadow and their journals stay here too.'],
                ['Wallet and connection', '`rxn.wallet.*`, `rxn.wc.*`, `rxn.seeker.*`, `rxn.privy.*`, `privy:*`', 'If you sign in with an email: a mark that you did, and the sign-in session Privy’s own code keeps (`privy:*`) so that you stay signed in, and, for a few minutes and in that tab only, a note that reopens the key’s window after you sign in with Google again to see your key — never the wallet’s key. Which wallet you connected, so it reconnects. For an account opened with a Solana wallet, also that wallet’s address and the account’s address — never its key.'],
                ['Demo', '`rxn.practice.*`, `rxn.versus.*`', 'Your demo balance, positions, grids and prediction tickets; this tab’s mode, Demo or Live, is kept in its sessionStorage only, so a new visit opens Live. A bot you asked to start in Demo is kept there too, for the moment the terminal takes to open, and so is the sentence of your Demo plan you take to the bot page, for the moment that page takes to open. If you join Versus, your entry of the last few weeks: its id, the name it shows and the key your paper orders are sent with to rxn.gg. The Demo path’s own memory is kept here too: which of its five steps you took or skipped, whether you folded or closed it, and the three lines of your plan (why you enter, where you are wrong, where you take).'],
                ['Daily Call', '`rxn.daily.*`', 'If you answer Daily Call: the key your answers and your streak are sent with to rxn.gg, and the wallet it belongs to once you signed in with one. Nothing else; no trade.'],
                ['Hyperliquid’s referral step', '`rxn.hlref.*`', 'If you answer the step that offers Hyperliquid’s referral discount: for each wallet, whether you chose “Not now”, set the code or Hyperliquid refused it, so the step is asked once. Nothing else; no signature, no trade.'],
                ['Missions', '`rxn.missions.*`', 'If you sign in to missions: the key your Verify requests are sent with to rxn.gg, and the wallet it belongs to. Nothing else; no trade.'],
                ['Leagues', '`rxn.league.*`', 'If you join a league: the key of your Practice league place, the key of your live league place and its wallet, and which Demo trades this browser has already sent. Nothing else; no trade.'],
                ['Settings and layout', '`rxn.settings.*`, `rxn.view.*`, `rxn.lock.*`, `rxn.desk.*`, `rxn.prodom.*`, `rxn.chart.*`, `rxn.windows.*`, `rxn.book.*`', 'Your choices: confirmations, sounds, number format, chart look, the layout of the terminal and windows, pro order book themes, hotkeys, signal levels, desk network route and optional cross-device desk sync key (sent to our server only if you sign to sync your desk across devices), whether a window opened beside the terminal follows its market, the order book’s tab.'],
                ['Markets', '`rxn.favourites.*`, `rxn.picker.*`, `rxn.predictions.*`, `rxn.screener.*`, `rxn.listings.*`, `rxn.spot.*`, `rxn.alerts.*`', 'Favourites, the market picker’s sort, tab, columns and window size, saved predictions, the odds radar’s alert line and the gaps it has already told you about, the screener’s recent history, new listings already seen, the spot market’s list of pairs as this device last read it, price alerts set in this tab.'],
                ['Visit count (first steps)', '`rxn.first.*`', 'Which first steps this browser has already reported to the site’s own visit count (first visit, terminal opened, wallet connected, trading approved, money on the account — yes or no, never the amount — first order, first trade), whether site data was already there when it was first seen, and the day of its last visit (UTC), so each step is counted once per browser and a return once a day. No identifier, address or amount. Only the step’s name is sent to us, added to a daily total. Not kept, and nothing sent, when your browser sends Global Privacy Control or Do Not Track. The steps of the Demo path are reported the same way, each once: the path seen, each of its five steps done, and whether it was finished or closed.'],
                ['Trader journal', '`rxn.journal.*`', 'Your own notes on your trades — a line, reasons, tags, a mark, what to remember, levels you drew on a trade’s chart — and what each trade you opened from the ticket had at the moment you sent it — your plan, if you made one, the trend, the price and the hour’s funding — by wallet; your Demo trades’ notes; in this browser’s IndexedDB (`rxn-journal`), your Demo trades’ bars, the funding payments the journal read from Hyperliquid for the last six accounts looked at, so the next visit reads only what is left, and the one-second bars the trading page heard while a position of under 15 minutes was open, at most 40 trades and 1.5 MB, the oldest going first; a device key per wallet if you chose to keep your notes on all your devices; and, in this tab’s sessionStorage only, the public market data the journal already read from Hyperliquid, so a reload does not read it again. Sent to our server only if you sign to keep your notes on all your devices (see the [Privacy Policy](/privacy#collect)); Demo never.'],
                ['Campaign tag (attribution)', '`rxn.ref.*`', 'Where you came from: the tag of the link (a place, such as a post on X or the Telegram bot — never a person) and the steps taken since; forgotten after 30 days. While the site’s count of places is on, also a partner link’s code, the day of your first trade (no amount, no time of day) and, for a first visit without a tag, the kind of place instead (typed, a search engine, the site’s blog, a competition page, or the kind of website that linked here — never its address); then only counts per place and step are sent to us, without any identifier. When your browser sends Global Privacy Control or Do Not Track, nothing is sent, and only the link’s tag and five basic steps (visit, terminal, wallet, ready to trade, a position) are kept.'],
                ['Referrals (attribution) and sharing', '`rxn.partner.*`, `rxn.share.*`, `rxn.replay.*`, `rxn.stream.*`', 'The partner link you came with (30 days, also set when you open a partner’s shared card), your own partner link, the delete keys of cards and trade replays you shared, the key of your stream overlay link, and your notes for the next card.'],
                ['This visit and offline use', 'sessionStorage `rxn.app.*`, `rxn.window.*`, `rxn.hl.*`; Cache Storage', 'Whether this tab is the Android app or a window you detached; the pages and fonts the site keeps so it opens without a connection; Hyperliquid’s public market lists read in the last minutes and how much of Hyperliquid’s request limit this tab used, so a reload or another tab does not ask again.'],
                ['Notifications', '`rxn.notify.*`', 'Which kinds of notification go to the terminal, push and Telegram, and the Telegram chat you linked from the notifications screen: its address and a settings key that reads what that chat gets — and, when you linked with your wallet’s signature, changes it. The key is sent to us only for those settings; our server keeps a record of it (a hash of the key and the kinds of notification you chose) for 400 days after its last use.'],
                ['Points', '`rxn.me.*`, `rxn.points.*`', 'The address whose points you looked up.'],
              ],
              aiRows: [
                ['RXN Assistant', 'IndexedDB `rxn-ai`', 'Your conversation with the Assistant, so it is still there when you come back; deleted after 30 days without a new message. Sent to us only with your next question.'],
              ],
            },
          },
        ],
      },
      {
        id: 'third',
        title: 'Third parties',
        blocks: [
          'rxn.gg loads no third-party scripts on its regular pages. If you connect a wallet through WalletConnect, the WalletConnect software stores its own pairing data in your browser to keep the connection; if you connect a Seeker wallet through Seeker Connect, Solana Mobile’s software stores its own authorization the same way. Before a prediction-market sign-in when AGG requires it, a separate window may run Cloudflare Turnstile, a bot check, which can use its own cookies or similar technology under Cloudflare’s policy. Your wallet extension or app stores its own data under its own policy.',
        ],
      },
      {
        id: 'consent',
        title: 'Consent',
        blocks: [
          'Most of the cookies and storage above are strictly necessary for the service you ask for, or remember a choice you made, and need no consent: your language, the prediction session, the admin session, the RXN key, your wallet connection, practice, settings, layout and markets.',
          'Four are not strictly necessary: `rxn_trader`, `rxn.ref.*` and `rxn.partner.*` credit campaigns and partners with the visits and trades they bring, and `rxn.first.*` lets the site’s own visit count count a new visitor’s first steps once. None of them contains your name, your wallet address or an ID that identifies you, and none is used for advertising or to follow you across sites. You can remove them at any time by clearing the site’s data (see [How to control them](#control)).',
          'The visit count keeps only `rxn.first.*` in your browser; Global Privacy Control or Do Not Track turns the count off, and then nothing is kept for it. They turn the count of places off too: nothing is sent, and `rxn.ref.*` keeps only the tag of a link you came by and its five basic steps.',
        ],
        aiBlocks: [
          'RXN Assistant’s sign-in cookies and its conversation in your browser are strictly necessary too: they exist only once you use it.',
        ],
      },
      {
        id: 'control',
        title: 'How to control them',
        blocks: ['You can delete cookies and site data at any time in your browser’s settings (usually under Privacy → Site data), or block them for rxn.gg. If you do, the site forgets your language, settings, demo account and wallet connection, and you will need to turn the RXN key on again. Turning on Global Privacy Control or Do Not Track stops the visit count and the count of places.'],
      },
      {
        id: 'changes',
        title: 'Changes',
        blocks: ['If we add or change a cookie or a storage key, we update this page and its “Last updated” date first.'],
      },
    ],
  },

  // ----------------------------------------------------------------------------------------------------------- Restricted
  restricted: {
    title: 'Restricted Jurisdictions',
    lead: 'Where RXN may not be used, and why. The venues reached through RXN set rules of their own, which also apply.',
    points: [
      'You may not use RXN if you are in, a resident of, or incorporated in a jurisdiction listed below, or if you are a **sanctioned person**.',
      'The **United States** (with its territories) and **Ontario** are excluded from the whole Interface; perps, other derivatives and prediction markets are not offered in the rest of **Canada** or in the **United Kingdom**.',
      'Hyperliquid, AGG, each prediction venue and Relay have **their own lists**; you must meet each one you use: [Venues and prediction markets](#predictions).',
      'Using a VPN or any other way to hide where you are is a breach of the [Terms](/terms#prohibited). By using RXN you confirm that none of this applies to you.',
    ],
    sections: [
      {
        id: 'who',
        title: 'Who may not use RXN',
        blocks: [
          'You may not access or use the Interface, and you may not trade through it, if:',
          {
            list: [
              'you are located in, ordinarily resident in, or a citizen of a jurisdiction listed in [Sanctioned jurisdictions](#sanctioned), or a company incorporated or operating there;',
              'you are located in, resident in, or incorporated in a jurisdiction listed in [Excluded jurisdictions](#everywhere), for the part of the Interface it excludes;',
              'you are located in, resident in, or incorporated in a jurisdiction listed in [Venues and prediction markets](#predictions) for the venue you would use;',
              'you are a Sanctioned Person as defined in the [Terms](/terms#eligibility), or act for one; or',
              'your use would breach the law that applies to you.',
            ],
          },
        ],
      },
      {
        id: 'sanctioned',
        title: 'Sanctioned jurisdictions',
        blocks: [
          'Countries and regions under sanctions of the United Nations, the United States (OFAC), the European Union or the United Kingdom, or excluded on that ground by the venues RXN connects to, including:',
          {
            list: [
              'Cuba',
              'Iran',
              'North Korea (DPRK)',
              'Syria',
              'the Russian-occupied regions of Ukraine: Crimea and Sevastopol, the so-called Donetsk and Luhansk People’s Republics, and the occupied parts of the Zaporizhzhia and Kherson regions',
              'Russia and Belarus, to the extent sanctions apply to you or to the service — including the European Union’s prohibition of crypto-asset wallet, account and custody services for their nationals and residents',
              'any other country or region that becomes subject to comprehensive sanctions',
            ],
          },
          'Sanctions also restrict particular people, entities and activities in other countries — for example in Myanmar and Venezuela. If such sanctions apply to you, you may not use the Interface.',
          'RXN checks the wallet address used to trade on Hyperliquid against a copy of the U.S. OFAC sanctions list that we update from time to time, and does not serve an address on it. This check does not cover every list or every feature and is no guarantee: you remain responsible for your own eligibility.',
        ],
      },
      {
        id: 'everywhere',
        title: 'Excluded jurisdictions',
        blocks: [
          {
            table: {
              head: ['Jurisdiction', 'What is excluded'],
              rows: [
                ['The United States of America and its territories (Puerto Rico, Guam, the U.S. Virgin Islands, American Samoa and the Northern Mariana Islands)', 'The whole Interface.'],
                ['Ontario, Canada', 'The whole Interface.'],
                ['The rest of Canada', 'Perpetual futures and other derivatives, and prediction markets.'],
                ['The United Kingdom', 'Perpetual futures and other derivatives, and prediction markets.'],
              ],
            },
          },
        ],
      },
      {
        id: 'predictions',
        also: ['venues'],
        title: 'Venues and prediction markets',
        blocks: [
          'Each venue reached through RXN decides who may use it, and its exclusions apply to you when you use it through RXN. Every trade on RXN is executed on Hyperliquid and every prediction on another venue goes through AGG, so their lists apply to almost the whole Interface; RXN’s own row closes every prediction. Each line names its source, and a venue’s source carries the day RXN checked it there. A venue’s line without a date only points to its own list or terms, which RXN has not checked: read them before you use that venue.',
          { drawn: 'predictions' },
          'Relay (bridge, swaps and deposits) has its own list in the [Relay terms](https://relay.link/terms); you must meet it too.',
        ],
      },
      {
        id: 'vpn',
        title: 'No circumvention',
        blocks: ['You may not use a VPN, proxy, another person’s account or wallet, or any other means to make it appear that you are somewhere else, or to get around any restriction on this page.'],
      },
      {
        id: 'measures',
        title: 'What we do',
        blocks: ['We may block or limit access from particular places, wallets or networks, ask you to confirm where you are, and end access when we believe these restrictions apply — without notice. Not being blocked does not mean you are allowed to use RXN: you remain solely responsible for complying with this page and with your local law, and any use in breach of it is at your own risk.'],
      },
      {
        id: 'changes',
        title: 'Changes',
        blocks: ['This list may change at any time, in particular when sanctions or the venues’ terms change. The version on this page applies.'],
      },
    ],
  },

  // ----------------------------------------------------------------------------------------------------------- Disclaimer
  disclaimer: {
    title: 'Disclaimer',
    lead: 'Nothing on rxn.gg is financial, investment, legal or tax advice. What that means for the things you read and see here.',
    points: [
      '**No advice.** RXN shows data and tools; it does not tell you what to buy or sell, and nothing it says is a recommendation.',
      '**No promises.** Past results — on leaderboards, PnL cards, agent pages or in articles — do not predict future results.',
      '**No endorsement.** A market being available in RXN does not mean we endorse it, its asset, its issuer or its deployer.',
    ],
    sections: [
      {
        id: 'advice',
        title: 'Not advice',
        blocks: ['Everything in the Interface and in RXN’s channels — including prices, charts, market pages, calculators, Guard levels, screeners, leaderboards, agent statistics, the blog, posts on X and Telegram, messages from the bot and anything said by our team — is general information only. It is not financial, investment, trading, legal, accounting or tax advice, nor a personal recommendation, solicitation or offer to buy, sell or hold any asset or to use any strategy. Consider your own circumstances and, if needed, get advice from an independent licensed professional before you trade.'],
      },
      {
        id: 'information',
        title: 'Information may be wrong',
        blocks: ['Market data comes from Hyperliquid, AGG, Relay and other sources and may be delayed, incomplete or inaccurate. We do not guarantee the accuracy, completeness or timeliness of any information in the Interface and do not have to update it. Check important information at its source before you rely on it.'],
      },
      {
        id: 'content',
        title: 'Articles, posts and automated content',
        blocks: ['RXN’s blog, posts and cards describe markets and events, and some of them are drafted with the help of software, including AI models, from public market data, and approved by a person before they are published. They can still contain errors, and they reflect the situation at the time of writing. They are not a recommendation to trade, and any figure in them may have changed.'],
      },
      {
        id: 'assistant',
        ai: true,
        title: 'RXN Assistant',
        blocks: [
          'RXN Assistant is an AI tool, labelled “AI” where it appears. Its answers, ticket cards and checks are general information computed from market data and from your own words; they are not advice or a personal recommendation, and it does not pick trades for you — asked what to buy, it is built to show the same screener figures it shows everyone, or to say that it does not pick trades. A ticket it prepares is the trade you described, sized by RXN’s code; whether to place it is your decision alone.',
        ],
      },
      {
        id: 'performance',
        title: 'Past performance',
        blocks: ['Leaderboards, PnL and share cards, agent results, backtests, demo results and examples show what happened in the past or in a simulation. They are not a reliable indicator of future results and may leave out fees, funding, slippage or losses.'],
      },
      {
        id: 'endorsement',
        title: 'No endorsement',
        blocks: ['Markets in RXN are created by Hyperliquid, by third-party HIP-3 deployers and by prediction venues, not by RXN. Their availability in the Interface is not an endorsement of the market, the asset, the deployer or the venue. Names, logos and tickers of companies, indices and other assets identify what a market references; those companies are not affiliated with RXN and do not endorse it.'],
      },
      {
        id: 'forward',
        title: 'Forward-looking statements',
        blocks: ['Anything we say about future features, seasons, points or rewards is a plan that may change or never happen. It is not a promise and should not be a reason to trade.'],
      },
      {
        id: 'no-offer',
        title: 'No offer where unlawful',
        blocks: ['Nothing in the Interface is an offer or solicitation in any jurisdiction where it would be unlawful, or to any person to whom it would be unlawful to make it. See [Restricted Jurisdictions](/restricted).'],
      },
    ],
  },

  // -------------------------------------------------------------------------------------------------------------- Contact
  contact: {
    title: 'Contact',
    lead: 'How to reach the RXN team — for help, partnerships, press, security reports and privacy requests.',
    points: [
      'Email [{email}](mailto:{email}) — for anything, and for everything that needs a record.',
      'Quick questions: the RXN chat on Telegram [{chatName}]({chat}). News: our Telegram channel [{channelName}]({channel}) and X [{xName}]({x}).',
      '**We will never ask for your seed phrase or private key, or ask you to send funds.** Anyone who does is not RXN.',
    ],
    sections: [
      {
        id: 'support',
        title: 'Help and support',
        blocks: ['Write to [{email}](mailto:{email}) or ask in the RXN chat on Telegram [{chatName}]({chat}). Tell us your wallet address (never your key), what you did, what you expected and what happened, and add screenshots if you can. Remember that RXN cannot move, reverse or recover your funds: for anything executed on Hyperliquid or another venue, we can explain what happened, but the venue’s rules decide the outcome. The [Docs](/docs) explain how RXN works.'],
      },
      {
        id: 'partners',
        title: 'Partners and business',
        blocks: ['For partnerships, integrations, market listings, the referral and ambassador programme, and agents: [{email}](mailto:{email}) with “Partners” in the subject. See also [Referrals](/referrals).'],
      },
      {
        id: 'press',
        title: 'Press and investors',
        blocks: ['Journalists, analysts and investors: [{email}](mailto:{email}) with “Press” or “Investors” in the subject. Live figures about RXN — volume, fees, markets — are on rxn.gg and in public Hyperliquid data.'],
      },
      {
        id: 'security',
        title: 'Security reports',
        blocks: [
          'If you find a vulnerability in RXN, email [{email}](mailto:{email}) with “Security” in the subject and enough detail for us to reproduce it. Please give us a reasonable time to fix it before you disclose it publicly, do not access or change other people’s data or funds, do not disrupt the service, and test only against your own wallet and with small amounts. We will not take legal action against research carried out in good faith under these rules. This does not authorise testing of Hyperliquid, AGG, Relay or any other third party, whose own rules apply.',
        ],
      },
      {
        id: 'privacy',
        title: 'Privacy requests',
        blocks: ['To exercise your rights under the [Privacy Policy](/privacy#rights), write to [{email}](mailto:{email}) with “Privacy” in the subject. We may ask you to sign a message with your wallet to show that an address is yours.'],
      },
      {
        id: 'legal',
        title: 'Legal notices',
        blocks: ['Formal legal notices to RXN: by email to [{email}](mailto:{email}) with “Legal notice” in the subject.'],
      },
      {
        id: 'official',
        title: 'Official channels',
        blocks: [
          'RXN’s only website is **rxn.gg**. Our only accounts are those linked from it: X [{xName}]({x}), the Telegram channel [{channelName}]({channel}), the chat [{chatName}]({chat}) and the RXN bot linked on rxn.gg/apps. Check the address before you connect a wallet or sign anything, and report impersonation to [{email}](mailto:{email}).',
        ],
      },
    ],
  },
};

export default en;
