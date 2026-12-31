# The compare loop: look at what you made

Nothing visual is finished until it has been photographed and held against the
reference. This is the step that most often gets skipped, and it is the reason
generated parts drift toward average.

## Taking the picture

The task tells you whether a camera is available and gives the exact command.
It looks like this, run from the brand folder:

```
<camera> components/slider/index.html components/slider/render.png --width 900
```

- The first path is the page, the second is where the picture goes.
- `--width` sets the page width. Use 900 for a part's demo page and 390 for a
  phone screen. Add `--height 844` to capture exactly one phone screen;
  without it the whole page is captured.
- Then open the picture with the Read tool, and open the reference clips again
  beside it in your mind. Look at both before you write anything.

If the task says no camera is available, do the same checklist from your code,
slowly, value by value, and write "compared by reading the code, not by eye" at
the top of `review.md` so the person knows.

## What to compare, in this order

1. **Silhouette.** Squint. Same overall shape, weight and proportion? This is
   where most misses are: too tall, too round, too thin a track, too small a
   thumb, too much padding.
2. **Light.** Same light direction? Same depth? Is your shadow one grey blur
   where the reference has a tight contact shadow and a soft wide one? Is the
   top highlight there?
3. **Colour.** Same value and saturation on the fill, the edge and the text?
   Generated work is usually too saturated and too contrasty at the edges.
4. **Type.** Same size against the control, same weight, same tracking, same case.
5. **Spacing.** Same breathing room inside and around the part.
6. **Detail.** The one thing that makes the reference memorable: is it there?
7. **The never list.** Run `never.md` against your picture.

## Fixing

- List the differences, biggest first. Fix the top three. Take a new picture.
- Do up to three rounds. Stop earlier if the remaining differences are ones the
  tokens cannot express, and list those as token gaps.
- Do not "fix" a difference by leaving the token system (no one-off hex values,
  no magic numbers). If the tokens cannot reach the reference, that is a
  finding for the person, not something to hide.

## review.md

Finish by writing `review.md` next to the part or screen, short and honest:

```
# Slider: review
Compared by eye against clips 3 and 4, three rounds.

## Matches
- Track height and thumb size ratio.
- Two-layer shadow under the thumb.

## Still different
- The reference thumb has a brushed-metal texture. Ours is a smooth gradient.

## Token gaps
- No token for a second, lighter accent used in the reference's fill gradient.
```

"Still different" is never empty unless it is true. The person will be looking
at both pictures side by side; an honest list earns more trust than a clean one.
