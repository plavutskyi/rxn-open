/**
 * `rxn-mcp connect` — sets a person up to let their AI trade within limits they sign, in four steps it prints:
 *
 *   1. the agent key — made here, on this computer, kept in `~/.rxn/agent-key` (only this user reads it); its private
 *      half is never printed, never sent, never put in an app's config: the config names the file. Then a link to
 *      rxn.gg/agents/connect with the key's public address — and a QR of the same link for the phone that holds the
 *      wallet. On the page the person approves the key, sets its limits and signs them; the page gives a code;
 *   2. the code back here: `connect --mandate-code rxnm1.…` checks the mandate in it — signed by the account, for this
 *      key and this network, in time — and saves it where the server reads it (`~/.rxn/mandate.json`). Without the page:
 *      approve the key on Hyperliquid's API page and sign the limits here (`mandate --sign`), as before;
 *   3. the one command (or file) that adds RXN to the person's AI app, with the key file and the mandate;
 *
 * then `doctor` to check it all. The key's last six characters are printed with the link: the page shows the address it
 * got, and the person checks the two match — a link is anyone's to send, and Hyperliquid does not hold the limits, the
 * agent's program does. The key is approved under any name but «RXN», the name of RXN's own key of the terminal. Run again, it keeps the key it made and prints the same steps. Only the key's public
 * address ever leaves this computer — in the link — and only the person's limits and signature come back, in the code.
 *
 * Relative imports only.
 */

import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { agentMandateOfCode } from '../../rxn/engine/agent-mandate.ts';
import { APP, type Network } from './hl.ts';
import { CLIENT_NAMES, CLIENTS, CONFIG_FILES, codexToml, commandFor, cursorLink, jsonConfig, serverOf, type Client } from './clients.ts';
import { looseProblem, placesOf, readKeyFile } from './keyfile.ts';
import { launchOf, runWords, shellWord, type Launch } from './package.ts';
import { qrTerminal } from './qr.ts';
import { mandateProblem, mandateSigner, NOTIONAL_PER_LOSS, parseMandate, type Mandate } from './trading/mandate.ts';
import { RXN_SITE } from './trading/standing.ts';

/**
 * `tty`: whether the output is a terminal that draws the QR; by default, whether this process's own is. `launch`: how the
 * printed commands start the server; by default as this process runs (`package.ts`) — the build on this computer until the
 * package is published, never `npx` of a name RXN has not published.
 */
export type Io = Readonly<{ home: string; platform: NodeJS.Platform; out: (text: string) => void; note: (text: string) => void; tty?: boolean; launch?: Launch }>;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

function flag(argv: readonly string[], name: string): string | null {
  const at = argv.indexOf(`--${name}`);
  if (at < 0) return null;
  const value = argv[at + 1];
  return value === undefined || value.startsWith('--') ? '' : value;
}

/** The page on rxn.gg where the person approves this key and signs its limits: only the key's public address goes in. */
export function connectLink(address: string, network: Network, site: string = RXN_SITE): string {
  return `${site.replace(/\/$/, '')}/agents/connect?agent=${address}${network === 'testnet' ? '&network=testnet' : ''}`;
}

/** The key at `path` — the one already there, or a new one written so only this user can read it. */
export async function keyAt(path: string, platform: NodeJS.Platform): Promise<Readonly<{ address: string; created: boolean; warning: string | null }> | Readonly<{ problem: string }>> {
  const { generatePrivateKey, privateKeyToAccount } = await import('./trading/crypto.ts');
  if (existsSync(path)) {
    const read = readKeyFile(path);
    if ('problem' in read) return { problem: `${read.problem}. Move it away, or name another file with --key-file.` };
    return { address: privateKeyToAccount(read.key as `0x${string}`).address, created: false, warning: looseProblem(path, platform) };
  }
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const key = generatePrivateKey();
  /* `wx`: never over a file that appeared meanwhile. The mode is set again: an umask may have narrowed the first. */
  writeFileSync(path, `${key}\n`, { mode: 0o600, flag: 'wx' });
  if (platform !== 'win32') chmodSync(path, 0o600);
  return { address: privateKeyToAccount(key).address, created: true, warning: null };
}

