/**
 * The package's name and version live in `package.json` only, and whether it is published: `"private": true` — not yet.
 * Everything a person copies is made from them here:
 *
 *   configs/                    a ready config for each AI app (read only) and a table of the one-line commands
 *   .claude-plugin/plugin.json  Claude Code's plugin: the Skills in `skills/` and the server, read only
 *   .claude-plugin/marketplace.json  the same plugin as a marketplace, for when this folder is a repository's root
 *   gemini-extension.json       Gemini CLI's extension: the same server; Gemini reads `skills/` itself
 *   server.json                 the official MCP registry's entry: the catalog build RXN hosts — read only,
 *                               no sign-in, `remotes` only; it goes to the registry only on RXN's word
 *
 * and every command in README.md and the Skills that starts the server is rewritten to how it starts now:
 *
 *   published         `npx -y <name>` — the package by its name
 *   until then        a build on the person's computer: `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js` in what a person
 *                     copies (their own path goes there); the plugin and the extension start the build in their own
 *                     folder. Never `npx` of the name: npm refuses a private package, so whatever npm serves under the
 *                     name is someone else's, and an app would hand it a key's path with trading on.
 *
 * When the final name is chosen and the package is published, it is `package.json` (the name, `private` out) and `npm run sync`.
 *
 *   node scripts/sync.mjs          write
 *   node scripts/sync.mjs --check  write nothing; fail when anything is out of step (`prepack` runs this)
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILD_PLACEHOLDER, CLIENT_NAMES, codexToml, commandFor, cursorLink, entryOf, jsonConfig, PLUGIN_BUILD, serverOf } from '../src/clients.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
/* npm refuses a private package whatever the flags: while `private` stands, the package is not on npm, and says so. */
const unpublished = pkg.private === true;
const server = unpublished ? serverOf({ node: BUILD_PLACEHOLDER }, ['--read-only']) : serverOf(pkg.name, ['--read-only']);
/* The plugin and the extension carry the build in their own folder; published, they start the package like the rest. */
const pluginServer = unpublished ? serverOf({ node: PLUGIN_BUILD.claude }, ['--read-only']) : server;
const extensionServer = unpublished ? serverOf({ node: PLUGIN_BUILD.gemini }, ['--read-only']) : server;
const run = unpublished ? `node ${BUILD_PLACEHOLDER}` : `npx -y ${pkg.name}`;
const description = 'Hyperliquid perps for your AI through RXN: markets, screener, funding, any public account, size for a risk. Read only; trading only under limits you sign.';
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
/* While the working name is under npm's `@rxn` scope: the scope is not RXN's, so the name is not RXN's to claim yet. */
const scope = pkg.name.startsWith('@rxn/') ? ' The `@rxn` scope on npm is not RXN\'s: what npm serves under that name is someone else\'s.' : ' What npm serves under that name is not RXN\'s.';

/*
 * The official MCP registry (registry.modelcontextprotocol.io): its server.json, schema of 2025-12-11 — the one 99 of
 * the 100 entries updated there since 1 October 2026 carry (its API, read 11 November 2026). The catalog build (README «Claude's connector directory»), at the address
 * RXN gives it: a remote with no sign-in, so no header; no `packages` — the registry checks a package on npm, and there
 * is none while `private` stands. The name is RXN's own domain backwards, which the operator proves to the registry by DNS.
 * No `repository`: RXN's repository is private, and an open copy has no address yet.
 */
const REGISTRY = {
  schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
  name: 'gg.rxn/mcp',
  description: 'Hyperliquid perps data: markets, screener, funding, books, any public account. Read only, no key.',
  remote: 'https://mcp.rxn.gg/mcp',
  website: 'https://rxn.gg/agents.md',
};
const registryEntry = {
  $schema: REGISTRY.schema,
  name: REGISTRY.name,
  title: 'RXN',
  description: REGISTRY.description,
  version: pkg.version,
  websiteUrl: REGISTRY.website,
  icons: [
    { src: 'https://rxn.gg/icon.svg', mimeType: 'image/svg+xml', sizes: ['any'] },
    { src: 'https://rxn.gg/apple-icon.png', mimeType: 'image/png', sizes: ['180x180'] },
  ],
  remotes: [{ type: 'streamable-http', url: REGISTRY.remote }],
};

