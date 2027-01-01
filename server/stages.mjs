// The steps the engine can run, each with its prompt, what it must produce, and the checks afterwards.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { APP_DIR, PACK_DIR, NODE } from './config.mjs';
import { bundleCommand, sideCommand, libraryIndex, libraryList } from './sources.mjs';
import * as store from './store.mjs';
import * as T from './tokens.mjs';
import { demoCss } from './preview.mjs';
import { buildPack } from './exporter.mjs';

const PROMPTS = path.join(PACK_DIR, 'prompts');
const tpl = (name) => fs.readFileSync(path.join(PROMPTS, `${name}.md`), 'utf8');
const fill = (text, vars) => text.replace(/\{\{([A-Z_]+)\}\}/g, (_, k) => (vars[k] ?? '')).replace(/\n{3,}/g, '\n\n');

export const systemPrompt = () => tpl('_system').trim();

const SHAPES = ['sharp', 'soft', 'round', 'pill'];
const MATERIALS = ['flat', 'depth', 'glass', 'grain', 'metal', 'paper'];
const DENSITIES = ['airy', 'balanced', 'dense'];
const TEMPOS = ['calm', 'measured', 'quick'];
const CONTRASTS = ['low', 'medium', 'high'];
const JOBS = ['background', 'surface', 'text', 'quiet text', 'line', 'accent', 'on-accent', 'support'];
export const OPTIONS = { SHAPES, MATERIALS, DENSITIES, TEMPOS, CONTRASTS, JOBS };

