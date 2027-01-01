// The design pack: everything a project needs to stay on-brand, and how it gets into a project.
import fs from 'node:fs';
import path from 'node:path';
import { PACK_DIR, BRANDS_DIR, HOME, APP_DIR, readSettings } from './config.mjs';
import * as store from './store.mjs';
import * as T from './tokens.mjs';
import { kitHtml, demoCss } from './preview.mjs';
import { creditComment, creditMeta, creditForAgents, creditMd } from './credit.mjs';
import { findOutside, licencesMd } from './notices.mjs';
import { subframeMd } from './subframe.mjs';

const copy = (from, to) => { if (fs.existsSync(from)) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.cpSync(from, to, { recursive: true }); return true; } return false; };
const write = (file, text) => store.writeFileAtomic(file, text);
const METHOD_FOR_PROJECTS = ['porting.md', 'restraint.md', 'never.md', 'compare-loop.md', 'component-craft.md', 'react-parts.md', 'motion.md', 'tokens.md', 'type.md'];

export const packName = (brand) => `${brand.id}-design`;

function brandSkill(brand, brief, parts, credit) {
  const slug = brand.id;
  const base = `design/${slug}`;
  const feel = (brief?.feel || []).map((f) => f.word).filter(Boolean).join(', ');
  return `---
name: ${slug}-design
description: Design rules, tokens and interface parts for ${brand.name}. Use before building or changing any screen, component, style, animation or wording for ${brand.name}, and when reviewing how something looks.
---

# ${brand.name} design system

${brief?.essence ? `**Essence:** ${brief.essence}. ` : ''}${brief?.character || brand.oneLiner || ''}
${feel ? `\nIt should feel: ${feel}.` : ''}

This project carries a design pack made with NS Design. It is the source of truth for how ${brand.name} looks, moves and speaks. Follow it; do not fall back on your own defaults.

## Before you build anything visual

1. Read \`${base}/DESIGN.md\` in full. It is short on purpose.
2. Use the tokens in \`${base}/tokens/\`. Never hard-code a colour, size, radius, shadow or timing. Formats: \`tokens.css\` (CSS variables, including shadcn/ui's names), \`tailwind.css\` (Tailwind v4 theme in shadcn/ui's names), \`tokens.flat.json\`, \`tokens.ts\`, \`Tokens.swift\`. \`tokens.json\` is the master: three tiers (palette, roles, part variables).
3. Reuse the parts in \`${base}/components/\`. Each has a \`spec.md\` (what it is for, states, edge cases) and a working \`index.html\`. Open \`${base}/components/kit.html\` to see them all.${parts.some((p) => p.status?.stack === 'react') ? ` Parts with a \`.tsx\` are React components in the shadcn/ui style: copy the \`.tsx\` and its \`.css\` rather than rewriting them. \`${base}/components/PACKAGES.md\` says how.` : ''}${parts.length ? `\n   Parts: ${parts.map((p) => p.name).join(', ')}.` : ''}
4. The person's own references are in \`${base}/references/\`: the board, and the exact parts they clipped. When unsure how something should look, look there.
5. When you finish something visual, take a picture of it and compare it with the matching part or screen in the pack before you call it done. Say honestly what still differs.

## Rules that always apply

- Build real screens with the parts that exist. Make a new part only when a real screen needs it, and add it to the kit the second time it is needed.
- The usability floor is never traded for looks: 44px touch targets, 4.5 to 1 text contrast, keyboard access with visible focus, reduced-motion support.
- Do not change a token to fix one screen. Fix the screen, or raise the gap with the person.
- Some files begin with a line saying whose work they were adapted from. Keep it when you copy or change the file. \`${base}/LICENCES.md\`, where there is one, has the details.
${credit ? `\n## Before it goes public\n\n${creditForAgents(base)} A credit to Nullshift is appreciated, never required, and only added if they say yes.\n` : ''}
## More detail

- [Building the kit in a real product](method/porting.md)
- [The restraint checklist](method/restraint.md)
- [What makes work look generated](method/never.md)
- [How to compare by eye](method/compare-loop.md)
- [How parts are crafted](method/component-craft.md)
- [Motion](method/motion.md)
- [How the tokens are organised](method/tokens.md)
`;
}

function reactReadme(brand, parts, packages) {
  return `# ${brand.name}: using the React parts

${parts.length} of the parts in this folder are React components written the shadcn/ui way: Tailwind v4 classes for structure, \`cn\` and \`cva\`, a \`data-slot\` on every element, and the brand's look in a plain CSS file beside each one.

Parts: ${parts.map((p) => `\`${p.id}\``).join(', ')}.