/**
 * The mandate a code from rxn.gg/agents/connect carries, checked as the server checks it before it trades — read by the
 * server's own rules (`parseMandate`), signed by the account, for this key and network, in time — or why it is not one.
 */
export async function mandateOfCode(code: string, input: Readonly<{ agent: string; network: Network; now: number }>): Promise<Readonly<{ mandate: Mandate }> | Readonly<{ problem: string }>> {
  const raw = agentMandateOfCode(code);
  if (raw === null) return { problem: 'That is not a code from rxn.gg/agents/connect: copy it again, whole — it starts with rxnm1.' };
  const parsed = parseMandate(raw);
  if ('problem' in parsed) return { problem: `The code’s mandate: ${parsed.problem}` };
  const signer = await mandateSigner(parsed.mandate).catch(() => '');
  const problem = mandateProblem(parsed.mandate, { signer, agent: input.agent, network: input.network, now: input.now });
  if (problem) return { problem: problem.includes('another key') ? `The code is for the key ${parsed.mandate.agent}, not this one (${input.agent.toLowerCase()}): open the link this command prints and sign again.` : problem };
  return { mandate: parsed.mandate };
}

const dollars = (usd: number) => `$${usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export async function connectCommand(argv: readonly string[], io: Io): Promise<number> {
  const network: Network = argv.includes('--testnet') ? 'testnet' : 'mainnet';
  const places = placesOf(io.home);
  const keyFile = resolve(flag(argv, 'key-file') || places.key);
  const mandateFile = resolve(flag(argv, 'mandate') || places.mandate);
  const account = flag(argv, 'account') ?? '';
  if (account && !ADDRESS.test(account)) return (io.note('--account is your Hyperliquid account’s address: 0x and 40 hex characters.'), 1);
  const asked = flag(argv, 'client') || 'claude';
  const clients: readonly Client[] = asked === 'all' ? CLIENTS : (CLIENTS as readonly string[]).includes(asked) ? [asked as Client] : [];
  if (!clients.length) return (io.note(`--client is one of ${CLIENTS.join(', ')}, or all.`), 1);
  const code = flag(argv, 'mandate-code');
  if (code === '') return (io.note('--mandate-code takes the code rxn.gg/agents/connect gave you: rxnm1. and the rest of it.'), 1);

  const key = await keyAt(keyFile, io.platform);
  if ('problem' in key) return (io.note(key.problem), 1);

  /* The code back from the page: checked as the server will check it, then saved where the server reads it. */
  let saved: Mandate | null = null;
  if (code !== null) {
    if (key.created) return (io.note(`There was no agent key at ${keyFile}, so this code cannot be for it. A new key was made: open its link — run connect without --mandate-code — and sign again.`), 1);
    const taken = await mandateOfCode(code, { agent: key.address, network, now: Date.now() });
    if ('problem' in taken) return (io.note(taken.problem), 1);
    mkdirSync(dirname(mandateFile), { recursive: true, mode: 0o700 });
    writeFileSync(mandateFile, `${JSON.stringify({ ...taken.mandate, maxLossUsd: String(taken.mandate.maxLossUsd) }, null, 2)}\n`);
    saved = taken.mandate;
  }

  const testnet = network === 'testnet' ? ['--testnet'] : [];
  const link = connectLink(key.address, network);
  const launch = io.launch ?? launchOf();
  /* Each word as the person's shell takes it — a path with a space included; a placeholder to fill in stays as it is. */
  const said = (words: readonly string[], blank = '') => [...runWords(launch), ...words].map((w) => shellWord(w, io.platform)).join(' ') + blank;
  /* The same command with the code: the flags this run was given that change where things are, so the code lands beside its key. */
  const again = said(['connect', ...testnet, ...(flag(argv, 'key-file') ? ['--key-file', keyFile] : []), ...(flag(argv, 'mandate') ? ['--mandate', mandateFile] : []), ...(asked !== 'claude' ? ['--client', asked] : []), '--mandate-code'], ' <code>');
  const mandate = said(['mandate', '--account', account || '0xYOUR_ACCOUNT', '--agent', key.address, '--max-loss', '50', '--max-leverage', '3', '--markets', 'BTC,ETH', '--days', '7', ...testnet, '--sign', '--out', mandateFile]);
  const server = serverOf(launch, testnet, { RXN_MCP_TRADING: '1', RXN_AGENT_KEY_FILE: keyFile, RXN_MANDATE: mandateFile }, io.platform);
  const add = Object.fromEntries(clients.map((c) => [c, commandFor(c, server, false, io.platform) ?? (c === 'codex' ? codexToml(server) : jsonConfig(server))]));
  const approve = `${APP[network]}/API`;
  const doctor = said(['doctor', ...testnet]);

  if (argv.includes('--json')) {
    io.out(`${JSON.stringify({ network, address: key.address, keyFile, created: key.created, link, again, mandateFile, ...(saved ? { saved: true } : {}), approve, mandate, add, ...(clients.includes('cursor') ? { cursorLink: cursorLink(server) } : {}), doctor, warning: key.warning }, null, 2)}\n`);
    return 0;
  }
  const addSteps = [
    ...clients.flatMap((c) => {
      const command = commandFor(c, server, false, io.platform);
      const head = clients.length > 1 ? [`   ${CLIENT_NAMES[c]}${command ? '' : ` — ${CONFIG_FILES[c]}`}:`] : command ? [] : [`   ${CONFIG_FILES[c]}:`];
      const body = (command ?? (c === 'codex' ? codexToml(server) : jsonConfig(server))).trimEnd().split('\n').map((l) => `   ${l}`);
      return [...head, ...body, ...(c === 'cursor' ? [`   or open: ${cursorLink(server)}`] : [])];
    }),
  ];
  const addTitle = `Add RXN to your AI${clients.length > 1 ? '' : ` (${CLIENT_NAMES[clients[0]!]})`}:`;
  const head = [
    `RXN agent key ${key.address}${key.created ? ' — new' : ' — the one already here'}${network === 'testnet' ? ' · testnet' : ''}`,
    `Kept in ${keyFile}: only your user can read it, and it never leaves this computer.`,
    ...(key.warning ? [`Warning: ${key.warning}`] : []),
    '',
  ];
  const tail = ['', 'Stop anytime: remove the key on Hyperliquid’s API page — rxn.gg/agents/connect lists your keys and opens it. RXN makes no promise of profit; perps can lose all of a position’s margin.'];

  if (saved) {
    const markets = saved.markets === '*' ? 'every USDC market' : saved.markets.join(', ');
    const lines = [
      ...head,
      `Mandate saved to ${mandateFile}: at most ${dollars(saved.maxLossUsd)} lost (${dollars(saved.maxLossUsd * NOTIONAL_PER_LOSS)} held at most), leverage up to ${saved.maxLeverage}×, ${markets}, until ${new Date(saved.validUntil).toUTCString()}.`,
      '',
      `1. ${addTitle}`,
      ...addSteps,
      '',
      '2. Check it all:',
      `   ${doctor}`,
      ...tail,
    ];
    io.out(`${lines.join('\n')}\n`);
    return 0;
  }

  const qr = (io.tty ?? process.stdout.isTTY === true) ? qrTerminal(link, '   ') : null;
  const lines = [
    ...head,
    '1. Open this link where your account’s wallet is: approve the key under any name but RXN, set its limits — the most it may lose, leverage, markets, days — and sign.',
    `   The page shows the key’s address: check that it ends in ${key.address.slice(-6)}, as here. Only the address is in the link; the key can trade, never withdraw.`,
    '   Your agent’s program keeps to the limits — Hyperliquid does not: never approve an address someone else sent you.',
    `   ${link}`,
    ...(qr ? ['   Or scan it with your phone:', qr] : []),
    '',
    '2. The page gives you a code. Paste it here:',
    `   ${again}`,
    '',
    `   Without the page: approve the key at ${approve} → paste ${key.address} → name it anything but RXN → Authorize, then sign your limits in the same wallet:`,
    `   ${mandate}`,
    ...(account ? [] : ['   Put your account’s address in place of 0xYOUR_ACCOUNT; change the limits as you like.']),
    '',
    `3. ${addTitle}`,
    ...addSteps,
    '',
    '4. Check it all:',
    `   ${doctor}`,
    ...tail,
  ];
  io.out(`${lines.join('\n')}\n`);
  return 0;
}
