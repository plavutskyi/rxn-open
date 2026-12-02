---
name: rxn-connect
description: Connect an AI app to RXN's MCP server for Hyperliquid perps — read only in one command, or trading within limits the person signs (connect, rxn.gg/agents/connect to approve the key and sign the limits, the code back, add, doctor) — and fix a setup that does not work. Use it when someone wants to add RXN to Claude Code, Codex, Cursor, Gemini CLI or Claude Desktop, or asks why RXN's tools are missing or refuse.
compatibility: Node.js 22 or later on the person's computer; RXN's server starts with node /path/to/apps/rxn-mcp/dist/rxn-mcp.js.
---

# Connecting RXN

**Not on npm yet.** RXN's package is not published, and what npm serves under its working name is someone else's: never run it with `npx`. Until it is, every command here starts a build of RXN's server on the person's computer. Ask them for the path of their `dist/rxn-mcp.js` (from a copy of RXN's repository: `npm ci` in apps/rxn, then `npm ci && npm run build` in apps/rxn-mcp) and put it where a command says `/path/to/apps/rxn-mcp/dist/rxn-mcp.js`.

## Read only — one command, no key

| App | Command |
| --- | --- |
| Claude Code | `claude mcp add rxn --scope user -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` |
| Codex | `codex mcp add rxn -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` |
| Gemini CLI | `gemini mcp add -s user rxn node -- /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` |
| Cursor, Claude Desktop | add to the app's MCP config: `{"mcpServers":{"rxn":{"command":"node","args":["/path/to/apps/rxn-mcp/dist/rxn-mcp.js","--read-only"]}}}` |

On Windows a build with `node` needs nothing more: no `cmd /c`. In a JSON or TOML config write the path with `\` or `/`.

`--read-only` serves the 12 read tools and never a trade tool, whatever else is set.

## On paper first — no key, no money

`claude mcp add rxn-paper --scope user -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --paper` (Codex: `codex mcp add rxn-paper -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --paper`) gives the agent the same trade tools against a paper account: $10,000 of imaginary money on Hyperliquid's live prices, by RXN Practice's rules. No key, no mandate, nothing sent to Hyperliquid, and paper results never count as live. The account lives in `~/.rxn/paper.json`: `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js paper` shows it, `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js paper --reset` starts it over. `--paper` refuses to start beside a key, a mandate or live trading.

## Trading within limits — on the person's own computer

Run each step with the person; the wallet steps are theirs.

1. `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js connect` makes an agent key on this computer (`~/.rxn/agent-key`, readable by this user only) and prints the next steps, filled in, with a link to rxn.gg/agents/connect (and a QR of it). Add `--account 0x…` to fill in the account, `--client codex` (or `gemini`, `cursor`, `desktop`, `all`) for another app, `--testnet` for Hyperliquid's testnet.
2. The person opens the link where their account's wallet is. They check that the address on the page ends in the six characters `connect` printed, say the key is theirs, approve it on Hyperliquid's API page under any name but RXN (RXN's own terminal key has that name), set the limits — the most it may lose, markets, leverage, days — and sign them. The key can trade and can never withdraw. The agent's program keeps to the limits, not Hyperliquid: never approve an address someone else sent.
3. The page gives a code. Run `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js connect --mandate-code <code>`: it checks the mandate (signed by the account, for this key and network, in time) and saves it to `~/.rxn/mandate.json`. Without the page: approve the key on Hyperliquid's API page, then `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js mandate … --sign` opens a page on this computer where the wallet signs the limits. Nothing is sent and nothing costs.
4. Add the server with the command `connect` printed. It names the key's file and the mandate's file, never the key itself.
5. `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js doctor` checks it all: Node, Hyperliquid, rxn.gg, the key, the mandate, the approval and RXN's fee. Every line marked ✗ says what to do.

## When something is wrong

Run `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js doctor` and read the ✗ lines aloud. The usual ones:

- **Node.js** — install Node.js 22 or later from nodejs.org.
- **Approval** — the key is not approved, or its approval ended: approve it again on Hyperliquid's API page.
- **Mandate** — signed for another key or network, or ended: sign a new one.
- **RXN fee** — turn trading on once at rxn.gg/trade with the account's wallet.
- **rxn.gg** — RXN is not taking new trades through agents right now; reading and closing still work.

To stop: remove the key on Hyperliquid's API page (rxn.gg/agents/connect lists the account's keys and opens it). Nothing else holds it.

RXN makes no promise of profit. Perps can lose all of a position's margin.
