-- RXN's durable market history: funding of every venue and Hyperliquid's trades.
--
-- Nothing here runs by itself: neither the collector nor the site creates a table. The schema is
-- applied once, by hand, by the owner of the database, once it is approved. Six tables, no
-- personal data: market names, rates, prices, sizes and times — public data of the venues.
-- Trade rows keep no addresses.

BEGIN;

-- A settled funding rate of a market on a venue, per the interval it was paid for.
-- `coin` is Hyperliquid's name of the market; `symbol` the venue's own. A per-hour figure is
-- rate / interval_hours — for comparing venues, never «what was paid this hour».
CREATE TABLE IF NOT EXISTS perp_funding_observations (
  venue          text             NOT NULL CHECK (venue IN ('hyperliquid', 'binance', 'bybit', 'okx', 'dydx', 'aster')),
  coin           text             NOT NULL CHECK (char_length(coin) BETWEEN 1 AND 32),
  settled_at     timestamptz      NOT NULL,
  symbol         text             NOT NULL CHECK (char_length(symbol) BETWEEN 1 AND 40),
  rate           double precision NOT NULL,
  interval_hours smallint         NOT NULL CHECK (interval_hours IN (1, 2, 4, 8)),
  received_at    timestamptz      NOT NULL DEFAULT now(),
  PRIMARY KEY (venue, coin, settled_at)
);

-- The rate each venue states for the period running now — one row per venue and market, replaced.
CREATE TABLE IF NOT EXISTS perp_funding_current (
  venue          text             NOT NULL CHECK (venue IN ('hyperliquid', 'binance', 'bybit', 'okx', 'dydx', 'aster')),
  coin           text             NOT NULL CHECK (char_length(coin) BETWEEN 1 AND 32),
  symbol         text             NOT NULL CHECK (char_length(symbol) BETWEEN 1 AND 40),
  rate           double precision NOT NULL,
  interval_hours smallint         NOT NULL CHECK (interval_hours IN (1, 2, 4, 8)),
  next_at        timestamptz,
  price          double precision,
  read_at        timestamptz      NOT NULL,
  PRIMARY KEY (venue, coin)
);

-- Where the collector got to on each stream of each market.
CREATE TABLE IF NOT EXISTS perp_collector_checkpoints (
  stream       text        NOT NULL CHECK (stream IN ('funding', 'trades')),
  venue        text        NOT NULL,
  coin         text        NOT NULL,
  covered_from timestamptz,
  last_at      timestamptz,
  heartbeat_at timestamptz NOT NULL,
  status       text        NOT NULL CHECK (status IN ('ok', 'error')),
  error        text        CHECK (char_length(error) <= 300),
  PRIMARY KEY (stream, venue, coin)
);

-- Stretches without data, kept by the collector: the page shows them as «no data», never as zero.
CREATE TABLE IF NOT EXISTS perp_data_gaps (
  stream   text        NOT NULL CHECK (stream IN ('funding', 'trades')),
  venue    text        NOT NULL,
  coin     text        NOT NULL,
  gap_from timestamptz NOT NULL,
  gap_to   timestamptz NOT NULL CHECK (gap_to > gap_from),
  reason   text        NOT NULL CHECK (reason IN ('disconnected', 'stopped', 'unwritten', 'venue_missing')),
  noted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (stream, venue, coin, gap_from)
);
CREATE INDEX IF NOT EXISTS perp_data_gaps_to ON perp_data_gaps (stream, venue, coin, gap_to);

-- Hyperliquid's trades. `tid` alone is not unique across markets: the key is (coin, time, tid).
-- `side` is the side that took liquidity: B bought, A sold.
CREATE TABLE IF NOT EXISTS perp_trades (
  coin        text             NOT NULL,
  traded_at   timestamptz      NOT NULL,
  tid         bigint           NOT NULL,
  px          double precision NOT NULL CHECK (px > 0),
  sz          double precision NOT NULL CHECK (sz > 0),
  side        char(1)          NOT NULL CHECK (side IN ('B', 'A')),
  hash        text             NOT NULL,
  received_at timestamptz      NOT NULL DEFAULT now(),
  PRIMARY KEY (coin, traded_at, tid)
);
CREATE INDEX IF NOT EXISTS perp_trades_time ON perp_trades (traded_at);

-- Each minute of a market's trades, counted again from perp_trades until the minute is closed.
CREATE TABLE IF NOT EXISTS perp_trade_minutes (
  coin          text             NOT NULL,
  minute        timestamptz      NOT NULL,
  open          double precision NOT NULL,
  high          double precision NOT NULL,
  low           double precision NOT NULL,
  close         double precision NOT NULL,
  buy_size      double precision NOT NULL,
  sell_size     double precision NOT NULL,
  buy_notional  double precision NOT NULL,
  sell_notional double precision NOT NULL,
  trades        integer          NOT NULL,
  PRIMARY KEY (coin, minute)
);

COMMIT;

-- Two roles, created by the owner of the database (passwords are the operator's, never in the repository):
--   the collector writes —
--     GRANT SELECT, INSERT, UPDATE ON perp_funding_observations, perp_funding_current,
--       perp_collector_checkpoints, perp_data_gaps, perp_trades, perp_trade_minutes TO perp_collector;
--     GRANT DELETE ON perp_trades TO perp_collector;  -- only if trades are kept for a set number of days
--   the site only reads —
--     GRANT SELECT ON perp_funding_observations, perp_funding_current, perp_collector_checkpoints,
--       perp_data_gaps, perp_trade_minutes TO perp_reader;
