# Task: read the mood board

Read `{{PACK}}/method/art-direction.md` (the sections "Reading the board" and "Typefaces belong on the board") and `{{PACK}}/method/never.md`.

Then study the board:
1. `board/board.md` lists every reference by number with the person's notes.
2. `board/contact-sheet.jpg` shows the whole board at once.
3. Open the favourites, and everything with a note, at full size. Open every clip in `clips/`.

{{NOTE_BLOCK}}

{{DESIGN_NOTES_BLOCK}}

{{FONTS_BLOCK}}

Write **one file**, `board/reading.json`, in exactly this shape:

```json
{
  "headline": "One sentence that sums up what this board is saying.",
  "facets": {
    "light":     { "summary": "Two or three specific sentences.", "refs": [3, 7] },
    "colour":    { "summary": "", "refs": [] },
    "pace":      { "summary": "", "refs": [] },
    "materials": { "summary": "", "refs": [] },
    "type":      { "summary": "", "refs": [] },
    "mood":      { "summary": "", "refs": [] }
  },
  "tensions": [ { "title": "Short name", "detail": "What disagrees with what.", "refs": [2, 9] } ],
  "gaps":     [ { "title": "Short name", "detail": "What the board has no answer for." } ],
  "words": ["three", "mood", "words"],
  "essences": [ { "phrase": "One or two words", "why": "One sentence." } ],
  "iteration": {
    "heart":   [ { "ref": 3, "why": "Why this is the heart of the board." } ],
    "cut":     [ { "ref": 12, "why": "Why this pulls against the rest." } ],
    "missing": [ { "what": "What to go and find", "why": "What it would settle." } ]
  },
  "system": {
    "colours": [ { "hex": "#1A1714", "name": "Soot", "job": "background", "ref": 3, "why": "" } ],
    "typefaces": [ { "family": "Exact CSS family", "kind": "serif", "source": "google", "url": "https://fonts.googleapis.com/css2?family=...&display=swap", "why": "", "upgrade": "" } ],
    "shape":    { "pick": "soft", "why": "", "refs": [] },
    "material": { "pick": ["depth"], "why": "", "refs": [] },
    "density":  { "pick": "airy", "why": "", "refs": [] },
    "tempo":    { "pick": "calm", "why": "", "refs": [] },
    "contrast": { "pick": "low", "why": "", "refs": [] },
    "parts_spotted": [ { "ref": 5, "what": "What the part is and where it sits in the image", "part": "slider" } ]
  }
}
```

Rules for the file:
- `refs` and `ref` are the reference numbers from `board/board.md`. Only use numbers that are listed there.
- `essences`: two or three candidates for the brand's personality in one or two words.
- `iteration.heart`: up to three. `iteration.cut`: only references that truly pull against the rest; an empty list is fine. `iteration.missing`: one to three things worth finding, in plain words.
- `system.colours`: six to ten colours taken from the references (use the sampled colours in `board/board.md` as a starting point and correct them by eye). `job` is one of `background`, `surface`, `text`, `quiet text`, `line`, `accent`, `support`. Exactly one `accent`.
- `system.typefaces`: five or six display typeface candidates, from expected to surprising. `kind` is `serif`, `sans`, `display` or `mono`. `source` is `google` or `fontshare`, and `url` is the stylesheet URL that loads it. `upgrade` names a paid face and foundry if one is the true match, otherwise an empty string.
- `shape.pick` is one of `sharp`, `soft`, `round`, `pill`. `material.pick` is a list from `flat`, `depth`, `glass`, `grain`, `metal`, `paper`. `density.pick` is `airy`, `balanced` or `dense`. `tempo.pick` is `calm`, `measured` or `quick`. `contrast.pick` is `low`, `medium` or `high`.
- `parts_spotted`: interface parts visible in the references that are worth clipping (buttons, sliders, switches, players, cards). Leave out ones already clipped.
- Every `summary` and `why` is specific to these images. If a sentence could describe any board, rewrite it.

Finish with your short note to the person.
