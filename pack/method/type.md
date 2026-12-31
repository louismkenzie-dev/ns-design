# Choosing type with Fontpool

Left alone, a model writing CSS reaches for the same five typefaces every time
(Inter, Roboto, Open Sans, Montserrat, Poppins), because they are the most
likely names and the ones it is sure will load. That is how brands end up
looking like each other. When the task says **Fontpool is on**, you have a
catalogue of over two thousand real, installable typefaces. Use it for every
typeface you name, and never name one from memory.

## The steps

1. **Say what the type has to do, in one line**, before searching: "display
   face for a meditation app: quiet, warm, a little editorial". That line is
   what you judge candidates against. Take it from the board's reading and the
   brand character, not from habit.
2. **Search the catalogue.** `list_fonts` with no arguments shows the shape of
   the catalogue: the categories, the tag words and the variable axes. Then
   filter: `{ "category": "serif", "tag": "editorial" }`,
   `{ "exclude": ["google"], "category": "sans-serif" }`,
   `{ "hasAxis": "opsz" }`. Start with `exclude: ["google"]`: the families
   Google does not carry are the ones people have not seen a thousand times.
   A considered Google face is still fine when it is truly the right one; say
   why it beat the others.
3. **Read before choosing.** `font_properties { "family": "..." }` gives the
   foundry's own description, the weights, styles and variable axes. The
   description is marketing copy: trust it on what the design is, discount it
   on how good it is. Check that the weights you will use exist.
4. **Install it into the brand.** Always with exactly these paths, so every
   page finds the files:

   ```
   install_font {
     "family": "Switzer",
     "targetDir": "./fonts",
     "cssPath": "./fonts/fonts.css",
     "urlPrefix": ".",
     "weights": ["300 900"]
   }
   ```

   Use the variable range the properties list (like `"300 900"`) when there is
   one: it is one file and gives the token editor every weight. Otherwise list
   the two or three static weights the type styles need. Add
   `"styles": ["normal", "italic"]` only if italics are used. The tool may warn
   that nothing imports `fonts.css`: the app imports it from `tokens.css` by
   itself, so that warning is expected here.
5. **Write it down the Fontpool way.** Wherever the task asks for a typeface,
   give `"source": "fontpool"`, the `"provider"` it came from (`fontshare`,
   `fontsource` or `google`), and leave `"url"` out. In a page you write by
   hand, link the fonts with a relative path to `fonts/fonts.css`. Never link a
   font from the internet when Fontpool is on.
6. **Say why, in one line**: "Switzer (Indian Type Foundry, via Fontshare): a
   neo-grotesk that is classic without being Helvetica." The person can argue
   with a reason. They cannot argue with a bare name.

## Judgment

- **If the person named a typeface, that is the typeface.** Install it. You
  may suggest one alternative in a line; you may not swap it quietly.
- **Pair on purpose.** A display face and a text face are usually two
  installs, not one family stretched over both jobs. Contrast them on one
  thing (structure or weight) and match them on another (proportion or mood).
- **Paid faces.** The catalogue is open-licence type only. When a paid face is
  the true match for the board, name it and its foundry as the `upgrade`, and
  pick the closest catalogue face to build with now.
- **If the catalogue cannot be reached** (the tools fail or return nothing),
  say so in your note, fall back to a system stack or a face already in
  `fonts/`, and mark the choice as unverified. Do not invent a family name.
