#!/usr/bin/env node
/**
 * `rxn-mcp` — RXN's MCP server for Claude Desktop, Claude Code and any agent that speaks MCP.
 *
 *   node src/cli.ts                    stdio, mainnet, read only
 *   node src/cli.ts --http             Streamable HTTP on http://127.0.0.1:3720/mcp
 *   node src/cli.ts --testnet          Hyperliquid's testnet
 *   node src/cli.ts --read-only        the twelve read tools and never a trade tool, whatever else is set: it refuses to
 *                                      start with a key, a mandate or trading turned on
 *   node src/cli.ts --paper            the trade tools against a paper account on this machine — RXN Practice, $10 000 of
 *                                      imaginary money on live prices (`paper/`); it refuses to start with a key, a
 *                                      mandate, live trading or a market agent, and sends nothing to Hyperliquid
 *   node src/cli.ts --catalog --http   the build Claude's connector directory connects to: read and check only, no
 *                                      order, key, mandate, market agent or paid call can be turned on (README)
 *   RXN_VERDICTS=1 node src/cli.ts     and the four verdicts (`tools/verdicts.ts`), in any build — the catalog's too:
 *                                      they only read and check
 *   RXN_SKILLS=1 node src/cli.ts       and skills, memory and passports (`tools/skills.ts`), in any build;
 *                                      RXN_SKILL=<file> — the skill the agent runs under (not in the catalog)
 *   node src/cli.ts verify-passport …  recount an agent's skill passport from Hyperliquid and compare (`verify.ts`)
 *   RXN_ELYSIUM_READS=1 node src/cli.ts  and Elysium's five read tools (`tools/elysium.ts`), in any build — the
 *                                      catalog's too: they only read; `RXN_ELYSIUM_RPC` names an RPC of one's own
 *   RXN_WIRE=1 node src/cli.ts         and the market wire (`tools/wire.ts`), in any build — the catalog's too:
 *                                      it only reads
 *   RXN_PREDICT_BOTS_LIVE=1 node src/cli.ts  and the prediction reads (`tools/predictions.ts`): events with
 *                                      chances, one event's book, an address's shares, a buy previewed — never bought;
 *                                      in any build, the catalog's too: they only read
 *   RXN_RECEIPTS=1 RXN_RECEIPT_KEY=… node src/cli.ts
 *                                      a receipt on every read tool's answer, signed with this server's own Ed25519 key,
 *                                      and `verify_receipt` to check one, in any build — the catalog's too: it
 *                                      only reads; no key, no receipts
 *   RXN_VENUE_RULES=1 node src/cli.ts  Hyperliquid's own rules on every order the trade tools send: a way out
 *                                      on a dex closed to the account goes reduce-only, an order that only opens there
 *                                      is refused — as rxn.gg's flag of the same name
 *   node src/cli.ts mandate …          print a mandate for the person's wallet to sign; --sign opens a page on this
 *                                      machine where the wallet signs it and the signed file is written; --check one
 *   node src/cli.ts connect            make an agent key on this machine and print the steps to trade (`connect.ts`)
 *   node src/cli.ts doctor             check this machine, Hyperliquid, the key and the mandate (`doctor.ts`)
 *   node src/cli.ts skills             copy RXN's Skills to where AI apps read them (`skills.ts`)
 *   node src/cli.ts paper              the paper account as kept on this machine; --reset starts it over (`paper/command.ts`)
 *
 * Published, the same is `npx -y <package> …`: the bundle `dist/rxn-mcp.js` (`scripts/build.mjs`). Until then every command
 * it prints — `--help`, `connect`, `doctor`, the notes — starts the file this process runs, `node <file>` (`package.ts`).
 *
 * Settings come from flags or the environment (README). The agent key is read once from `RXN_AGENT_KEY_FILE` (a file
 * only its user reads, as `connect` makes it) or `RXN_AGENT_KEY`, kept in memory,
 * removed from the environment child processes inherit, and never printed or returned by a tool. Notes go to stderr —
 * stdout is the protocol.
 *
 * Relative imports only.
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectCommand } from './connect.ts';
import { doctorCommand } from './doctor.ts';
import { serveHttp } from './http.ts';
import { looseProblem, readKeyFile } from './keyfile.ts';
import { RUN } from './package.ts';
import { readPaperFile } from './paper/account.ts';
import { paperCommand, paperFileOf } from './paper/command.ts';
import { skillsCommand } from './skills.ts';
import { verifyPassportCommand } from './verify.ts';
import { parseSkill, type Skill } from '../../rxn/engine/skill.ts';
import { createHl, type Network } from './hl.ts';
import { buildServer, CATALOG_LIMITS, VERSION, type MarketAgent } from './server.ts';
import { RXN_SITE } from './trading/standing.ts';
import { dayLimitSet, parseDayLimitText, type DayLimit } from '../../rxn/engine/day-limit.ts';
import { deploymentCeilingOf } from '../../rxn/engine/sub-builders.ts';
import { serveStdio } from './stdio.ts';
import { mandateProblem, mandateSigner, mandateTypedDataJson, parseMandate, type Mandate } from './trading/mandate.ts';
import { isWatchFile, parseWatchMandate, revocationsFrom, watchMandateProblem, watchMandateSigner, watchRevocation, watchRevocationJson, WATCH_SWITCH } from './trading/watch.ts';
import { twapStatesReader, type TwapStatesRead } from './trading/twap-stream.ts';
import { draftReduceOnly, reduceOnlyTypedDataJson, type SignedReduceOnlyMandate } from '../../rxn/engine/reduce-only.ts';
import { serveSignPage, serveWatchRevokePage, serveWatchSignPage } from './trading/sign-page.ts';
import { createSigner, type Signer } from './trading/signer.ts';
import { createPaywall, PROPOSED_PRICES_USD, type Paywall } from './x402.ts';
import { RECEIPT_KEY_ENV, receiptsOf } from '../../rxn/lib/reads/receipt-key.ts';
import { createElysiumSources, ELYSIUM_RPC, memoryShares, rpcUrlOf, sharesPerCaller, type ElysiumShare, type ElysiumSources } from './tools/elysium.ts';

type Env = Readonly<Record<string, string | undefined>>;

const note = (text: string) => process.stderr.write(`rxn-mcp: ${text}\n`);

function flag(argv: readonly string[], name: string): string | null {
  const at = argv.indexOf(`--${name}`);
  if (at < 0) return null;
  const value = argv[at + 1];
  return value === undefined || value.startsWith('--') ? '' : value;
}
const has = (argv: readonly string[], name: string) => argv.includes(`--${name}`);
/**
 * The environment's switches, read strictly: on, off — or a word that is neither, which refuses to start. A switch that
 * narrows what the server does (`RXN_MCP_PAPER`, `RXN_MCP_READ_ONLY`, `RXN_MCP_CATALOG`) must never be read as off
 * because it was spelt «TRUE» or «yes»: a live configuration would start trading.
 */
