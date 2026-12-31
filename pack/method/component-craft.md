# Component craft: building parts that look like the reference

The parts people save from Pinterest and Dribbble look good for specific,
nameable reasons. An average part is what you get when those reasons are
skipped. This file is the list of reasons.

## Why parts come out average

1. They were built from a sentence ("a nice slider") instead of from a picture.
2. They were built as one small piece of a whole screen, so they got a few
   lines of attention each.
3. Nobody looked at the result next to the reference.
4. They were a library's default part with the colours changed.
5. Only the resting state was designed. Pressed, focused and disabled were left
   to opacity.

So: one part at a time, from the clipped reference, measured first, every state
drawn, then compared. And restraint over effects: tight spacing, intentional
type, layered tokens and polished states are what read as premium. See
`restraint.md`.

## What goes in spec.md

Write `components/<id>/spec.md` before any code. It documents **use**, not
just looks, so whoever builds with this part later picks the right one.

```
# Slider
## What it is for
When to use it. When not to, and which part to use instead.
## Reference
Which clips, and the measurements (Step 1).
## Anatomy
The named layers (Step 2).
## States
Each state and what changes.
## Edge cases
Long labels, no value yet, loading, error, very small widths.
## Dials
The part variables added to tokens (tier three) and what each one does.
## Token gaps
Values the reference needed that the tokens could not give.
```

## Step 1. Measure the reference (write this into spec.md)

Open every clip for this part in `clips/`. Before any code, write down what you
see as numbers. Estimate from the picture; ratios matter more than pixels.

- **Proportions.** Height to width. Corner radius as a share of the height
  (a full pill is 50%; "soft" is often 25 to 35%). Thumb size against track
  height. Padding against text size.
- **Edges.** Is there a border? How thick, what colour against the fill, and
  is it brighter on top than below (that is light, not a border)?
- **Fill.** Flat, or a gradient? Which way does it run, and how big is the
  change? Most "flat" premium fills run 2 to 6% lighter at the top.
- **Light.** Where is it coming from? Is there a highlight along the top inner
  edge? A dark line along the bottom inner edge? How many layers of shadow
  below, how far, how soft, and are they tinted by the part's own colour?
- **Type.** Size against the control height, weight, tracking, case, and
  whether numbers are tabular.
- **Detail.** Ticks, value bubbles, icons (stroke weight against text weight),
  dividers, the thing that makes this one memorable.
- **Signature.** One sentence: what would make someone recognise this part
  with the colour removed?

If there is no clip for this part, say so in the spec, and derive the part from
the chosen direction's "parts" notes and the nearest clipped part, so the kit
stays one family.

Then translate each measurement to tokens. If the reference needs a value the
tokens do not have, use the nearest token and list the gap under "Token gaps".

## Step 2. Anatomy and states

Write the anatomy as a short list of named layers (for a slider: track, fill,
thumb, thumb highlight, value label, hit area). Then define every state. Each
state is designed, not derived:

| State | What must change |
| --- | --- |
| Rest | The reference look. |
| Hover (pointer only) | A small, quick change of light or edge. Never a jump in size. |
| Pressed | The part answers within `--dur-touch`: it sinks. Shadow collapses, fill darkens a step, scale 0.97 to 0.985 for buttons. |
| Focus (keyboard) | A clear ring from `--shadow-focus`, outside the part, never clipped. |
| Selected / on | For switches, tabs, chips: the change is carried by more than colour. |
| Disabled | Lower contrast, no shadow, no pointer. Still readable. |
| Loading | If the part can wait: a quiet in-place indicator; width does not change. |

## Step 3. Build it

Files for a part called `<id>`:

- `components/<id>/<id>.css`: the part's styles. Class names start `.<id>`
  (`.slider`, `.slider__thumb`). Only token variables for values.
- `tokens/tokens.json`: add this part's dials under `component.<id>` (see
  "Part variables" in `tokens.md`). The CSS reads them as `var(--<id>-height)`
  and so on, and falls back to roles for everything else. Keep the rest of the
  file exactly as it is.
- `components/<id>/index.html`: the demo page (structure below).
- `components/<id>/<id>.js`: only if the part needs behaviour the browser does
  not give it. Small, no libraries.

Structure and look stay separate: the HTML says what the part is, the classes
say how it looks, and states are classes or attributes that never change the
structure. That keeps a part easy to restyle and easy to rebuild in any
framework later.

Techniques that carry the look. Use the ones the reference calls for, and no
others. An effect the reference does not have is noise:

