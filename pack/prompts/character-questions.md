# Task: write the questions that will define the brand's character

Read `board/reading.json`, `board/board.md` and look at `board/contact-sheet.jpg`.

A brand is a character. Before anything is designed, the person needs to settle who that character is, who it is for, and which moments of the product matter most. Write the few questions that only they can answer, shaped by what their board already shows. Do not ask what the board has already answered.

Write **one file**, `brief/questions.json`:

```json
{
  "intro": "One friendly sentence on what you saw in the board and what you still need from them.",
  "questions": [
    {
      "id": "essence",
      "ask": "The question, in plain words.",
      "why": "One short line on what this decides.",
      "options": [ { "label": "Short answer", "detail": "What choosing this would mean." } ],
      "multi": false,
      "allow_text": true
    }
  ]
}
```

Write six or seven questions, in this order, each with three or four options that are genuinely different and drawn from the board:
1. `essence`: the personality in one or two words. Offer the candidates from the reading plus one more.
2. `audience`: who it is for.
3. `world`: what else those people use, watch and listen to (`multi: true`).
4. `tone`: the tone of voice they answer to.
5. `moments`: the three to five screens or moments that matter most in the product (`multi: true`). Options are likely moments for this kind of product.
6. `tension`: only if the reading found a tension: which side to take.
7. `never`: what this brand must never look or sound like (`multi: true`).

Options are written as the person would say them. No jargon. `allow_text` is true on every question so they can write their own.

Finish with your short note to the person.
