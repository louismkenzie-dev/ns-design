# NS Design

**Turn the pictures you love into a brand, a design system and a kit of interface parts, with your own Claude or Codex doing the building.**

You drop in screenshots, photographs and anything else that has the feeling you want. NS Design makes them a mood board and reads it, asks a few questions about the brand's character, shows your board as a design system you can pull from, then builds each button and slider to match the exact thing you clipped. You tune them with sliders, compose real screens, and lock it all into files that every later Claude or Codex session follows without being told.

It runs on your own computer, with no account of its own and nothing to pay for beyond the Claude or ChatGPT plan you already have.

![The inspiration board for Hush, a meditation app: garden pictures in low light, one selected, with what is loved about it noted beside it](docs/1-inspiration.jpg)

| | |
| --- | --- |
| ![The mood board, favourites largest, with the words and colours read from it](docs/2-mood-board.jpg) | ![Three takes on the same brand side by side, one chosen](docs/3-three-takes.jpg) |
| ![Design tokens on the left, a live page showing them on the right](docs/4-tokens.jpg) | ![A row of small pictures built as a part, with sliders to tune it](docs/5-parts.jpg) |

<sub>This is Hush, a meditation app we are designing with NS Design. The board is shown with our own pictures only; references that belong to other people were taken out for these screenshots. To look around first without using any of your plan, run `npm run demo`, which fills every step with a simple sample.</sub>

## What you need