## Putting them in a project

1. The project needs Tailwind v4 and a shadcn/ui setup (\`npx shadcn@latest init\` if it has no \`components.json\`).
2. Install what the parts import:

   \`\`\`
   npm install ${packages.join(' ') || 'motion'}
   \`\`\`

3. In the global stylesheet, after \`@import "tailwindcss";\`, import \`tokens/tokens.css\` and then \`tokens/tailwind.css\` from this pack. That gives every shadcn/ui class (\`bg-primary\`, \`text-muted-foreground\`, \`rounded-md\`) the brand's values.
4. Copy a part's \`<id>.tsx\` and \`<id>.css\` into the project's components folder. Keep them together: the \`.tsx\` imports the \`.css\`. Parts import each other with relative paths and \`cn\` from \`@/lib/utils\`.
5. Do not copy \`demo.tsx\`, \`index.html\` or the \`.bundle.*\` files. Those are the working preview: open \`index.html\` to see the part.

Animate UI (\`@animate-ui/react\`) is free to use inside a product. Its licence does not allow reselling the components themselves as a kit.
`;
}

function packReadme(brand, parts, screens, { credit, licences, subframe }) {
  return `# ${brand.name}: design pack

Made with NS Design by [Nullshift](https://nullshift.co.uk) on ${new Date().toISOString().slice(0, 10)}.

- \`DESIGN.md\`: the rules. Every person and agent reads this first.
- \`tokens/\`: the brand as numbers. \`tokens.json\` is the master; the other files are made from it. Open \`tokens/sheet.html\` to see the whole system on one page.
- \`components/\`: ${parts.length} working parts, each with a spec. Open \`components/kit.html\`.
- \`screens/\`: ${screens.length} key screens built from the parts.
- \`references/\`: the mood board and the parts that were clipped from it.
- \`skill/\`: instructions that make Claude and Codex follow this pack automatically once it is installed in a project.
${licences ? '- \`LICENCES.md\`: whose work some parts were built on, and the notes their licences ask you to keep.\n' : ''}${subframe ? '- \`SUBFRAME.md\`: how to take this brand into Subframe, if you use it.\n' : ''}${credit ? '- \`CREDIT.md\`: a credit to Nullshift is appreciated, not required. Your AI may ask you about it once before you release.\n' : ''}`;
}

