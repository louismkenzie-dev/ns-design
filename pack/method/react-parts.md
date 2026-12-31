# Building parts with shadcn/ui and Animate UI

When the task says **"This brand's parts are built in React"**, this file
replaces "Step 3. Build it" and "The demo page" in `component-craft.md`.
Everything else there still applies: measure the reference first, design every
state, write the spec, keep the floor.

## What each source is for

- **shadcn/ui gives the skeleton.** Structure, keyboard behaviour, focus
  handling and accessibility, on top of Base UI or Radix. Its default look is a
  starting point and never the answer: "a library's default part with the
  colours changed" is one of the five reasons parts come out average. Take the
  skeleton, replace the skin.
- **Animate UI gives the movement.** The same primitives with opening, closing
  and layout animation built in on Motion, plus button, text, number and effect
  primitives. Only when the task says Animate UI is on.

The task gives you the workbench folder, the bundler command, and what is on
hand. Use those exact paths.

## Where to look before writing

- `<workbench>/src/components/ui/<name>.tsx`: the current shadcn/ui source,
  when it has been fetched. Read the file for the part you are building. If the
  folder is empty, write from what you know of shadcn/ui as it is now: Tailwind
  v4 classes, a `data-slot` attribute on every element, `cn()` for class names,
  `cva` for variants.
- `<workbench>/node_modules/@animate-ui/react/dist/primitives/`: Animate UI.
  Each folder's `index.d.ts` lists its parts and props. Read it rather than
  guessing a prop name.

Import paths:

| You want | Import from |
| --- | --- |
| An animated Radix primitive (same API as `radix-ui`) | `@animate-ui/react/primitives/radix-ui` |
| An animated Base UI primitive (same API as `@base-ui/react`) | `@animate-ui/react/primitives/base-ui` |
| A button effect, text effect or number | `@animate-ui/react/primitives/buttons/<name>`, `.../texts/<name>`, `.../effects/<name>` |
| Plain primitives, when Animate UI is off | `radix-ui` or `@base-ui/react/<name>` |
| Motion itself | `motion/react` |
| Icons | `lucide-react`, with `strokeWidth` set to match the text weight |
| Class names | `cn` from `@/lib/utils`, `cva` from `class-variance-authority` |

Those, `react` and `react-dom` are the only packages. Do not install anything
and do not import anything else.

## Files for a part called `<id>`

- `components/<id>/<id>.tsx`: the part. A named export in PascalCase
  (`Button`, `Slider`), plus its sub-parts if it has them.
- `components/<id>/<id>.css`: the part's **look**. Light, edges, fills,
  shadows, every state, and the dials. Plain CSS with token variables only.
  The `.tsx` imports it: `import "./<id>.css"`.
- `components/<id>/demo.tsx`: the demo page (skeleton below).
- `tokens/tokens.json`: this part's dials under `component.<id>`, as always.
- `components/<id>/spec.md` and `review.md`, as always.

Do **not** write `index.html`, or anything ending `.bundle.js`, `.bundle.css`
or `.bundle.json`. The bundler writes those.

## Rules

1. **Own the code.** Copy what you need from the shadcn/ui source into your
   part's file and change it. A part never imports from `@/components/ui/...`:
   those are unbranded defaults and they do not travel with the brand. A part
   may import another brand part: `import { Button } from "../button/button"`.
2. **Classes for structure, CSS for the look.** Tailwind classes do layout,
   spacing and type, the way shadcn/ui writes them. The signature (gradient
   fills, layered shadows, light edges, the pressed state) lives in
   `<id>.css`, selected by `data-slot`: `[data-slot="slider-thumb"] { ... }`.
   This is what lets the person tune the part with sliders afterwards, and what
   lets the part be restyled without touching its behaviour.
