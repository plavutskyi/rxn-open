// What AGG asks the person's wallet to sign for a Polymarket buy paid from their own Polymarket wallet, in
// the shapes the venue's own clients build them — Polymarket's relayer client for the wallet's batch
// (`DepositWallet`, version 1: `Batch(address wallet,uint256 nonce,uint256 deadline,Call[] calls)`), its order clients
// for an order a wallet contract signs (`TypedDataSign` over `Order`, ERC-7739), and AGG's self-custody reference for
// the order pair, the wrap of USDC.e that rides in the setup and the fee a buy from that wallet signs. The contracts are
// Polymarket's published ones; the person and their Polymarket wallet are made up.
//
// The guard's tests and the stand of the first buy read these, so both hold the page to the same shapes.

export const POLYGON = 137;

/** Polymarket's own contracts on Polygon, as Polymarket publishes them. */
export const PM = {
  pusd: "0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB",
  usdce: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174",
  usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
  onramp: "0x93070a847efEf7F70739046A929D47a521F5B8ee",
  offramp: "0x2957922Eb93258b93368531d39fAcCA3B4dC5854",
  ctf: "0x4D97DCd97eC945f40cF65F87097ACe5EA0476045",
  positionManager: "0x006F54F7f9A22e0000CC2AB60031000000ae9fEF",
  standardExchange: "0xE111180000d2663C0091e4f400237545B87B996B",
  negRiskExchange: "0xe2222d279d744050d28e00520010520000310F59",
  negRiskAdapter: "0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296",
  collateralAdapter: "0xAdA100Db00Ca00073811820692005400218FcE1f",
  negRiskCollateralAdapter: "0xadA2005600Dec949baf300f4C6120000bDB6eAab",
  exchangeV3: "0xe3333700cA9d93003F00f0F71f8515005F6c00Aa",
  router: "0x12121212006e4CD160D18e3f00711DA5c3372600",
  binaryModule: "0x1000008dD9001B968442c1000017eaE6E0dA00Ba",
  negRiskModule: "0x200000900045e3B6259600682756002200028933",
  autoRedeemer: "0xa1200000d0002264C9a1698e001292D00E1b00af",
};

export const MAX = (1n << 256n) - 1n;
const ZERO32 = `0x${"0".repeat(64)}`;
const word = (n) => BigInt(n).toString(16).padStart(64, "0");
const addr = (a) => a.slice(2).toLowerCase().padStart(64, "0");

export const approve = (spender, amount) => `0x095ea7b3${addr(spender)}${word(amount)}`;
export const transfer = (to, amount) => `0xa9059cbb${addr(to)}${word(amount)}`;
export const grant = (operator, on = true) => `0xa22cb465${addr(operator)}${word(on ? 1 : 0)}`;
export const wrap = (asset, to, amount) => `0x62355638${addr(asset)}${addr(to)}${word(amount)}`;
export const unwrap = (asset, to, amount) => `0x8cc7104f${addr(asset)}${addr(to)}${word(amount)}`;

/**
 * A buy's fee from the Polymarket wallet, as AGG asked for it on rxn.gg's first buy (20.11.2026, the guard's record):
 * pUSD let to the offramp for the fee's sum, then one unwrap to USDC.e for each share of it.
 */
export const feeUnwrapCalls = (shares) => [
  callOf(PM.pusd, approve(PM.offramp, shares.reduce((t, x) => t + BigInt(x.raw), 0n))),
  ...shares.map((x) => callOf(PM.offramp, unwrap(PM.usdce, x.to, x.raw))),
];
export const callOf = (target, data) => ({ target, value: "0", data });

