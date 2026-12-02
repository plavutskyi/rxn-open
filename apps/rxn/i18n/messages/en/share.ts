/**
 * Words of share: English, the source. A PnL card of one trade — drawn in the browser as a picture, posted on X
 * with its own words, and kept on its own page rxn.gg/s/<id>. `{symbol}` and `{ticker}` are a market's name («BTC»,
 * «$BTC»); `{pct}`, `{usd}` and `{day}` are figures already written («+13.1%», «+$20.00», «3 Nov 2026»). Honest words
 * only: no promise of money, no «degen», no points or airdrops (`lib/share/card.ts` `BANNED` checks every word drawn).
 */
const share = {
  /** What the picture says. Words marked «capitals» are drawn in capitals: write them so. */
  card: {
    practice: 'Demo · no real money',
    tagline: 'Every market. One terminal.',
    // Capitals.
    side: '{side, select, long {LONG} other {SHORT}}',
    // Capitals.
    state: '{state, select, open {OPEN} liquidated {LIQUIDATED} other {CLOSED}}',
    // The figure's caption under the result: «Return · at the mark, after fees». Keep « · » between its parts.
    caption: '{practice, select, yes {Demo · } other {}}{basis, select, margin {Return} other {Return on size}} · {open, select, yes {at the mark, } other {}}{fees, select, after {after fees} other {before fees}}',
    // The figures under it (drawn in capitals).
    entry: 'Entry',
    mark: 'Mark',
    exit: 'Exit',
    move: 'Price move',
    openFor: 'Open for',
    held: 'Held',
    // The small line at the foot: where the figures come from, and the day.
    source: '{kind, select, practice {Demo account · live prices} open {Hyperliquid · at the mark} other {Hyperliquid fills}} · before funding · {day}',
    // Tags on the card's chart. Capitals.
    tagEntry: 'ENTRY',
    tagMark: 'MARK',
    tagExit: 'EXIT',
    tagTrade: 'THE TRADE',
    // Across a practice card, large and quiet. Capitals.
    stamp: 'DEMO',
  },
  /** The words of the post on X: what the trade did, what the percent is of and what it left out. No leverage, no hashtag. */
  post: {
    practice: 'Demo trade, no real money.',
    // `{usd}` only when the person shows dollars.
    result: '{pct} {basis, select, margin {return} other {on size}}{money, select, yes { ({usd})} other {}}',
    open: 'My {ticker} {side, select, long {long} other {short}} is {result} at the mark {fees, select, after {after fees} other {before fees}}.',
    liquidated: 'My {ticker} {side, select, long {long} other {short}} was liquidated: {result} {fees, select, after {after fees} other {before fees}}.',
    closed: 'Closed a {ticker} {side, select, long {long} other {short}}: {result} {fees, select, after {after fees} other {before fees}}.',
  },
  /** The card's own page, rxn.gg/s/<id>, and what X shows of it. */
  link: {
    // The page's title, as X writes it over the card: at most 70 characters.
    title: '{practice, select, yes {Demo · } other {}}{symbol} {side, select, long {long} other {short}}{liquidated, select, yes { liquidated} other {}} {pct} · RXN',
    // `{caption}` is the card's caption with its first « · » as a comma; `{money}` is « +$20.00.» or nothing.
    description: '{caption}.{money} {where}, before funding, {day}. {tagline}',
    where: '{kind, select, practice {Demo account, live prices, no real money} dex {Hyperliquid ({dex}, HIP-3)} other {Hyperliquid}}',
    // For a reader who cannot see the picture. `{money}` is «, +$20.00» or nothing.
    alt: 'RXN PnL card: {practice, select, yes {demo, } other {}}{symbol} {side, select, long {long} other {short}}, {state, select, open {open} liquidated {liquidated} other {closed}}, {pct} {basis, select, margin {return} other {on size}}{money}, {fees, select, after {after fees} other {before fees}}.',
    skip: 'Skip to content',
    side: '{side, select, long {Long} other {Short}}',
    state: '{state, select, open {Open} liquidated {Liquidated} other {Closed}}',
    name: '{symbol} {side, select, long {long} other {short}}',
    // Under the result: `{money}` is « · +$20.00» or nothing.
    caption: '{caption}{money} · before funding · {day}',
    trade: 'Trade {symbol} on RXN',
    notePractice: 'A demo trade: live prices, no real money.',
    noteLive: 'A card a trader drew in RXN from their own account.',
    noteRest: 'RXN shows it as they shared it and does not check it. Past results say nothing about the next trade.',
    drop: 'Delete this link',
    dropAsk: 'Delete this link? Its page and picture go from RXN. Posts already on X may keep showing the card for a few days.',
    dropped: 'Link deleted',
    droppedLine: 'This card is no longer on RXN.',
    dropFailed: 'Could not delete — try again',
    lostTitle: 'No card here',
    lostLine: 'This link was deleted, or never was.',
    lostGo: 'Open the terminal',
    lostPageTitle: 'No card here · RXN',
    lostDescription: 'This card is not on RXN.',
  },
  /** «Share» and its window in the terminal. */
  dialog: {
    share: 'Share',
    close: 'Close',
    about: 'About this card',
    // Behind «i», sentence by sentence; the window joins them with spaces.
    aboutDrawn: 'Drawn in your browser from your {practice, select, yes {demo journal} other {own fills}}. Post on X puts the wide card on a link of its own, rxn.gg/s/…, so X shows it with the post: only that picture and what it shows go to RXN, never your address. You can delete the link here or on its page; posts already on X may keep showing the card for a few days.',
    aboutPartner: 'The link carries your partner code, so traders who come by it are yours.',
    aboutAfterFees: 'The result counts the fees of the trade’s fills; funding is not in it.',
    aboutBeforeFees: 'The result is the position at the mark, before fees: its opening fills were not read.',
    aboutMargin: 'Return is the result over the most margin the trade held, at the lowest leverage seen on it.',
    aboutSize: 'No leverage was seen for this trade, so the result is over the most it held.',
    aboutName: 'The card never names you{partner, select, yes {, but your partner code is your public word} other {}}.',
    aboutPractice: 'A demo trade stays in this browser: no fill of it exists anywhere else.',
    aboutPublic: 'But Hyperliquid publishes RXN’s fills every day with their accounts, so while RXN is small a card can be matched to your address even with prices and dollars off; exact prices or dollars make that easy on any market. Post what you are happy to have tied to your account.',
    // The picture for a screen reader: «BTC long, closed: +13.1%, Return · after fees».
    picture: '{practice}{symbol} {side, select, long {long} other {short}}, {state}: {figure}, {caption}{money}',
    shape: 'Shape',
    prices: 'Prices',
    showUsd: 'Show $',
    // `{share}` is a percent: «20%».
    earn: 'Earn {share} of RXN’s fee from traders you bring',
    withCode: 'Your referral code {code} is in this link: traders who come by it are yours',
    postX: 'Post on X',
    making: 'Making link…',
    copyImage: 'Copy image',
    download: 'Download',
    copyLink: 'Copy link',
    deleteLink: 'Delete link',
    deleteAsk: 'Delete this link? Its page and picture go from RXN. Posts already on X may keep showing the card for a few days.',
    noPicture: 'The picture could not be made in this browser',
    copied: 'Image copied',
    opening: 'Opening X…',
    makingNote: 'Making your card’s link…',
    withPost: 'X shows your card with the post',
    linkReady: 'Your link is ready: tap Post on X',
    noLinkSheet: 'No link this time — Download the image and add it to your post',
    noLink: 'No link this time — Copy image or Download, then add it to your post',
    linkCopied: 'Link copied',
    linkDeleted: 'Link deleted. Posts already on X may show the card for a few days',
    notDeleted: 'The link could not be deleted — try again',
    noSheet: 'Sharing did not work here — use Download',
    saved: 'Saved',
    noCopy: 'Copy did not work here — use Download',
    thisCard: 'Post on X shows this card with your post',
    wideCard: 'Post on X shows the wide card with your post',
    public: 'Fills are public with their accounts: a card can be matched to yours{exact, select, yes {, easily with exact numbers} other {}}.',
  },
};

export default share;
