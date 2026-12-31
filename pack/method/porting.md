# Building the kit in a real product

The kit in the design pack is the source of truth for how every part looks and
behaves. It is written in plain HTML and CSS so it can be read by anyone and
carried into any codebase. When you build it for real (React, React Native,
SwiftUI, Vue, anything), follow this.

## Order of work

1. Bring the tokens in first, in the product's own format. The pack has them
   as CSS variables, JSON, a Tailwind theme, TypeScript and Swift. Map them
   one to one. Keep the three tiers: raw palette, roles, part variables.
2. Build the product's real screens with the parts the kit already has.
3. Only when a screen needs something new, build it in place. Extract it into
   a shared part the second time it is needed, and add it to the kit and to
   `DESIGN.md`.

## Making a part a good primitive

- **Match the demo page, state for state.** Open the part's `index.html`
  beside your version. Rest, hover, pressed, focus, disabled, selected and
  loading must each match. Take a picture of yours and compare.
- **Use the real element.** A button is a `button`; an input is an `input`.
  Custom elements carry the right role, name and keyboard behaviour.
- **Pass everything through.** A component forwards the underlying element's
  own props (children, class or style, ARIA and data attributes, event
  handlers, a ref) so it can be used anywhere the plain element could.
- **Let one-off overrides win cleanly.** If the product uses utility classes,
  merge them with the conflict resolver the project already has, so a caller's
  class replaces the default instead of fighting it. Do not add a new
  dependency for this without asking.
- **Keep look and structure apart.** Variants and states are data
  (`variant="quiet"`, `data-state="on"`), mapped to token values. No visual
  values inside the component's logic.
- **Read the part's dials.** Each part's variables (`--button-height` and so
  on) stay as the single place to tune it.
- **Document use, not only the look.** Keep each part's "what it is for",
  "use instead" and edge cases (empty, loading, error, long text) next to the
  code.

## Native apps

- Map tokens to the platform's own types (a `Color`, a `Font`, a spacing
  constant, an animation curve). Springs in the tokens become real springs.
- Respect the platform where it matters to people's hands: safe areas, the
  back gesture, Dynamic Type, system haptics. The brand lives in type, colour,
  shape, light and tempo; it does not need to re-invent navigation.
- Touch feedback is immediate. Add haptics where the spec notes them.

## Never

- Hard-code a colour, size, radius, shadow or duration.
- Swap a part for a library's default because it is quicker.
- Change a token to fix one screen. Fix the screen, or raise the gap.