const file = (ctx, rel) => path.join(ctx.dir, rel);
const has = (ctx, rel) => store.exists(file(ctx, rel));
const visibleItems = (ctx) => ctx.board.items.filter((i) => !i.hidden);
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
const isHttps = (v) => /^https:\/\/[^\s"'<>]+$/.test(String(v || ''));

/** Read a JSON file the agent wrote. Returns [value, problem]. */
function agentJson(ctx, rel) {
  const full = file(ctx, rel);
  if (!store.exists(full)) return [null, `\`${rel}\` was not written.`];
  try {
    return [JSON.parse(fs.readFileSync(full, 'utf8')), null];
  } catch (err) {
    return [null, `\`${rel}\` is not valid JSON (${err.message}).`];
  }
}

// ---------- prompt blocks ----------

function noteBlock(ctx, lead = 'The person added this note for you:') {
  const note = String(ctx.params.note || '').trim();
  return note ? `${lead}\n\n> ${note.replace(/\n+/g, '\n> ')}` : '';
}

function cameraBlock(ctx) {
  if (ctx.camera.kind === 'none') {
    return 'No camera is available in this run. Do the comparison by reading your own code against the reference, value by value, and write "compared by reading the code, not by eye" at the top of any review you write.';
  }
  return [
    'A camera is available. Run it from the brand folder like this:',
    '',
    '```',
    `${ctx.cameraBin} <page.html> <picture.png> --width 900`,
    '```',
    '',
    'Add `--height 844` with `--width 390` to capture one phone screen. Save pictures next to the page (for a part, `components/<id>/render.png`; for a take, `directions/<id>/render.png`; for a screen, `screens/<id>.render.png`). Then open the picture with the Read tool and compare it, as the compare loop describes. You can run only the commands this task names.',
  ].join('\n');
}

function directionBlock(ctx) {
  const id = ctx.chosen?.id;
  if (id && ctx.directions.some((d) => d.id === id)) {
    return `- \`directions/${id}/direction.json\` and \`directions/${id}/board.html\`: the take the person chose. The parts on that board show the look they picked. The real kit must be at least that good, and recognisably the same family.`;
  }
  return '- No take was chosen: the person built the system straight from their own picks in `system/pull.json`. Read it.';
}

function missingBlock(ctx) {
  const missing = [];
  if (!ctx.brief) missing.push('`brief/brief.json` (the brand\'s character) does not exist yet. Work from the board, and say in your note that the character is your own assumption.');
  return missing.length ? `Not made yet:\n${missing.map((m) => `- ${m}`).join('\n')}` : '';
}

// ---------- sources: what each one is read for, and when ----------

/** Is this part (or, with no part, new work) built in React? A part keeps the way it was first built. */
export function stackOf(ctx, part) {
  if (part?.status?.built) return part.status.stack;
  return ctx.sources.stack;
}
const screenStack = (ctx, m) => (m?.built ? m.stack : (ctx.parts.some((p) => p.status.built && p.status.stack === 'react') || !ctx.parts.some((p) => p.status.built) ? ctx.sources.stack : 'html'));

function fontsBlock(ctx) {
  if (!ctx.sources.fontpool) return '';
  const have = (ctx.fonts || []).map((f) => f.family);
  return [
    `**Fontpool is on.** Read \`${PACK_DIR}/method/type.md\` before you name any typeface, and follow it. Search the catalogue with the \`list_fonts\` and \`font_properties\` tools; never name a typeface from memory. Install every family you choose with \`install_font\`, always with \`"targetDir": "./fonts"\`, \`"cssPath": "./fonts/fonts.css"\` and \`"urlPrefix": "."\`. Wherever a typeface is written down, give \`"source": "fontpool"\` and the \`"provider"\`, and leave \`"url"\` out. This replaces anything below that asks for a font stylesheet URL. In a page you write by hand, link \`fonts/fonts.css\` with a relative path and link no font from the internet.`,
    have.length ? `Already saved in this brand's \`fonts/\` folder: ${have.join(', ')}. Reuse them where they are right; installing one again is harmless.` : '',
  ].filter(Boolean).join('\n\n');
}

const MATCHING = 'Then let what they asked for pick one more, if one fits: bolder or louder, `bolder.md`; calmer, `quieter.md`; simpler, `distill.md`; type, `typeset.md`; colour, `colorize.md`; spacing or arrangement, `layout.md`; movement, `animate.md`; more personality, `delight.md`; wording, `clarify.md`.';
/** Which notes each step reads from each source, and what for. A step that is not listed reads none. */
const IMPECCABLE = {
  takes: '`craft-floor.md`, for the faults to keep out of all three takes.',
  'take-refine': `\`craft-floor.md\`. ${MATCHING}`,
  tokens: '`typeset.md` ("Set the system" and "Apply") for the type scale, and `colorize.md` ("Choose a strategy" to "Contrast and perception") for the colour roles.',
  'tokens-adjust': 'the one that matches what they asked for: type, `typeset.md`; colour, `colorize.md`; spacing, `layout.md`; bolder, `bolder.md`; calmer, `quieter.md`.',
  component: '`craft-floor.md`, `animate.md` ("Timing and easing" to "Accessibility and control") for how the part answers a touch, and `polish.md` ("Polish the whole path") before your last picture.',
  'component-refine': `\`craft-floor.md\`. ${MATCHING}`,
  screen: '`craft-floor.md`, `layout.md` ("Set the spatial thesis" and "Apply") before you arrange anything, and `clarify.md` ("Rewrite by function") for every label and message.',
  'screen-refine': `\`craft-floor.md\`. ${MATCHING}`,
};
const TASTE = {
  'read-board': '`craft.md`: "Type-led compositions", "The section as a picture" and "Photographs", and "Product views" if the board holds interfaces. Use it as a way of looking, to read this person\'s taste. For each favourite, say what it does in those terms: where the focal point is, how far the scale jumps, where the quiet area sits, which way the light comes from. Let what the favourites share shape the facets, the heart of the board and the picks. Never mark their pictures against it.',
  'character-write': '`writing.md` and `copy-tells.md`, for the voice. The example lines you write should have none of those tells.',
  takes: '`SKILL.md`, only "Direction" and "Finish", then `craft.md` for the kinds of picture your takes use, and `writing.md` for their words.',
  'take-refine': '`craft.md`, the sections that fit what is in this take.',
  screen: '`craft.md` ("Product views", and "Photographs" if the screen shows any), and `writing.md` for its words.',
  'screen-refine': '`craft.md` ("Product views", and "Photographs" if the screen shows any).',
};

// Motion is there for work written in React, so its notes are only read then.
const MOTION = {
  component: '`css-or-motion.md`, to choose between plain CSS and Motion for each movement, and `react.md` (`base-ui.md` too, if the part stands on Base UI).',
  'component-refine': 'only if the change touches movement: `css-or-motion.md` and `react.md`.',
  screen: '`SKILL.md` ("Performance" and "Design"), if anything on this screen moves.',
};
const SUBFRAME = {
  tokens: '`timing.md`, for the durations and curves.',
  component: '`feedback.md` for how the part answers a touch, then the one that fits it: something opens or closes, `enter-exit.md`; words or numbers change, `text-and-numbers.md`; it moves by itself, `ambient.md`.',
  'component-refine': 'only if the change touches movement: `timing.md` and the one that fits the part (`feedback.md`, `enter-exit.md`, `text-and-numbers.md` or `ambient.md`).',
  screen: '`principles.md`, and `scroll.md` if the screen scrolls.',
};
const TRANSITIONS = {
  component: '`polish.md`, "Polish rules" only, for when a movement should be quick, slow or not there. The values come from this brand\'s own motion tokens, never from that file.',
  'component-refine': 'only if the change touches movement: `polish.md`, "Polish rules".',
};
const NOTES = [['impeccable', 'Impeccable', IMPECCABLE], ['taste', 'Taste', TASTE], ['motion', 'Motion', MOTION], ['subframe', 'Subframe', SUBFRAME], ['transitions', 'Transitions.dev', TRANSITIONS]];

/** The folders of design notes a step reads, so the engine is given those and no others. */
export const notesFor = (stage, sources, react) => NOTES
  .filter(([id, , steps]) => steps[stage] && sources.texts[id] && (react || id !== 'motion'))
  .map(([id, name, steps]) => ({ id, name, dir: sources.texts[id], read: steps[stage] }));

const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list.join(''));

const PIECE_STAGES = new Set(['component', 'component-refine', 'screen', 'screen-refine']);
/** The libraries of finished pieces a step may study. Two are written in React, so they are only offered when the work is. */
export const piecesFor = (stage, sources, react) => (!PIECE_STAGES.has(stage) ? [] : [...(react ? ['uselayouts', 'brew'] : []), 'tactile', 'transitions'])
  .filter((id) => sources.texts[id])
  .map((id) => ({ id, dir: sources.texts[id], ...libraryList(id) }));

/** Is this step writing React? */
export const writesReact = (stage, ctx) => (STAGES[stage].stack ? STAGES[stage].stack(ctx) : 'html') === 'react' && ctx.sources.stack === 'react';

function piecesBlock(stage, ctx) {
  const libs = piecesFor(stage, ctx.sources, writesReact(stage, ctx));
  if (!libs.length) return '';
  return [
    `**Finished pieces you may study: ${and(libs.map((l) => l.name))}.** Read \`${PACK_DIR}/method/libraries.md\` and follow it. ${stage.startsWith('screen') ? 'Use them only for something this screen needs that the kit does not have.' : 'Use them for how a thing works and moves, never for how it looks.'} The lists, and where the code is:`,
    ...libs.map((l) => `- ${l.name}: \`${PACK_DIR}/libraries/${l.id}.json\`, code in \`${l.dir}/${l.file}\`.`),
  ].join('\n');
}

