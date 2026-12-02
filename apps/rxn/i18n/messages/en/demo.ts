/**
 * Words of the header's Live / Demo switch and of the practice account it opens: English, the source. Demo is practice —
 * paper money on Hyperliquid's live prices; Live is the person's own money. `{amount}` is the practice account's start,
 * already written («$10,000»). `<b>` marks a figure or a state.
 */
const demo = {
  // The switch's two halves, named for a screen reader as one control.
  label: 'Trading mode',
  live: 'Live',
  demo: 'Demo',
  // Demo's hint on a computer.
  title: 'Trade on live prices with {amount} of Demo money',
  // Demo is open in another tab of this browser: a press brings it here.
  elsewhere: 'Demo is open in another tab. Press to use it here',
  // The phone's account in one line: the rest of its figures open behind this.
  details: 'Account details',
  // A position with no liquidation price (a long at 1×): there is nothing for the Guard to close it ahead of.
  guardNone: 'Guard <b>not needed</b>',
};

export default demo;
