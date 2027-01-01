# Task: build one part: {{PART_NAME}}

Read `{{PACK}}/method/component-craft.md`, `{{PACK}}/method/compare-loop.md`, `{{PACK}}/method/motion.md`, `{{PACK}}/method/restraint.md` and `{{PACK}}/method/never.md`. Read the "Part variables" section of `{{PACK}}/method/tokens.md`.

Then read the brand:
- `tokens/tokens.json` and `tokens/tokens.css` (the variables you build with).
- `brief/brief.json` for the character and where this part is used.
- `components/plan.json`: this part is `{{PART_ID}}`. Read its `why`, `used_in` and `notes`.
{{DIRECTION_BLOCK}}
{{CLIPS_BLOCK}}
{{SIBLINGS_BLOCK}}

{{NOTE_BLOCK}}

{{DESIGN_NOTES_BLOCK}}

{{STACK_BLOCK}}

{{PIECES_BLOCK}}

{{COOK_BLOCK}}

Work in this order:
1. Measure the reference and write `components/{{PART_ID}}/spec.md` (the outline is in the craft method).
2. Add this part's dials under `component.{{PART_ID}}` in `tokens/tokens.json`, each pointing at a role. Keep everything else in that file exactly as it is. The app rebuilds `tokens/tokens.css` from it by itself within a second of you saving.
{{BUILD_STEPS}}
5. Compare and fix, following the compare loop.
6. Write `components/{{PART_ID}}/review.md`.

{{CAMERA_BLOCK}}

Finish with your short note to the person: what the part is built from, how close it got to their reference, and what is still different.
