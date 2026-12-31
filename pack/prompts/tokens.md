# Task: build the design tokens

Read `{{PACK}}/method/tokens.md` and `{{PACK}}/method/restraint.md`.

Then read the brand so far:
- `brief/brief.json`: the character.
- `system/pull.json`: what the person pulled from their board. Anything marked `"pinned": true` or `"keep": true` is decided.
{{SOURCE_BLOCK}}
- `board/reading.json` and `board/board.md`. Open the references you take colour or light from, at full size.

{{NOTE_BLOCK}}

{{DESIGN_NOTES_BLOCK}}

{{FONTS_BLOCK}}

Write **one file**, `tokens/tokens.json`, in the exact shape the tokens method describes: three tiers (palette, roles, and an empty `component` group to be filled as parts are built). Every value comes from this brand's direction and board. Nothing is left over from the example in the method.

Check before finishing:
- The file is valid JSON and every `{alias}` points at a token that exists.
- Body text on the background, and on each surface, is at least 4.5 to 1. Control edges are at least 3 to 1.
- Every typeface is really available in the weights the type styles use: saved in `fonts/` when Fontpool is on, otherwise loaded by its font URL.

Finish with your short note to the person: the look in one sentence, the typeface and why, the accent colour and where it came from, and anything you had to adjust for contrast.
