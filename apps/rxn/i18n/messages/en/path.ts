/**
 * The newcomer's path in Demo: five short steps, each a title, one action and one line of why — on a desk a
 * compact card above the ticket, on a phone a sheet in the book's room. Rides only in a build that has it (`RXN_PATH`).
 */
const path = {
  // The region's name for a screen reader.
  label: 'Demo path',
  // «1 of 5» over the step's title; the same for a screen reader.
  of: '{n} of {total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Step {n} of {total}: {title}',
  close: 'Close the Demo path for good',
  fold: 'Fold the Demo path',
  // The folded line: «Demo path · 2 of 5 · Your stop».
  folded: 'Demo path',
  skip: 'Skip',
  // Read after a step's word on the row of five.
  done: 'done',
  skipped: 'skipped',
  // The row of five: one short word a step.
  steps: {
    trade: 'Trade',
    stop: 'Stop',
    exit: 'Exit',
    plan: 'Plan',
    bot: 'Bot',
  },
  trade: {
    title: 'Your first trade',
    do: 'Pick an amount, then Long or Short.',
    why: 'Before you tap, the ticket shows the most you can lose and what you pay.',
    go: 'Open the ticket',
    // A short tag beside the part of the terminal the step is about.
    glow: 'Read before you tap',
  },
  stop: {
    title: 'Don’t let a loss grow',
    do: 'Set a stop on your position.',
    why: 'It caps the loss near your price; in a fast market it can fill a little worse.',
    // {price}: the stop the position has now.
    at: 'Your position closes at {price}.',
    // No open position in Demo yet.
    none: 'Open a trade first: step 1.',
    go: 'Set the stop',
    // The stop already on the position: the same button, to move it.
    change: 'Change the stop',
    glow: 'Your stop',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Your position',
  },
  exit: {
    title: 'Getting out',
    do: 'Close half, then the rest — on your position.',
    why: 'Closing half fixes part of the result; the rest stays open.',
    go: 'Open my position',
    glow: 'Close half or all',
  },
  plan: {
    title: 'Your own plan',
    do: 'Three lines before the next trade.',
    why: 'Decide where you’re wrong before the market tests you.',
    lights: 'Price moved',
    // Behind the lights' «i»: what they are, plainly not a forecast.
    lightsAbout: 'Where the price went over 1 hour, 4 hours and a day. What it did, not a forecast.',
    frame: '{frame, select, 1h {1h} 4h {4h} other {1d}}',
    // After the frame, for a screen reader: «1h up».
    way: '{way, select, up {up} down {down} flat {sideways} other {not read}}',
    side: 'Side',
    long: 'Long',
    short: 'Short',
    whyLabel: 'Why I enter',
    whys: {
      trend: 'Trend',
      level: 'Level',
      news: 'News',
      other: 'Other',
    },
    wrong: 'Where I’m wrong',
    take: 'Where I take',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Guard closes at market here; a jump can fill past.',
    keep: 'Keep the plan',
    // The plan kept, and set on the open position as its stop and take.
    kept: 'Plan kept. Stop and take are on your position.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'Plan kept. The stop is on your position.',
    keptNoPosition: 'Plan kept. Your next trade can use it.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'This browser didn’t keep the plan: it holds for this visit only.',
    notKeptOnPosition: 'Stop and take are on your position, but this browser didn’t keep the plan.',
    notKeptOnPositionStop: 'The stop is on your position, but this browser didn’t keep the plan.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Prices moved to the market’s step. Check them and press again.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'Next',
    change: 'Change',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'If the stop is hit, the position loses about {usd}, fees included.',
    lossShare: 'If the stop is hit, a trade loses about {pct} of its size, fees included.',
    problems: {
      price: 'Waiting for the price…',
      wrong: 'Put the stop below the price for a long, above it for a short.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard closes the position before this stop. Put your stop closer to the price.',
      take: 'Put the take above the price for a long, below it for a short.',
    },
  },
  bot: {
    title: 'Hand it to a bot',
    do: 'Start a bot in Demo.',
    // With a plan kept and a bot from one sentence offered: that sentence carries the plan's stop and take.
    doPlanTake: 'One sentence hands your plan, stop and take, to a bot in Demo.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'One sentence hands your plan and its stop to a bot in Demo.',
    why: 'Bots run while RXN is open — on paper first.',
    sentence: 'Bot from one sentence',
    grid: 'Grid in the ticket',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Open Bots',
    // The sentence the bot is made from: the plan in words. {side}: Long or Short.
    say: '{side} {coin}, stop at {wrong}',
    sayTake: '{side} {coin}, stop at {wrong}, take at {take}',
    // The same, when the plan's reason is the trend.
    sayTrend: '{side} {coin} when the trend agrees, stop at {wrong}',
    sayTrendTake: '{side} {coin} when the trend agrees, stop at {wrong}, take at {take}',
    glow: 'Bots in Demo',
  },
  end: {
    title: 'Five of five',
    line: 'Ready for real money? Connect a wallet. Your Demo account stays.',
    wallet: 'Connect a wallet',
    learn: 'How a wallet works',
    finish: 'Finish',
  },
  // On a desk in Live, for a device that has never had a wallet: the way into the path.
  offer: {
    title: 'New to futures?',
    line: 'Five short steps in Demo, with {amount} of play money.',
    go: 'Start in Demo',
    close: 'Not now',
  },
};

export default path;