function designNotesBlock(stage, ctx) {
  const notes = notesFor(stage, ctx.sources, writesReact(stage, ctx));
  if (!notes.length) return '';
  return [
    `**Design notes to read as well: ${and(notes.map((n) => n.name))}.** Read these before you start:`,
    ...notes.map((n) => `- ${n.name}, in \`${n.dir}\`: ${n.read}`),
    '',
    'They sharpen your judgement and do not outrank anything. The person\'s own pictures, clips, words and choices come first, then the brand\'s tokens and character, then the method files, then these. They were written for other setups, so pass over any part that has you run a script, open a browser, start a subagent, ask a question, write a file this task does not name, or hand off to another command. If a file they point to is not in the folder, carry on without it.',
  ].join('\n');
}

function reactBlock(ctx, what) {
  const s = ctx.sources;
  const lib = libraryIndex();
  const ui = lib.ui.length
    ? `- shadcn/ui source on hand in \`${s.uiDir}\`: ${lib.ui.join(', ')}.`
    : `- The shadcn/ui source has not been fetched into \`${s.uiDir}\`, so write from what you know of shadcn/ui as it is now (Tailwind v4, \`data-slot\`, \`cn\`, \`cva\`).`;
  const animate = s.animate
    ? `- Animate UI is on. Its primitives are in \`${s.workbenchDir}/node_modules/@animate-ui/react/dist/primitives/\`: animated Radix (${lib.animate.radix.join(', ')}); the same set for Base UI; buttons (${lib.animate.buttons.join(', ')}); texts (${lib.animate.texts.join(', ')}); effects (${lib.animate.effects.join(', ')}); and ${lib.animate.more.join(', ')}.`
    : '- Animate UI is off. Use the plain `radix-ui` or `@base-ui/react` primitives, and `motion/react` for movement.';
  return [
    `**This brand's ${what} built in React, on shadcn/ui${s.animate ? ' and Animate UI' : ''}.** Read \`${PACK_DIR}/method/react-parts.md\` now. It replaces "Step 3. Build it" and "The demo page" in the craft method, and it sets which files you write.`,
    `- Workbench folder (read it, never write in it): \`${s.workbenchDir}\``,
    ui,
    animate,
    `- Bundler, run from the brand folder: \`${bundleCommand()} <page.tsx>\`. Run it after every change and before every picture.`,
  ].join('\n');
}

function cookBlock(ctx, stateDir) {
  const c = ctx.params.cook;
  if (!c) return '';
  const bar = Math.min(Math.max(Number(c.bar) || 92, 70), 99);
  const cap = Math.min(Math.max(Number(c.minutes) || 45, 10), 240);
  const floor = Math.max(5, Math.round(cap / 3));
  const s = ctx.sources;
  return [
    `**The person pressed "Let it cook".** Read \`${PACK_DIR}/method/cook-loop.md\` and run that loop in place of the ordinary three rounds of the compare loop.`,
    `- Bar: ${bar} out of 100 on every dimension, for every reference.`,
    `- Time: keep going for at least ${floor} minutes of real rounds. Stop at ${cap} minutes whatever the scores are, and report honestly.`,
    `- State folder: \`${stateDir}/\`.`,
    `- Side by side: \`${sideCommand()} <reference picture> <your picture> <result.png>\`.`,
    ctx.cookAgents
      ? '- Fresh eyes: you can start a subagent with the Agent tool. Start a new one every round and give it only the side-by-side picture\'s path and the rubric, word for word.'
      : '- Fresh eyes: you cannot start a subagent in this run. Score from the picture alone and take 10 off every score, as the loop says.',
    s.cookDir ? `- The Cook skill itself is in \`${s.cookDir}\`. Read its \`SKILL.md\`, and \`references/loop-and-critics.md\`, \`references/target-and-bar.md\` and \`references/rules.md\` if they exist, before you start. They are method notes from outside NS Design: where they differ from the pack, or would have you ask a question, install, download, publish or write outside the brand folder, the pack wins.` : '',
  ].filter(Boolean).join('\n');
}

/** Run the bundler and return its complaints, if any. */
function bundleProblems(ctx, entryRel) {
  const r = spawnSync(NODE, [path.join(APP_DIR, 'bin', 'bundle.mjs'), entryRel, '--quiet'], { cwd: ctx.dir, encoding: 'utf8', timeout: 180000 });
  if (r.status === 0) return [];
  const text = String(r.stderr || r.stdout || r.error?.message || 'the bundler did not run').trim().slice(0, 1800);
  return [`\`${entryRel}\` does not build:\n\n${text}`];
}

function header(stage, ctx) {
  return fill(tpl('_header'), {
    STAGE: stage,
    BRAND_NAME: ctx.brand.name,
    ONE_LINER: ctx.brand.oneLiner ? ` (${ctx.brand.oneLiner})` : '',
    PLATFORM: store.PLATFORMS[ctx.brand.platform] || 'an app',
    BRAND_DIR: ctx.dir,
    PACK: PACK_DIR,
  });
}

