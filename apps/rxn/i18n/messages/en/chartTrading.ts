/**
 * Words of the chart's trading layer that the product says itself: English, the source. Every other word of
 * the layer — an order's name, its state, its costs — is the chart core's.
 */
const chartTrading = {
  // The note beside an order line for an order with no client order id: placed on Hyperliquid's own site, in another
  // app or by a bot, not through RXN. A fact about where it came from, never a warning about the order.
  foreign: 'Placed outside RXN',
};

export default chartTrading;
