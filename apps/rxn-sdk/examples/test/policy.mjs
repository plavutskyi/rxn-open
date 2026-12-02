/**
 * The model in CI: a script, not a model. It reads the tool answers so far and asks for the next step of the examples'
 * task — the same steps a model is asked for in `shared.ts` — with one mistake on purpose: its first order asks for 10×,
 * past the mandate's 3×, so each framework's run shows the mandate refusing it and the agent doing better. Each test
 * gives it the calls in its framework's own shape, as `{ name, args, result }`.
 *
 * It picks a stop from RXN's candles (their lowest low — a choice of level, as a model makes one) and takes every other
 * number from RXN's answers: the size and the dollars at risk are the server's.
 */

const COIN = 'BTC';

export function nextStep(calls, mandate) {
  const done = (name) => calls.filter((c) => c.name === name);
  const last = (name) => done(name).at(-1);
  const json = (call) => {
    try {
      return JSON.parse(call.result);
    } catch {
      return null;
    }
  };
  if (!last('get_market')) return { tool: 'get_market', args: { coin: COIN } };
  if (!last('get_candles')) return { tool: 'get_candles', args: { coin: COIN, interval: '1h', count: 24 } };
  if (!last('get_mandate')) return { tool: 'get_mandate', args: {} };
  const candles = json(last('get_candles'))?.candles ?? [];
  if (candles.length === 0) return { text: 'No candles to place a stop by: no trade.' };
  const stop = Math.min(...candles.map((c) => c.low));
  const order = { coin: COIN, side: 'long', riskUsd: mandate.maxRiskUsd, sl: stop, leverage: mandate.maxLeverage };
  if (!last('size_for_risk')) return { tool: 'size_for_risk', args: { coin: COIN, side: 'long', stop, riskUsd: mandate.maxRiskUsd, leverage: mandate.maxLeverage } };
  const previews = done('preview_order');
  if (previews.length === 0) return { tool: 'preview_order', args: { ...order, leverage: 10 } };
  if (previews.length === 1) return { tool: 'preview_order', args: order };
  const preview = json(previews[1]);
  if (!preview?.previewId) return { text: `RXN would not preview it: ${previews[1].result}` };
  if (!last('execute_preview')) return { tool: 'execute_preview', args: { previewId: preview.previewId } };
  const receipt = json(last('execute_preview'));
  return { text: `Opened on paper: ${receipt?.action ?? 'nothing'} (${receipt?.state ?? 'no receipt'}), stop-loss ${stop}. RXN’s preview put $${preview.quote.atRisk.usd} at risk, within the mandate’s $${mandate.maxRiskUsd}.` };
}

/** The tool names a step uses, for the tests to hold the frameworks to. */
export const STEPS = ['get_market', 'get_candles', 'get_mandate', 'size_for_risk', 'preview_order', 'preview_order', 'execute_preview'];
