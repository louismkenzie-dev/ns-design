# Writing DESIGN.md: the one file every agent follows

`DESIGN.md` is the brand locked down. It travels with the tokens and parts into
every project, and Claude, Codex and people all read it before touching any
interface. It must be short enough to be read every time and exact enough that
two different agents would build the same screen from it.

Write it from what exists: `brief/brief.json`, the chosen direction (if any),
`system/pull.json`, `tokens/tokens.json`, every `components/*/spec.md` and
`review.md`, and the screens. Do not invent rules the work does not show.

## Outline (keep these headings, in this order)

```
# <Brand> design system

## The character
The essence in one or two words. Two or three sentences on who this brand is,
who it is for and the tone they answer to. Three feel-words. How it speaks,
with two "say this, not that" pairs.

## The look in one paragraph
What someone would see: light, colour, type, shape, material, pace. Written so
a stranger could picture it.

## Rules
Eight to twelve rules, each one line, each checkable by looking.
("One action per screen." "Text is never pure white; use the text token.")

## Never
The never-dos: the brand's own, plus any generated-look habits that showed up
while building and had to be removed.

## Tokens
Where they live and how to use them. The three tiers in two sentences. A short
table of the role tokens people reach for most (colour roles, type styles,
spacing, radius, the durations). Not the whole file.

## Parts
One short block per part: what it is for, when not to use it and what to use
instead, its states, and the file it lives in. Signature parts first.

## Screens
The key moments, what is on each, and the one action each has.

## Motion
The two speeds, the tempo, and the timings as a small table.

## Building with this system
- Use the tokens; never hard-code a colour, size, radius, shadow or timing.
- Reuse a part before making a new one. Build a new part only when a real
  screen needs it; extract it into the kit when it is needed a second time.
- When you build something visual, take a picture and compare it with the
  matching part or screen in this system before calling it done.
- The usability floor (contrast, 44px targets, keyboard, reduced motion) is
  never traded for looks.

## Open gaps
Honest list: token gaps, parts that still differ from their reference, things
the person has not decided.
```

## Tone

- Rules, not essays. Present tense. No "should" where "is" will do.
- Plain words. Someone who does not code must be able to read every section
  except the token table and still follow it.
- Specific. "Generous spacing" is useless; "sections are separated by
  `--space-7` and nothing else" is a rule.
