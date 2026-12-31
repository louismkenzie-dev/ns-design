# Art direction: reading a board and proposing directions

## Reading the board

Open `board/board.md` first. It lists every reference with its number, what
kind of thing it is, the person's own note, the idea it gave them, what they
said they love about it, and colours sampled from it. Then look at
`board/contact-sheet.jpg` to see the whole board at once. Then open the
favourites and anything with a note at full size
(`inspiration/<id>.view.jpg`). Open the clipped parts in `clips/` last.

Describe what the references share under these headings. Be specific enough
that a stranger could pick the board out of a line-up.

- **Light.** Where it comes from, how hard it is, how deep the shadows go.
  Daylight through a window is not candlelight is not a studio softbox.
- **Colour.** The real range, not a mood word. How dark is the darkest value,
  how light the lightest, how saturated the strongest colour, and how much of
  the frame it covers. Warm or cool. Name the one colour that carries the board.
- **Pace.** Still or busy. How much empty space. How many things ask for
  attention at once.
- **Materials.** What things look made of: paper, stone, brushed metal, glass,
  cloth, film grain, flat ink. Interfaces borrow materials too.
- **Type.** If lettering appears: serif or sans, wide or narrow, loud or quiet,
  set large or small, tight or open.
- **Mood.** Last, and in the person's language. Three words at most.

Then three more things the person cannot easily see themselves:

- **Tensions.** Where the board disagrees with itself (half of it is warm and
  grainy, half is cold and glossy). Name it. A direction has to pick a side.
- **Gaps.** What the board has no answer for (there is no reference for how
  text sits on an image; nothing shows a control up close).
- **Personality.** If this board were a person, who? Offer two or three
  candidate one-or-two-word essences. The person picks or writes their own.

## Typefaces belong on the board

Do not sleep on typefaces. A well-chosen display face is bedrock for a brand:
it is the visual container for every key message. Choose it as carefully as
the colour.

When you read a board, also propose **five or six display typeface
candidates**, spread from the expected to the surprising, each one justified by
something on the board ("the thin, wide capitals in reference 4"). Rules:

- Each must load for preview from Google Fonts or Fontshare by URL. Give the
  exact stylesheet URL and the family name exactly as CSS needs it.
- Spread across kinds: at least one serif, one sans, one with real character.
- Skip whatever is the default sans of the moment unless the board shows it.
- If a paid face is the true match, name it as "the upgrade" with its foundry.
  The free one stays as the working choice.
- The person will mark the ones they like. Their marks outrank your ranking.

## Proposing three directions

Three directions are only useful if they are **clearly different**. If someone
could confuse two of them, you have made one direction twice.

Make them a **spectrum from conventional to bold**, all three true to the
essence in the brief:

- **A, the classic.** The most expected reading of the board, done with real
  craft. Safe, and still clearly this brand.
- **B, the stretch.** Takes one thing the board loves and pushes it further
  than is comfortable.
- **C, the experiment.** A stranger idea that comes straight out of the
  personality. It must still be obvious to use. A weird idea that is grounded
  in the character and works is the strongest differentiator there is; a weird
  idea that only looks new is trend-chasing. Say which this is.

They should also differ on at least three of these axes:

| Axis | One end | Other end |
| --- | --- | --- |
| Type voice | A serif or a characterful display face | A plain, precise sans |
| Temperature | Warm, taken from skin, wood, paper | Cool, taken from stone, sky, steel |
| Density | Almost empty; one thing per screen | Composed; several things in a clear order |
| Material | Flat ink and hairlines | Depth: light, shadow, layered surfaces |
| Tempo | Slow and continuous | Quick and exact |
| Contrast | Low: tone on tone | High: near-black against near-white |
| Corners | Sharp | Pill |

Each direction must come **out of the board**. Say which references it leans
on, by number. A direction with no references behind it is your taste, not
theirs. If the board has a tension, let two directions take opposite sides.

For each direction decide:

- **A name** (one or two words, not a mood cliche) and **one sentence** on how
  it feels to use.
- **How it carries the essence**: one sentence tying it to the personality.
- **Typeface.** One family that carries the brand, preferring the candidates
  the person marked. It must load from Google Fonts or Fontshare by URL.
- **Colours.** Five to eight, each with a job (background, surface, text, quiet
  text, line, accent, on-accent). Take them from the sampled colours on the
  board and say which reference each came from. Adjust for contrast, and say
  when you did. Aim for about 60% dominant neutral, 30% secondary, 10% accent.
- **Corner philosophy.** Sharp, slightly rounded or pill. One, for everything.
- **Logo behaviour.** Not a finished logo. How the name is set, and how it
  behaves (still, breathing, only appears at the start and end).
- **Motion.** A tempo and real timings in milliseconds for three things: how a
  control answers a touch, how a panel arrives, how a scene changes.
- **Parts.** How controls are built in this direction: flat or dimensional,
  sharp or soft, bordered or not. This is what the person will judge most.
- **Never.** Three things this direction would never do.

## The direction board (one HTML page per direction)

The person chooses by looking. They judge **finished parts**, not layout ideas.
So each board shows real, working parts, not descriptions of them.

Write one self-contained page, `directions/<id>/board.html`, with all CSS in a
`<style>` block and fonts loaded by `<link>`. No frameworks. It contains, in
this order:

1. **The name**, set in the direction's typeface at display size, with the
   one-sentence feeling under it.
2. **A hero**: one of the person's own favourite images, full width, with a
   small piece of interface sitting on it the way it would in the product.
   Use the image at `../../inspiration/<id>.view.jpg`. Never a stock picture.
3. **The parts**, live and working: a primary button, a secondary button, a
   slider, a switch, and one control that belongs to this product (for a
   meditation app, a play control with a timer; for a booking app, a date chip
   row). If the person clipped parts they love, these are built from those
   clips. All the craft rules in `component-craft.md` apply. Each must respond
   to hover, press and keyboard focus.
4. **Type**: the display, body and label styles shown with words from the brief.
5. **Colours**: swatches with the name, the hex and the job.
6. **Motion**: one small thing that moves at the direction's tempo when clicked.
7. **Never**: the three never-dos.

Keep the page calm. It is a specimen, not a landing page. No navigation bar, no
footer, no marketing copy. The three boards share this structure so they can be
compared like for like, and differ in everything else.

Run `restraint.md` and `never.md` against each board before you finish.

## After the choice

The person picks one. Do not blend two. If they ask for "B but warmer", change
B. A blend of two directions is a fourth direction nobody designed.