- **Layered shadows.** `box-shadow` takes a list. Contact shadow first (tight,
  darker), then the ambient one (wide, soft). Tint them with the part's colour
  for coloured buttons: a coloured button casts a coloured shadow.
- **Top highlight.** `inset 0 1px 0 rgba(255,255,255,0.x)` on a raised part.
  A matching `inset 0 -1px 0 rgba(0,0,0,0.x)` grounds it.
- **Light edges, not outlines.** A 1px border made from a gradient
  (`border: 1px solid transparent; background: linear-gradient(fill, fill)
  padding-box, linear-gradient(to bottom, light, dark) border-box;`) reads as
  an edge catching light.
- **Subtle fills.** `linear-gradient(to bottom, ...)` with a few percent of
  change. Use `color-mix(in oklab, var(--color-accent) 92%, white)` to derive
  the lighter stop from a token.
- **Concentric corners.** Inner radius = outer radius minus the gap.
- **Materials.** Glass is `backdrop-filter: blur(var(--material-blur))` plus a
  translucent fill and a light edge, and only where the board shows glass.
  Grain is a tiny SVG noise as a background image at very low opacity.
- **Sliders.** Do not restyle the browser's range input and stop there. Build a
  track, fill and thumb you control, driven by pointer events, with
  `role="slider"`, `aria-valuemin/max/now`, arrow-key support and
  `touch-action: none`. The fill follows a CSS variable (`--value`). The thumb
  grows or stretches slightly while held. A hit area of at least 44px sits
  around a thumb that may look smaller.
- **Switches.** A real `<button role="switch" aria-checked>` or a checkbox.
  The knob travels on a spring; it can widen a few pixels while pressed.
- **Buttons.** A real `<button>`. Height from `--size-control`. Label never
  wraps. Icon and label share a baseline and an optical centre.
- **Inputs.** A real `<input>` with a visible label. The focus state changes
  the edge and adds the ring; the placeholder is not the label.
- **Motion.** Transitions name their properties (never `all`). Touch feedback
  uses `--dur-touch`. Movement uses `--ease-out` or `--ease-spring`. Animate
  `transform` and `opacity` where you can. Wrap non-essential motion in
  `@media (prefers-reduced-motion: no-preference)`.
- **Type.** Use the `.t-*` classes or the `--type-*` variables.
  `font-variant-numeric: tabular-nums` wherever a number changes.

Icons: draw simple inline SVG with `stroke="currentColor"` and a stroke weight
that matches the text weight. No icon fonts, no emoji, no external icon sets.

## The demo page

`components/<id>/index.html` is what the person looks at, and what you
photograph. Keep it plain so the part is the only thing on it.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Slider</title>
<link rel="stylesheet" href="../../tokens/tokens.css">
<link rel="stylesheet" href="../demo.css">
<link rel="stylesheet" href="slider.css">
</head>
<body class="demo">
  <section class="demo-hero"><!-- the part once, large, at rest --></section>
  <section class="demo-states">
    <figure><div class="demo-cell"><!-- part --></div><figcaption>Rest</figcaption></figure>
    <figure><div class="demo-cell"><!-- part with .is-hover --></div><figcaption>Hover</figcaption></figure>
    <!-- Pressed, Focus, Disabled, On/Selected, Loading as they apply -->
  </section>
  <section class="demo-context"><!-- the part where it lives: on a surface, on an image, in a row --></section>
  <script src="slider.js"></script>
</body>
</html>
```

- `../demo.css` already exists. It lays out the page on the brand background
  and styles the captions. Do not edit it and do not restyle `.demo*` classes.
- Every state is shown **statically** as well as working live, using modifier
  classes (`.is-hover`, `.is-pressed`, `.is-focus`, `.is-disabled`) that mirror
  the real pseudo-classes. Write both selectors together:
  `.btn:hover, .btn.is-hover { ... }`. That way a picture shows every state.
- The hero part and the context parts are fully interactive.
- Paths are relative. No script or style from the internet except the fonts
  that `tokens.css` already loads.

## Floor (never trade these away for looks)

- Works with keyboard alone. Focus is always visible.
- Touch targets at least 44px, even when the visible shape is smaller.
- Text contrast 4.5 to 1; control edges 3 to 1 against what is behind them.
- Reduced motion leaves the part fully usable.
- Real elements (`button`, `input`), or the right ARIA role and keys when a
  custom element is unavoidable.
