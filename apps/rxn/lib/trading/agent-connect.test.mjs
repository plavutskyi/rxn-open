import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { privateKeyToAccount } from "viem/accounts";

import { AGENT_MANDATE, agentMandateOfCode, agentMandateTypedData, draftAgentMandate } from "../../engine/agent-mandate.ts";
import { agentMandateSigner } from "../../engine/agent-mandate-sign.ts";
import { marketNameAllowed } from "../../engine/allow.ts";
import { AGENT } from "../agents/rules.ts";
import { draftOf } from "../agents/listing.ts";
import { AGENT_CHOICES, AGENT_PAGE_MAX_LEVERAGE } from "../../engine/agent-mandate.ts";
import { addressTail, agentInputOf, apiPageOf, CHECK_TAIL, codeCommandOf, CONNECT_DEFAULTS, CONNECT_MARKETS, handBack, LEVERAGE_CHOICES, linkOf, LOSS_CHOICES, DAY_CHOICES, lossOf, NAMED_KEYS, pollDelay, POLL_MAX_MS, signMandate, slotsOf } from "./agent-connect.ts";
import { fromLinkOf, LIMIT_KEYS } from "../agents/limits.ts";

/* Made-up keys: never anyone's money. */
const PERSON = privateKeyToAccount(`0x${"11".repeat(32)}`);
const AGENT_KEY = `0x${"22".repeat(32)}`;
const AGENT_ADDR = privateKeyToAccount(AGENT_KEY).address.toLowerCase();
const OTHER = privateKeyToAccount(`0x${"33".repeat(32)}`);
const NOW = Date.UTC(2026, 10, 7, 12);
const DAY = 86_400_000;
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the address comes from the link, a paste of it, or the address alone; a private key is refused and never taken", () => {
  assert.deepEqual(agentInputOf(` ${AGENT_ADDR.toUpperCase().replace("0X", "0x")} `), { ok: true, agent: AGENT_ADDR });
  assert.deepEqual(agentInputOf(`https://rxn.gg/agents/connect?agent=${AGENT_ADDR}&network=testnet`), { ok: true, agent: AGENT_ADDR });
  assert.deepEqual(agentInputOf(AGENT_KEY), { ok: false, why: "KEY" });
  assert.deepEqual(agentInputOf(AGENT_KEY.slice(2)), { ok: false, why: "KEY" }, "without its 0x too");
  assert.deepEqual(agentInputOf(""), { ok: false, why: "EMPTY" });
  assert.deepEqual(agentInputOf("0x1234"), { ok: false, why: "ADDRESS" });
  assert.deepEqual(agentInputOf(`https://rxn.gg/agents/connect?agent=${AGENT_ADDR}00`), { ok: false, why: "ADDRESS" });
});

test("the page's own link: the agent and the network it was made for; a key in the link is no agent, and said to be exposed", () => {
  const none = { limits: {}, refused: [] };
  assert.deepEqual(linkOf(`?agent=${AGENT_ADDR}`), { agent: AGENT_ADDR, network: "mainnet", why: null, limits: none });
  assert.deepEqual(linkOf(`?agent=${AGENT_ADDR}&network=testnet`), { agent: AGENT_ADDR, network: "testnet", why: null, limits: none });
  assert.deepEqual(linkOf(`?agent=${AGENT_KEY}`), { agent: null, network: "mainnet", why: "KEY", limits: none });
  assert.deepEqual(linkOf("?agent=0x12"), { agent: null, network: "mainnet", why: "ADDRESS", limits: none });
  assert.deepEqual(linkOf(""), { agent: null, network: "mainnet", why: null, limits: none });
});

