/**
 * Words of rxn.gg/learn: the lessons of the blog in the order a newcomer climbs them, written whole by the server
 * (lib/news/learn.ts), and the mark an article carries while the feature it teaches is not switched on. A lesson's own
 * words are its article's. The title and description for search are `meta`; English's are the same as `lib/site.ts`
 * PAGES.learn (a test keeps them so).
 */
const learn = {
  title: 'Learn RXN',
  sub: 'Short lessons on real screens of the terminal. Start at your level.',
  levels: 'Levels',
  // {n}: a level's place on the way, from 1.
  step: 'Level {n}',
  // The five levels (lib/news/article.ts LEVELS): a name, and one line under it.
  level: {
    look: { name: 'Look around', line: 'No wallet needed: read a market, its order book and what a trade costs.' },
    demo: { name: 'Demo', line: 'Play money on live prices. Try every button first.' },
    'first-trade': { name: 'First trade with a stop', line: 'A stop on every position: first in Demo, then with your own wallet and a deposit.' },
    plan: { name: 'A plan', line: 'Decide before you click: size, exits and alerts.' },
    bots: { name: 'Bots and agents', line: 'Automation inside a budget you sign.' },
  },
  // {n}: whole minutes a lesson takes to read.
  minutes: '{n} min',
  // Where a lesson's steps are done.
  device: {
    both: 'Phone and computer',
    desktop: 'On a computer',
    phone: 'On a phone',
  },
  try: {
    title: 'Try it in Demo',
    text: 'Play money, live prices, no wallet.',
    button: 'Open Demo',
  },
  blog: 'All articles',
  empty: {
    title: 'The first lessons are coming.',
    text: 'Each one is approved by a person before it goes live.',
  },
  // The blog's «Start here» leads to rxn.gg/learn.
  all: 'All lessons',
  // The end of a lesson: the next one in rxn.gg/learn's order.
  next: 'Next lesson',
  // Under a lesson's step whose way differs on a phone: the link to the phone's frame (the step itself shows the web version).
  frame: {
    phone: 'On a phone',
  },
  // An article whose feature is not switched on on this site: its own address stays, with this mark at the top.
  off: {
    title: 'Not switched on yet',
    text: 'The feature this lesson is about is not switched on at rxn.gg yet. The steps show how it works; it appears in the terminal once it is on.',
  },
  meta: {
    title: 'Learn RXN | Step-by-step lessons on real screens',
    description: 'Lessons on the RXN terminal for Hyperliquid perps, level by level: a first look, Demo, a first trade with a stop, a plan, then bots and agents.',
  },
};

export default learn;
