# Working on NS Design

Thank you for helping. A few things make it quick.

## Get it running

```sh
npm run demo     # the whole app with stand-ins for Claude and Codex. No account, no allowance used
npm start        # the real thing
npm test         # every step, end to end, against the stand-ins
```

There is nothing to install for any of these: NS Design itself has no dependencies. You need Node 18 or newer. The tests for React parts are skipped until the sources are there, so to run everything, do `npm ci --prefix workbench` once. A Chromium browser is used as the camera anywhere but on a Mac.

`node test/smoke.mjs` makes one real run against a copy of NS Design that is already open. It uses a little of your own allowance.

## How it is laid out

| Folder | What is in it |
| --- | --- |
| `pack/method/` | The method, in plain text. This is where the design quality comes from. Most improvements belong here |
| `pack/prompts/` | One prompt for each step |
| `server/` | The local server. `engines.mjs` finds Claude Code and Codex, `engine.mjs` runs a step, `codex.mjs` holds what is particular to Codex, `stages.mjs` says what each step needs and checks what it made |
| `web/` | The screens. Plain JavaScript modules and one stylesheet, no build step |
| `bin/` | The camera, the bundler and the side-by-side tool the engine may run |
| `mac/` | The Mac app window and its build script |
| `workbench/` | Where the sources are installed. Only the list of packages is in the repository |
| `test/` | The tests and the stand-ins |

## What makes a good change

- **To the method:** say what looked wrong, show a picture before and after, and change the smallest rule that fixes it. A rule should describe a way of looking or measuring, not one brand's taste.
- **To the app:** keep it free of dependencies and build steps. Write text on screen in plain words a designer would use. Everything must work with the keyboard and with reduced motion.
- **To what an engine may do:** open an issue first. The list of tools and the sandbox are there to protect people who will never read the code.

Anything you contribute is shared under the same [licence](LICENSE) as the rest of NS Design.

Never commit anything from `brands/`: those are people's own pictures and work. The folder is ignored by git for that reason. Please do not put `CLAUDE.md` or `AGENTS.md` at the top of this repository either, because the brands folder sits inside it and those files would leak into every run.
