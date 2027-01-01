// Taking a brand into Subframe. Subframe is a separate app with its own account, so NS Design does not connect to it:
// it writes the theme in a form Subframe reads, and the steps, and the person's own Claude or Codex does the rest.
// Steps follow https://docs.subframe.com (the MCP server, and Importing tokens).

export const subframeMd = (brand, { parts, fonts, base }) => `# Taking ${brand.name} into Subframe

[Subframe](https://www.subframe.com) is a design app where you can edit this brand by hand, as components on a canvas. It is made by another company and needs your own account. There is a free plan, which holds one project, and a paid one charged per person. See https://www.subframe.com/pricing for what each includes today.

## Just the colours and type, by hand

1. In Subframe, open your project's **Theme** page and press **Import**, then **Upload from file**.
2. Choose \`tokens/subframe.css\` from this pack.
3. Look through the list it shows you, then press **Import**.
${fonts.length ? `4. Under **Theme**, **Typography**, **Custom fonts**, add any of these Subframe does not already have: ${fonts.join(', ')}. The files are in \`fonts/\`.\n` : ''}
## The parts as well, with Claude or Codex

1. Connect Subframe once, in a terminal.
   - Claude Code: \`claude mcp add --transport http subframe https://mcp.subframe.com/mcp\`, then start Claude and type \`/mcp\` to sign in.
   - Codex: \`codex mcp add subframe --url https://mcp.subframe.com/mcp\`. If no sign-in page opens, run \`codex mcp login subframe\`.
2. Open the project this pack is in, and say: "Follow SUBFRAME.md in ${base}".

## If you are the AI doing this

This brand is already designed. You are copying it across, not designing it again.

1. Ask which Subframe project to use. Do not create, replace or delete a project, theme or component without a yes: the free plan holds one project.
2. Order matters: typefaces, then icons, then the theme, then parts. Import \`tokens/subframe.css\` with \`import_theme\`, then read the theme back and compare it with the file. Report anything that was skipped.
3. Build each part with \`create_component\` and \`edit_component\`, from its \`spec.md\` and source in \`components/\`, smallest first. These do not use Subframe's credits. \`design_page\`, \`design_component\` and \`design_snippet\` do, and they redesign, so do not use them here.
4. Keep each part's variants and states. Movement that Subframe cannot hold stays in the code: say which.
5. Compare each one with its picture in \`components/<id>/render.png\`. Finish with a plain list: brought across, brought across with differences, not brought across.
${parts.length ? `\nParts to bring across: ${parts.join(', ')}.\n` : ''}`;
