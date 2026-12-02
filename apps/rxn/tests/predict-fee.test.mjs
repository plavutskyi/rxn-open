import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { messagesOf } from "../i18n/messages/index.ts";

/**
 * The live Hyperliquid prediction ticket, «Mine»'s cash out and practice say one figure for RXN's fee —
 * the engine's (`engine/outcome-fee.ts`), by the deployment's switch — in dollars before anything is signed; the ticket
 * opens on the least sum the market takes, offers only sums that go, and the hedge card stands only where its perp is
 * an order Hyperliquid takes.
 */

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const LOCALES = ["en", "uk", "ru", "es", "fr", "pt", "tr", "vi", "id", "ja", "ko", "zh"];

test("the app repeats no rate of RXN's on predictions — every screen reads the engine's, with the switch", () => {
  for (const file of ["components/trading/PredictionTicket.tsx", "components/predictions/mine/CashOut.tsx", "components/predictions/PaperTicket.tsx", "lib/predictions/paper.ts", "lib/predictions/radar.ts", "lib/predictions/held.ts", "lib/predictions/held-mine.ts", "lib/trading/tools/outcome.ts"]) {
    const src = read(file);
    assert.doesNotMatch(src, /OUTCOME_SALE_RXN_TENTHS|PAPER_RXN_(BUY_)?RATE|0\.0002\b|ryntraTenthsFor/, `${file}: no rate of its own`);
  }
  assert.match(read("lib/trading/tools/outcome.ts"), /from '\.\.\/\.\.\/\.\.\/engine\/outcome-fee\.ts'/);
  assert.match(read("lib/predictions/paper.ts"), /from '\.\.\/\.\.\/engine\/outcome-fee\.ts'/);
  assert.match(read("lib/predictions/paper.ts"), /from '\.\.\/\.\.\/engine\/outcome-walk\.ts'/, "practice walks the book with the live ticket's walk");
  assert.doesNotMatch(read("lib/predictions/paper.ts"), /function walk\(|function capOf\(/, "no walk of its own");
  for (const file of ["components/trading/PredictionTicket.tsx", "components/predictions/mine/CashOut.tsx", "components/predictions/PaperTicket.tsx", "components/predictions/FastRail.tsx", "lib/predictions/held-feed.ts", "lib/predictions/radar-feed.ts", "components/predictions/Mine.tsx"]) {
    assert.match(read(file), /OUTCOME_BUY_FEE/, `${file}: the deployment's switch`);
  }
  assert.match(read("lib/trading/store.ts"), /outcomeBuyFee: OUTCOME_BUY_FEE,/, "the trade tools charge what the ticket says");
});

test("RXN's fee in dollars on the ticket, its confirmation and «Mine» before anything is signed; the total and the win after every fee", () => {
  const ticket = read("components/trading/PredictionTicket.tsx");
  assert.match(ticket, /t\('fee\.rxn'\)/);
  assert.match(ticket, /<dd>\{some \? feeUsd\(quote\.ryntraFee\) : dash\}<\/dd>/, "RXN's fee on its own line, in dollars");
  assert.match(ticket, /const cost = quote\.notional \+ quote\.ryntraFee;/, "the total the entry costs, RXN's fee in");
  assert.match(ticket, /t\('ticket\.winIf', \{ outcome: winsIf \}\)[\s\S]{0,200}usd\(quote\.payout\)/, "what a win pays, after Hyperliquid's settlement fee");
  assert.match(ticket, /t\('fee\.net', \{ gain:/, "and what it nets, after every fee");
  assert.match(ticket, /\$\{t\('fee\.rxn'\)\} · \$\{percent\(quote\.ryntraTenths \/ 100_000\)\}% · \$\{feeUsd\(quote\.ryntraFee\)\}/, "where the person confirms, too");
  const cash = read("components/predictions/mine/CashOut.tsx");
  assert.match(cash, /\[`\$\{t\('sheet\.rxnFee'\)\} · \$\{rate\}%`, fee\(plan\.rxnFee\)\],/, "«Mine»: RXN's fee on sight, not behind Details");
  for (const lang of LOCALES) {
    const m = messagesOf(lang).predictions;
    for (const key of ["rxn", "hyperliquid", "cost", "net", "about"]) assert.ok(m.fee[key]?.length > 1, `${lang}: fee.${key}`);
    assert.match(m.fee.net, /\{gain\}/, `${lang}: the net carries its figure`);
    assert.match(m.fee.about, /\{rate\}/, `${lang}: the rate`);
    assert.match(m.paper.feesLine, /\{rxnBuy\}[\s\S]*\{rxnSale\}/, `${lang}: practice's fees say RXN's buy and sale from the code`);
    assert.doesNotMatch(m.paper.feesLine, /0[.,]02/, `${lang}: no 0.02 written by hand`);
    assert.equal(m.live.aboutBuyFee, undefined, `${lang}: no «no fee on a buy» left`);
    assert.equal(m.v2.feesBuy, undefined, `${lang}: no «none on a buy» left`);
  }
});

test("the ticket opens on the least sum the market takes, offers only sums that go, and says no «too small» at the start", () => {
  const ticket = read("components/trading/PredictionTicket.tsx");
  assert.match(ticket, /const \[amount, setAmount\] = useState\(''\);/, "no sum before the book says the least");
  assert.match(ticket, /if \(typed \|\| review \|\| act !== 'buy' \|\| least === null \|\| seeded\.current === seedKey\) return;\n\s+seeded\.current = seedKey;\n\s+setAmount\(sumText\(least\)\);/, "then the least itself");
  assert.match(ticket, /if \(least === null\) return \[\];/, "no sum offered before the least is known — never a $10 the market refuses");
  assert.match(ticket, /\[\{ usd: least, part: 'least' as const \}, \.\.\.above\]/, "the least first, then the quick sums above it");
  assert.doesNotMatch(ticket, /usePredictions2|LEAST_ORDER|QUICK = /, "one ticket: no sums of its own, no second look");
  assert.match(ticket, /\bprediction-ticket\.module\.css\b/, "its own looks");
  assert.doesNotMatch(ticket, /predictions\.module\.css/);
  const css = read("components/trading/prediction-ticket.module.css");
  for (const cls of ["seg button", "sums button", "more > summary", "check", "held button", "offer"]) {
    const block = css.slice(css.indexOf(`.${cls} {`));
    assert.match(block.slice(0, block.indexOf("}")), /min-height: (4[0-9]|[5-9][0-9])px/, `.${cls}: a finger's room`);
  }
  assert.doesNotMatch(read("components/predictions/Predictions.tsx"), /looks=\{CLEAN\}/, "the tab hands the ticket no looks of its own");
});

test("the hedge card stands only where its perp is a working order — never a «too small» in its place", () => {
  const hedge = read("components/predictions/event/Hedge.tsx");
  assert.match(hedge, /hedgeLeastStake\(\{ bet, perp, level: subject\.level, msLeft \}\)/, "the least stake that works, from the engine");
  assert.match(hedge, /if \(!result\.ok && result\.why === 'small' && \(basis\.kind === 'held' \|\| least === null \|\| !typed\)\) return null;/);
  assert.doesNotMatch(hedge, /hedge\.small/);
  for (const lang of LOCALES) {
    const m = messagesOf(lang).predictEvent.hedge;
    assert.equal(m.small, undefined, `${lang}: no «too small to hedge»`);
    assert.match(m.from, /\{usd\}/, `${lang}: the least that works, with its sum`);
  }
});