3. **Two sets of names.** In class names shadcn/ui's meanings apply; in CSS
   the brand's role names apply. They point at the same values:

   | In a class name | Is the brand's | In CSS |
   | --- | --- | --- |
   | `bg-background` / `text-foreground` | background / main text | `var(--color-bg)` / `var(--color-text)` |
   | `bg-primary` / `text-primary-foreground` | accent / text on the accent | `var(--color-accent)` / `var(--color-on-accent)` |
   | `bg-card`, `bg-muted` | surface | `var(--color-surface)` |
   | `bg-secondary`, `bg-popover` | raised surface | `var(--color-surface-raised)` |
   | `bg-accent` | soft selected surface, **not** the accent | `var(--color-accent-soft)` |
   | `text-muted-foreground` | secondary text | `var(--color-text-muted)` |
   | `border`, `border-input` | hairline / control edge | `var(--color-line)` / `var(--color-line-strong)` |
   | `ring` | focus | `var(--color-focus)` |
   | `rounded-sm/md/lg` | the brand's radii | `var(--radius-sm)` and so on |
   | `font-sans`, `font-display`, `font-mono` | the brand's typefaces | `var(--font-text)` and so on |

   For any brand value without a class name, use the variable in the class:
   `bg-(--color-surface-raised)`, `h-(--size-control)`, `p-(--space-4)`.
   Never a raw hex or a magic number.
4. **Dials are CSS variables.** The CSS reads `var(--<id>-height)`,
   `var(--<id>-radius)` and so on. Do not hard-code in a class what a dial
   should control.
5. **Every state can be photographed.** Mirror each pseudo-class with a class
   in `<id>.css` (`[data-slot="button"]:hover, [data-slot="button"].is-hover`)
   and pass `className` through, so the demo can show Hover, Pressed and Focus
   standing still. States the primitive owns (`data-checked`, `data-open`,
   `data-disabled`) are shown by props: `defaultChecked`, `open`, `disabled`.
6. **Movement comes from the brand's tempo.** Opening, closing, sliding and
   reordering use the Animate UI primitive when it is on. Touch feedback uses
   `motion/react` (`whileTap`, a spring). Springs by tempo: calm is
   `stiffness 170, damping 26`; measured is `300, 30`; quick is `500, 32`.
   CSS transitions use `var(--dur-*)` and `var(--ease-*)`. Wrap the demo in
   `<MotionConfig reducedMotion="user">` so reduced motion is respected.
7. **The floor does not move.** Keyboard alone works, focus is visible, touch
   targets are 44px, contrast holds. The primitives give most of this for
   free; do not style it away (no `outline-none` without a replacement ring).

## The demo page

```tsx
import { createRoot } from "react-dom/client"
import { MotionConfig } from "motion/react"
import { Slider } from "./slider"

function Demo() {
  return (
    <MotionConfig reducedMotion="user">
      <section className="demo-hero">{/* the part once, large, at rest, working */}</section>
      <section className="demo-states">
        <figure><div className="demo-cell">{/* part */}</div><figcaption>Rest</figcaption></figure>
        <figure><div className="demo-cell">{/* part with className="is-hover" */}</div><figcaption>Hover</figcaption></figure>
        {/* Pressed, Focus, Disabled, On, Loading as they apply */}
      </section>
      <section className="demo-context">{/* the part where it lives: on a surface, in a row, over an image */}</section>
    </MotionConfig>
  )
}

createRoot(document.getElementById("root")!).render(<Demo />)
```

The `demo-*` classes are laid out by the app. Do not restyle them.

## Build it, then look at it

Run the bundler from the brand folder with the exact command the task gives:

```
<bundler> components/<id>/demo.tsx
```

It writes `components/<id>/index.html` and the bundle beside it, or prints the
errors with file and line. Fix them and run it again. Then photograph
`components/<id>/index.html` with the camera and run the compare loop. Run the
bundler again after every change, before every picture: the picture shows the
last build, not your latest edit.

## Screens

A screen is `screens/<id>.tsx`, which imports the brand's parts
(`import { Button } from "../components/button/button"`) and renders into
`#root` the same way. Build it with `<bundler> screens/<id>.tsx`, which writes
`screens/<id>.html`. Layout that belongs only to the screen goes in
`screens/<id>.css`, imported by the `.tsx`.
