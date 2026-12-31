# Task: three takes on the design system

Read `{{PACK}}/method/art-direction.md`, `{{PACK}}/method/component-craft.md`, `{{PACK}}/method/restraint.md` and `{{PACK}}/method/never.md`.

Then read the brand so far:
- `brief/brief.json`: the character. Everything is held against its `essence`.
- `system/pull.json`: what the person pulled out of their board themselves. Anything marked `"pinned": true` or `"keep": true` is decided: all three takes respect it. Everything else is yours to vary.
- `board/reading.json`, `board/board.md`, `board/contact-sheet.jpg`, the favourites at full size, and every clip in `clips/`.

{{NOTE_BLOCK}}

{{DESIGN_NOTES_BLOCK}}

{{FONTS_BLOCK}}

Make three takes, a spectrum from conventional to bold: `a` the classic, `b` the stretch, `c` the experiment. They must be impossible to confuse with each other, and each must come out of the board and the character.

For each take write two files.

`directions/<id>/direction.json`:

```json
{
  "id": "a",
  "tier": "classic",
  "name": "One or two words",
  "feeling": "One sentence on how it feels to use.",
  "essence_link": "One sentence tying it to the essence.",
  "refs": [3, 7, 11],
  "typeface": {
    "display": { "family": "", "fallback": "Georgia, serif", "source": "google", "url": "" },
    "text":    { "family": "", "fallback": "system-ui, sans-serif", "source": "google", "url": "" },
    "upgrade": ""
  },
  "colours": [ { "name": "", "hex": "#000000", "job": "background", "ref": 3 } ],
  "shape": "soft",
  "material": ["depth"],
  "density": "airy",
  "tempo": "calm",
  "contrast": "low",
  "logo": "How the name is set and how it behaves.",
  "motion": { "summary": "", "timings": [ { "what": "A control answers a touch", "ms": 90, "ease": "ease-out" } ] },
  "parts": "How controls are built in this take.",
  "never": ["", "", ""],
  "hero_ref": 3
}
```

`tier` is `classic`, `stretch` or `experiment`. `colours` has five to eight entries with jobs from: `background`, `surface`, `text`, `quiet text`, `line`, `accent`, `on-accent`, `support`. `hero_ref` is the number of the person's image used as the hero.

`directions/<id>/board.html`: the direction board, exactly as described under "The direction board" in the art direction method. One self-contained page. The working parts on it (primary button, secondary button, slider, switch, and one control that belongs to this product) are the most important thing on the page: build them with full craft, from the person's clips where clips exist, in every state. The hero image is `../../inspiration/<file>` using the `view` file name listed in `board/board.md`.

{{CAMERA_BLOCK}}

Before you finish, run the restraint checklist and the never list against each board, and fix what fails.

Finish with your short note to the person: one line per take saying what it is and what makes it different, and which you would pick and why.