const DOMAIN_TYPE = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
];
const CALL = [
  { name: "target", type: "address" },
  { name: "value", type: "uint256" },
  { name: "data", type: "bytes" },
];
const BATCH = [
  { name: "wallet", type: "address" },
  { name: "nonce", type: "uint256" },
  { name: "deadline", type: "uint256" },
  { name: "calls", type: "Call[]" },
];
export const ORDER = [
  { name: "salt", type: "uint256" },
  { name: "maker", type: "address" },
  { name: "signer", type: "address" },
  { name: "tokenId", type: "uint256" },
  { name: "makerAmount", type: "uint256" },
  { name: "takerAmount", type: "uint256" },
  { name: "side", type: "uint8" },
  { name: "signatureType", type: "uint8" },
  { name: "timestamp", type: "uint256" },
  { name: "metadata", type: "bytes32" },
  { name: "builder", type: "bytes32" },
];
const TYPED_DATA_SIGN = [
  { name: "contents", type: "Order" },
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
  { name: "salt", type: "bytes32" },
];

/** The wallet's batch of calls, as typed data: the person's Polymarket wallet signs what it then calls itself. */
export const batchPayload = (pocket, calls, { nonce = "0", deadline = String(Math.floor(Date.now() / 1000) + 300) } = {}) => ({
  domain: { name: "DepositWallet", version: "1", chainId: POLYGON, verifyingContract: pocket },
  types: { EIP712Domain: DOMAIN_TYPE, Call: CALL, Batch: BATCH },
  primaryType: "Batch",
  message: { calls, nonce, wallet: pocket, deadline },
});

/** The setup of a Polymarket wallet that has never traded Protocol V2, with a buy's wrap of USDC.e riding in it. */
export const setupCalls = (pocket, wrapRaw, { older = true, adapters = false } = {}) => [
  callOf(PM.usdce, approve(PM.onramp, wrapRaw)),
  callOf(PM.onramp, wrap(PM.usdce, pocket, wrapRaw)),
  callOf(PM.pusd, approve(PM.exchangeV3, MAX)),
  callOf(PM.positionManager, grant(PM.exchangeV3)),
  callOf(PM.pusd, approve(PM.router, MAX)),
  callOf(PM.positionManager, grant(PM.router)),
  ...(older
    ? [
        callOf(PM.pusd, approve(PM.standardExchange, MAX)),
        callOf(PM.pusd, approve(PM.negRiskExchange, MAX)),
        callOf(PM.pusd, approve(PM.negRiskAdapter, MAX)),
        callOf(PM.ctf, grant(PM.standardExchange)),
        callOf(PM.ctf, grant(PM.negRiskExchange)),
        callOf(PM.ctf, grant(PM.negRiskAdapter)),
      ]
    : []),
  ...(adapters
    ? [
        callOf(PM.pusd, approve(PM.collateralAdapter, MAX)),
        callOf(PM.pusd, approve(PM.negRiskCollateralAdapter, MAX)),
        callOf(PM.ctf, grant(PM.collateralAdapter)),
        callOf(PM.ctf, grant(PM.negRiskCollateralAdapter)),
        callOf(PM.ctf, grant(PM.binaryModule)),
        callOf(PM.ctf, grant(PM.negRiskModule)),
      ]
    : []),
];

/** An order of the person's Polymarket wallet: a buy, open to anyone, signed by the wallet contract (POLY_1271). */
export const orderMessage = (pocket, { tokenId = "71321045679252212594626385532706912750332728571942532289631379312455583992563", makerAmount = "3960000", takerAmount = "9420000", side = 0, salt = "184467440737095", timestamp = String(Date.now()) } = {}) => ({
  salt,
  maker: pocket,
  signer: pocket,
  tokenId,
  makerAmount,
  takerAmount,
  side,
  signatureType: 3,
  timestamp,
  metadata: ZERO32,
  builder: ZERO32,
});

/** The order as the person's wallet signs it for their Polymarket wallet: the exchange outside, the wallet inside. */
export const nestedOrderPayload = (pocket, order, { exchange = PM.exchangeV3, version = "3" } = {}) => ({
  domain: { name: "Polymarket CTF Exchange", version, chainId: POLYGON, verifyingContract: exchange },
  types: { EIP712Domain: DOMAIN_TYPE, Order: ORDER, TypedDataSign: TYPED_DATA_SIGN },
  primaryType: "TypedDataSign",
  message: { chainId: POLYGON, contents: order, name: "DepositWallet", salt: ZERO32, verifyingContract: pocket, version: "1" },
});

