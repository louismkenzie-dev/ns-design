# Task: compose one screen: {{SCREEN_NAME}}

Read `{{PACK}}/method/restraint.md`, `{{PACK}}/method/never.md`, `{{PACK}}/method/motion.md` and `{{PACK}}/method/compare-loop.md`.

Then read the brand:
- `brief/brief.json`: this screen is the moment `{{SCREEN_ID}}`. Its job: {{SCREEN_JOB}} Its one action: {{SCREEN_ACTION}}
- `tokens/tokens.css` and `tokens/tokens.json`.
- `components/plan.json`, and for every part this screen uses, its `spec.md`, CSS and demo page.
- `board/board.md`. Open the favourites: if the product shows imagery, use the person's own images from `inspiration/` (the `view` files), never stock pictures.
{{DIRECTION_BLOCK}}

{{NOTE_BLOCK}}

{{DESIGN_NOTES_BLOCK}}

{{STACK_BLOCK}}

{{PIECES_BLOCK}}

{{SCREEN_FILES}}
- {{FRAME_RULE}}
- Use the parts exactly as their demo pages do. If the screen needs something the kit does not have, build it in the screen's own styles with tokens, and name it in your note as a part to extract later. Do not restyle a kit part inside the screen.
- One action on the screen. Two or three text sizes. Real words in the brand's voice from the brief, never placeholder text.
- Paths are relative.

Then photograph it and run the restraint checklist and the never list against the picture. Fix what fails. Write `screens/{{SCREEN_ID}}.review.md` with what you checked, what you fixed and what is still open.

{{COOK_BLOCK}}

{{CAMERA_BLOCK}}

Finish with your short note to the person: what is on the screen, the one action, and any part the kit is missing.
