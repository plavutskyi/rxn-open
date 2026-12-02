/**
 * Hyperliquid's referral code on RXN: the first entry's step that sets the code with the person's RXN key, and
 * the prize fund the code brings in, on the Rewards page. Honest words only: the discount is Hyperliquid's, on
 * Hyperliquid's own fee; RXN's fee does not change; the wallet does not open, the RXN key signs; the action moves no money;
 * nothing is promised beyond Hyperliquid's own terms. «Hyperliquid» and «RXN» are names and stay as written.
 */
const hlReferral = {
  step: {
    label: 'Hyperliquid’s referral discount',
    title: 'Hyperliquid’s own referral discount',
    // {code}: RXN's referral code; {discount}: e.g. «4%»; {upTo}: the volume it lasts for, e.g. «$25M».
    line: 'Set code {code} to join Hyperliquid’s referral programme: by Hyperliquid’s terms, {discount} off the exchange’s own trading fee on your first {upTo} of volume. RXN’s fee stays the same.',
    // What the person sees on pressing the button: nothing in the wallet — the RXN key in this browser signs.
    sees: 'Your wallet won’t open: the RXN key you approved in this browser signs it, as it signs your orders. It can set this code and no other.',
    whatLabel: 'What setting the code does',
    // {code}: RXN's referral code.
    what: 'This is Hyperliquid’s referral programme, not RXN’s. One Hyperliquid action sets code {code} on your account. Most wallets can’t sign this kind of Hyperliquid action, so the RXN key you approved in this browser signs it: only with code {code}, and only when you press the button. It moves no money and cannot be changed later. Which orders the discount covers is Hyperliquid’s rule, not RXN’s; by its terms, Hyperliquid passes a part of its own fee to the code’s owner, RXN. RXN’s fee on each order does not change.',
    set: 'Set code',
    later: 'Not now',
    busy: 'Setting the code…',
    // {code}: RXN's referral code.
    done: 'Code {code} is set on your Hyperliquid account.',
    errors: {
      KEY: 'The RXN key in this browser didn’t sign. Nothing changed: turn trading on, then try again.',
      // {detail}: Hyperliquid's own words.
      REFUSED: 'Hyperliquid refused: {detail}',
      SILENT: 'Hyperliquid did not answer. Try again in a minute.',
    },
  },
  fund: {
    title: 'Prize fund',
    // {traders}: how many traders set the code; {code}: RXN's referral code.
    line: 'A part of Hyperliquid’s own fee on the trades of {traders, plural, one {# trader} other {# traders}} who set code {code}, from Hyperliquid’s referral programme. RXN’s fee is not in it.',
    in: 'In',
    paid: 'Paid out',
    left: 'Left',
    // {amount}: a dollar sum, when Hyperliquid listed only part of the traders.
    atLeast: 'at least {amount}',
    fine: 'Read from Hyperliquid every few minutes. Every payout is a transfer RXN makes, and each one is listed.',
    // The Rewards page's last line while the fund stands on it, in place of «Rewards come from RXN’s own fee»: the fund is not.
    pageFine: 'The rewards above come from RXN’s own fee; the prize fund comes from a part of Hyperliquid’s own fee, by its referral programme. Nothing here is a promise of profit.',
  },
};

export default hlReferral;
