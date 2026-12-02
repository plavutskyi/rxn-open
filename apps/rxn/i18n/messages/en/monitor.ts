/** «Connect Telegram» of the Monitor on rxn.gg/portfolio: the wallet signs words once, the bot links the chat. Words only, no transaction; Guard is a name, untranslated in every language. */
const monitor = {
  title: 'Alerts in Telegram',
  line: 'Guard, liquidation risk and funding against your positions, in a chat, even with RXN closed.',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: 'About Telegram alerts',
  connect: 'Connect Telegram',
  // {name}: the wallet, «MetaMask».
  with: 'Sign with {name}',
  signs: 'Your wallet signs a message once: no transaction, no fee.',
  // {zone}: the device's time zone, «Europe/Kyiv».
  quiet: 'Quiet from 23:00 to 07:00 ({zone}); Guard and liquidation still ring.',
  busy: 'Confirm in your wallet…',
  open: 'Open Telegram',
  // {address}: «0x4b11…0ea7». The bot's link opens Telegram; starting the bot binds the chat.
  linked: 'Ready for {address}. Open the bot and start it to finish.',
  plain: 'Connect without a signature',
  plainNote: 'No wallet in this browser: the chat gets alerts only and cannot pause your bots.',
  // A quiet second action: the address's owner takes back every chat linked with a signature (the wallet signs again).
  revoke: 'Revoke signed chats',
  // {count}: how many chats lost their signature, a number.
  revoked: 'Signed chats revoked: {count}. They keep alerts and can no longer pause your bots.',
  revokedNone: 'No chat is linked to this address with a signature.',
  errors: {
    declined: 'You declined in your wallet.',
    silent: 'Your wallet did not answer. Try again.',
    noAnswer: 'The bot did not answer. Try again in a minute.',
    busy: 'Too many tries. Try again in a few minutes.',
    stale: 'The signature expired. Try again.',
    signature: 'That signature is not from this address.',
    off: 'Telegram alerts are not on here yet.',
  },
};

export default monitor;
