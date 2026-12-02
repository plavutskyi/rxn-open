/**
 * An order book's question before an order («Ask before each order»): what waits for the person's yes remembers
 * the mode it was asked in — Demo's paper account or the live one. Asked in Demo, then switched to Live: the question is
 * gone, and a yes that still comes (Enter, the button) sends nothing — never a real order from a paper question.
 */
export type AskedIn = Readonly<{ demo: boolean }>;

/** Whether a yes still sends: only in the mode its question was asked in. */
export const yesStands = (asked: AskedIn | null, demo: boolean): boolean => asked !== null && asked.demo === demo;

/** What still waits once the mode is what it is now: a question asked in the other mode is dropped. */
export const keptOver = <P extends AskedIn>(asked: P | null, demo: boolean): P | null => (asked !== null && asked.demo !== demo ? null : asked);

/**
 * A chart's question remembers the market it was asked on as well: a chart window keeps its hand while its
 * colour moves it to another market, so «Buy 0.32 ETH at market», asked, then the colour moved to BTC, and Place pressed,
 * would buy 0.32 BTC. The question is dropped when the market moves, and a yes that still comes sends nothing.
 */
export type AskedOn = AskedIn & Readonly<{ target: string }>;

/** Whether a chart's yes still sends: in the mode and on the market its question was asked in. */
export const yesStandsOn = (asked: AskedOn | null, demo: boolean, target: string): boolean => yesStands(asked, demo) && asked !== null && asked.target === target;

/** What still waits once the mode and the market are what they are now. */
export const keptOn = <P extends AskedOn>(asked: P | null, demo: boolean, target: string): P | null => (asked !== null && (asked.demo !== demo || asked.target !== target) ? null : asked);
