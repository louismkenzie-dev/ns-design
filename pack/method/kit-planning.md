# Planning the kit: parts come from real screens

Build the product first, and let real use decide what becomes a reusable part.
A kit made from a generic checklist is full of parts nobody needed and missing
the one that makes the product special.

## How to plan

1. Read the brief's key moments (`brief/brief.json`, `moments`). These are the
   screens that carry the product.
2. For each moment, list what is actually on that screen, as a person would
   name it: "the play button", "the length picker", "the session card".
3. Merge the lists. A part that appears on two or more screens, or that the
   person clipped a reference for, goes in the kit.
4. Mark one or two **signature parts**: the controls this product is
   remembered by (a meditation app's player; a booking app's time picker).
   They are built first and get the most care.
5. Keep it short. Eight to twelve parts is a real kit. Leave out anything that
   is on one screen once and has no reference.

## The plan file

Write `components/plan.json`:

```json
{
  "summary": "One or two sentences for the person on what the kit covers and why.",
  "parts": [
    {
      "id": "play-control",
      "name": "Play control",
      "kind": "signature",
      "why": "The centre of the session screen; clipped twice.",
      "used_in": ["Session", "Home"],
      "clips": ["c3", "c7"],
      "notes": "Round, quiet, the timer sits inside it."
    },
    {
      "id": "button",
      "name": "Button",
      "kind": "core",
      "why": "The one action on Home and at the end of a session.",
      "used_in": ["Home", "Session end"],
      "clips": [],
      "notes": ""
    }
  ]
}
```

- `id` is lowercase with hyphens and becomes the folder name.
- `kind` is `signature`, `core` (buttons, inputs, switches, sliders the screens
  need) or `support` (rows, dividers, small pieces).
- `clips` are the ids of the clipped references that show this part. Every
  clip the person made should be claimed by some part.
- Order the list in the order to build: signature first, then core, then support.

## Growing the kit later

When a new screen needs something the kit does not have, build the screen
first with what exists. If the same new piece turns up a second time, extract
it into a part then. Not before.
