/**
 * Words of rxn.gg/apps — «Get RXN»: English, the source. Every way to have RXN besides this tab, each honest
 * about where it stands. Names of systems and apps (Windows, Android, Telegram, Chrome, Safari) stay as they are.
 */
const apps = {
  title: 'Get RXN',
  sub: 'The same terminal and account on every screen you trade from.',
  // A small tag on the web app's card: it installs today.
  ready: 'Ready',
  web: {
    title: 'Home Screen & Mac shortcut',
    line: 'No download needed: adds an rxn.gg icon to your iPhone, iPad, Android home screen or Mac Dock so it opens in its own borderless window.',
  },
  // The cards that ship apart from the site, shown only once each has an address: the line under the name, and the button.
  ships: {
    desktop: {
      line: 'The terminal in a window of its own, across your monitors. Your wallet still signs in your browser. Not signed yet: Windows may ask you to confirm.',
      action: 'Download for Windows',
    },
    android: {
      line: "Live in the Solana dApp Store — full-screen native RXN terminal for Solana Seeker and Android.",
      action: 'Download for Android',
    },
    bot: {
      line: 'Price, funding and liquidation alerts, your positions with the /status command, and trade links that open in RXN.',
      action: 'Open in Telegram',
      // {bot} is the bot's name as Telegram shows it: «@rxn_gg_bot».
      actionNamed: 'Open {bot}',
    },
  },
  // Under the cards: two links, to the docs' agents and to the terminal.
  more: 'Trading with an AI agent? <docs>Agents in the docs</docs> · or just <terminal>open the terminal</terminal>',
  // The web app's install button and what it says where the browser installs it its own way.
  install: {
    go: 'Add shortcut',
    installed: 'Installed on this device. Open RXN from your home screen or app list.',
    // On an iPhone or iPad: <icon></icon> is the Share button's picture; the parts in <b> are the names iOS shows.
    share: 'Tap <icon></icon> <b>Share</b>, then <b>Add to Home Screen</b>.',
    elsewhere: 'Chrome and Edge: Install in the address bar or the menu. Safari on a Mac: File → Add to Dock.',
    apple: 'On iPhone or iPad: Share, then Add to Home Screen.',
  },
};

export default apps;