test("the link carries the limits set on rxn.gg/agents — the page starts from them; anything it does not offer is dropped and said", () => {
  const link = linkOf(`?agent=${AGENT_ADDR}&loss=120.5&leverage=5&markets=ETH,BTC,SOL&days=14`);
  assert.equal(link.agent, AGENT_ADDR);
  assert.deepEqual(link.limits, { limits: { lossUsd: 120.5, leverage: 5, markets: ["BTC", "ETH", "SOL"], days: 14 }, refused: [] }, "markets in the page's own order");
  assert.equal(fromLinkOf(link.limits), true, "the page says its limits came from the link");
  assert.deepEqual(linkOf("?loss=50&leverage=3&markets=BTC,ETH&days=7").limits.limits, { lossUsd: 50, leverage: 3, markets: ["BTC", "ETH"], days: 7 }, "no agent yet: the person pastes it there");
  for (const bad of ["loss=5", "loss=100001", "loss=1.234", "loss=-50", "loss=50,5", "leverage=4", "leverage=50", "markets=*", "markets=BTC,xyz:NVDA", "markets=", "days=3", "days=60"]) {
    const read = linkOf(`?agent=${AGENT_ADDR}&${bad}`).limits;
    const key = { loss: "lossUsd", leverage: "leverage", markets: "markets", days: "days" }[bad.split("=")[0]];
    assert.deepEqual(read.refused, [key], bad);
    assert.deepEqual(read.limits, {}, bad);
    assert.equal(fromLinkOf(read), true, `${bad}: dropped, and still said to come from the link`);
  }
  // Each dropped limit is named, in the page's order; the rest are taken.
  assert.deepEqual(linkOf("?days=60&loss=75&leverage=50&markets=BTC").limits, { limits: { lossUsd: 75, markets: ["BTC"] }, refused: ["leverage", "days"] });
  assert.equal(fromLinkOf(linkOf(`?agent=${AGENT_ADDR}`).limits), false, "a link with no limits: the page's own start, nothing to say");
  assert.equal(LIMIT_KEYS.lossUsd, "loss", "the words name a dropped limit by the link's own name");
});

test("the page reads its link once and whole — a private key in it clears the address bar only after the limits are read", () => {
  const page = read("../../components/trading/AgentConnect.tsx");
  const reads = [...page.matchAll(/linkOf\(window\.location\.search\)/g)];
  assert.equal(reads.length, 1, "one read of the address: never a second one after it was emptied");
  const at = (pattern) => page.search(pattern);
  assert.ok(at(/const link = linkOf\(window\.location\.search\)/) < at(/window\.history\.replaceState/), "read before the address bar is cleared");
  assert.ok(at(/window\.history\.replaceState/) < at(/const \{ limits \} = link\.limits/), "the limits come from that one read, not the address bar");
  assert.match(page, /t\('limits\.fromLink'\)/, "limits from a link are said so");
  assert.match(page, /t\('limits\.refused', \{ what: LIMIT_KEYS\[key\], value: startOf\(key\) \}\)/, "each dropped limit is named with what stands instead");
});

test("a link is anyone's to send: the address is split for checking its last characters, and the page waits for the person's word", () => {
  assert.equal(CHECK_TAIL, 6);
  const { head, tail } = addressTail(AGENT_ADDR);
  assert.equal(head + tail, AGENT_ADDR);
  assert.equal(tail, AGENT_ADDR.slice(-6));
  const page = read("../../components/trading/AgentConnect.tsx");
  assert.match(page, /const stage: Stage = !agent \|\| self \|\| wrongNetwork \|\| !confirmed \? 'agent'/, "no step past the address before the person confirms it");
  assert.match(page, /useEffect\(\(\) => setConfirmed\(false\), \[agent\]\)/, "another address, another check");
  assert.match(page, /window\.history\.replaceState\(null, '', window\.location\.pathname\)/, "a key in the link leaves the address bar");
});