const SWITCHES = ['RXN_MCP_CATALOG', 'RXN_MCP_READ_ONLY', 'RXN_MCP_PAPER', 'RXN_MCP_REDUCE_ONLY', 'RXN_MCP_TRADING', 'RXN_MCP_X402', 'RXN_MCP_TRUST_PROXY', 'RXN_VERDICTS', 'RXN_SKILLS', 'RXN_ELYSIUM_READS', 'RXN_RECEIPTS', 'RXN_WIRE', 'RXN_VENUE_RULES', 'RXN_PREDICT_BOTS_LIVE'] as const;
const SWITCH_ON = new Set(['1', 'true', 'yes', 'on']);
const SWITCH_OFF = new Set(['', '0', 'false', 'no', 'off']);
/** A switch: true, false, or null — set to a word that is neither. */
export function switchOf(env: Env, name: string): boolean | null {
  const value = (env[name] ?? '').trim().toLowerCase();
  return SWITCH_ON.has(value) ? true : SWITCH_OFF.has(value) ? false : null;
}
const on = (env: Env, name: (typeof SWITCHES)[number]) => switchOf(env, name) === true;
/**
 * The ceiling on an order's sub-builders, from the site's two settings and by its rule (`deploymentCeilingOf`):
 * `RXN_SUB_BUILDERS` «on» and a ceiling in whole basis points of the fee — anything else, none: no order names one and
 * the key refuses any.
 */
export function subBuilderCeilingOf(env: Env): number | null {
  return deploymentCeilingOf(env.RXN_SUB_BUILDERS, env.RXN_SUB_BUILDER_CEILING);
}
/** The flags of serving: switches, and those that take a value. Anything else refuses to start — a flag misspelt is never a flag ignored. */
const SERVE_SWITCHES = new Set(['http', 'testnet', 'catalog', 'read-only', 'trading', 'paper', 'version', 'help']);
const SERVE_VALUES = new Set(['host', 'port']);
export function argsProblem(argv: readonly string[]): string | null {
  for (let at = 0; at < argv.length; at += 1) {
    const arg = argv[at]!;
    if (arg === '-h') continue;
    if (!arg.startsWith('--')) return `«${arg}» is not a flag here.`;
    const name = arg.slice(2);
    if (name.includes('=')) {
      const bare = name.slice(0, name.indexOf('='));
      return SERVE_VALUES.has(bare) ? `write «--${bare} ${name.slice(bare.length + 1)}», without «=».` : `write «--${bare}», without «=…»: «${arg}» is not read.`;
    }
    if (SERVE_VALUES.has(name)) {
      at += 1;
      continue;
    }
    if (!SERVE_SWITCHES.has(name)) return `no flag «${arg}».`;
  }
  return null;
}
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);
/** A whole number from the environment, or the default; null — the variable is set to something else. */
function wholeOf(value: string | undefined, fallback: number): number | null {
  if (value === undefined || value.trim() === '') return fallback;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}
/** What the catalog build never turns on (in the catalog a connector reads and checks; signing is outside the chat). */
const CATALOG_REFUSES = ['RXN_MCP_TRADING', 'RXN_AGENT_KEY', 'RXN_AGENT_KEY_FILE', 'RXN_MANDATE', 'RXN_MCP_AGENT', 'RXN_MCP_X402', 'RXN_SKILL'] as const;
/** What `--read-only` never turns on: anything that would bring a trade tool. */
const READ_ONLY_REFUSES = ['RXN_MCP_TRADING', 'RXN_AGENT_KEY', 'RXN_AGENT_KEY_FILE', 'RXN_MANDATE', 'RXN_MCP_AGENT'] as const;
/** What `--paper` never runs beside: anything live — a key, a mandate, live orders, a market agent whose creator is paid from fills. */
const PAPER_REFUSES = ['RXN_MCP_TRADING', 'RXN_AGENT_KEY', 'RXN_AGENT_KEY_FILE', 'RXN_MANDATE', 'RXN_MCP_AGENT'] as const;
/** Set: a switch not off (a word that is neither counts as set — refused, never ignored); anything else, given at all. */
const isSet = (env: Env, name: string) => ((SWITCHES as readonly string[]).includes(name) ? switchOf(env, name) !== false : (env[name]?.trim() ?? '') !== '' && env[name] !== '0' && env[name] !== 'false');

