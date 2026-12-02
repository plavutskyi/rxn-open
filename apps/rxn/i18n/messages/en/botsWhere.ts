/**
 * Where a bot runs now: one line on a bot's page, and the tray of the RXN desktop app while the
 * terminal is closed and its bots run on. English, the source. No technical words: a person reads where, not how.
 * `{n}` — how many bots run.
 */
const botsWhere = {
  /** One line on a bot's page: where it runs now — in the desktop app, in this tab, in this window, or in another. */
  app: 'Runs in the RXN app on this computer, also with its window closed, while RXN stays on a trading page.',
  tab: 'Runs while this tab is open.',
  window: 'Runs while this window is open.',
  elsewhere: 'Runs in another tab or window.',
  /** The tray of the RXN app while its terminal is closed and the bots run on: its menu, its tooltip, the note when it goes there. */
  trayOpen: 'Open RXN',
  trayStopAll: 'Stop all bots',
  trayQuit: 'Quit RXN',
  trayRunning: 'RXN · {n, plural, one {# bot running} other {# bots running}}',
  awayTitle: 'Your bots keep running',
  awayBody: 'RXN runs them while your computer is on. Open or quit RXN from its icon by the clock.',
  /** «Stop all» on rxn.gg/autopilot, said exactly: every bot of this page, and only the TWAPs RXN started here. */
  stopAllNote: 'Stops every bot now — autopilot runs, copies, grids and chases — and cancels their orders on Hyperliquid, and the TWAPs you started in RXN in this browser or app. A TWAP started anywhere else keeps running. Stops on open positions stay until you close them.',
  stopAllNoteShadow: 'Stops every live bot now — autopilot runs, copies, grids and chases — and cancels their orders on Hyperliquid, and the TWAPs you started in RXN in this browser or app. A TWAP started anywhere else keeps running. Stops on open positions stay until you close them. Bots in shadow go on: stop each on its own card.',
  /** «Stop all» in one line on rxn.gg/autopilot; its whole note behind «details». */
  stopAllLine: 'Stops every bot and cancels its orders. Stops on open positions stay.',
  stopAllLineShadow: 'Stops every live bot and cancels its orders. Bots in shadow go on.',
  details: 'Details',
  /** What «Stop all» could not stop — said under it, and in the corner: each bot by its market, then the line. */
  leftGrid: '{coin} grid',
  leftChase: '{coin} chase',
  leftTwaps: '{n, plural, one {# TWAP} other {# TWAPs}} started in RXN',
  leftTwapsUnread: 'the TWAPs started in RXN (Hyperliquid did not list them)',
  stopLeft: 'Not stopped yet: {what}. They may still be running — press Stop all again, or stop them in the terminal.',
};

export default botsWhere;
