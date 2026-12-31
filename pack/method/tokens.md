# Design tokens

Tokens are the brand written as numbers. Every part and every screen is built
only from them, which is what keeps a brand consistent when several different
people and agents work on it later.

You write **one file**: `tokens/tokens.json`. The app turns it into
`tokens/tokens.css` (CSS variables) and the other formats by itself. Do not
write `tokens.css` by hand.

## Three tiers

Tokens are layered, and each tier only points at the tier above it.

1. **Palette: the raw brand values.** Named colours with no job yet
   (`ink-950`, `sand-50`, `gold-500`). This is the only place a hex code lives.
2. **Roles: what a value is for.** `color.bg`, `color.accent`, `type.title`,
   `space.4`, `radius.md`. Colour roles point at the palette with an alias:
   `"{palette.gold-500}"`. Parts are built from roles.
3. **Part variables: one part's own dials.** `component.button.height`,
   `component.slider.track-height`. They point at roles:
   `"{size.control}"`. They are added while each part is built, so a part can
   be tuned later without touching the others.

An alias is a token path in curly braces. It can sit inside a longer value:
`"0 0 0 2px {color.bg}, 0 0 0 4px {color.focus}"`.

Modes (a light version of a dark brand, or a second sub-brand) override roles
only. Parts never change between modes, because they only read roles.

## The shape of tokens.json

```json
{
  "meta": { "brand": "Name", "direction": "b", "summary": "One line on the look.", "version": 1 },

  "palette": {
    "ink-950": "#0E0D0B", "ink-900": "#171613", "ink-800": "#211F1B", "ink-700": "#2B2823", "ink-600": "#3D3932",
    "sand-50": "#F3EFE6", "sand-300": "#A9A396", "sand-500": "#6F6A60",
    "gold-500": "#D9B26A", "gold-600": "#C39A52", "gold-950": "#17130A",
    "clay-500": "#E0705A", "moss-400": "#8FBF8A"
  },

  "font": {
    "display": { "family": "Family Name", "fallback": "Georgia, serif", "source": "google",
                 "url": "https://fonts.googleapis.com/css2?family=...&display=swap" },
    "text":    { "family": "Family Name", "fallback": "system-ui, sans-serif", "source": "google", "url": "..." },
    "mono":    { "family": "Family Name", "fallback": "ui-monospace, monospace", "source": "google", "url": "..." }
  },

  "color": {
    "bg":             { "value": "{palette.ink-950}", "role": "Page background", "from": "ref 3" },
    "surface":        { "value": "{palette.ink-900}", "role": "Panels and sheets" },
    "surface-raised": { "value": "{palette.ink-800}", "role": "Controls resting on a surface" },
    "text":           { "value": "{palette.sand-50}", "role": "Main text" },
    "text-muted":     { "value": "{palette.sand-300}", "role": "Secondary text" },
    "text-faint":     { "value": "{palette.sand-500}", "role": "Hints and disabled text" },
    "line":           { "value": "{palette.ink-700}", "role": "Hairlines" },
    "line-strong":    { "value": "{palette.ink-600}", "role": "Edges of controls" },
    "accent":         { "value": "{palette.gold-500}", "role": "The one action colour", "from": "ref 11" },
    "accent-pressed": { "value": "{palette.gold-600}", "role": "Accent while pressed" },
    "on-accent":      { "value": "{palette.gold-950}", "role": "Text on the accent" },
    "accent-soft":    { "value": "color-mix(in oklab, {palette.gold-500} 14%, transparent)", "role": "Selected backgrounds" },
    "focus":          { "value": "{palette.sand-50}", "role": "Keyboard focus ring" },
    "danger":         { "value": "{palette.clay-500}", "role": "Errors and destructive actions" },
    "success":        { "value": "{palette.moss-400}", "role": "Confirmation" },
    "scrim":          { "value": "color-mix(in oklab, {palette.ink-950} 60%, transparent)", "role": "Behind sheets and over images" }
  },

  "type": {
    "display": { "font": "display", "size": "56px", "line": "1.02", "weight": "400", "tracking": "-0.03em", "case": "none" },
    "title":   { "font": "display", "size": "28px", "line": "1.15", "weight": "400", "tracking": "-0.015em", "case": "none" },
    "body":    { "font": "text", "size": "17px", "line": "1.5", "weight": "400", "tracking": "0em", "case": "none" },
    "label":   { "font": "text", "size": "15px", "line": "1.2", "weight": "500", "tracking": "0em", "case": "none" },
    "caption": { "font": "text", "size": "12px", "line": "1.3", "weight": "500", "tracking": "0.06em", "case": "uppercase" }
  },

  "space":  { "1": "4px", "2": "8px", "3": "12px", "4": "16px", "5": "24px", "6": "32px", "7": "48px", "8": "72px" },
  "radius": { "xs": "6px", "sm": "10px", "md": "16px", "lg": "28px", "pill": "999px" },
  "size":   { "control": "52px", "control-sm": "40px", "touch": "44px", "icon": "20px", "track": "6px", "thumb": "28px" },
  "border": { "hair": "1px", "strong": "1.5px" },

  "shadow": {
    "1": "0 1px 1px rgba(0,0,0,0.30), 0 2px 6px rgba(0,0,0,0.20)",
    "2": "0 1px 1px rgba(0,0,0,0.30), 0 8px 24px rgba(0,0,0,0.28)",
    "3": "0 2px 2px rgba(0,0,0,0.30), 0 24px 64px rgba(0,0,0,0.40)",
    "inset": "inset 0 1px 0 rgba(255,255,255,0.07)",
    "focus": "0 0 0 2px {color.bg}, 0 0 0 4px {color.focus}"
  },

  "motion": {
    "duration": { "touch": "90ms", "quick": "180ms", "base": "280ms", "slow": "640ms", "scene": "1400ms" },
    "ease": {
      "out": "cubic-bezier(0.22, 1, 0.36, 1)",
      "in-out": "cubic-bezier(0.65, 0, 0.35, 1)",
      "spring": "linear(0, 0.36 9%, 0.72 19%, 0.96 31%, 1.04 41%, 1.03 52%, 1 72%, 1)"
    }
  },

  "material": { "blur": "24px", "grain": "0.05" },

  "component": {},

  "modes": {}
}
```