/** Build brands/<id>/export/<id>-design from the brand's current state. */
export function buildPack(brandId) {
  const state = store.readBrand(brandId);
  const { brand, dir } = state;
  const name = packName(brand);
  const exportDir = path.join(dir, 'export');
  const out = path.join(exportDir, name);
  if (fs.existsSync(out)) {
    const trash = path.join(dir, '.trash');
    fs.mkdirSync(trash, { recursive: true });
    fs.renameSync(out, path.join(trash, `${Date.now()}-${name}`));
  }
  fs.mkdirSync(out, { recursive: true });

  const files = [];
  const { credit, sources } = readSettings();
  const add = (rel, from) => { if (copy(from, path.join(out, rel))) files.push(rel); };

  add('DESIGN.md', path.join(dir, 'DESIGN.md'));

  if (state.tokens) {
    store.regenerateTokens(brandId);
    const t = state.tokens;
    add('tokens/tokens.json', path.join(dir, 'tokens', 'tokens.json'));
    add('tokens/tokens.css', path.join(dir, 'tokens', 'tokens.css'));
    add('tokens/sheet.html', path.join(dir, 'tokens', 'sheet.html'));
    const gen = { 'tokens/tokens.flat.json': T.toFlatJson(t), 'tokens/tokens.ts': T.toTs(t), 'tokens/Tokens.swift': T.toSwift(t), 'tokens/tailwind.css': T.toTailwind(t), ...(sources.subframe ? { 'tokens/subframe.css': T.toPlainTheme(t) } : {}) };
    for (const [rel, text] of Object.entries(gen)) { write(path.join(out, rel), text); files.push(rel); }
    if (credit) {
      const prepend = (rel, line) => { const f = path.join(out, rel); if (fs.existsSync(f)) write(f, `${line}\n${fs.readFileSync(f, 'utf8')}`); };
      for (const rel of ['tokens/tokens.css', 'tokens/tailwind.css']) prepend(rel, creditComment('/*', ' */'));
      for (const rel of ['tokens/tokens.ts', 'tokens/Tokens.swift']) prepend(rel, creditComment('//'));
      write(path.join(out, 'tokens', 'tokens.json'), `${JSON.stringify({ ...t, meta: { ...t.meta, credit: creditMeta() } }, null, 2)}\n`);
    }
  }

  // Typefaces saved in the brand travel with it: tokens.css imports ../fonts/fonts.css.
  if (state.fonts?.length) add('fonts', path.join(dir, 'fonts'));

  const built = state.parts.filter((p) => p.status.built);
  const reactParts = built.filter((p) => p.status.stack === 'react');
  if (reactParts.length) {
    const packages = new Set();
    for (const p of reactParts) for (const name of store.readJson(path.join(dir, 'components', p.id, 'demo.bundle.json'))?.packages || []) packages.add(name);
    for (const s of state.screens.filter((x) => x.built && x.stack === 'react')) for (const name of store.readJson(path.join(dir, 'screens', `${s.id}.bundle.json`))?.packages || []) packages.add(name);
    packages.delete('react'); packages.delete('react-dom');
    write(path.join(out, 'components', 'PACKAGES.md'), reactReadme(brand, reactParts, [...packages].sort()));
    files.push('components/PACKAGES.md');
  }
  if (built.length) {
    write(path.join(out, 'components', 'demo.css'), demoCss());
    for (const p of built) add(`components/${p.id}`, path.join(dir, 'components', p.id));
    write(path.join(out, 'components', 'kit.html'), kitHtml(brand.name, built));
    files.push('components/kit.html');
    add('components/plan.json', path.join(dir, 'components', 'plan.json'));
  }

  const screens = state.screens.filter((s) => s.built);
  for (const s of screens) {
    add(`screens/${s.id}.html`, path.join(dir, 'screens', `${s.id}.html`));
    add(`screens/${s.id}.review.md`, path.join(dir, 'screens', `${s.id}.review.md`));
    for (const ext of ['tsx', 'css', 'bundle.js', 'bundle.css', 'bundle.json']) add(`screens/${s.id}.${ext}`, path.join(dir, 'screens', `${s.id}.${ext}`));
  }

  // The pictures that pages in the pack point at, and the person's references.
  const visible = state.board.items.filter((i) => !i.hidden);
  for (const i of visible) add(i.view, path.join(dir, i.view));
  add('references/board.md', path.join(dir, 'board', 'board.md'));
  add('references/contact-sheet.jpg', path.join(dir, 'board', 'contact-sheet.jpg'));
  const visibleIds = new Set(visible.map((i) => i.id));
  for (const c of state.board.clips.filter((c) => visibleIds.has(c.itemId))) add(`references/${c.file}`, path.join(dir, c.file));
  if (state.brief) add('references/character.json', path.join(dir, 'brief', 'brief.json'));
  if (state.chosen?.id) add(`references/chosen-take`, path.join(dir, 'directions', state.chosen.id));

  write(path.join(out, 'skill', 'SKILL.md'), brandSkill(brand, state.brief, built, credit));
  for (const m of METHOD_FOR_PROJECTS) copy(path.join(PACK_DIR, 'method', m), path.join(out, 'skill', 'method', m));
  const outside = findOutside([
    ...built.map((p) => ({ name: p.name, react: p.status.stack === 'react', files: [path.join(dir, 'components', p.id)] })),
    ...screens.map((s) => ({ name: `${s.name} (screen)`, react: s.stack === 'react', files: [`${s.id}.tsx`, `${s.id}.css`, `${s.id}.html`].map((f) => path.join(dir, 'screens', f)) })),
  ]);
  if (outside.length) { write(path.join(out, 'LICENCES.md'), licencesMd(brand.name, outside)); files.push('LICENCES.md'); }
  const subframe = sources.subframe && !!state.tokens;
  if (subframe) {
    write(path.join(out, 'SUBFRAME.md'), subframeMd(brand, { parts: built.map((p) => p.name), fonts: (state.fonts || []).map((f) => f.family), base: `design/${brand.id}` }));
    files.push('SUBFRAME.md');
  }
  write(path.join(out, 'README.md'), packReadme(brand, built, screens, { credit, licences: !!outside.length, subframe }));
  if (credit) { write(path.join(out, 'CREDIT.md'), creditMd(brand.name)); files.push('CREDIT.md'); }

  const manifest = { name, builtAt: Date.now(), dir: out, files: files.length, parts: built.length, screens: screens.length, hasDesignMd: fs.existsSync(path.join(out, 'DESIGN.md')), installs: store.readJson(path.join(exportDir, 'manifest.json'))?.installs || [] };
  store.writeJson(path.join(exportDir, 'manifest.json'), manifest);
  return manifest;
}