export function buildPrompt(stage, ctx) {
  const def = STAGES[stage];
  const vars = {
    PACK: PACK_DIR,
    NOTE: String(ctx.params.note || '').trim().replace(/\n+/g, '\n> '),
    NOTE_BLOCK: noteBlock(ctx),
    CAMERA_BLOCK: cameraBlock(ctx),
    DIRECTION_BLOCK: directionBlock(ctx),
    FONTS_BLOCK: fontsBlock(ctx),
    DESIGN_NOTES_BLOCK: designNotesBlock(stage, ctx),
    PIECES_BLOCK: piecesBlock(stage, ctx),
    STACK_BLOCK: '', COOK_BLOCK: '',
    ...(def.vars ? def.vars(ctx) : {}),
  };
  return [header(stage, ctx).trim(), missingBlock(ctx), fill(tpl(def.prompt || stage), vars).trim()].filter(Boolean).join('\n\n') + '\n';
}

// ---------- helpers for parts and screens ----------

const partOf = (ctx) => ctx.parts.find((p) => p.id === ctx.params.part);
const momentOf = (ctx) => ctx.screens.find((s) => s.id === ctx.params.screen);

function clipsBlock(ctx, part) {
  const visible = new Set(visibleItems(ctx).map((i) => i.id));
  const mine = ctx.board.clips.filter((c) => visible.has(c.itemId) && (part.clips || []).includes(c.id));
  if (!mine.length) {
    return '- There is no clipped reference for this part. Say so in the spec, and derive the part as the craft method describes, so the kit stays one family.';
  }
  const lines = mine.map((c) => {
    const item = ctx.board.items.find((i) => i.id === c.itemId);
    return `  - \`${c.file}\` (${c.part}, clipped from reference ${item?.n ?? '?'}; the full image is \`${item?.view}\`)${c.note ? `. Their note: ${c.note.replace(/\s+/g, ' ')}` : ''}`;
  });
  return `- The person's own reference for this part. This is what it must look like:\n${lines.join('\n')}`;
}

