/**
 * Hyperliquid's answers in the venue's own shapes — allMids (BTC only) and candleSnapshot of BTC's one-minute candles around a midnight — written by hand from the documented shapes. The figures are an illustration, not a recorded price. The candles' times are moved to whatever minute is asked for (`fixtures.ts`).
 *
 * A module, not a JSON file, so the server's bundle carries it as it is. Pure.
 */
export const BTC_FIXTURE = {
  "allMids": {
    "BTC": "91234.5",
    "ETH": "3120.15",
    "HYPE": "41.234"
  },
  "candleSnapshot": [
    {
      "t": 1763510280000,
      "T": 1763510339999,
      "s": "BTC",
      "i": "1m",
      "o": "91180.0",
      "c": "91201.0",
      "h": "91215.0",
      "l": "91172.0",
      "v": "6.81274",
      "n": 214
    },
    {
      "t": 1763510340000,
      "T": 1763510399999,
      "s": "BTC",
      "i": "1m",
      "o": "91201.0",
      "c": "91188.0",
      "h": "91222.0",
      "l": "91180.0",
      "v": "5.10233",
      "n": 188
    },
    {
      "t": 1763510400000,
      "T": 1763510459999,
      "s": "BTC",
      "i": "1m",
      "o": "91188.0",
      "c": "91240.0",
      "h": "91251.0",
      "l": "91185.0",
      "v": "9.40411",
      "n": 301
    }
  ]
} as const;
