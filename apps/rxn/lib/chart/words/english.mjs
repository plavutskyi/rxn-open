/**
 * The chart core's own words as a pack (`./pack.ts`), in its two languages: what every pack is held to. Read from the core
 * as it is installed (`@ryntra/core`, another product's closed package), so the core's next words fail the packs until
 * they say them too. For the tests and the translator's check only: the browser never loads this.
 */
export async function corePack(lang = "en") {
  const chart = await import("@ryntra/core/chart");
  const scalp = await import("@ryntra/core/chart/scalp");
  const replay = await import("@ryntra/core/chart/replay");
  return {
    chart: chart.CHART_WORDS[lang],
    trading: chart.TRADING_WORDS[lang],
    scalp: scalp.SCALP_WORDS[lang],
    drawings: chart.DRAWING_WORDS[lang],
    indicators: chart.INDICATOR_WORDS[lang],
    replay: replay.REPLAY_WORDS[lang],
    practice: replay.PRACTICE_WORDS[lang],
    perps: chart.perpWords(lang),
  };
}
