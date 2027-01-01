# Security

## Reporting a problem

Please report it privately: on this repository's page, open the **Security** tab and press **Report a vulnerability**. Do not open a public issue for it. You will get an answer as soon as someone has looked.

## How NS Design is built to be safe

- The server listens on this computer only (`127.0.0.1`), checks the address and origin of every request, and needs a token that is made fresh each time it starts.
- It holds no keys and no passwords. Signing in to Claude or Codex happens in your own Terminal window, in their own sign-in, and nothing printed there is read.
- **Claude Code** runs with a fixed list of tools. It can write files, and the only commands it may run are the camera, the bundler and the side-by-side picture tool in `bin/`. It has no web access.
- **Codex** runs in its own `workspace-write` sandbox, which can write to the brand's folder and one scratch folder, with no network. Pictures are taken for it by the app, through `bin/door.mjs`, which accepts two picture commands and refuses any file outside the brand.
- Pages the engine writes are shown in a sealed frame. They cannot call the app, and the only thing they may load from the internet is a typeface from Google Fonts or Fontshare.
- A picture dragged in from a website is only fetched from public web addresses, never from your own computer or network.

## Good to know

- Pictures you put on a board are sent to Anthropic or OpenAI when a step runs, under your own account and its terms. Do not put anything on a board that you would not give to them.
- "Install the sources" downloads packages from npm at the versions pinned in `workbench/package-lock.json`, and the Cook skill from its GitHub repository. From the other sources it fetches only text and source files, each at one exact commit (`TEXTS` in `server/sources.mjs`). The design notes were read in full before that commit was chosen. The libraries of finished pieces were searched for code that reaches the network or hides what it does, and for text addressed to an AI. They are given to the engine to read, with instructions to treat them as reference and to fetch nothing they point to. None of their scripts or hooks are downloaded or run.