function siblingsBlock(ctx, part) {
  const built = ctx.parts.filter((p) => p.id !== part.id && p.status.built);
  if (!built.length) return '- No other part is built yet. This one sets the family for the rest.';
  return `- Parts already built. Stay one family with them, and read at least the first: ${built.map((p) => `\`components/${p.id}/${p.id}.${p.status.stack === 'react' ? 'tsx` and its `.css' : 'css'}\``).join(', ')}`;
}

function frameRule(ctx) {
  const p = ctx.brand.platform;
  if (p === 'web') return 'It is a web page. Design it at 1280 pixels wide and make it hold together down to 390. No browser frame around it.';
  if (p === 'desktop') return 'It is a desktop app window. Design it at 1280 by 800. No window frame around it.';
  return 'It is a phone screen. Design it for exactly 390 by 844 points: `html, body { width: 100%; min-height: 100dvh; margin: 0 }`, laid out so it is right at that size. No device frame, no status bar art, no browser chrome. Leave 47px clear at the top and 34px at the bottom for the phone\'s own areas.';
}

function checkTokensFile(ctx) {
  const [tokens, problem] = agentJson(ctx, 'tokens/tokens.json');
  if (problem) return [problem];
  const check = T.validate(tokens);
  return check.errors.map((e) => `tokens/tokens.json: ${e}`);
}

function refreshTokens(ctx) {
  store.regenerateTokens(ctx.brandId);
  store.snapshotTokens(ctx.brandId);
}

// ---------- the steps ----------

export const STAGES = {
  'read-board': {
    label: () => 'Reading your mood board',
    ready: (ctx) => {
      if (visibleItems(ctx).length < 3) return 'Add at least three pictures to the board first.';
      if (!has(ctx, 'board/contact-sheet.jpg')) return 'The board picture has not been saved yet. Try again in a moment.';
      return null;
    },
    validate(ctx) {
      const [r, problem] = agentJson(ctx, 'board/reading.json');
      if (problem) return [problem];
      const out = [];
      if (!r.headline) out.push('board/reading.json needs a "headline".');
      for (const f of ['light', 'colour', 'pace', 'materials', 'type', 'mood']) if (!r.facets?.[f]?.summary) out.push(`board/reading.json needs facets.${f}.summary.`);
      if (!Array.isArray(r.system?.colours) || r.system.colours.length < 4) out.push('board/reading.json needs at least four entries in system.colours.');
      else if (r.system.colours.some((c) => !isHex(c.hex))) out.push('Every system.colours entry needs a six-digit hex like "#1A1714".');
      if (!Array.isArray(r.system?.typefaces) || r.system.typefaces.length < 3) out.push('board/reading.json needs at least three entries in system.typefaces.');
      else if (ctx.sources.fontpool) {
        const saved = new Set((ctx.fonts || []).map((f) => f.family.toLowerCase()));
        const missing = r.system.typefaces.filter((t) => t.family && !isHttps(t.url) && !saved.has(String(t.family).toLowerCase())).map((t) => t.family);
        if (r.system.typefaces.some((t) => !t.family)) out.push('Every system.typefaces entry needs a "family".');
        else if (missing.length) out.push(`These typefaces are suggested but not saved in fonts/: ${missing.join(', ')}. Install each with install_font (targetDir ./fonts, cssPath ./fonts/fonts.css, urlPrefix "."), or drop it.`);
      } else if (r.system.typefaces.some((t) => !t.family || !isHttps(t.url))) out.push('Every system.typefaces entry needs a "family" and an https stylesheet "url".');
      if (!SHAPES.includes(r.system?.shape?.pick)) out.push(`system.shape.pick must be one of: ${SHAPES.join(', ')}.`);
      if (!DENSITIES.includes(r.system?.density?.pick)) out.push(`system.density.pick must be one of: ${DENSITIES.join(', ')}.`);
      if (!TEMPOS.includes(r.system?.tempo?.pick)) out.push(`system.tempo.pick must be one of: ${TEMPOS.join(', ')}.`);
      if (!CONTRASTS.includes(r.system?.contrast?.pick)) out.push(`system.contrast.pick must be one of: ${CONTRASTS.join(', ')}.`);
      if (!Array.isArray(r.system?.material?.pick) || r.system.material.pick.some((m) => !MATERIALS.includes(m))) out.push(`system.material.pick must be a list from: ${MATERIALS.join(', ')}.`);
      return out;
    },
    after(ctx) { seedPull(ctx); },
  },

  'character-questions': {
    label: () => 'Writing your questions',
    ready: (ctx) => (ctx.reading ? null : 'Read the mood board first, so the questions come from your pictures.'),
    validate(ctx) {
      const [q, problem] = agentJson(ctx, 'brief/questions.json');
      if (problem) return [problem];
      if (!Array.isArray(q.questions) || q.questions.length < 4) return ['brief/questions.json needs at least four questions.'];
      const out = [];
      q.questions.forEach((x, i) => {
        if (!x.id || !x.ask) out.push(`Question ${i + 1} needs an "id" and an "ask".`);
        if (!Array.isArray(x.options) || x.options.length < 2 || x.options.some((o) => !o.label)) out.push(`Question ${i + 1} needs at least two options, each with a "label".`);
      });
      return out;
    },
  },

  'character-write': {
    label: () => 'Writing the brand character',
    ready: (ctx) => (ctx.questions && ctx.answers ? null : 'Answer the questions first.'),
    validate(ctx) {
      const [b, problem] = agentJson(ctx, 'brief/brief.json');
      if (problem) return [problem];
      const out = [];
      if (!b.essence) out.push('brief/brief.json needs an "essence".');
      if (!b.character) out.push('brief/brief.json needs a "character".');
      if (!Array.isArray(b.feel) || b.feel.length !== 3) out.push('brief/brief.json needs exactly three entries in "feel".');
      if (!Array.isArray(b.moments) || b.moments.length < 2) out.push('brief/brief.json needs at least two "moments".');
      else if (b.moments.some((m) => !m.name)) out.push('Every moment needs a "name".');
      return out;
    },
    after(ctx) {
      // Keep moment ids tidy and unique: they become file names.
      const full = file(ctx, 'brief/brief.json');
      const b = store.readJson(full);
      if (!b) return;
      const seen = new Set();
      b.moments = (b.moments || []).map((m) => {
        let id = store.slugify(m.id || m.name);
        for (let n = 2; seen.has(id); n++) id = `${store.slugify(m.id || m.name)}-${n}`;
        seen.add(id);
        return { ...m, id };
      });
      store.writeJson(full, b);
    },
  },

  takes: {
    label: () => 'Designing three takes',
    ready: (ctx) => (ctx.reading || ctx.pull ? null : 'Read the mood board first.'),
    validate(ctx) {
      const out = [];
      for (const id of ['a', 'b', 'c']) {
        const [d, problem] = agentJson(ctx, `directions/${id}/direction.json`);
        if (problem) { out.push(problem); continue; }
        if (!d.name || !d.feeling) out.push(`directions/${id}/direction.json needs a "name" and a "feeling".`);
        if (!Array.isArray(d.colours) || d.colours.length < 4 || d.colours.some((c) => !isHex(c.hex))) out.push(`directions/${id}/direction.json needs at least four colours with six-digit hex values.`);
        if (!d.typeface?.display?.family) out.push(`directions/${id}/direction.json needs typeface.display.family.`);
        const html = store.readText(file(ctx, `directions/${id}/board.html`), '');
        if (html.length < 1500) out.push(`\`directions/${id}/board.html\` is missing or nearly empty.`);
        else if (!/<button/i.test(html)) out.push(`directions/${id}/board.html must contain real, working parts (there is no <button> on it).`);
      }
      return out;
    },
    after(ctx) {
      // New takes replace the old choice.
      if (has(ctx, 'directions/chosen.json')) store.trashFile(ctx.brandId, 'directions/chosen.json');
      store.touchBrand(ctx.brandId, { chosenDirection: '' });
    },
  },

  'take-refine': {
    label: (ctx) => `Refining take ${String(ctx.params.take || '').toUpperCase()}`,
    ready: (ctx) => {
      if (!ctx.directions.some((d) => d.id === ctx.params.take)) return 'Choose a take first.';
      if (!String(ctx.params.note || '').trim()) return 'Say what you would like changed.';
      return null;
    },
    vars: (ctx) => ({ TAKE_ID: ctx.params.take }),
    target: (ctx) => ({ kind: 'take', id: ctx.params.take }),
    validate(ctx) {
      const id = ctx.params.take;
      const [, problem] = agentJson(ctx, `directions/${id}/direction.json`);
      const out = problem ? [problem] : [];
      if (store.readText(file(ctx, `directions/${id}/board.html`), '').length < 1500) out.push(`\`directions/${id}/board.html\` is missing or nearly empty.`);
      return out;
    },
  },

  tokens: {
    label: () => 'Building the design tokens',
    ready: (ctx) => (ctx.pull || ctx.reading ? null : 'Read the mood board first.'),
    vars(ctx) {
      const id = ctx.params.from === 'pull' ? null : ctx.chosen?.id;
      const take = id && ctx.directions.some((d) => d.id === id);
      return {
        SOURCE_BLOCK: take
          ? `- \`directions/${id}/direction.json\` and \`directions/${id}/board.html\`: the take the person chose. The tokens are this take, written as numbers. Read the CSS on the board for the real values it used.`
          : '- No take was chosen. Build the system straight from the person\'s own picks in `system/pull.json`: their kept colours with their jobs, their kept typefaces, and their choices for shape, material, density, tempo and contrast.',
      };
    },
    validate: checkTokensFile,
    after(ctx) {
      refreshTokens(ctx);
      store.touchBrand(ctx.brandId, { tokensFrom: ctx.params.from === 'pull' || !ctx.chosen?.id ? 'pull' : ctx.chosen.id });
    },
  },

  'tokens-adjust': {
    label: () => 'Adjusting the design tokens',
    ready: (ctx) => {
      if (!ctx.tokens) return 'Build the tokens first.';
      if (!String(ctx.params.note || '').trim()) return 'Say what you would like changed.';
      return null;
    },
    validate: checkTokensFile,
    after: refreshTokens,
  },

  'kit-plan': {
    label: () => 'Planning the kit of parts',
    ready: (ctx) => (ctx.tokens ? null : 'Build the design tokens first.'),
    vars(ctx) {
      const built = ctx.parts.filter((p) => p.status.built);
      return {
        EXISTING_BLOCK: ctx.parts.length
          ? `A plan already exists in \`components/plan.json\`. Improve it rather than starting again.${built.length ? ` These parts are already built, so keep their ids exactly: ${built.map((p) => `\`${p.id}\``).join(', ')}.` : ''}`
          : '',
      };
    },
    validate(ctx) {
      const [plan, problem] = agentJson(ctx, 'components/plan.json');
      if (problem) return [problem];
      if (!Array.isArray(plan.parts) || plan.parts.length < 3) return ['components/plan.json needs at least three parts.'];
      if (plan.parts.some((p) => !p.name)) return ['Every part in components/plan.json needs a "name".'];
      return [];
    },
    after(ctx) {
      const full = file(ctx, 'components/plan.json');
      store.writeJson(full, store.cleanPlan(store.readJson(full)));
    },
  },

  component: {
    label: (ctx) => `${ctx.params.cook ? 'Cooking' : 'Building'} the ${partOf(ctx)?.name || 'part'}`,
    prompt: 'component',
    ready: (ctx) => {
      if (!ctx.tokens) return 'Build the design tokens first.';
      if (!partOf(ctx)) return 'That part is not in the kit.';
      if (ctx.params.cook && ctx.camera.kind === 'none') return '"Let it cook" needs the camera, which is not available on this computer.';
      return null;
    },
    before(ctx) { store.writeFileAtomic(file(ctx, 'components/demo.css'), demoCss()); },
    target: (ctx) => ({ kind: 'part', id: ctx.params.part }),
    noteKey: (ctx) => `part:${ctx.params.part}`,
    stack: (ctx) => ctx.sources.stack,
    vars(ctx) {
      const part = partOf(ctx);
      const react = ctx.sources.stack === 'react';
      const id = part.id;
      return {
        PART_ID: id, PART_NAME: part.name, CLIPS_BLOCK: clipsBlock(ctx, part), SIBLINGS_BLOCK: siblingsBlock(ctx, part),
        STACK_BLOCK: react ? reactBlock(ctx, 'parts are') : '',
        COOK_BLOCK: cookBlock(ctx, `components/${id}/cook`),
        BUILD_STEPS: react
          ? `3. Write \`components/${id}/${id}.tsx\` (the part) and \`components/${id}/${id}.css\` (its look and states), as the React method describes.\n4. Write \`components/${id}/demo.tsx\`, the demo page, then build it with the bundler. It writes \`components/${id}/index.html\` for you. \`../demo.css\` already exists; do not change it.`
          : `3. Write \`components/${id}/${id}.css\`, and \`components/${id}/${id}.js\` only if behaviour needs it.\n4. Write \`components/${id}/index.html\`, the demo page, with the structure from the craft method. \`../demo.css\` already exists; do not change it.`,
      };
    },
    validate(ctx) {
      const id = ctx.params.part;
      const react = ctx.sources.stack === 'react';
      const out = [];
      const need = react
        ? [`components/${id}/spec.md`, `components/${id}/${id}.tsx`, `components/${id}/${id}.css`, `components/${id}/demo.tsx`]
        : [`components/${id}/spec.md`, `components/${id}/${id}.css`, `components/${id}/index.html`];
      for (const rel of need) if (store.readText(file(ctx, rel), '').length < 120) out.push(`\`${rel}\` is missing or nearly empty.`);
      if (react) {
        if (has(ctx, `components/${id}/demo.tsx`)) out.push(...bundleProblems(ctx, `components/${id}/demo.tsx`));
      } else {
        const html = store.readText(file(ctx, `components/${id}/index.html`), '');
        if (html && !html.includes('../../tokens/tokens.css')) out.push(`components/${id}/index.html must link ../../tokens/tokens.css.`);
        if (html && !html.includes(`${id}.css`)) out.push(`components/${id}/index.html must link ${id}.css.`);
      }
      if (!has(ctx, `components/${id}/review.md`)) out.push(`\`components/${id}/review.md\` was not written.`);
      return [...out, ...checkTokensFile(ctx)];
    },
    after: refreshTokens,
  },

  'component-refine': {
    label: (ctx) => `${ctx.params.cook ? 'Cooking' : 'Refining'} the ${partOf(ctx)?.name || 'part'}`,
    ready: (ctx) => {
      const part = partOf(ctx);
      if (!part || !part.status.built) return 'Build this part first.';
      if (part.status.stack === 'react' && ctx.sources.stack !== 'react') return 'This part was built with shadcn/ui. Switch shadcn/ui back on in Settings, Sources, to change it.';
      if (!String(ctx.params.note || '').trim() && !ctx.params.cook) return 'Say what you would like changed.';
      if (ctx.params.cook && ctx.camera.kind === 'none') return '"Let it cook" needs the camera, which is not available on this computer.';
      return null;
    },
    target: (ctx) => ({ kind: 'part', id: ctx.params.part }),
    noteKey: (ctx) => `part:${ctx.params.part}`,
    stack: (ctx) => partOf(ctx)?.status.stack || 'html',
    vars(ctx) {
      const part = partOf(ctx);
      const react = part.status.stack === 'react';
      const id = part.id;
      const note = String(ctx.params.note || '').trim().replace(/\n+/g, '\n> ');
      return {
        PART_ID: id, PART_NAME: part.name, CLIPS_BLOCK: clipsBlock(ctx, part),
        STACK_BLOCK: react ? reactBlock(ctx, 'parts are') : '',
        COOK_BLOCK: cookBlock(ctx, `components/${id}/cook`),
        PART_FILES: react ? `\`${id}.tsx\`, \`${id}.css\`, \`demo.tsx\`` : `\`${id}.css\`, \`index.html\``,
        ASK: note
          ? `The person looked at the part beside their reference and asked for this:\n\n> ${note}\n\nMake that change, properly.`
          : 'The person looked at the part beside their reference and wants it closer. Nothing specific was asked: find the biggest differences yourself and close them.',
      };
    },
    validate(ctx) {
      const id = ctx.params.part;
      const react = partOf(ctx)?.status.stack === 'react';
      const out = [];
      if (react) out.push(...bundleProblems(ctx, `components/${id}/demo.tsx`));
      if (store.readText(file(ctx, `components/${id}/index.html`), '').length < 120) out.push(`\`components/${id}/index.html\` is missing or nearly empty.`);
      return [...out, ...checkTokensFile(ctx)];
    },
    after: refreshTokens,
  },

  screen: {
    label: (ctx) => `${ctx.params.cook ? 'Cooking' : 'Composing'} the ${momentOf(ctx)?.name || ''} screen`,
    ready: (ctx) => {
      if (!ctx.tokens) return 'Build the design tokens first.';
      if (!momentOf(ctx)) return 'That screen is not in the brand\'s key moments.';
      if (!ctx.parts.some((p) => p.status.built)) return 'Build at least one part first. Screens are made from the kit.';
      if (ctx.params.cook && ctx.camera.kind === 'none') return '"Let it cook" needs the camera, which is not available on this computer.';
      return null;
    },
    target: (ctx) => ({ kind: 'screen', id: ctx.params.screen }),
    noteKey: (ctx) => `screen:${ctx.params.screen}`,
    stack: (ctx) => screenStack(ctx, null),
    vars(ctx) {
      const m = momentOf(ctx);
      const react = screenStack(ctx, null) === 'react';
      const plain = ctx.parts.filter((p) => p.status.built && p.status.stack !== 'react').map((p) => p.id);
      return {
        SCREEN_ID: m.id, SCREEN_NAME: m.name, SCREEN_JOB: m.job || 'Not written down.', SCREEN_ACTION: m.action || 'Not written down.', FRAME_RULE: frameRule(ctx),
        STACK_BLOCK: react ? reactBlock(ctx, 'screens are') : '',
        COOK_BLOCK: cookBlock(ctx, `screens/${m.id}.cook`),
        SCREEN_FILES: react
          ? `Write \`screens/${m.id}.tsx\`: this one screen, built **only** from the tokens and the kit's parts, then build it with the bundler (\`screens/${m.id}.tsx\`), which writes \`screens/${m.id}.html\`.\n\n- Import each part you use from its own file (\`import { Button } from "../components/button/button"\`). Layout that belongs only to this screen goes in \`screens/${m.id}.css\`, imported by the \`.tsx\`.${plain.length ? ` These parts were built as plain HTML and cannot be imported: ${plain.join(', ')}. Write their markup in JSX exactly as their demo pages do, and import their CSS (\`import "../components/<id>/<id>.css"\`).` : ''}`
          : `Write \`screens/${m.id}.html\`: this one screen, built **only** from the tokens and the kit's parts.\n\n- Link \`../tokens/tokens.css\`, then each part's CSS you use (\`../components/<id>/<id>.css\`), then a \`<style>\` block for layout only. Include a part's script if it has one.`,
      };
    },
    validate(ctx) {
      const id = ctx.params.screen;
      const out = [];
      if (screenStack(ctx, null) === 'react' || has(ctx, `screens/${id}.tsx`)) {
        if (store.readText(file(ctx, `screens/${id}.tsx`), '').length < 200) return [`\`screens/${id}.tsx\` is missing or nearly empty.`];
        out.push(...bundleProblems(ctx, `screens/${id}.tsx`));
        return out;
      }
      const html = store.readText(file(ctx, `screens/${id}.html`), '');
      if (html.length < 400) return [`\`screens/${id}.html\` is missing or nearly empty.`];
      if (!html.includes('../tokens/tokens.css')) return [`screens/${id}.html must link ../tokens/tokens.css.`];
      return [];
    },
  },

  'screen-refine': {
    label: (ctx) => `${ctx.params.cook ? 'Cooking' : 'Refining'} the ${momentOf(ctx)?.name || ''} screen`,
    ready: (ctx) => {
      const m = momentOf(ctx);
      if (!m || !m.built) return 'Compose this screen first.';
      if (m.stack === 'react' && ctx.sources.stack !== 'react') return 'This screen was built with shadcn/ui. Switch shadcn/ui back on in Settings, Sources, to change it.';
      if (!String(ctx.params.note || '').trim() && !ctx.params.cook) return 'Say what you would like changed.';
      return null;
    },
    target: (ctx) => ({ kind: 'screen', id: ctx.params.screen }),
    noteKey: (ctx) => `screen:${ctx.params.screen}`,
    stack: (ctx) => momentOf(ctx)?.stack || 'html',
    vars(ctx) {
      const m = momentOf(ctx);
      const react = m.stack === 'react';
      const note = String(ctx.params.note || '').trim().replace(/\n+/g, '\n> ');
      return {
        SCREEN_ID: m.id, SCREEN_NAME: m.name,
        STACK_BLOCK: react ? reactBlock(ctx, 'screens are') : '',
        COOK_BLOCK: cookBlock(ctx, `screens/${m.id}.cook`),
        SCREEN_SOURCE: react ? `\`screens/${m.id}.tsx\`` : `\`screens/${m.id}.html\``,
        ASK: note ? `The person asked for this change:\n\n> ${note}\n\nMake it.` : 'The person wants this screen better and asked for nothing specific: find its weakest points against the restraint checklist and the board, and fix them.',
      };
    },
    validate(ctx) {
      const id = ctx.params.screen;
      const out = [];
      if (momentOf(ctx)?.stack === 'react') out.push(...bundleProblems(ctx, `screens/${id}.tsx`));
      if (store.readText(file(ctx, `screens/${id}.html`), '').length < 200) out.push(`\`screens/${id}.html\` is missing or nearly empty.`);
      return out;
    },
  },

  lock: {
    label: () => 'Locking the rules into DESIGN.md',
    ready: (ctx) => (ctx.tokens ? null : 'Build the design tokens first.'),
    vars(ctx) {
      const id = ctx.chosen?.id;
      return { DIRECTION_LINE: id && ctx.directions.some((d) => d.id === id) ? ` Also read \`directions/${id}/direction.json\`, the take the person chose.` : '' };
    },
    validate(ctx) {
      const md = store.readText(file(ctx, 'DESIGN.md'), '');
      if (md.length < 800) return ['`DESIGN.md` is missing or far too short.'];
      const out = [];
      for (const h of ['## The character', '## Rules', '## Never', '## Tokens', '## Parts']) if (!md.includes(h)) out.push(`DESIGN.md is missing the heading "${h}".`);
      return out;
    },
    after(ctx) { buildPack(ctx.brandId); },
  },
};