The example values are only there to show the shape. **Every value you write
comes from the chosen direction and the board**, never from this example.

Rules of the format:

- A value is a plain string, or an object with `"value"`. Extra keys beside
  `value` (`role`, `from`, `note`) are for people and are kept.
- Keep the group names shown above. You may add or drop keys inside a group
  (a brand may need `color.surface-sunken` or no `mono` font), and you may add
  keys to `material` freely. Do not invent new top-level groups.
- Key names are lowercase with hyphens.
- `component` starts empty. It is filled in as parts are built (see below).
- `modes` is optional: `"modes": { "light": { "color": { "bg": "{palette.sand-50}" } } }`.
  Only add a mode if the brief asks for one.

How the names become CSS variables:

| Token | CSS variable |
| --- | --- |
| `palette.gold-500` | `--palette-gold-500` |
| `color.accent` | `--color-accent` |
| `font.display` | `--font-display` (family plus fallback) |
| `type.title.size` | `--type-title-size` (also `-line`, `-weight`, `-tracking`, `-case`, `-font`) |
| `space.4` | `--space-4` |
| `radius.md` | `--radius-md` |
| `size.control` | `--size-control` |
| `border.hair` | `--border-hair` |
| `shadow.2` | `--shadow-2` |
| `motion.duration.quick` | `--dur-quick` |
| `motion.ease.out` | `--ease-out` |
| `material.blur` | `--material-blur` |
| `component.button.height` | `--button-height` |

Each type style also becomes a class: `.t-display`, `.t-title`, `.t-body`,
`.t-label`, `.t-caption`.

## Part variables (tier three)

When you build a part, add its dials under `component.<id>` in
`tokens/tokens.json`, each pointing at a role:

```json
"component": {
  "button": {
    "height": "{size.control}",
    "radius": "{radius.pill}",
    "padding-x": "{space.5}",
    "fill": "{color.accent}",
    "fill-pressed": "{color.accent-pressed}",
    "label": "{color.on-accent}",
    "shadow": "{shadow.1}"
  }
}
```

The part's CSS then reads `var(--button-height)` and friends. Keep it to the
dials someone would really want to turn: size, radius, padding, the main
colours, the shadow. Five to ten per part, not every property. Edit the JSON
file carefully: keep everything that is already there.

## How to decide the values

**Colour**
- Start from the direction's colours, which came from the board. Build the
  palette first (raw values), then give them jobs.
- Aim for about 60% dominant neutral, 30% secondary, 10% accent across a
  screen. One accent.
- Check every text colour against the background it sits on: 4.5 to 1 for body
  text, 3 to 1 for large text and for the edges of controls. Fix the colour,
  not the rule, and keep its hue.
- Neutrals are one scale and carry a little of the brand's temperature. A warm
  brand has warm greys. Never a framework's grey scale.
- Surfaces step in small, even amounts of lightness. Three steps is usually
  enough: background, surface, raised.
- `accent-pressed` is the accent a touch darker (or lighter on a dark brand),
  not a different hue.

**Type**
- At most five styles; a screen uses two or three of them. Sizes come from a
  ratio you can name, and the display size is chosen for the hero of the
  product, at phone width if it is an app.
- Tracking tightens as size grows and opens as size shrinks. Small uppercase
  labels need positive tracking. Body text is left alone.
- The weight range matches what the font actually has. Check the font's URL
  asks for the weights you use.

**Space, radius, size**
- One spacing scale on a predictable step (4, 8, 12, 16...). Parts use only
  these steps.
- One corner philosophy, from the direction: sharp, slightly rounded or pill.
  Radius follows size: small things get small radii. A nested shape's radius is
  the outer radius minus the gap between them, so corners stay concentric.
- `size.control` is the height of a main button or input. If the product is
  touched, it is at least 44px.

**Shadow and light**
- Decide where the light is (usually above, slightly in front) and keep it
  there for every shadow.
- A believable shadow is two or three layers: a tight dark contact shadow and a
  wide soft one. On dark brands, shadows barely show, so depth comes from a
  lighter surface and a faint top highlight (`shadow.inset`) instead.
- A flat brand can set shadows to `none` and carry everything with lines and
  space. That is a real choice. Make it on purpose.

**Motion**
- `touch` is how fast a control answers a finger: 60 to 120ms, always.
- `scene` is the brand's tempo, and the board decides it. A calm brand can take
  over a second to change a scene. A tool should not.
- The spring is for things that move under a finger (a slider thumb, a switch
  knob). Gentle overshoot unless the board is playful.

## Check before you finish

- The JSON parses. Every alias points at a token that exists. Every colour is
  a valid CSS colour. Every font URL loads the family you named.
- Nothing is left over from the example.
- Read the values back as a stranger: would they picture this brand, or any brand?