test("the account's keys: the agent first, RXN's own last; ended ones gone; named ones counted against Hyperliquid's three", () => {
  const agents = [
    { name: "RXN", address: "0x" + "aa".repeat(20), validUntil: NOW + DAY },
    { name: "my bot", address: "0x" + "bb".repeat(20), validUntil: null },
    { name: "Claude", address: AGENT_ADDR, validUntil: NOW + 30 * DAY },
    { name: "old", address: "0x" + "cc".repeat(20), validUntil: NOW - 1 },
    { name: "", address: "0x" + "dd".repeat(20), validUntil: null },
  ];
  const slots = slotsOf(agents, AGENT_ADDR, NOW);
  assert.deepEqual(slots.rows.map((r) => r.name), ["Claude", "", "my bot", "RXN"]);
  assert.equal(slots.named, 3);
  assert.equal(slots.full, true);
  assert.equal(NAMED_KEYS, 3);
  assert.deepEqual(slots.approval, { name: "Claude", address: AGENT_ADDR, validUntil: NOW + 30 * DAY, rxn: false, mine: true });
  assert.equal(slots.misnamed, null);
  assert.equal(slots.rows.at(-1).rxn, true);
  assert.equal(slotsOf([{ name: "RXN valid_until 1762560000000", address: "0x" + "aa".repeat(20), validUntil: null }], null, NOW).rows[0].rxn, true, "RXN's name as approved, read back");
  assert.equal(slotsOf(agents, null, NOW).approval, null);
  assert.equal(slotsOf([], AGENT_ADDR, NOW).full, false);
});

test("the agent's key approved under RXN's own name goes no further: it has replaced the terminal's key, and the terminal would replace it", () => {
  const slots = slotsOf([{ name: "RXN", address: AGENT_ADDR, validUntil: NOW + DAY }], AGENT_ADDR, NOW);
  assert.equal(slots.approval, null, "no limits are signed for it");
  assert.equal(slots.misnamed?.address, AGENT_ADDR);
  assert.equal(slotsOf([{ name: "RXN valid_until 1762560000000", address: AGENT_ADDR, validUntil: null }], AGENT_ADDR, NOW).approval, null);
});

test("Hyperliquid is asked again only while something is awaited, ever more slowly, a minute at most", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(pollDelay), [5_000, 10_000, 20_000, 40_000, 60_000, 60_000, 60_000]);
  assert.equal(POLL_MAX_MS, 60_000);
  const page = read("../../components/trading/AgentConnect.tsx");
  assert.doesNotMatch(page, /setInterval/, "no clock that asks on its own");
  assert.match(page, /if \(document\.hidden\) return;/, "not while the page is not seen");
  assert.match(page, /const awaiting = owner !== null && \(\(stage === 'approve' && !approval\) \|\| \(removing !== null/, "only at the approval or a removal");
});

test("the choices are the engine's: every market on its list, losses and leverage within the mandate's rules, the docs' numbers the same", () => {
  assert.ok(CONNECT_MARKETS.every(marketNameAllowed));
  assert.ok(CONNECT_DEFAULTS.markets.every((m) => CONNECT_MARKETS.includes(m)));
  assert.ok(LOSS_CHOICES.every((l) => l >= AGENT_MANDATE.minLossUsd && l <= AGENT_MANDATE.maxLossUsd));
  assert.ok(LEVERAGE_CHOICES.every((l) => l >= 1 && l <= AGENT_MANDATE.maxLeverage));
  assert.ok(DAY_CHOICES.every((d) => d >= AGENT_MANDATE.minDays && d <= AGENT_MANDATE.maxDays));
  assert.deepEqual([...LEVERAGE_CHOICES], [...AGENT_CHOICES.leverage], "the page's choices are the engine's, the docs' one source");
  assert.equal(AGENT_PAGE_MAX_LEVERAGE, Math.max(...LEVERAGE_CHOICES));
  /* rxn.gg/docs says the agent market's numbers (`lib/agents/rules.ts`): the page signs the same. */
  assert.equal(AGENT.minLossUsd, AGENT_MANDATE.minLossUsd);
  assert.equal(AGENT.maxLossUsd, AGENT_MANDATE.maxLossUsd);
  assert.equal(AGENT.maxLeverage, AGENT_MANDATE.maxLeverage);
  assert.equal(AGENT.maxDays, AGENT_MANDATE.maxDays);
  assert.equal(lossOf(" $1,250.5 "), 1250.5);
  assert.equal(lossOf("12.345"), null);
  assert.equal(lossOf("abc"), null);
  // A phone's decimal key is a comma in many of the site's languages: «50,5» is $50.50, never $505. Three digits after
  // a comma are thousands, as they read in English; a sum that is neither is no sum.
  assert.deepEqual(["50,5", "50,55", "1 000,5", "1 000,50", "1,000", "1,000.50", "50,555", "12,345,678"].map(lossOf), [50.5, 50.55, 1000.5, 1000.5, 1000, 1000.5, 50_555, 12_345_678]);
  assert.deepEqual(["1.000,5", "10,000,5", "1,0000", ",5", "5,", "50,5.5"].map(lossOf), [null, null, null, null, null, null]);
  assert.equal(apiPageOf("https://app.hyperliquid.xyz/"), "https://app.hyperliquid.xyz/API");
});

