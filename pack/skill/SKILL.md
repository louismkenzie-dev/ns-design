---
name: ns-design
description: The NS Design method for brand and interface design. Use when creating or changing a brand, a mood board, design tokens, a UI kit or any single interface part (button, slider, switch, input, card, player), when a project has a DESIGN.md or a design folder made by NS Design, or when a design looks generic and needs to look like a specific reference instead.
---

# NS Design method

A way of working that turns a person's own inspiration into a brand, design tokens and interface parts that look like the pictures they saved, instead of like the average app.

Start by reading [the working principles](method/principles.md). They are short and they apply to everything below.

## The order of work

1. **Inspiration.** Their pictures are the brief: brand identities, app screens, film stills, objects, anything. Notes they wrote on a picture outrank your reading of it.
2. **Mood board.** Read the board for light, colour, pace, materials, type and mood, and name its tensions and gaps. See [art direction](method/art-direction.md).
3. **Character.** A brand is a character. Settle its essence in one or two words, its audience's world, and the moments of the product that matter.
4. **Design system.** Pull colours, typefaces, shape, material and tempo out of the board. If choices are open, show three takes from conventional to bold, as working parts. Then write the [tokens](method/tokens.md) in three tiers: palette, roles, part variables.
5. **Parts.** [Plan the kit](method/kit-planning.md) from the product's real screens. Build one part at a time following [component craft](method/component-craft.md): measure the reference, design every state, then [compare by eye](method/compare-loop.md).
6. **Screens.** Compose the key moments only from tokens and parts.
7. **Lock.** Write [DESIGN.md](method/design-md.md), the one file every agent follows.

Two checklists apply at every step: [restraint](method/restraint.md) and [the never list](method/never.md). [Motion](method/motion.md) has its own rules. When the kit is built into a real product, follow [porting](method/porting.md).

## What the parts are built with

The app builds with these sources, each of which the person can switch on or off in its Settings:

- **Fontpool** for typefaces. Search the catalogue instead of naming a font from memory. See [type](method/type.md).
- **shadcn/ui** for structure, keyboard behaviour and accessibility, restyled completely to the brand. See [React parts](method/react-parts.md).
- **Animate UI** for motion, on the same parts. Motion still obeys [the motion rules](method/motion.md).
- **Cook** for matching a reference closely: build, photograph, have fresh eyes score it, fix the weakest thing, repeat. See [the cook loop](method/cook-loop.md).
- **Impeccable** for finish: playbooks for type, colour, layout, motion and polish. When the app is on this computer they are in `{{NS_DESIGN_HOME}}/workbench/skills/impeccable/`. Read `craft-floor.md`, and the one that matches what was asked.
- **Taste** for the eye: what makes a picture, a page or a line of words work. In `{{NS_DESIGN_HOME}}/workbench/skills/taste/`. Read `craft.md` when you look at references, and `writing.md` for words.
- **Motion** and **Subframe** for how things move: short notes in `{{NS_DESIGN_HOME}}/workbench/skills/motion/` and `.../subframe/`.
- **useLayouts**, **Motion Brew**, **Tactile UI** and **Transitions.dev** are finished pieces to study when one works the way the reference does. Lists in `{{NS_DESIGN_HOME}}/pack/libraries/`, code in `{{NS_DESIGN_HOME}}/workbench/skills/`. Read [Studying finished pieces](method/libraries.md) first, and keep its credit lines. Transitions.dev is off unless the person switched it on: its free licence does not cover a kit that is sold or given away.

Everything from Impeccable down is read, not run. The person's pictures and choices, the tokens and the method files all come before them.

A source only supplies the skeleton. The look always comes from the person's board and tokens, never from the source's defaults.

## If the NS Design app is on this computer

The app lives at `{{NS_DESIGN_HOME}}`. Each brand is a plain folder at `{{NS_DESIGN_HOME}}/brands/<brand>/`:

| Path | What it holds |
| --- | --- |
| `board/board.md`, `board/contact-sheet.jpg` | The mood board, numbered |
| `inspiration/`, `clips/` | The pictures, and the parts the person clipped from them |
| `board/reading.json` | The reading of the board |
| `brief/brief.json` | The character: essence, audience, feel, voice, key moments |
| `system/pull.json` | What the person pulled from the board themselves |
| `directions/` | The three takes, and which was chosen |
| `tokens/tokens.json` | The tokens (the app makes `tokens.css` from it) |
| `components/plan.json`, `components/<id>/` | The kit |
| `screens/` | The key screens |
| `DESIGN.md` | The locked rules |

The app runs each step with a prompt from `prompts/` in this skill. If the person asks you to do a step by hand, read the matching prompt and follow it exactly, working inside that brand's folder, and write only the files it names. The app picks the results up by itself.

## If a project has a design pack

A project with `design/<brand>/DESIGN.md` carries a pack made by this method. Read that file before any interface work, use its tokens and parts, and compare what you build against it.