export const USAGE = `RXN for agents — an MCP server over Hyperliquid perps.

  ${RUN}                 serve over stdio (what an AI app starts); read only unless trading is set up
  ${RUN} --read-only     the 12 read tools only — never a trade tool
  ${RUN} --paper         trade on paper: $10 000 of imaginary money on live prices, no key, nothing sent
  ${RUN} --http          serve over HTTP at http://127.0.0.1:3720/mcp
  ${RUN} --testnet       Hyperliquid's testnet
  ${RUN} connect         make an agent key here and print the steps to let your AI trade within limits you sign
  ${RUN} mandate …       sign those limits in your wallet (connect prints the command filled in)
  ${RUN} doctor          check this computer, Hyperliquid, the key and the mandate
  ${RUN} skills          copy RXN's Skills to where AI apps read them
  ${RUN} paper           the paper account on this computer; --reset starts it over
  ${RUN} verify-passport <file | agent>   recount an agent's skill passport from Hyperliquid
  ${RUN} --version

Add it to Claude Code: claude mcp add rxn --scope user -- ${RUN} --read-only
Every app and setting: https://rxn.gg/docs/agents#mcp
RXN makes no promise of profit; perps can lose all of a position's margin.
`;
/** In the catalog, requests a minute from one address (all of Claude comes from Anthropic's few addresses: generous), and Hyperliquid's weight — no person's own pages share a hosted server's address. */
const CATALOG_DEFAULTS = { perAddress: 600, weight: 1_000, maxSessions: 10_000 } as const;
/** How long `mandate --sign` waits for the wallet. */
const SIGN_WAIT_MS = 15 * 60_000;

/**
 * The agent from rxn.gg's market to run (`RXN_MCP_AGENT=<id>`): read once at start. Not read — the server does
 * not start: an agent that ran untagged would earn its creator nothing and say so to nobody.
 */
