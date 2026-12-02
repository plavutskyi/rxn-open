/**
 * `rxn-mcp doctor` — says, line by line, whether RXN's server will work on this computer, and why not: Node, the
 * package, Hyperliquid's answer, rxn.gg's switch for agents; and with trading set up, the key, the mandate (who signed
 * it, for which key and network, until when), the key's approval on Hyperliquid and RXN's fee. It reads; it never
 * signs or sends. The key is never printed: only its address.
 *
 * Where it looks: the settings of the server (`RXN_AGENT_KEY`, `RXN_AGENT_KEY_FILE`, `RXN_MANDATE`), the flags
 * `--key-file` and `--mandate`, or the files `connect` makes (`~/.rxn/`).
 *
 * Relative imports only.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHl, type Network } from './hl.ts';
import { KEY_PATTERN, looseProblem, placesOf, readKeyFile } from './keyfile.ts';
import { PACKAGE, PUBLISHED, RUN } from './package.ts';
import { ryntraTenthsFor } from '../../rxn/engine/ticket.ts';
import { createStanding } from './trading/standing.ts';
import { mandateProblem, mandateSigner, parseMandate, type Mandate } from './trading/mandate.ts';

type Env = Readonly<Record<string, string | undefined>>;
export type Status = 'ok' | 'warn' | 'fail' | 'info';
export type Check = Readonly<{ name: string; status: Status; detail: string }>;
export type DoctorIo = Readonly<{ home: string; platform: NodeJS.Platform; fetch: typeof fetch; now: () => number; nodeVersion: string; out: (text: string) => void }>;

const MARK: Readonly<Record<Status, string>> = { ok: '✓', warn: '!', fail: '✗', info: '·' };
const ZERO = '0x0000000000000000000000000000000000000000';

function flag(argv: readonly string[], name: string): string | null {
  const at = argv.indexOf(`--${name}`);
  if (at < 0) return null;
  const value = argv[at + 1];
  return value === undefined || value.startsWith('--') ? '' : value;
}

const day = (ms: number) => `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function addressOf(key: string): Promise<string> {
  const { privateKeyToAccount } = await import('./trading/crypto.ts');
  return privateKeyToAccount(key as `0x${string}`).address;
}

export async function runChecks(argv: readonly string[], env: Env, io: DoctorIo): Promise<Check[]> {
  const checks: Check[] = [];
  const add = (name: string, status: Status, detail: string) => checks.push({ name, status, detail });
  const network: Network = argv.includes('--testnet') || env.RXN_MCP_NETWORK === 'testnet' ? 'testnet' : 'mainnet';

  const major = Number(io.nodeVersion.replace(/^v/, '').split('.')[0]);
  add('Node.js', major >= 22 ? 'ok' : 'fail', major >= 22 ? io.nodeVersion : `${io.nodeVersion}: RXN’s server needs Node.js 22 or later (nodejs.org)`);
  add('Package', 'info', `${PACKAGE.name} ${PACKAGE.version}${PUBLISHED ? '' : ' — not on npm yet: this build, on this computer'}`);

  const hl = createHl({ network, fetch: io.fetch, now: io.now, timeoutMs: 10_000 });
  try {
    const answer = (await hl.info({ type: 'metaAndAssetCtxs' })) as [{ universe?: unknown[] }, unknown[]] | null;
    const universe = Array.isArray(answer) ? answer[0]?.universe : null;
    const n = Array.isArray(universe) ? universe.length : 0;
    add('Hyperliquid', n > 0 ? 'ok' : 'fail', n > 0 ? `${network}: answers, ${n} perps on its own dex` : `${network}: answered without its markets`);
  } catch (error) {
    add('Hyperliquid', 'fail', `${network}: ${reason(error)}`);
  }

  if (network === 'mainnet') {
    const site = await createStanding({ hl, account: ZERO, agent: null, fetch: io.fetch, now: io.now }).site();
    add('rxn.gg', site.open ? 'ok' : 'warn', site.open ? 'agents may open trades; reading works either way' : `${site.reason} Reading works either way.`);
  }

  /* Trading: the key and the mandate, where the server would find them — or where `connect` put them. */
  const places = placesOf(io.home);
  const envKey = env.RXN_AGENT_KEY?.trim() || null;
  const keyPath = flag(argv, 'key-file') || env.RXN_AGENT_KEY_FILE?.trim() || (envKey ? null : existsSync(places.key) ? places.key : null);
  const mandateSource = flag(argv, 'mandate') || env.RXN_MANDATE?.trim() || (existsSync(places.mandate) ? places.mandate : null);
  if (!keyPath && !envKey && !mandateSource) {
    add('Trading', 'info', `off — read only, nothing signed. To let your AI trade within limits you sign: ${RUN} connect`);
    return checks;
  }

  let address: string | null = null;
  if (keyPath) {
    const path = resolve(keyPath);
    const read = readKeyFile(path);
    if ('problem' in read) add('Agent key', 'fail', read.problem);
    else {
      address = await addressOf(read.key);
      const loose = looseProblem(path, io.platform);
      add('Agent key', loose ? 'warn' : 'ok', loose ? `${address} · ${loose}` : `${address} · ${path}`);
    }
  } else if (envKey) {
    if (!KEY_PATTERN.test(envKey)) add('Agent key', 'fail', 'RXN_AGENT_KEY is not a private key (0x and 64 hex characters)');
    else {
      address = await addressOf(envKey);
      add('Agent key', 'warn', `${address}, from RXN_AGENT_KEY: an app’s config keeps it in plain text — a file is safer (${RUN} connect)`);
    }
  } else add('Agent key', 'fail', `none: make one with ${RUN} connect`);

  if (!mandateSource) {
    add('Mandate', 'fail', `none: sign your limits — ${RUN} connect prints the command, filled in`);
    return checks;
  }
  let mandate: Mandate | null = null;
  try {
    const text = mandateSource.trim().startsWith('{') ? mandateSource : readFileSync(resolve(mandateSource), 'utf8');
    const parsed = parseMandate(JSON.parse(text.replace(/^﻿/, '')));
    if ('problem' in parsed) add('Mandate', 'fail', parsed.problem);
    else mandate = parsed.mandate;
  } catch (error) {
    add('Mandate', 'fail', `${mandateSource}: ${reason(error)}`);
  }
  if (!mandate) return checks;
  const signer = await mandateSigner(mandate);
  const problem = mandateProblem(mandate, { signer, agent: address ?? mandate.agent, network, now: io.now() });
  const limits = `at most $${mandate.maxLossUsd} lost · up to ${mandate.maxLeverage}× · ${mandate.markets === '*' ? 'any market' : mandate.markets.join(', ')} · until ${day(mandate.validUntil)}`;
  add('Mandate', problem ? 'fail' : 'ok', problem ? `${problem} (${limits})` : `signed by ${mandate.account} · ${limits}`);
  if (!address) return checks;

  const standing = createStanding({ hl, account: mandate.account, agent: address.toLowerCase(), fetch: io.fetch, now: io.now });
  try {
    const keyProblem = await standing.keyProblem();
    const ends = keyProblem ? null : await standing.keyEndsAt();
    add('Approval', keyProblem ? 'fail' : 'ok', keyProblem ?? `the account approved this key on Hyperliquid${ends ? ` until ${day(ends)}` : ''}`);
  } catch (error) {
    add('Approval', 'fail', `Hyperliquid did not say: ${reason(error)}`);
  }
  if (network === 'mainnet') {
    /* The fee of an ordinary order is what must fit under what the account approved. */
    const builder = await standing.builder().catch(() => null);
    const enough = builder !== null && builder.approvedTenths >= ryntraTenthsFor('market', 'Ioc');
    add('RXN fee', enough ? 'ok' : 'warn', enough ? 'approved: orders that open carry RXN’s fee' : 'not approved, or rxn.gg did not say: nothing opens. Turn trading on once at rxn.gg/trade with the account’s wallet');
  }
  return checks;
}

export async function doctorCommand(argv: readonly string[], env: Env, io: DoctorIo): Promise<number> {
  const checks = await runChecks(argv, env, io);
  const ok = !checks.some((c) => c.status === 'fail');
  if (argv.includes('--json')) io.out(`${JSON.stringify({ ok, checks }, null, 2)}\n`);
  else io.out(`${checks.map((c) => `${MARK[c.status]} ${c.name.padEnd(12)} ${c.detail}`).join('\n')}\n${ok ? 'Ready.' : 'Not ready: fix the lines marked ✗.'}\n`);
  return ok ? 0 : 1;
}
