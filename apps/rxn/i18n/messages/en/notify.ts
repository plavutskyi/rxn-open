/**
 * The notifications screen: one place to choose what reaches you and where — the open terminal, push with RXN
 * closed, Telegram. Names, never sentences, for the rows and the columns; one short line under a row. Guard, Telegram and
 * RXN stay as they are in every language.
 */
const notify = {
  title: 'Notifications',
  lead: 'Choose what reaches you, and where.',
  close: 'Close',
  // The columns: where a notification goes.
  channels: { terminal: 'Terminal', push: 'Push', telegram: 'Telegram' },
  // A column's «i»: when it reaches you.
  when: { terminal: 'While RXN is open', push: 'With RXN closed, on this device', telegram: 'In RXN’s bot, anywhere' },
  // The rows: what is said.
  kinds: {
    price: 'Price alerts',
    liquidation: 'Liquidation risk',
    fills: 'Fills',
    funding: 'Funding against you',
    news: 'News on your markets',
    bots: 'Bots and agents',
  },
  // One quiet line under a row.
  hints: {
    price: 'Levels you set with the bell',
    liquidation: 'Close to liquidation, Guard fired',
    fills: 'Your orders filled',
    funding: 'Your position pays a high rate',
    news: 'Earnings, CPI, the Fed — on what you hold',
    bots: 'Their fills, a grid that stopped',
  },
  // A switch, for a screen reader: «Fills · Telegram».
  cell: '{kind} · {channel}',
  // A cell its channel cannot send.
  none: '{channel} does not send this',
  more: 'All notifications',
  less: 'Fewer',
  // Rows of the full list that are on somewhere while it is closed: {count}.
  moreOn: 'All notifications · {count} more on',
  telegram: {
    connect: 'Connect Telegram',
    busy: 'Confirm in your wallet…',
    open: 'Open Telegram',
    waiting: 'Tap Start in the chat to finish.',
    // {address} is the account the chat follows: «0x12…ab».
    linked: 'Telegram connected · {address}',
    // What the chat gets, in one line under «connected»: {list} — the kinds' names.
    gets: 'To the chat: {list}',
    getsNone: 'Nothing comes to the chat.',
    noAccount: 'Connect a wallet first: the chat follows its account.',
    expired: 'The link expired. Connect again.',
    signs: 'With a wallet: one signature, no transaction, no fee. Without one: alerts only.',
    // The chat follows the account until disconnected here or with /stop in it.
    unlink: 'Disconnect Telegram',
    unlinkAsk: 'Nothing will come to the chat. Disconnect?',
    unlinkYes: 'Disconnect',
    unlinkNo: 'Keep',
    unlinked: 'Telegram disconnected.',
    // Linked without a wallet: only /stop in the chat disconnects it; this page can only forget it.
    unlinkStop: 'Linked without a wallet: this page cannot disconnect the chat — send /stop in it. Forget it on this page?',
    forget: 'Forget here',
    forgot: 'Forgotten on this page. The chat keeps its notifications until you send /stop in it.',
    // A chat linked without a wallet: this screen shows it, the chat changes it.
    readOnly: 'Linked without a wallet: change these in the chat, or reconnect with a wallet.',
    withWallet: 'Reconnect with a wallet',
    // A chat linked before asks once in the chat: «Apply» is the bot's button there.
    apply: 'In the chat: Start, then Apply.',
  },
  // The bell's way in.
  bell: 'Notifications and Telegram',
};

export default notify;
