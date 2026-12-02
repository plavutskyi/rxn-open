/**
 * How each AI app adds RXN's server: one command where the app has one, otherwise its config file. The same server
 * everywhere, with its flags and settings, so a person copies one line and is done: once published `npx -y <package>`;
 * until then a build of it on the person's computer, `node <its file>` (`package.ts`) — never `npx` of a name RXN has not
 * published, which would run whoever's package npm serves under it.
 *
 * Read only by default: no key, nothing signed. The settings for trading (a key file, a mandate) come only from
 * `connect`, with the person's own paths, and go into the app's config for this project only where the app allows it.
 *
 * Pure. Relative imports only.
 */

import { runWords, shellWord, type Launch } from './package.ts';

export const CLIENTS = ['claude', 'codex', 'gemini', 'cursor', 'desktop'] as const;
export type Client = (typeof CLIENTS)[number];

export const CLIENT_NAMES: Readonly<Record<Client, string>> = { claude: 'Claude Code', codex: 'Codex', gemini: 'Gemini CLI', cursor: 'Cursor', desktop: 'Claude Desktop' };

export type Server = Readonly<{ command: string; args: readonly string[]; env: Readonly<Record<string, string>> }>;

/** Where the files a person copies say the build is, until the package is published: their own path goes there. */
export const BUILD_PLACEHOLDER = '/path/to/apps/rxn-mcp/dist/rxn-mcp.js';
/** The build inside the plugin's and the extension's own folder, as Claude Code and Gemini CLI name that folder. */
export const PLUGIN_BUILD = { claude: '${CLAUDE_PLUGIN_ROOT}/dist/rxn-mcp.js', gemini: '${extensionPath}${/}dist${/}rxn-mcp.js' } as const;

/**
 * The server as an app starts it: a package name (or `{ npx }`) — published, through npx, which on Windows an app starts
 * through `cmd /c`; `{ node }` — a build on this computer, which needs no shell anywhere.
 */
export function serverOf(launch: Launch | string, flags: readonly string[] = [], env: Readonly<Record<string, string>> = {}, platform: NodeJS.Platform = 'linux'): Server {
  const words = [...runWords(typeof launch === 'string' ? { npx: launch } : launch), ...flags];
  return platform === 'win32' && words[0] === 'npx' ? { command: 'cmd', args: ['/c', ...words], env } : { command: words[0]!, args: words.slice(1), env };
}

const envPairs = (env: Readonly<Record<string, string>>, flag: string) => Object.entries(env).flatMap(([k, v]) => [flag, `${k}=${v}`]);

/**
 * The one command that adds RXN to the app, or null where the app has none (Cursor, Claude Desktop: a file).
 * `shared` — for every project of the person (read only); otherwise this project only (trading: a key's reach stays small).
 * `platform` — where the person pastes it: a Windows path is quoted as cmd and PowerShell read it, not as sh does.
 */
export function commandFor(client: Client, server: Server, shared: boolean, platform: NodeJS.Platform = 'linux'): string | null {
  const line = (words: readonly string[]) => words.map((w) => shellWord(w, platform)).join(' ');
  const run = [server.command, ...server.args];
  if (client === 'claude') return line(['claude', 'mcp', 'add', 'rxn', ...(shared ? ['--scope', 'user'] : []), ...envPairs(server.env, '-e'), '--', ...run]);
  if (client === 'codex') return line(['codex', 'mcp', 'add', 'rxn', ...envPairs(server.env, '--env'), '--', ...run]);
  /* `--` before the server's own flags: Gemini CLI has a `-y` of its own. */
  if (client === 'gemini') return line(['gemini', 'mcp', 'add', '-s', shared ? 'user' : 'project', ...envPairs(server.env, '-e'), 'rxn', server.command, '--', ...server.args]);
  return null;
}

/** The server's entry in a JSON config (`mcpServers.rxn`): Claude Code's `.mcp.json`, Cursor, Claude Desktop, Gemini CLI. */
export function entryOf(server: Server): Record<string, unknown> {
  return { command: server.command, args: [...server.args], ...(Object.keys(server.env).length ? { env: { ...server.env } } : {}) };
}

export const jsonConfig = (server: Server): string => `${JSON.stringify({ mcpServers: { rxn: entryOf(server) } }, null, 2)}\n`;

/** Codex's `~/.codex/config.toml`. Codex hands a server only the settings named here. */
export function codexToml(server: Server): string {
  const str = (s: string) => JSON.stringify(s);
  const env = Object.entries(server.env);
  return [
    '[mcp_servers.rxn]',
    `command = ${str(server.command)}`,
    `args = [${server.args.map(str).join(', ')}]`,
    ...(env.length ? [`env = { ${env.map(([k, v]) => `${k} = ${str(v)}`).join(', ')} }`] : []),
    '',
  ].join('\n');
}

/** Cursor's one-tap install link: the server's entry as JSON, base64, then made safe for a URL. */
export const cursorLink = (server: Server): string => `cursor://anysphere.cursor-deeplink/mcp/install?name=rxn&config=${encodeURIComponent(Buffer.from(JSON.stringify(entryOf(server))).toString('base64'))}`;

/** Where each app keeps the file, for the apps without a command. */
export const CONFIG_FILES: Readonly<Record<Client, string>> = {
  claude: '.mcp.json (this project) — or the command above',
  codex: '~/.codex/config.toml',
  gemini: '~/.gemini/settings.json',
  cursor: '~/.cursor/mcp.json (every project) or .cursor/mcp.json (this one)',
  desktop: 'claude_desktop_config.json (Settings → Developer → Edit Config)',
};
