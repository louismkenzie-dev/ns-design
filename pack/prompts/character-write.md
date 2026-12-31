# Task: write the brand's character

Read `brief/questions.json` and the person's answers in `brief/answers.json`. Read `board/reading.json` and `board/board.md`. Their answers outrank your reading.

{{DESIGN_NOTES_BLOCK}}

Write **one file**, `brief/brief.json`:

```json
{
  "essence": "One or two words.",
  "character": "Two or three sentences describing the brand as if it were a person in a room.",
  "audience": {
    "who": "One sentence.",
    "world": ["Other products, places, media and music they choose"],
    "tone": "The tone they answer to, in one sentence."
  },
  "feel": [ { "word": "One word", "means": "What that looks like on a screen, concretely." } ],
  "never": ["Three things this brand never does, looks like or says"],
  "voice": {
    "summary": "How it speaks, in one or two sentences.",
    "pairs": [ { "say": "Begin", "not": "Start your mindfulness journey" } ]
  },
  "moments": [ { "id": "home", "name": "Home", "job": "What this moment is for.", "action": "The one action here." } ]
}
```

- `feel` has exactly three entries. `never` has exactly three. `voice.pairs` has three.
- `moments` has three to five, in the order someone meets them. `id` is lowercase with hyphens.
- Use the person's own words wherever they gave them.
- If the essence could describe a competitor just as well, it is not sharp enough. Sharpen it.

{{NOTE_BLOCK}}

Finish with your short note to the person.