const table = [
  '# RXN — ready configs',
  '',
  `Read only: the 12 read tools, no key, nothing signed. Made from \`package.json\` (${pkg.name} ${pkg.version}) by \`npm run sync\`.`,
  '',
  ...(unpublished
    ? [
        `**Not published yet.** ${pkg.name} goes to npm only on RXN's word.${scope} So until then these files and commands start a build of the server on your computer, never \`npx\`: from a copy of RXN's repository (\`npm ci\` in apps/rxn, then \`npm ci && npm run build\` in apps/rxn-mcp), put the path of your \`dist/rxn-mcp.js\` where they say \`${BUILD_PLACEHOLDER}\`. The Claude Code plugin and the Gemini CLI extension start the build in their own folder.`,
        '',
      ]
    : []),
  '| App | One command, or the file |',
  '| --- | --- |',
  `| ${CLIENT_NAMES.claude} | \`${commandFor('claude', server, true)}\` — or \`claude-code.mcp.json\` as \`.mcp.json\` in a project |`,
  `| ${CLIENT_NAMES.codex} | \`${commandFor('codex', server, true)}\` — or \`codex.config.toml\` into \`~/.codex/config.toml\` |`,
  `| ${CLIENT_NAMES.gemini} | \`${commandFor('gemini', server, true)}\` — or \`gemini.settings.json\` into \`~/.gemini/settings.json\` |`,
  `| ${CLIENT_NAMES.cursor} | \`cursor.mcp.json\` into \`~/.cursor/mcp.json\`, or open the link below |`,
  `| ${CLIENT_NAMES.desktop} | \`claude-desktop.json\` into \`claude_desktop_config.json\` (Settings → Developer → Edit Config) |`,
  '',
  `Cursor, one tap: ${cursorLink(server)}`,
  '',
  `${unpublished ? 'On Windows the same, with the path as Windows writes it.' : `On Windows an app starts it as \`cmd /c npx -y ${pkg.name} --read-only\`.`} To let your AI trade within limits you sign, run \`${run} connect\`: it prints the config for your app with your own key file and mandate.`,
  '',
  `To practise first, put \`--paper\` where a config says \`--read-only\`: the same trade tools against $10,000 of imaginary money on live prices — no key, nothing sent, never counted as live.`,
  '',
].join('\n');

const files = {
  'configs/README.md': table,
  'configs/claude-code.mcp.json': jsonConfig(server),
  'configs/claude-desktop.json': jsonConfig(server),
  'configs/cursor.mcp.json': jsonConfig(server),
  'configs/gemini.settings.json': jsonConfig(server),
  'configs/codex.config.toml': codexToml(server),
  '.claude-plugin/plugin.json': json({ name: 'rxn', version: pkg.version, description, author: { name: 'RXN', url: 'https://rxn.gg' }, homepage: pkg.homepage, keywords: ['hyperliquid', 'perps', 'mcp'], mcpServers: { rxn: entryOf(pluginServer) } }),
  '.claude-plugin/marketplace.json': json({ name: 'rxn', owner: { name: 'RXN', url: 'https://rxn.gg' }, plugins: [{ name: 'rxn', source: './', description }] }),
  'gemini-extension.json': json({ name: 'rxn', version: pkg.version, description, mcpServers: { rxn: entryOf(extensionServer) } }),
  'server.json': json(registryEntry),
};

/**
 * Every command that starts the server in the words a person reads (and the JSON and code a Skill or the README shows),
 * rewritten to how it starts now — from either form, so a rename or the day of publishing is one `npm run sync`.
 */
const NAME = '(@?[a-z0-9][\\w./-]*[a-z0-9])';
const BUILD = BUILD_PLACEHOLDER.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const forms = unpublished
  ? [
      [new RegExp(`npx -- -y ${NAME}`, 'g'), `node -- ${BUILD_PLACEHOLDER}`],
      [new RegExp(`npx -y ${NAME}`, 'g'), `node ${BUILD_PLACEHOLDER}`],
      [new RegExp(`"command":"npx","args":\\["-y","[^"]+"`, 'g'), `"command":"node","args":["${BUILD_PLACEHOLDER}"`],
      [new RegExp(`command: 'npx', args: \\['-y', '[^']+'`, 'g'), `command: 'node', args: ['${BUILD_PLACEHOLDER}'`],
    ]
  : [
      [new RegExp(`npx (-y |-- -y )${NAME}`, 'g'), (_, flag) => `npx ${flag}${pkg.name}`],
      [new RegExp(`node -- ${BUILD}`, 'g'), `npx -- -y ${pkg.name}`],
      [new RegExp(`node ${BUILD}`, 'g'), `npx -y ${pkg.name}`],
      [new RegExp(`"command":"(?:npx","args":\\["-y","[^"]+|node","args":\\["${BUILD})"`, 'g'), `"command":"npx","args":["-y","${pkg.name}"`],
      [new RegExp(`command: '(?:npx', args: \\['-y', '[^']+|node', args: \\['${BUILD})'`, 'g'), `command: 'npx', args: ['-y', '${pkg.name}'`],
    ];
const wordsFiles = ['README.md', ...readdirSync(join(root, 'skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `skills/${d.name}/SKILL.md`)];
for (const file of wordsFiles) {
  files[file] = forms.reduce((text, [re, to]) => text.replace(re, to), readFileSync(join(root, file), 'utf8'));
}

const check = process.argv.includes('--check');
const stale = [];
for (const [file, text] of Object.entries(files)) {
  const path = join(root, file);
  const now = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (now === text) continue;
  stale.push(relative(root, path));
  if (!check) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
}
if (check && stale.length) {
  process.stderr.write(`out of step with package.json (${pkg.name} ${pkg.version}): ${stale.join(', ')} — run npm run sync\n`);
  process.exit(1);
}
process.stderr.write(`${check ? 'in step' : stale.length ? `wrote ${stale.join(', ')}` : 'nothing to write'} · ${pkg.name} ${pkg.version}\n`);