- **A Mac** for the app window (macOS 12 or newer, with Xcode or its command line tools), or **Linux** with a Chromium browser, where NS Design opens in the browser instead. Windows has not been tried yet.
- **[Node.js](https://nodejs.org) 18 or newer.**
- **[Claude Code](https://code.claude.com/docs) or [Codex](https://developers.openai.com/codex)**, signed in with your own plan. The copies inside the Claude and ChatGPT desktop apps for Mac are found by themselves. With neither, NS Design can still write each prompt for you to paste wherever you like.

## Getting it

```sh
git clone https://github.com/louismkenzie-dev/ns-design.git
cd ns-design
sh mac/build.sh --install     # Mac: builds the app and puts it in the Applications folder in your home folder
npm start                     # Linux, or a Mac without Xcode: opens in your browser
```

On a Mac you can double-click **Install NS Design.command** instead. If you downloaded a ZIP rather than cloning, macOS will stop the first double-click because the file came from the internet: open System Settings, Privacy & Security, and press **Open Anyway**, or use the Terminal line above.

Keep the folder where it is afterwards. The app runs from it, and your brands live in it. If you move it, run the install line again.

Then, once, in **Settings** (bottom left):

1. **Choose who does the work**, Claude or Codex, and the model. If it says you are not signed in, the button there opens a Terminal window with the official sign-in.
2. **Install the sources.** This fetches what NS Design builds with and learns from, about 300 MB from npm and GitHub. NS Design works without them, more plainly.

## Claude or Codex

Both follow the same method, the same prompts and the same checks. You can switch at any time, even halfway through a brand, and every note says who wrote it.

| | Claude | Codex |
| --- | --- | --- |
| Uses | Your Claude plan, through Claude Code | Your ChatGPT plan, through Codex |
| State | What the method was written and tuned on | Newer here. Covered by the tests, with less real use behind it |
| Model | Fable 5.2 to start with. Pick Opus or Sonnet if your plan does not include it | Codex's own choice, or any model you name |

A step takes minutes, not seconds, because it builds, photographs and compares. Reading a board takes about three minutes and three takes about twenty. Steps count towards your plan's usual limits.

## The seven steps

| Step | What you do | What you get |
| --- | --- | --- |
| 1. Inspiration | Drop, paste or choose pictures. Say what you love about each. Clip the parts you want built. | A numbered board |
| 2. Mood board | Favourite the heart of it, hide what does not belong, read it again. | A reading: light, colour, pace, materials, type, mood |
| 3. Character | Answer six questions drawn from your board. Edit anything. | The brand in one or two words, its audience, its voice, its key moments |
| 4. Design system | Keep or drop colours and typefaces. Pick shape, material, density, tempo. Compare three takes. | Design tokens in three tiers, with a live page that shows them |
| 5. Parts | Build a part, see it beside your clip, drag the sliders, ask for changes, or let it cook. | A kit of working parts |
| 6. Screens | Compose the key moments from the kit. | Real screens in a phone or desktop frame |
| 7. Lock and export | Lock the rules. Install the pack into a project. | DESIGN.md, tokens for CSS, Tailwind, TypeScript and Swift, and a skill that loads by itself |

## Why the parts come out better

Ask a model for "a premium slider" and you get the average of every slider. NS Design gives it something to be measured against. Each part starts from a clip of the thing you liked, is built from your tokens, photographed, put side by side with the clip, and corrected until they agree on light, edge, weight and spacing. **Let it cook** runs that loop for longer, with a fresh pair of eyes scoring every round.

All of that is written in plain text in [`pack/method/`](pack/method). Change a rule there and every later step follows it. The design notes below are read alongside it.

## What it builds with

Twelve sources, each with its own switch in Settings. All but one start switched on.

**Used in every brand**

| Source | What it gives | Licence |
| --- | --- | --- |
| [Fontpool](https://github.com/travisvaleri/fontpool) | Over two thousand real typefaces to search, with the font files saved inside the brand | MIT |
| [shadcn/ui](https://ui.shadcn.com) | The structure, keyboard behaviour and accessibility of each part | MIT |
| [Animate UI](https://animate-ui.com) | Motion for the same parts | MIT with Commons Clause |
| [Cook](https://github.com/Leonxlnx/cook) | The "let it cook" loop: build, photograph, score against your reference, fix, repeat | MIT |
| [Impeccable](https://github.com/pbakaus/impeccable) by Paul Bakaus | Design playbooks for type, colour, layout, motion and polish, read before anything is built and matched to what you ask for: bolder, quieter, simpler | Apache 2.0 |
| [Taste](https://github.com/Leonxlnx/taste-skill) by Leon Lin | An eye for what makes a picture, a page or a line of words work. It is how your board is read for your taste, and it guides the takes, the voice and the screens | MIT |
| [Motion](https://motion.dev) | The makers' own notes on the animation library moving parts already use: when to use it, when plain CSS is better | MIT |

**Finished pieces it can study**, when one works the way your reference does. It takes how the thing moves and builds it again as yours. It does not paste it in.

| Source | What it gives | Licence |
| --- | --- | --- |
| [useLayouts](https://uselayouts.com) by Urvish Mali | 73 interactive pieces: docks, folders, wheels, card stacks, buttons | MIT |
| [Motion Brew](https://motion-brew.com) by Md Eftakher | 84 animated pieces: cards, charts, tabs, text, carousels. Another 19 need GSAP or Three.js and are left out | MIT |
| [Tactile UI](https://tactileui.dev) by Ciprian Titire | Its six open pieces, which behave like real hardware: a compass, a drum counter, a pull-cord lamp, engraved plates, a card-index drawer, a machined footer | MIT for those six. The rest is paid or needs an account, and is not included |
| [Transitions.dev](https://transitions.dev) by Jakub Antalik | 51 small transitions for the moments between states. **Starts switched off**, because of its licence | Its own: free in your own products and your clients'. Selling or giving away the kit itself, as a template or UI kit, needs its paid plan |

**Somewhere to take it next**

| Source | What it gives | Licence |
| --- | --- | --- |
| [Subframe](https://www.subframe.com) | Short motion notes, and in every export a `SUBFRAME.md` and a theme file for bringing the brand into your own Subframe account to edit by hand. Subframe is a separate app with a free plan and a paid one. NS Design never signs in to it | MIT for the notes |

They go in the `workbench` folder here, not in your other projects. Everything from Cook down is read, not run: NS Design fetches the text and none of the scripts, and your own pictures and choices always come before anything it says. When a part is adapted from someone's piece, a line in the file says whose, and the export gathers those into a `LICENCES.md` to keep with the code. Animate UI's licence lets you use its parts in what you make, but not sell them on as a component kit. [THIRD-PARTY.md](THIRD-PARTY.md) has the details.

## Your pictures and your privacy

- **Brands stay on your computer**, as ordinary folders in `brands/`. Git ignores that folder, so they cannot be published by accident.
- **When a step runs**, the pictures and notes it needs go to Anthropic or OpenAI, through your own Claude Code or Codex and under your own account, exactly as if you had attached them to a chat.
- **NS Design itself sends nothing anywhere.** No analytics, no accounts, no keys. It goes online only to fetch the sources when you press the button, for typefaces from Fontpool, Google Fonts and Fontshare, for parts from shadcn/ui and Animate UI, and for a picture you drag in from a website.
- **Pages the engine builds** are shown in a sealed frame. They cannot reach the rest of the app, or load or send anything beyond typefaces from Google Fonts and Fontshare.

[SECURITY.md](SECURITY.md) says what each engine is allowed to do, and how to report a problem.

Use pictures as inspiration, not as artwork. A mood board of other people's work is fine to learn from. Their logos, photographs and characters are still theirs.

## Using a brand elsewhere

- **In a project:** step 7, "Install into this project". It copies the pack to `design/<brand>/`, adds a small skill, and adds a pointer to `CLAUDE.md` and `AGENTS.md`. Nothing of yours is overwritten.
- **In every session:** Settings, "Install the skill". Any Claude or Codex session on the computer can then use the method and open your brands.

## Where things are

- **Your brands:** `brands/`. Open, copy or back them up like any folder. Nothing is ever deleted: removed things go to a `.trash` folder inside the brand, and a brand you put away goes to `brands/.trash`.
- **The method:** `pack/method/`.
- **Your settings:** `settings.json`, also ignored by git.
- **Updating:** `git pull`, then the install line again. Your brands and settings are left alone.

## Helping

Ideas, fixes and better rules are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains the layout and how to run the whole app without using anyone's allowance.

## Licence

NS Design is free to use, change and share, under the [MIT licence with the Commons Clause](LICENSE).

- **You can** sell the brands, design systems and parts you make with it, including as paid work for clients. They are yours.
- **You cannot** sell NS Design itself, changed or unchanged, or charge for a product or service that is mostly NS Design.

### Credit

If you share or publish something made with NS Design, a credit to Nullshift would be really appreciated. It helps us keep things like this free, with the source open to everyone. It is a thank you, not a condition. Something like this is perfect:

> Designed with NS Design by [Nullshift](https://nullshift.co.uk)

So it is easy to remember, each exported brand carries a short `CREDIT.md`, with a line about it in the token files, the skill, and the pointer in `CLAUDE.md` and `AGENTS.md`. The AI helping you release will ask you once whether you would like to include a credit. It never adds one without your yes. You can delete the note, or switch it off in Settings.

### Name and mark

The NS Design name and the Nullshift mark (`web/img/mark.svg`, `mac/icon.png`) are not part of that licence. If you share your own version, give it your own name and mark.

Made by [Nullshift](https://nullshift.co.uk). Not affiliated with Anthropic or OpenAI.