/** A wallet as the page sees one: an account, a chain, and what it signs — with a made-up key, intercepted. */
function walletOf(account, { chain = "0xa4b1", decline = false, signer = account } = {}) {
  const asked = [];
  return {
    asked,
    provider: {
      async request({ method, params }) {
        asked.push(method);
        if (method === "eth_accounts") return [account.address];
        if (method === "eth_chainId") return chain;
        if (method === "eth_signTypedData_v4") {
          if (decline) throw Object.assign(new Error("no"), { code: 4001 });
          const typed = JSON.parse(params[1]);
          const { EIP712Domain: _domain, ...types } = typed.types;
          return signer.signTypedData({ domain: typed.domain, types, primaryType: typed.primaryType, message: { ...typed.message, validUntil: BigInt(typed.message.validUntil), issuedAt: BigInt(typed.message.issuedAt) } });
        }
        throw new Error(`unexpected ${method}`);
      },
    },
  };
}

const unsigned = (over = {}) => {
  const { chainId: _c, ...m } = draftAgentMandate({ account: PERSON.address, agent: AGENT_ADDR, network: "mainnet", chainId: 1, maxLossUsd: 50, maxLeverage: 3, markets: ["BTC", "ETH"], days: 7, now: NOW, keyValidUntil: NOW + 30 * DAY, ...over });
  return m;
};

test("the wallet signs the mandate on its own chain, as the account — words only: no transaction, nothing sent", async () => {
  const w = walletOf(PERSON);
  const out = await signMandate(w.provider, PERSON.address, unsigned());
  assert.equal(out.ok, true);
  assert.equal(out.signed.chainId, 42161);
  assert.equal(await agentMandateSigner(out.signed), PERSON.address.toLowerCase());
  assert.deepEqual(w.asked, ["eth_accounts", "eth_chainId", "eth_signTypedData_v4"], "no transaction, no switch of chain, nothing else");
  const back = handBack(out.signed);
  assert.equal(back.fileName, "mandate.json");
  assert.deepEqual(agentMandateOfCode(back.code), JSON.parse(back.file));
  assert.ok(!back.code.includes("22".repeat(16)) && !back.file.includes("22".repeat(16)), "no key in what goes back");
});

test("refused: declined, another account open, a contract's signature, rules the engine would not sign", async () => {
  assert.deepEqual(await signMandate(walletOf(PERSON, { decline: true }).provider, PERSON.address, unsigned()), { ok: false, reason: "DECLINED" });
  assert.deepEqual(await signMandate(walletOf(OTHER).provider, PERSON.address, unsigned()), { ok: false, reason: "ACCOUNT" });
  assert.deepEqual(await signMandate(walletOf(PERSON, { signer: OTHER }).provider, PERSON.address, unsigned()), { ok: false, reason: "CONTRACT_SIGNER" });
  const rules = walletOf(PERSON);
  assert.deepEqual(await signMandate(rules.provider, PERSON.address, unsigned({ markets: ["flx:TSLA"] })), { ok: false, reason: "RULES" });
  assert.ok(!rules.asked.includes("eth_signTypedData_v4"), "never asked to sign what the engine refuses");
  assert.deepEqual(await signMandate(walletOf(PERSON, { chain: "0x0" }).provider, PERSON.address, unsigned()), { ok: false, reason: "WALLET" });
});

