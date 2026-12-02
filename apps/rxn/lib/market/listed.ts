/**
 * The companies that trade on a US exchange, as RXN knows them: the market cap reads their shares at SEC EDGAR
 * (`caps.ts`), and a venue's pre-IPO contract of one of them stands among the stocks (`classes.ts` `classOf`). Pure data,
 * no imports: tested by `caps.test.mjs`.
 */

/**
 * The US companies Hyperliquid's venues list as stocks, by the ticker the venues use, with their SEC number (CIK) —
 * checked by hand against the company's name and the venue's keywords on 7.11.2026, QCOM and PANW on 21.11.2026. Each
 * files 10-Q and 10-K, and its listed share is the common stock itself (no depositary receipts, no preferred). Left out on purpose: TSM, UMC, BABA,
 * ASML, ARM, NOK (a foreign 20-F; the receipts on the market are not the shares the report counts), STRC (Strategy's
 * preferred), SKHY (SK hynix's receipts), every ETF. A new listing comes in by a line here.
 */
export const SEC_COMPANIES: Readonly<Record<string, number>> = {
  AAOI: 1158114, AAPL: 320193, AMAT: 6951, AMD: 2488, AMZN: 1018724, AVGO: 1730168, BB: 1070235, BE: 1664703,
  BIRD: 1653909, BMNR: 1829311, BOT: 2081119, BX: 1393818, CBRS: 2021728, CIEN: 936395, CIFR: 1819989, COHR: 820318,
  COIN: 1679788, COST: 909832, CRCL: 1876042, CRDO: 1807794, CRWD: 1535527, CRWV: 1769628, CVX: 93410, DELL: 1571996,
  DKNG: 1883685, EBAY: 1065088, GEV: 1996810, GLW: 24741, GME: 1326380, GOOGL: 1652044, GPRO: 1500435, HIMS: 1773751,
  HOOD: 1783879, IBM: 51143, ICE: 1571949, INTC: 50863, IONQ: 1824920, IREN: 1878848, LITE: 1633978, LLY: 59478,
  LRCX: 707549, MELI: 1099590, META: 1326801, MRNA: 1682852, MRVL: 1835632, MSFT: 789019, MSTR: 1050446, MU: 723125,
  NBIS: 1513845, NET: 1477333, NFLX: 1065280, NOW: 1373715, NVDA: 1045810, ORCL: 1341439, PANW: 1327567, PLTR: 1321655,
  QCOM: 804328, QNT: 2110105, RDDT: 1713445, RIVN: 1874178, RKLB: 1819994, SHAZ: 2068385, SMCI: 1375365, SNDK: 2023554,
  SOFI: 1818874, SPCX: 1181412, STX: 1137789, TER: 97210, TSLA: 1318605, TTWO: 946581, TWST: 1581280, USAR: 1970622,
  VST: 1692819, WDC: 106040, ZM: 1585521,
};
