# Contributing

Thank you for helping with RXN.

## Issues

A bug, a wrong number, a confusing word in any of the site's twelve languages, an idea: open an issue with what you saw,
what you expected and the steps or the page. The issue forms ask for exactly that. A vulnerability goes privately
instead: [SECURITY.md](SECURITY.md).

## Pull requests

This repository is the published copy of RXN's code, so a pull request is not merged here. If it is taken, the change is
made in RXN's own repository, arrives here with the next release, and the pull request is closed with a note.

Before you open one:

- keep it to one change, with a test that fails without it;
- run the checks of what you changed — [ARCHITECTURE.md](ARCHITECTURE.md#7-the-packages) lists them for each package;
- money, fees, risk and signing live in the engine (`apps/rxn/engine`) only: a new piece of arithmetic is a new
  `engine/<name>.ts` with its test beside it, and the site and the MCP server call it, never repeat it;
- write code, comments and tests in English, about what the code does and why; the site's words go into every language
  in `apps/rxn/i18n/messages`, one key set for all twelve;
- never commit a key, a token or a `.env` file — [`.env.example`](.env.example) names the variables the copy reads.

## How the code reads

| | |
| --- | --- |
| Pure where it can be | a module that counts takes numbers and returns numbers: no fetch, no clock, no key |
| Relative imports in the engine | `node --test` imports any module of it directly |
| `null` for what was not read | a missing figure is never a `0` on the screen |
| One place a number lives | a rate, a limit, a ceiling: one constant, read by everything that needs it |
| Words a person reads | short, plain, in the dictionary of each language — never a string in a component |
