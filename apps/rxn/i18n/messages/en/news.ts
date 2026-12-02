/**
 * Words of rxn.gg/news: the list, the sections, an article's frame, the author, how the desk works and its
 * method, written whole by the server (lib/news/pages.ts). An article's own words are its file's (content/news), and
 * its translations' (content/news/<lang>/). The titles and descriptions for search are `meta`; English's are the same
 * as `lib/site.ts` PAGES (a test keeps them so).
 */
const news = {
  skip: 'Skip to content',
  blog: 'Blog',
  sub: 'Lessons, markets and what we build. Every figure read from the data.',
  howWeWork: 'How we work',
  methodology: 'Methodology',
  rss: 'RSS',
  sections: 'Sections',
  all: 'All',
  empty: {
    title: 'The first stories are coming.',
    text: 'Market data, checked and approved before it goes live.',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: 'News', line: 'What just happened on Hyperliquid’s markets, in numbers.' },
    learn: { name: 'Learn', line: 'How RXN and perps work: fees, orders, risk and the terminal, explained plainly.' },
    'stocks-indices': { name: 'Stocks & indices', line: 'Stock and index perps on Hyperliquid: earnings, filings and trading while the exchanges are shut.' },
    crypto: { name: 'Crypto', line: 'Bitcoin, Ether and the rest of crypto on Hyperliquid, in numbers.' },
    'commodities-fx': { name: 'Gold, oil & FX', line: 'Gold, silver, oil and currencies as perps on Hyperliquid, in numbers.' },
    predictions: { name: 'Predictions', line: 'Prediction markets on RXN and Hyperliquid: what they are, how they settle, what traded.' },
    'rxn-updates': { name: 'RXN updates', line: 'What is new in the RXN terminal, and how it works.' },
  },
  categoryEmpty: {
    title: 'No articles in this section yet.',
    text: 'Each one is approved by a person before it goes live.',
  },
  chip: {
    draft: 'Draft · not approved',
    sample: 'Sample · not on rxn.gg',
    corrected: 'Corrected',
    english: 'In English',
  },
  // {when}: a day and a time, «2 Nov 2026, 10:00 UTC».
  published: 'Published {when}',
  notPublished: 'Not published',
  updated: 'Updated {when}',
  seeCorrections: 'See corrections',
  corrections: 'Corrections',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: 'Trade {ticker} on RXN',
  tradeAny: 'Trade on RXN',
  made: {
    guide: 'Every figure is one rxn.gg/docs states, checked by code.',
    data: 'Drafted from the data. Every number checked by code.',
    approved: 'Approved by a person before publication.',
    notApproved: 'Not yet approved by a person.',
  },
  sources: 'Sources',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '{n} min read',
  onThisPage: 'On this page',
  keepLearning: 'Keep learning',
  startHere: 'Start here',
  startHereLine: 'Step by step, on real screens of the terminal.',
  latest: 'Latest',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «Українська».
  translated: 'Translated from English. Every number is the original’s, checked by code.',
  readEnglish: 'Read in English',
  untranslated: 'This article is not yet translated into {language}. Here it is in English.',
  breadcrumb: 'Breadcrumb',
  author: {
    line: 'Hyperliquid markets in numbers. Drafted by a model, every number checked by code, every article approved by a person.',
    articles: 'Articles',
    none: 'No articles yet.',
    noneText: 'Each one is approved by a person before it goes live.',
  },
  steps: {
    title: 'How it works',
    read: 'Read',
    readText: 'Code reads Hyperliquid’s public data. No model guesses a number.',
    draft: 'Draft',
    draftText: 'A model writes the text from those numbers, in English, and translates it into the site’s languages.',
    check: 'Check',
    checkText: 'Code matches every number in the text and in each translation to the data, and the words to our rules.',
    approve: 'Approve',
    approveText: 'A person reads the English article and approves it. Nothing goes live without that.',
  },
  how: {
    sub: 'A model drafts. Code checks every number. A person approves every article.',
    rules: 'Our rules',
    rule1: 'Facts and numbers, with their source and time in UTC.',
    rule2: 'No forecasts, no advice, no promises of returns.',
    rule3: 'Other outlets’ stories are not reprinted: a fact, a number, a link to the first source.',
    rule4: 'Corrections stand on the article, dated, at the top and the bottom.',
    model: 'What the model does and doesn’t do',
    model1: 'The model writes sentences around numbers that code has already read. It has no say in what a number is: if the text holds a number that is not in the article’s data, the article stops before a person sees it.',
    model2: 'A person reads every article before it goes live and can change or drop it. Nothing is published automatically.',
    languages: 'Other languages',
    languages1: 'Each article is written in English and translated into the site’s other languages after a person approves it. Code checks that every number, ticker and link of a translation is the original’s; one that does not pass is not shown, and the page gives the English text instead.',
    mistakes: 'Mistakes',
    mistakes1: 'If we get something wrong, we fix it and say so on the article: what changed and when. The date of the change shows beside the date of publication.',
  },
  method: {
    sub: 'Where our numbers come from, and how we round them.',
    data: 'The data',
    source: 'Source.',
    sourceText: 'Hyperliquid’s public API: markets, prices, candles, funding and open interest.',
    time: 'Time.',
    timeText: 'UTC. A day runs from 00:00 to 24:00 UTC; a weekend is Saturday and Sunday, UTC.',
    volume: 'Volume.',
    volumeText: 'Notional, in US dollars. Where we estimate it from candles, the article says so.',
    rounding: 'Rounding.',
    roundingText: 'Two or three significant figures. Each number of an article is kept in its data beside its source, and code checks the text against it.',
    weekend: 'Weekend and holiday prices',
    weekendText: 'HIP-3 markets trade around the clock, also when the exchanges that list their underlying assets are closed. Weekend prices come from the order book until the open, so they can move away from where the underlying opens.',
    dont: 'What we don’t do',
    dontText: 'We don’t forecast prices or tell anyone what to trade. A number on rxn.gg/news describes what happened on Hyperliquid, at the time it states.',
  },
  lost: {
    title: 'Not here',
    text: 'This story isn’t on rxn.gg.',
    all: 'All posts',
  },
  unavailable: {
    title: 'Back soon',
    text: 'The blog is not available right now.',
    open: 'Open the terminal',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'RXN Blog | Hyperliquid markets in numbers', description: 'Data stories on Hyperliquid markets: HIP-3 stocks, indices and commodities, funding, listings and weekends. Every number read from the data.' },
    howWeWork: { title: 'How we work | RXN Blog', description: 'How the RXN Blog is made: a model drafts from Hyperliquid data, code checks every number, and a person approves every article.' },
    methodology: { title: 'Methodology | RXN Blog', description: 'Where the numbers of the RXN Blog come from: Hyperliquid’s public API, UTC days, notional volume, rounding and weekend prices.' },
    author: { title: 'RXN Data Desk | RXN Blog', description: 'RXN Data Desk writes Hyperliquid markets in numbers: drafted by a model, every number checked by code, approved by a person.' },
    category: '{name} | RXN Blog',
    article: '{title} | RXN Blog',
    lost: 'Not found | RXN Blog',
    lostText: 'This page is not on rxn.gg.',
    unavailable: 'Unavailable | RXN Blog',
    previewAlt: 'RXN — Every market. One terminal. Crypto, stocks, indices, pre-IPO, gold, oil and FX. Perps 24/7, built on Hyperliquid.',
  },
};

export default news;