test("the command that takes the code exists only with a published package", () => {
  assert.equal(codeCommandOf(null, "mainnet", "rxnm1.abc"), null);
  assert.equal(codeCommandOf("@rxn/mcp", "mainnet", "rxnm1.abc"), "npx -y @rxn/mcp connect --mandate-code rxnm1.abc");
  assert.equal(codeCommandOf("@rxn/mcp", "testnet", "rxnm1.abc"), "npx -y @rxn/mcp connect --testnet --mandate-code rxnm1.abc");
});

test("the page asks no key, sends nothing to RXN, and approves no key itself: the engine's key name is untouched (approving a key is left to the person)", () => {
  const page = read("../../components/trading/AgentConnect.tsx");
  const flow = read("./agent-connect.ts");
  for (const text of [page, flow]) {
    assert.doesNotMatch(text, /approveAgentAction|postExchange|fetch\(|privateKey|generatePrivateKey|localStorage/, "no approval sent from here, no request to RXN, no key made or kept");
  }
  assert.deepEqual([...flow.matchAll(/method: '([^']+)'/g)].map((m) => m[1]), ["eth_accounts", "eth_chainId", "eth_signTypedData_v4"]);
  assert.match(read("../../engine/agent-key.ts"), /^export const AGENT_NAME = "RXN";$/m, "the one name the engine approves keys under");
});

test("an agent is never published at the site's own address under rxn.gg/agents/", () => {
  const draft = { id: "connect", name: "Connect bot", pitch: "Trades the open of the week.", strategy: "Buy the dip, sell the rip, with stops at one percent.", markets: ["BTC"], maxLeverage: 2, lossUsd: 50, days: 7 };
  assert.equal(draftOf(draft).problem?.code, "address");
  assert.ok("draft" in draftOf({ ...draft, id: "connector" }));
});

test("the page opens only where the build trades, trading is open, agents are let in (RXN_AGENTS=open) and the package is published; anything else says «soon»", async () => {
  const { connectOpen, CONNECT_PATH } = await import("../agents/connect.ts");
  const { AGENTS } = await import("../docs.ts");
  const open = { RXN_PAUSED: "false", RXN_AGENTS: "open" };
  assert.equal(CONNECT_PATH, "/agents/connect");
  assert.equal(connectOpen(open, true, "@rxn/mcp"), true);
  assert.equal(connectOpen(open, true, null), false, "no package: nobody could walk the path to its end");
  assert.equal(connectOpen(open, true), AGENTS.package !== null, "the package as lib/docs.ts names it");
  assert.equal(connectOpen(open, false, "@rxn/mcp"), false, "a build without trading code");
  assert.equal(connectOpen({ RXN_PAUSED: "false" }, true, "@rxn/mcp"), false, "agents not let in");
  assert.equal(connectOpen({ RXN_PAUSED: "true", RXN_AGENTS: "open" }, true, "@rxn/mcp"), false, "trading paused");
  assert.equal(connectOpen({ RXN_AGENTS: "open" }, true, "@rxn/mcp"), false, "mainnet stays paused unless it says so");
});

test("Remove opens Hyperliquid and says so: the page removes nothing itself, and its words never say «Revoke»", async () => {
  const page = read("../../components/trading/AgentConnect.tsx");
  assert.match(page, /\{t\('list\.revoke'\)\} ↗/);
  const { default: en } = await import("../../i18n/messages/en/connect.ts");
  assert.equal(en.list.revoke, "Remove on Hyperliquid");
  assert.doesNotMatch(JSON.stringify(en), /Revoke|within limits you sign/, "honest words: nothing here revokes, and Hyperliquid does not hold the limits");
  assert.match(en.approve.lead, /any name but RXN/);
});