function upsertBlock(file, slug, block) {
  const start = `<!-- NS-DESIGN:${slug} START -->`;
  const end = `<!-- NS-DESIGN:${slug} END -->`;
  const wrapped = `${start}\n${block.trim()}\n${end}`;
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { /* new file */ }
  const i = text.indexOf(start);
  const j = text.indexOf(end);
  let next;
  if (i >= 0 && j > i) next = text.slice(0, i) + wrapped + text.slice(j + end.length);
  else next = (text.trim() ? text.replace(/\s*$/, '') + '\n\n' : '') + wrapped + '\n';
  fs.writeFileSync(file, next);
  return i >= 0 ? 'updated' : text ? 'added to' : 'created';
}

export function checkTarget(target) {
  const full = path.resolve(String(target || '').replace(/^~(?=$|\/)/, HOME));
  if (!path.isAbsolute(full)) throw new store.HttpError(400, 'Choose a project folder.');
  let stat;
  try { stat = fs.statSync(full); } catch { throw new store.HttpError(400, 'That folder does not exist.'); }
  if (!stat.isDirectory()) throw new store.HttpError(400, 'That is a file, not a folder.');
  if (full === '/' || full === HOME || full === path.dirname(HOME)) throw new store.HttpError(400, 'Choose a project folder, not your whole home folder.');
  if (full === APP_DIR || full.startsWith(APP_DIR + path.sep) || full.startsWith(BRANDS_DIR + path.sep)) throw new store.HttpError(400, 'Choose a project outside NS Design itself.');
  return full;
}

/** Put the pack into a project so every Claude and Codex session there follows it. Nothing existing is overwritten except NS Design's own files. */
export function installPack(brandId, target) {
  const full = checkTarget(target);
  const manifest = buildPack(brandId);
  const state = store.readBrand(brandId);
  const slug = state.brand.id;
  const pack = manifest.dir;
  const did = [];

  const dest = path.join(full, 'design', slug);
  for (const entry of fs.readdirSync(pack)) {
    if (entry === 'skill') continue;
    if (entry === 'CREDIT.md' && fs.existsSync(path.join(dest, entry))) continue; // their answer is written in it
    fs.cpSync(path.join(pack, entry), path.join(dest, entry), { recursive: true });
  }
  did.push(`The design pack is in design/${slug}/`);

  for (const base of ['.claude/skills', '.agents/skills']) {
    const to = path.join(full, base, `${slug}-design`);
    fs.mkdirSync(to, { recursive: true });
    fs.cpSync(path.join(pack, 'skill'), to, { recursive: true });
  }
  did.push('A skill was added for Claude (.claude/skills) and Codex (.agents/skills), so new sessions load the rules by themselves');

  const block = `## Design system: ${state.brand.name}\n\nBefore any interface work, read \`design/${slug}/DESIGN.md\` and follow it. Tokens are in \`design/${slug}/tokens/\`, parts in \`design/${slug}/components/\`, the person's references in \`design/${slug}/references/\`. Never hard-code a colour, size, radius, shadow or timing. Reuse a part before making a new one. Compare what you build against the pack before calling it done.${readSettings().credit ? `\n\n${creditForAgents(`design/${slug}`)}` : ''}`;
  for (const name of ['CLAUDE.md', 'AGENTS.md']) did.push(`${name} was ${upsertBlock(path.join(full, name), slug, block)} with a pointer to the pack`);

  if (readSettings().credit) did.push(`A note in design/${slug}/CREDIT.md reminds your AI to ask, once, whether you would like to credit Nullshift when you release`);

  const rootDesign = path.join(full, 'DESIGN.md');
  const marker = `<!-- NS-DESIGN:${slug} -->`;
  const packDesign = path.join(pack, 'DESIGN.md');
  if (fs.existsSync(packDesign)) {
    let existing = null;
    try { existing = fs.readFileSync(rootDesign, 'utf8'); } catch { /* none */ }
    if (existing === null || existing.startsWith(marker)) {
      fs.writeFileSync(rootDesign, `${marker}\n<!-- A copy of design/${slug}/DESIGN.md, placed here for tools that look for it at the top level. -->\n\n${fs.readFileSync(packDesign, 'utf8')}`);
      did.push('DESIGN.md was also placed at the top of the project');
    } else {
      did.push('The project already has its own DESIGN.md, so that was left alone');
    }
  }

  const exportDir = path.join(state.dir, 'export');
  const m = store.readJson(path.join(exportDir, 'manifest.json')) || manifest;
  m.installs = [{ target: full, at: Date.now() }, ...(m.installs || []).filter((x) => x.target !== full)].slice(0, 12);
  store.writeJson(path.join(exportDir, 'manifest.json'), m);
  return { target: full, did };
}