/** Polymarket's sign-in to its order book, by the person's own address. */
export const clobAuthPayload = (wallet, timestamp = String(Math.floor(Date.now() / 1000))) => ({
  domain: { name: "ClobAuthDomain", version: "1", chainId: POLYGON },
  types: {
    EIP712Domain: DOMAIN_TYPE.slice(0, 3),
    ClobAuth: [
      { name: "address", type: "address" },
      { name: "timestamp", type: "string" },
      { name: "nonce", type: "uint256" },
      { name: "message", type: "string" },
    ],
  },
  primaryType: "ClobAuth",
  message: { address: wallet, timestamp, nonce: 0, message: "This message attests that I control the given wallet" },
});

const ahead = (s) => new Date(Date.now() + s * 1000).toISOString();

/** The requests of one buy from the Polymarket wallet, by stage, as AGG parks them for the signing address. */
export function pollyRequests({ wallet, pocket, wrapRaw = "4000000", order = orderMessage(pocket), feeTo, feeRaw = "19800", feeShares = null, older = true, adapters = false }) {
  const req = (stepId, payload, extra = {}) => ({ stepId, type: "eip712", venue: "polymarket", signerAddress: wallet, chainId: POLYGON, payload, expiresAt: ahead(90), ...extra });
  return {
    setup: req("poly-setup-1", batchPayload(pocket, setupCalls(pocket, wrapRaw, { older, adapters })), { expiresAt: ahead(300) }),
    pair: [req("poly-auth-1", clobAuthPayload(wallet)), req("poly-sign-1", nestedOrderPayload(pocket, order))],
    /* The fee: as AGG asked for it (`feeShares`: the unwraps of each share), or a plain transfer of pUSD. */
    fee: req("poly-fee-1", batchPayload(pocket, feeShares ? feeUnwrapCalls(feeShares) : [callOf(PM.pusd, transfer(feeTo, feeRaw))], { nonce: "1" }), { purpose: "app_fee", optional: true, expiresAt: ahead(1800) }),
  };
}

/** An order of the person's Polymarket wallet that sells: a quarter of the first buy's 8.49 shares, for at least 43.4¢ each. */
export const saleMessage = (pocket, over = {}) => orderMessage(pocket, { makerAmount: "2120000", takerAmount: "920000", side: 1, ...over });

/** An order signed plainly by the wallet itself (`Order`, no wallet contract), as a venue's order on its own domain. */
export const plainOrderPayload = (order, { exchange = PM.exchangeV3, version = "3" } = {}) => ({
  domain: { name: "Polymarket CTF Exchange", version, chainId: POLYGON, verifyingContract: exchange },
  types: { EIP712Domain: DOMAIN_TYPE, Order: ORDER },
  primaryType: "Order",
  message: order,
});

/** The requests of one sale from the Polymarket wallet, as AGG parks them for the signing address: the order pair. */
export function pollySaleRequests({ wallet, pocket, order = saleMessage(pocket) }) {
  const req = (stepId, payload, extra = {}) => ({ stepId, type: "eip712", venue: "polymarket", signerAddress: wallet, chainId: POLYGON, payload, expiresAt: ahead(90), ...extra });
  return { pair: [req("poly-auth-1", clobAuthPayload(wallet)), req("poly-sign-1", nestedOrderPayload(pocket, order))] };
}

/** A withdrawal from the Polymarket wallet to the person's own address on Polygon: pUSD let to the offramp, unwrapped to USDC there. */
export const withdrawCalls = (to, raw) => [callOf(PM.pusd, approve(PM.offramp, raw)), callOf(PM.offramp, unwrap(PM.usdc, to, raw))];
