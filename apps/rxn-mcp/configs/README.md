# RXN — ready configs

Read only: the 12 read tools, no key, nothing signed. Made from `package.json` (@rxn/mcp 0.1.0) by `npm run sync`.

**Not published yet.** @rxn/mcp goes to npm only on RXN's word. The `@rxn` scope on npm is not RXN's: what npm serves under that name is someone else's. So until then these files and commands start a build of the server on your computer, never `npx`: from a copy of RXN's repository (`npm ci` in apps/rxn, then `npm ci && npm run build` in apps/rxn-mcp), put the path of your `dist/rxn-mcp.js` where they say `/path/to/apps/rxn-mcp/dist/rxn-mcp.js`. The Claude Code plugin and the Gemini CLI extension start the build in their own folder.

| App | One command, or the file |
| --- | --- |
| Claude Code | `claude mcp add rxn --scope user -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` — or `claude-code.mcp.json` as `.mcp.json` in a project |
| Codex | `codex mcp add rxn -- node /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` — or `codex.config.toml` into `~/.codex/config.toml` |
| Gemini CLI | `gemini mcp add -s user rxn node -- /path/to/apps/rxn-mcp/dist/rxn-mcp.js --read-only` — or `gemini.settings.json` into `~/.gemini/settings.json` |
| Cursor | `cursor.mcp.json` into `~/.cursor/mcp.json`, or open the link below |
| Claude Desktop | `claude-desktop.json` into `claude_desktop_config.json` (Settings → Developer → Edit Config) |

Cursor, one tap: cursor://anysphere.cursor-deeplink/mcp/install?name=rxn&config=eyJjb21tYW5kIjoibm9kZSIsImFyZ3MiOlsiL3BhdGgvdG8vYXBwcy9yeG4tbWNwL2Rpc3QvcnhuLW1jcC5qcyIsIi0tcmVhZC1vbmx5Il19

On Windows the same, with the path as Windows writes it. To let your AI trade within limits you sign, run `node /path/to/apps/rxn-mcp/dist/rxn-mcp.js connect`: it prints the config for your app with your own key file and mandate.

To practise first, put `--paper` where a config says `--read-only`: the same trade tools against $10,000 of imaginary money on live prices — no key, nothing sent, never counted as live.