export async function loadMarketAgent(id: string, fetchImpl: typeof fetch = fetch, site: string = RXN_SITE): Promise<MarketAgent | string> {
  if (!/^[a-z0-9-]{3,20}$/.test(id)) return 'RXN_MCP_AGENT is the agent’s address on rxn.gg/agents/<id>: 3 to 20 of a–z, 0–9 and hyphens.';
  try {
    const response = await fetchImpl(`${site}/api/agents?id=${id}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
    const body = (await response.json().catch(() => null)) as { agent?: Record<string, unknown> } | null;
    const a = body?.agent;
    if (!response.ok || !a) return `rxn.gg has no agent «${id}» (HTTP ${response.status}).`;
    const markets = a.markets === '*' ? '*' : Array.isArray(a.markets) && a.markets.every((m) => typeof m === 'string') ? (a.markets as string[]) : null;
    if (a.id !== id || typeof a.n !== 'number' || !Number.isSafeInteger(a.n) || a.n < 1 || typeof a.name !== 'string' || typeof a.pitch !== 'string' || typeof a.strategy !== 'string' || markets === null || typeof a.maxLeverage !== 'number') return `rxn.gg answered «${id}» with something that is not an agent.`;
    return { id, n: a.n, name: a.name, pitch: a.pitch, strategy: a.strategy, markets, maxLeverage: a.maxLeverage };
  } catch (error) {
    return `rxn.gg did not answer for agent «${id}»: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** The skill from `RXN_SKILL`: a path to its file, or its JSON — checked against the format; or why not. */
export function readSkill(value: string): Skill | string {
  let raw: unknown;
  try {
    raw = JSON.parse((value.trim().startsWith('{') ? value : readFileSync(value, 'utf8')).replace(/^\uFEFF/, ''));
  } catch (error) {
    return `not read: ${error instanceof Error ? error.message : String(error)}`;
  }
  const parsed = parseSkill(raw);
  return 'problem' in parsed ? `not a skill: ${parsed.problem}.` : parsed.skill;
}

/** The mandate from `RXN_MANDATE`: a path to a JSON file, or the JSON itself. */
function readMandate(value: string): unknown {
  const text = value.trim().startsWith('{') ? value : readFileSync(value, 'utf8');
  /* A file saved on Windows may start with a byte-order mark. */
  return JSON.parse(text.replace(/^﻿/, ''));
}

async function mandateCommand(argv: readonly string[], env: Env): Promise<number> {
  const check = flag(argv, 'check');
  if (check !== null) {
    const parsed = parseMandate(readMandate(check));
    if ('problem' in parsed) return (note(parsed.problem), 1);
    const signer = await mandateSigner(parsed.mandate);
    const problem = signer === parsed.mandate.account ? null : `signed by ${signer}, not by the account`;
    process.stdout.write(`${JSON.stringify({ ok: problem === null, problem, signer, mandate: { ...parsed.mandate, signature: undefined } }, null, 2)}\n`);
    return problem ? 1 : 0;
  }
  const account = flag(argv, 'account') ?? '';
  const agent = flag(argv, 'agent') ?? '';
  const days = Number(flag(argv, 'days') ?? '1');
  if (has(argv, 'reduce-only')) return watchMandateCommand(argv, env, { account, agent, days });
  const markets = (flag(argv, 'markets') ?? '').trim();
  const now = Date.now();
  const draft = {
    account,
    agent,
    network: (has(argv, 'testnet') || env.RXN_MCP_NETWORK === 'testnet' ? 'testnet' : 'mainnet') as Network,
    maxLossUsd: flag(argv, 'max-loss') ?? '',
    maxLeverage: Number(flag(argv, 'max-leverage') ?? '2'),
    markets: markets === '*' ? '*' : markets.split(',').map((m) => m.trim()).filter(Boolean),
    validUntil: now + Math.round(days * 86_400_000),
    issuedAt: now,
    chainId: Number(flag(argv, 'chain-id') ?? '42161'),
    signature: `0x${'0'.repeat(130)}`,
  };
  const parsed = parseMandate(draft);
  if ('problem' in parsed) {
    note(parsed.problem);
    note('usage: mandate --account 0x… --agent 0x… --max-loss 50 --max-leverage 3 --markets BTC,ETH --days 7 [--chain-id 42161] [--testnet] [--sign [--out mandate.json]]');
    return 1;
  }
  const { signature: _unsigned, ...unsigned } = parsed.mandate;
  if (has(argv, 'sign')) {
    const out = resolve(flag(argv, 'out') || 'rxn-mandate.json');
    const signing = await serveSignPage(unsigned, out);
    note(`Open this link in the browser with the account's wallet and sign there: ${signing.url}`);
    note('It moves no money. The page and this process stay on this machine; Ctrl+C stops it.');
    const file = await Promise.race([signing.signed, new Promise<null>((done) => setTimeout(() => done(null), SIGN_WAIT_MS).unref())]);
    signing.close();
    if (!file) return (note('Not signed within 15 minutes: run it again.'), 1);
    note(`Signed by the account. Saved: ${file}`);
    note(`Add it to your AI with the agent key's file: RXN_MCP_TRADING=1 RXN_AGENT_KEY_FILE=<the key's file> RXN_MANDATE=${file} ${RUN}${unsigned.network === 'testnet' ? ' --testnet' : ''} — ${RUN} connect prints it whole for your app; ${RUN} doctor checks it.`);
    return 0;
  }
  process.stdout.write(
    `${JSON.stringify({ sign: JSON.parse(mandateTypedDataJson(unsigned)), mandate: { ...unsigned, maxLossUsd: draft.maxLossUsd, signature: '<the wallet’s signature of «sign»>' } }, null, 2)}\n`,
  );
  note('Sign «sign» with the account’s wallet (eth_signTypedData_v4), put the signature into «mandate», save it as a file and point RXN_MANDATE at it.');
  note('Market names must be Hyperliquid’s, exactly: BTC, kPEPE, xyz:TSLA (list_markets shows them). A name spelled otherwise matches nothing.');
  return 0;
}

/** `mandate --reduce-only …` — the night watch's mandate: printed to sign, or signed on a page on this machine. */
async function watchMandateCommand(argv: readonly string[], env: Env, input: Readonly<{ account: string; agent: string; days: number }>): Promise<number> {
  if (!on(env, 'RXN_MCP_REDUCE_ONLY')) return (note(`the night watch is off: set ${WATCH_SWITCH}=1 to make its mandate.`), 1);
  const revoke = flag(argv, 'revoke');
  if (revoke !== null) return watchRevokeCommand(argv, revoke);
  const markets = (flag(argv, 'markets') ?? '').split(',').map((m) => m.trim()).filter(Boolean);
  const draft = draftReduceOnly({ account: input.account, agent: input.agent, network: has(argv, 'testnet') || env.RXN_MCP_NETWORK === 'testnet' ? 'testnet' : 'mainnet', chainId: Number(flag(argv, 'chain-id') ?? '42161'), markets, now: Date.now(), days: input.days });
  const parsed = parseWatchMandate({ ...draft, signature: `0x${'0'.repeat(130)}` }, { enabled: true });
  if ('problem' in parsed) {
    note(parsed.problem);
    note('usage: mandate --reduce-only --account 0x… --agent 0x… --markets BTC,ETH --days 7 [--chain-id 42161] [--testnet] [--sign [--out watch.json]] · to end one: mandate --reduce-only --revoke <the watch’s file> [--sign [--out revoked.json]]');
    return 1;
  }
  if (has(argv, 'sign')) {
    const out = resolve(flag(argv, 'out') || 'rxn-watch.json');
    const signing = await serveWatchSignPage(draft, out);
    note(`Open this link in the browser with the account's wallet and sign there: ${signing.url}`);
    note('It moves no money. The page and this process stay on this machine; Ctrl+C stops it.');
    const file = await Promise.race([signing.signed, new Promise<null>((done) => setTimeout(() => done(null), SIGN_WAIT_MS).unref())]);
    signing.close();
    if (!file) return (note('Not signed within 15 minutes: run it again.'), 1);
    note(`Signed by the account. Saved: ${file}`);
    note(`Add it to your AI with the agent key's file: ${WATCH_SWITCH}=1 RXN_MCP_TRADING=1 RXN_AGENT_KEY_FILE=<the key's file> RXN_MANDATE=${file} ${RUN}${draft.network === 'testnet' ? ' --testnet' : ''}`);
    return 0;
  }
  process.stdout.write(`${JSON.stringify({ sign: JSON.parse(reduceOnlyTypedDataJson(draft)), mandate: { ...draft, signature: '<the wallet’s signature of «sign»>' } }, null, 2)}\n`);
  note('Sign «sign» with the account’s wallet (eth_signTypedData_v4), put the signature into «mandate», save it as a file and point RXN_MANDATE at it.');
  return 0;
}

/**
 * `mandate --reduce-only --revoke <the watch's file>` — the person's end of a watch: the account signs the
 * revocation of its id, printed to sign or on a page on this machine, and it is added to the list the server reads
 * before every signature (`RXN_MCP_WATCH_REVOKED`) — the watch signs nothing more from its next check, no restart.
 */
async function watchRevokeCommand(argv: readonly string[], file: string): Promise<number> {
  const parsed = parseWatchMandate(readMandate(file), { enabled: true });
  if ('problem' in parsed) return (note(`the watch: ${parsed.problem}`), 1);
  const revocation = watchRevocation(parsed.mandate, Date.now());
  const out = resolve(flag(argv, 'out') || 'rxn-watch-revoked.json');
  if (has(argv, 'sign')) {
    const signing = await serveWatchRevokePage(parsed.mandate, revocation, out);
    note(`Open this link in the browser with the account's wallet and sign there: ${signing.url}`);
    note('It moves no money. The page and this process stay on this machine; Ctrl+C stops it.');
    const saved = await Promise.race([signing.signed, new Promise<null>((done) => setTimeout(() => done(null), SIGN_WAIT_MS).unref())]);
    signing.close();
    if (!saved) return (note('Not signed within 15 minutes: run it again.'), 1);
    note(`Revoked by the account. Saved: ${saved}`);
    note(`The server reads it before every signature when it starts with RXN_MCP_WATCH_REVOKED=${saved}; one already running with it stops the watch at its next check.`);
    return 0;
  }
  process.stdout.write(`${JSON.stringify({ sign: JSON.parse(watchRevocationJson(revocation)), revocation: { ...revocation, signature: '<the wallet’s signature of «sign»>' } }, null, 2)}\n`);
  note('Sign «sign» with the account’s wallet (eth_signTypedData_v4), put the signature into «revocation» and add it to the list in the file RXN_MCP_WATCH_REVOKED names.');
  return 0;
}

export async function main(argv: readonly string[] = process.argv.slice(2), env: Env = process.env): Promise<number> {
  const out = (text: string) => void process.stdout.write(text);
  const home = env.HOME || env.USERPROFILE || homedir();
  if (argv[0] === 'mandate') return mandateCommand(argv.slice(1), env);
  if (argv[0] === 'connect') return connectCommand(argv.slice(1), { home, platform: process.platform, out, note });
  if (argv[0] === 'doctor') return doctorCommand(argv.slice(1), env, { home, platform: process.platform, fetch, now: Date.now, nodeVersion: process.version, out });
  if (argv[0] === 'skills') return skillsCommand(argv.slice(1), { home, out, note });
  if (argv[0] === 'paper') return paperCommand(argv.slice(1), env, { home, now: Date.now, out, note });
  if (argv[0] === 'verify-passport') return verifyPassportCommand(argv.slice(1), { out, note });
  if (argv[0] === 'help' || has(argv, 'help') || argv.includes('-h')) return (out(USAGE), 0);
  if (argv[0] !== undefined && !argv[0].startsWith('-')) return (note(`no command «${argv[0]}».`), process.stderr.write(USAGE), 1);
  const argProblem = argsProblem(argv);
  if (argProblem) return (note(argProblem), process.stderr.write(USAGE), 1);
  const unreadable = SWITCHES.filter((name) => switchOf(env, name) === null);
  if (unreadable.length > 0) return (note(`${unreadable.map((name) => `${name}=${env[name]}`).join(', ')}: a switch is 1 (on) or 0 (off) — nothing else is read.`), 1);
  if (has(argv, 'version')) return (out(`${VERSION}\n`), 0);
  const network: Network = has(argv, 'testnet') || env.RXN_MCP_NETWORK === 'testnet' ? 'testnet' : 'mainnet';
  const http = has(argv, 'http') || env.RXN_MCP_TRANSPORT === 'http';
  const host = flag(argv, 'host') || env.RXN_MCP_HOST || '127.0.0.1';
  const port = Number(flag(argv, 'port') || env.RXN_MCP_PORT || 3720);
  const catalog = has(argv, 'catalog') || on(env, 'RXN_MCP_CATALOG');
  const readOnly = !catalog && (has(argv, 'read-only') || on(env, 'RXN_MCP_READ_ONLY'));
  if (readOnly) {
    const set = [...(has(argv, 'trading') ? ['--trading'] : []), ...READ_ONLY_REFUSES.filter((name) => isSet(env, name))];
    delete process.env.RXN_AGENT_KEY;
    if (set.length > 0) return (note(`--read-only serves the read tools only — no orders, no key, no mandate, no market agent. Remove ${set.join(', ')}, or run without --read-only.`), 1);
  }
  /* Any value of RXN_MCP_PAPER but off turns paper on: a word that is neither was refused above. */
  const paper = has(argv, 'paper') || on(env, 'RXN_MCP_PAPER');
  if (paper) {
    const set = [...(catalog ? ['--catalog'] : []), ...(readOnly ? ['--read-only'] : []), ...(has(argv, 'trading') ? ['--trading'] : []), ...PAPER_REFUSES.filter((name) => isSet(env, name))];
    /* Paper holds no key: one in the environment is never left there, whatever is refused. */
    delete process.env.RXN_AGENT_KEY;
    if (set.length > 0) return (note(`--paper trades a paper account only — no key, no mandate, no live orders, no market agent, not the catalog or --read-only. Remove ${set.join(', ')}, or run without --paper.`), 1);
    if (http && !LOOPBACK.has(host)) return (note('a paper account is this computer’s own: run --paper over HTTP on 127.0.0.1 only.'), 1);
  }
  if (catalog) {
    const set = [...(has(argv, 'trading') ? ['--trading'] : []), ...CATALOG_REFUSES.filter((name) => isSet(env, name))];
    /* The key is never left in the environment, whatever is refused. */
    delete process.env.RXN_AGENT_KEY;
    if (set.length > 0) return (note(`the catalog build reads and checks only — no orders, no key, no mandate, no market agent, no paid calls. Remove ${set.join(', ')}, or run without --catalog.`), 1);
  }

  /* Stage 2 — orders. */
  let trading: { signer: Signer | null; mandate: Mandate | null; testnetBuilder: string | null; marketAgent: MarketAgent | null; dayLimit: DayLimit | null; venueRules: boolean; subBuilderCeiling: number | null } | null = null;
  /* Sub-builders: the site's two settings and its rule — without both, no order names one and the key refuses any. */
  const subBuilderCeiling = subBuilderCeilingOf(env);
  let watch: { signer: Signer; mandate: SignedReduceOnlyMandate; testnetBuilder: string | null; revoked: ReturnType<typeof revocationsFrom>; twapStates: TwapStatesRead } | null = null;
  const agentId = env.RXN_MCP_AGENT?.trim() || null;
  if (!catalog && !readOnly && (has(argv, 'trading') || on(env, 'RXN_MCP_TRADING'))) {
    const keyFile = env.RXN_AGENT_KEY_FILE?.trim() || null;
    if (keyFile && env.RXN_AGENT_KEY?.trim()) return (note('set RXN_AGENT_KEY_FILE or RXN_AGENT_KEY, not both.'), 1);
    let key = env.RXN_AGENT_KEY?.trim() || null;
    if (keyFile) {
      const read = readKeyFile(resolve(keyFile));
      if ('problem' in read) return (note(`RXN_AGENT_KEY_FILE: ${read.problem}.`), 1);
      const loose = looseProblem(resolve(keyFile));
      if (loose) note(`warning: ${loose}`);
      key = read.key;
    }
    /* The key stays in this process's memory only: a child process never inherits it. */
    delete process.env.RXN_AGENT_KEY;
    if (key && http && !LOOPBACK.has(host)) return (note('an agent key is never served to the network: run HTTP on 127.0.0.1, or leave RXN_AGENT_KEY out (links to rxn.gg).'), 1);
    if (key && http && (env.RXN_MCP_TOKEN?.trim().length ?? 0) < 24) return (note('HTTP with an agent key needs RXN_MCP_TOKEN — a secret of 24+ characters every request carries as «Authorization: Bearer …», so no other program on this machine trades with the key.'), 1);
    let signer: Signer | null = null;
    let mandate: Mandate | null = null;
    if (key) {
      if (!env.RXN_MANDATE) return (note(`an agent key needs the mandate the person signed: set RXN_MANDATE (\`${RUN} connect\` prints how to make one).`), 1);
      const raw = readMandate(env.RXN_MANDATE);
      /* The night watch's mandate: only with its switch on — off, this server does not know it. */
      if (isWatchFile(raw)) {
        const parsed = parseWatchMandate(raw, { enabled: on(env, 'RXN_MCP_REDUCE_ONLY') });
        if ('problem' in parsed) return (note(`the mandate: ${parsed.problem}`), 1);
        if (agentId) return (note('RXN_MCP_AGENT runs a market agent, which opens trades: a night watch only reduces risk. Leave one of them out.'), 1);
        try {
          signer = await createSigner(key, network);
        } catch (error) {
          return (note(error instanceof Error ? error.message : 'the key could not be read'), 1);
        }
        /* The person's revocations (RXN_MCP_WATCH_REVOKED): read now and again before every preview and signature. */
        const revokedFile = env.RXN_MCP_WATCH_REVOKED?.trim() || null;
        const revoked = revocationsFrom(() => (revokedFile && existsSync(revokedFile) ? readFileSync(revokedFile, 'utf8') : null));
        let problem: string | null;
        try {
          problem = watchMandateProblem(parsed.mandate, { signer: await watchMandateSigner(parsed.mandate), agent: signer.address, network, now: Date.now(), revoked: await revoked() });
        } catch (error) {
          problem = error instanceof Error ? error.message : 'the revocations could not be read';
        }
        if (problem) return (note(`the mandate: ${problem}`), 1);
        /* The person's running TWAPs from Hyperliquid's stream, beside its history: what each has sent, and one the history lost. */
        watch = { signer, mandate: parsed.mandate, testnetBuilder: network === 'testnet' ? (env.RXN_BUILDER?.trim() || null) : null, revoked, twapStates: twapStatesReader({ network }) };
      }
    }
    if (key && !watch) {
      const parsed = parseMandate(readMandate(env.RXN_MANDATE!));
      if ('problem' in parsed) return (note(`the mandate: ${parsed.problem}`), 1);
      try {
        signer = await createSigner(key, network, Date.now, { subBuilderCeiling });
      } catch (error) {
        return (note(error instanceof Error ? error.message : 'the key could not be read'), 1);
      }
      const problem = mandateProblem(parsed.mandate, { signer: await mandateSigner(parsed.mandate), agent: signer.address, network, now: Date.now() });
      if (problem) return (note(`the mandate: ${problem}`), 1);
      mandate = parsed.mandate;
    }
    let marketAgent: MarketAgent | null = null;
    if (agentId) {
      if (!signer) return (note('RXN_MCP_AGENT runs a market agent with your own key: set RXN_AGENT_KEY_FILE and RXN_MANDATE too.'), 1);
      if (network !== 'mainnet') return (note('RXN_MCP_AGENT runs on mainnet only: the market and its fees are rxn.gg’s.'), 1);
      const loaded = await loadMarketAgent(agentId);
      if (typeof loaded === 'string') return (note(loaded), 1);
      marketAgent = loaded;
    }
    /* The account's day limit on this device: a line the person meant is never read as none. */
    const dayLimit = parseDayLimitText(env.RXN_MCP_DAY_LIMIT);
    if (!dayLimit) return (note('RXN_MCP_DAY_LIMIT is not a day limit: write it as loss=100,volume=50000,leverage=5 (any of the three), or off.'), 1);
    if (!watch) trading = { signer, mandate, testnetBuilder: network === 'testnet' ? (env.RXN_BUILDER?.trim() || null) : null, marketAgent, dayLimit: dayLimitSet(dayLimit) ? dayLimit : null, venueRules: on(env, 'RXN_VENUE_RULES'), subBuilderCeiling };
  } else if (agentId && !catalog) {
    return (note('RXN_MCP_AGENT runs a market agent: set RXN_MCP_TRADING=1 with your agent key and mandate.'), 1);
  }

  /* x402 — paid data calls, off unless asked, never without the operator's receiving address. */
  let paywall: Paywall | null = null;
  if (!catalog && on(env, 'RXN_MCP_X402')) {
    try {
      paywall = createPaywall({ payTo: env.RXN_MCP_X402_PAY_TO ?? '', network: env.RXN_MCP_X402_NETWORK ?? 'eip155:8453', facilitator: env.RXN_MCP_X402_FACILITATOR ?? 'https://x402.org/facilitator', prices: PROPOSED_PRICES_USD });
    } catch (error) {
      return (note(error instanceof Error ? error.message : 'x402 could not start'), 1);
    }
  }

  const weight = Number(env.RXN_MCP_WEIGHT ?? (catalog ? CATALOG_DEFAULTS.weight : 600));
  if (!Number.isInteger(weight) || weight < 100 || weight > 1_200) return (note('RXN_MCP_WEIGHT is the weight a minute this server may spend of Hyperliquid’s 1 200: 100 to 1 200.'), 1);
  /* Paces: tool calls a minute on one connection, requests a minute from one address; 0 — none. */
  const perSession = wholeOf(env.RXN_MCP_RATE_SESSION, catalog ? CATALOG_LIMITS.callsPerMinute : 0);
  const perAddress = wholeOf(env.RXN_MCP_RATE_ADDRESS, catalog ? CATALOG_DEFAULTS.perAddress : 0);
  if (perSession === null || perAddress === null) return (note('RXN_MCP_RATE_SESSION and RXN_MCP_RATE_ADDRESS are whole numbers a minute; 0 turns one off.'), 1);
  const publicUrl = env.RXN_MCP_PUBLIC_URL?.trim() || null;
  if (publicUrl !== null && !/^https:\/\/[^\s/]+\/\S*$/.test(publicUrl)) return (note('RXN_MCP_PUBLIC_URL is the https:// address the world reaches /mcp at, e.g. https://mcp.rxn.gg/mcp.'), 1);
  let paperFile: string | null = null;
  if (paper) {
    paperFile = paperFileOf(env, home, network);
    try {
      readPaperFile(paperFile, network, Date.now());
    } catch (error) {
      return (note(error instanceof Error ? error.message : String(error)), 1);
    }
  }
  /* Elysium's reads: mainnet only — Elysium reads HyperCore's mainnet — each source within its own budget. */
  let elysium: ElysiumSources | null = null;
  let elysiumShares: ((caller: string) => ElysiumShare) | null = null;
  if (on(env, 'RXN_ELYSIUM_READS')) {
    if (network !== 'mainnet') return (note('RXN_ELYSIUM_READS reads Elysium beside Hyperliquid’s mainnet: run it without --testnet.'), 1);
    const rpcUrl = rpcUrlOf(env[ELYSIUM_RPC]);
    if ((env[ELYSIUM_RPC]?.trim() ?? '') !== '' && !rpcUrl) return (note(`${ELYSIUM_RPC} is an https:// address of an Elysium RPC (or http:// on this machine).`), 1);
    /* Served beyond this machine — or on it behind a proxy that names each caller — many callers share one budget of each source: each network address its share. */
    elysiumShares = sharesPerCaller({ http, host, trustProxy: on(env, 'RXN_MCP_TRUST_PROXY') }) ? memoryShares() : null;
    elysium = createElysiumSources({ rpcUrl });
  }
  /* The RPC's address may hold its provider's key: read once, kept in memory, never inherited by a child process. */
  delete process.env[ELYSIUM_RPC];
  /* The verdicts: four ready answers over the same reads — they only read and check, so any build may serve them. */
  const verdicts = on(env, 'RXN_VERDICTS');
  /* The market wire: what is new on one market — it only reads, so any build may serve it. */
  const wire = on(env, 'RXN_WIRE');
  /* The prediction reads: events, a book, an address's shares, a buy previewed — they only read, so any build may serve them. */
  const predictions = on(env, 'RXN_PREDICT_BOTS_LIVE');
  /*
   * The receipts: a receipt on each read, signed with this server's own key (RXN_RECEIPT_KEY), and one tool
   * that checks it — any build may serve them. No key, no receipts: the answers are as with the switch off.
   */
  const receipts = receiptsOf(env);
  if (on(env, 'RXN_RECEIPTS') && !receipts) note(`RXN_RECEIPTS is on but ${RECEIPT_KEY_ENV} holds no Ed25519 private key: answers carry no receipts. Make one: openssl genpkey -algorithm ed25519 -outform DER | base64 | tr -d '\\n'`);
  /* The key is read once, kept in memory, never inherited by a child process. */
  delete process.env[RECEIPT_KEY_ENV];
  /* Skills, memory and passports: read only, any build; a skill to run under only with them on. */
  const skills = on(env, 'RXN_SKILLS');
  const skillFile = env.RXN_SKILL?.trim() || null;
  let skill: Skill | null = null;
  if (skillFile) {
    if (!skills) return (note('RXN_SKILL is the skill your agent runs under: set RXN_SKILLS=1 too.'), 1);
    const loaded = readSkill(skillFile);
    if (typeof loaded === 'string') return (note(`RXN_SKILL: ${loaded}`), 1);
    skill = loaded;
  }
  const server = buildServer({ network, trading, paywall, catalog, readOnly, callsPerMinute: perSession || null, hl: createHl({ network, budget: weight }), paper: paperFile ? { file: paperFile } : null, verdicts, watch, reduceOnly: on(env, 'RXN_MCP_REDUCE_ONLY'), skills, skill, elysium, elysiumShares, wire, predictions, receipts });
  const mode = (catalog ? 'catalog: read and check only' : readOnly ? 'read only (--read-only: no trade tools)' : paperFile ? `paper: RXN Practice, imaginary money on live prices, nothing sent · ${paperFile}` : watch ? `night watch with agent key ${watch.signer.address}: only reduces risk` : trading ? (trading.signer ? `orders with agent key ${trading.signer.address} under its mandate${trading.marketAgent ? ` · agent ${trading.marketAgent.id}` : ''}` : 'orders as links to rxn.gg') : 'read only') + (elysium ? ` · Elysium reads (${elysium.rpcKind === 'own' ? 'own RPC' : 'public RPC'}${elysiumShares ? ', a share of each source per address' : ''})` : '') + (verdicts ? ' · verdicts' : '') + (wire ? ' · market wire' : '') + (predictions ? ' · prediction reads' : '') + (receipts ? ` · receipts signed by ${receipts.signer.keyId}` : '') + (skills ? ' · skills' : '') + (skill ? ` · skill ${skill.name} v${skill.version}` : '');
  if (http) {
    await serveHttp(server, {
      host,
      port,
      origins: (env.RXN_MCP_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
      token: trading?.signer ? env.RXN_MCP_TOKEN!.trim() : (env.RXN_MCP_TOKEN?.trim() || null),
      perAddress: perAddress || null,
      trustProxy: on(env, 'RXN_MCP_TRUST_PROXY'),
      publicUrl,
      ...(catalog ? { maxSessions: CATALOG_DEFAULTS.maxSessions } : {}),
    });
    note(`${VERSION} · ${network} · ${mode}${paywall ? ' · x402 on' : ''} · http://${host}:${port}/mcp${publicUrl ? ` (${publicUrl})` : ''}`);
    return new Promise<number>(() => {});
  }
  note(`${VERSION} · ${network} · ${mode}${paywall ? ' · x402 on' : ''} · stdio`);
  await serveStdio(server);
  return 0;
}

/** Whether this file is what node was started with — as a Windows path, through an npm link or a symlink as well. */
function startedHere(entry: string | undefined): boolean {
  if (!entry) return false;
  try {
    return pathToFileURL(realpathSync(entry)).href === import.meta.url;
  } catch {
    return false;
  }
}

/* The exit code is set, not forced: `process.exit` cuts off answers still in a Windows pipe, and with Hyperliquid's sockets open it can kill the process with 0xC0000409. */
if (startedHere(process.argv[1])) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      note(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    },
  );
}