/**
 * system/pull.json is the person's own picks from the board. The reading seeds it with
 * suggestions, and never overrides anything the person has already decided.
 */
export function seedPull(ctx) {
  const reading = store.readJson(file(ctx, 'board/reading.json'));
  if (!reading?.system) return;
  const full = file(ctx, 'system/pull.json');
  const pull = store.readJson(full) || { colours: [], typefaces: [], notes: '' };
  pull.colours ||= []; pull.typefaces ||= [];
  const s = reading.system;

  const haveHex = new Set(pull.colours.map((c) => String(c.hex).toLowerCase()));
  const fresh = !pull.colours.length;
  for (const c of s.colours || []) {
    if (!isHex(c.hex) || haveHex.has(c.hex.toLowerCase())) continue;
    haveHex.add(c.hex.toLowerCase());
    pull.colours.push({ hex: c.hex.toLowerCase(), name: String(c.name || '').slice(0, 40), job: JOBS.includes(c.job) ? c.job : 'support', ref: Number(c.ref) || null, why: String(c.why || '').slice(0, 200), keep: fresh, by: 'claude' });
  }
  const haveFont = new Set(pull.typefaces.map((t) => String(t.family).toLowerCase()));
  for (const t of s.typefaces || []) {
    const local = t.source === 'fontpool' || !t.url;
    if (!t.family || (!local && !isHttps(t.url)) || haveFont.has(String(t.family).toLowerCase())) continue;
    haveFont.add(String(t.family).toLowerCase());
    pull.typefaces.push({ family: String(t.family).slice(0, 80), kind: String(t.kind || 'sans').slice(0, 20), source: String(t.source || (local ? 'fontpool' : 'google')).slice(0, 20), provider: String(t.provider || '').slice(0, 20), url: isHttps(t.url) ? t.url : '', why: String(t.why || '').slice(0, 240), upgrade: String(t.upgrade || '').slice(0, 120), keep: false, use: '', by: 'claude' });
  }
  const seedPick = (key, allowed, multi) => {
    if (pull[key]?.pinned) return;
    const raw = s[key]?.pick;
    const pick = multi ? (Array.isArray(raw) ? raw.filter((m) => allowed.includes(m)) : []) : (allowed.includes(raw) ? raw : allowed[1] || allowed[0]);
    pull[key] = { pick, pinned: false, why: String(s[key]?.why || '').slice(0, 300), refs: (Array.isArray(s[key]?.refs) ? s[key].refs : []).map(Number).filter(Boolean).slice(0, 8) };
  };
  seedPick('shape', SHAPES);
  seedPick('material', MATERIALS, true);
  seedPick('density', DENSITIES);
  seedPick('tempo', TEMPOS);
  seedPick('contrast', CONTRASTS);
  store.writeJson(full, pull);
}
