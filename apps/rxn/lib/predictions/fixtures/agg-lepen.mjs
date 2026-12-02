// A sale from the person's own Polymarket wallet on a market inside a large event: «Will Marine Le Pen win the
// 2027 French presidential election?», one of 128 markets of Polymarket's «Next French Presidential Election» (negRisk).
// Polymarket's side is its public market data as Gamma answered it on 21.11.2026 from the region rxn.gg runs in
// (`GET /events?slug=next-french-presidential-election`, `GET /markets?clob_token_ids=…`): the market's id, its condition,
// its two tokens, its siblings'. AGG's side is in AGG's own shapes (`getExecutionPositions`, `getVenueMarkets`): AGG's
// ids are made up, as is the person's wallet; the held leg names the venue event AGG lists the market under, while the
// position's own event id is AGG's — a different id, as on the live answer that left the sale unread.
//
// The guard's tests, the route's tests and the stand of the sale read these, so all of them hold to the same market.

/** Polymarket's market, as Gamma answers it. */
export const LEPEN = {
  id: "679018",
  question: "Will Marine Le Pen win the 2027 French presidential election?",
  slug: "will-marine-le-pen-win-the-2027-french-presidential-election",
  conditionId: "0x8126317d621047fb13d508a2651eecc8d38305904671822a62309c5aabd353aa",
  clobTokenIds: '["55764212211467781322980371912612507865974994976253196346176314491480419639168", "5649717099758674861276159343380402289083378331461490840325685141994171250523"]',
  outcomes: '["Yes", "No"]',
  outcomePrices: '["0.4635", "0.5365"]',
  negRisk: true,
  active: true,
  closed: false,
  groupItemTitle: "Marine Le Pen",
  orderPriceMinTickSize: 0.001,
  orderMinSize: 5,
};
export const LEPEN_YES = "55764212211467781322980371912612507865974994976253196346176314491480419639168";
export const LEPEN_NO = "5649717099758674861276159343380402289083378331461490840325685141994171250523";

/** Three of its 128 siblings, as Gamma answers them: other candidates' markets of the same event. */
export const SIBLINGS = [
  { id: "679019", question: "Will Jordan Bardella win the 2027 French presidential election?", conditionId: "0x1166388a24a3f2a9bb0a45956bdb205c70f0ecafb8539e277a57adf022e306be", clobTokenIds: '["1114938555853162662375805609341386795965961002028313810409954359771505507177", "39814929193752558825038669670647206213767631805507014416889259758143556745530"]', groupItemTitle: "Jordan Bardella" },
  { id: "679020", question: "Will Éric Zemmour win the 2027 French presidential election?", conditionId: "0x290b3a5826b17e48ae7166b188767d95df5a9ed0b69fda116d98d0d27d753281", clobTokenIds: '["51126599157451146230415396920771455069752975116525743821340393650626382714261", "90997833546019007990916014938756861651789144262105272333307948825561373623753"]', groupItemTitle: "Éric Zemmour" },
  { id: "679021", question: "Will Édouard Philippe win the 2027 French presidential election?", conditionId: "0x46f2f457e14ee9021ebd0ef4c27eacd98fdceaf7f2938b484e2551e9e3275ae8", clobTokenIds: '["84846382165343032223975853870946110241285484772019446686866815597350660955868", "80456575204440643570499123641511043765364487572502085512858581574010154701650"]', groupItemTitle: "Édouard Philippe" },
];

/** Gamma's answer to `markets?clob_token_ids=<token>`: the one market that holds the token. */
export const gammaByToken = (token) => [LEPEN, ...SIBLINGS].filter((m) => JSON.parse(m.clobTokenIds).includes(token));

/** AGG's ids of the venue event, the market and its two outcomes (made up), and AGG's own id of the event. */
export const AGG = { venueEventId: "vev-fr-2027", eventId: "agg-ev-fr-2027", market: "vm-lepen", yes: "vmo-lepen-yes", no: "vmo-lepen-no" };

/** The person's position as AGG lists it (`getExecutionPositions`, a raw `PositionGroup`): 8.49 Yes in their Polymarket wallet. */
export const positionGroup = (wallet, size = 8.490154) => ({
  eventId: AGG.eventId,
  status: "active",
  redeemStatus: "ineligible",
  resolutionDate: null,
  targetMarketId: AGG.market,
  venueMarket: {
    venueEventId: AGG.venueEventId,
    question: LEPEN.question,
    image: null,
    status: "open",
    venueMarketOutcomes: [
      { label: "Yes", title: null, winner: null, totalSize: size, avgEntryPrice: 0.457, currentPrice: 0.46, totalValue: Math.round(size * 0.46 * 100) / 100, unrealizedPnl: 0.03, unrealizedPnlPercent: 0.7, realizedPnl: 0, priceSource: "mid", bookQuality: "ok", venueBreakdown: [{ venue: "polymarket", size, venueMarketId: AGG.market, venueMarketOutcomeId: AGG.yes, custodyKind: "DEPOSIT_WALLET", signerAddress: wallet }] },
    ],
  },
});

/**
 * The venue event's markets as AGG lists them (`getVenueMarkets`, `cluster=false`), fifty a page: 128 of them, Le Pen's on
 * the third page — a reader that stops at the first page never finds it.
 */
export function venueMarketsPage(cursor) {
  const all = [];
  for (let i = 0; i < 128; i += 1) {
    if (i === 117) {
      all.push({ id: AGG.market, venue: "polymarket", question: LEPEN.question, venueMarketOutcomes: [{ id: AGG.yes, label: "Yes", externalIdentifier: LEPEN_YES }, { id: AGG.no, label: "No", externalIdentifier: LEPEN_NO }] });
      continue;
    }
    const s = SIBLINGS[i % SIBLINGS.length];
    const [y, n] = JSON.parse(s.clobTokenIds);
    all.push({ id: `vm-fr-${i}`, venue: "polymarket", question: s.question, venueMarketOutcomes: [{ id: `vmo-fr-${i}-yes`, label: "Yes", externalIdentifier: y }, { id: `vmo-fr-${i}-no`, label: "No", externalIdentifier: n }] });
  }
  const at = cursor ? Number(cursor) : 0;
  const next = at + 50 < all.length ? String(at + 50) : null;
  return { data: all.slice(at, at + 50), nextCursor: next };
}
