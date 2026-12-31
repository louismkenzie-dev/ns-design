#!/usr/bin/env node
// A stand-in for Claude Code, used only by the tests. It speaks the same stream-json the real one
// does and writes small, valid files for each step, so the app can be exercised without an account.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const SIGNED_OUT = !!process.env.NSD_FAKE_SIGNED_OUT;
if (args[0] === 'auth' && args[1] === 'status') {
  console.log(JSON.stringify(SIGNED_OUT ? { loggedIn: false, authMethod: 'none' } : { loggedIn: true, authMethod: 'claude.ai' }, null, 2));
  process.exit(SIGNED_OUT ? 1 : 0);
}
if (args.includes('--version')) { console.log('9.9.9 (Fake Claude for tests)'); process.exit(0); }
if (args.includes('--help')) {
  console.log('Usage: claude [options]\n  --effort <level>\n  --safe-mode\n  --tools <tools...>\n  --permission-prompts <mode>\n  --strict-mcp-config\n  --disable-slash-commands\n  --mcp-config <configs...>\n');
  process.exit(0);
}

const cwd = process.cwd();
const prompt = fs.readFileSync(0, 'utf8');
const stage = (prompt.match(/^NSD-STAGE: ([a-z-]+)/m) || [])[1] || '';
const delay = Number(process.env.NSD_FAKE_DELAY || 40);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (process.env.NSD_FAKE_LOG) fs.appendFileSync(process.env.NSD_FAKE_LOG, JSON.stringify({ stage, args, cwd, promptHead: prompt.slice(0, 200), prompt }) + '\n');

let NAME = 'Test brand';
try { NAME = JSON.parse(fs.readFileSync(path.join(cwd, 'brand.json'), 'utf8')).name || NAME; } catch { /* not a brand folder */ }

let FLAGS = {};
try { FLAGS = JSON.parse(fs.readFileSync(process.env.NSD_FAKE_FLAGS, 'utf8')); } catch { /* none */ }
const BACKUP = `${process.env.NSD_FAKE_FLAGS || '/tmp/nsd-fake'}.backup`;

const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
let n = 0;
const session = 'fake-session-0001';
async function tool(name, input, run) {
  const id = `toolu_${++n}`;
  out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] }, session_id: session });
  await sleep(delay);
  let error = false;
  let text = 'ok';
  try { const r = run ? run() : null; if (typeof r === 'string') text = r; } catch (err) { error = true; text = String(err.message || err); }
  out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: error, content: text }] }, session_id: session });
  return !error;
}
const write = (rel, text) => tool('Write', { file_path: path.join(cwd, rel), content: '' }, () => {
  fs.mkdirSync(path.dirname(path.join(cwd, rel)), { recursive: true });
  fs.writeFileSync(path.join(cwd, rel), typeof text === 'string' ? text : JSON.stringify(text, null, 2));
});
const read = (rel) => tool('Read', { file_path: path.isAbsolute(rel) ? rel : path.join(cwd, rel) });
const say = async (text) => { out({ type: 'assistant', message: { content: [{ type: 'text', text }] }, session_id: session }); await sleep(delay); };
const done = (text) => { out({ type: 'result', subtype: 'success', is_error: false, result: text, session_id: session, total_cost_usd: 0.01 }); };
const json = (rel, fallback = null) => { try { return JSON.parse(fs.readFileSync(path.join(cwd, rel), 'utf8')); } catch { return fallback; } };
const bash = (command) => tool('Bash', { command }, () => {
  const r = spawnSync('/bin/sh', ['-c', command], { cwd, encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || 'failed').slice(0, 600));
  return r.stdout;
});
const cmdAfter = (label) => (prompt.match(new RegExp(`${label}[^\`]*\`([^\`<]+?)\\s*<`)) || [])[1]?.trim();
const CAMERA = (prompt.match(/```\n(\S+) <page\.html> <picture\.png>/) || [])[1];
const SIDE = cmdAfter('Side by side: ');

out({ type: 'system', subtype: 'init', session_id: session, tools: [] });
await sleep(delay);

// What the real one does when nobody is signed in: one line, then it gives up.
if (SIGNED_OUT) {
  out({ type: 'assistant', message: { content: [{ type: 'text', text: 'Not logged in · Please run /login' }] }, session_id: session });
  out({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login', session_id: session, total_cost_usd: 0 });
  process.exit(1);
}

const board = json('board.json', { items: [] });
const refs = board.items.filter((i) => !i.hidden).map((i) => i.n);
const r = (i) => refs[i % Math.max(refs.length, 1)] || 1;
const fontpool = prompt.includes('**Fontpool is on.**');
const react = prompt.includes('built in React');
const cook = prompt.includes('pressed "Let it cook"');

const TOKENS = {
  meta: { brand: NAME, summary: 'Quiet, warm and dark, with one gold action.', version: 1 },
  palette: { 'ink-950': '#0E0D0B', 'ink-900': '#171613', 'ink-800': '#211F1B', 'ink-700': '#2B2823', 'ink-600': '#3D3932', 'sand-50': '#F3EFE6', 'sand-300': '#A9A396', 'sand-500': '#6F6A60', 'gold-500': '#D9B26A', 'gold-600': '#C39A52', 'gold-950': '#17130A', 'clay-500': '#E0705A' },
  font: fontpool
    ? { display: { family: 'Georgia', fallback: 'serif', source: 'fontpool', provider: 'fontshare' }, text: { family: 'Helvetica Neue', fallback: 'system-ui, sans-serif', source: 'fontpool', provider: 'fontsource' }, mono: { family: 'Menlo', fallback: 'ui-monospace, monospace' } }
    : { display: { family: 'Georgia', fallback: 'serif' }, text: { family: 'Helvetica Neue', fallback: 'system-ui, sans-serif' }, mono: { family: 'Menlo', fallback: 'ui-monospace, monospace' } },
  color: {
    bg: { value: '{palette.ink-950}', role: 'Page background', from: `ref ${r(0)}` }, surface: { value: '{palette.ink-900}', role: 'Panels and sheets' },
    'surface-raised': { value: '{palette.ink-800}', role: 'Controls resting on a surface' }, text: { value: '{palette.sand-50}', role: 'Main text' },
    'text-muted': { value: '{palette.sand-300}', role: 'Secondary text' }, 'text-faint': { value: '{palette.sand-500}', role: 'Hints' },
    line: { value: '{palette.ink-700}', role: 'Hairlines' }, 'line-strong': { value: '{palette.ink-600}', role: 'Edges of controls' },
    accent: { value: '{palette.gold-500}', role: 'The one action colour', from: `ref ${r(1)}` }, 'accent-pressed': { value: '{palette.gold-600}', role: 'Accent while pressed' },
    'on-accent': { value: '{palette.gold-950}', role: 'Text on the accent' }, 'accent-soft': { value: 'color-mix(in oklab, {palette.gold-500} 14%, transparent)', role: 'Selected backgrounds' },
    focus: { value: '{palette.sand-50}', role: 'Keyboard focus ring' }, danger: { value: '{palette.clay-500}', role: 'Errors' },
  },
  type: {
    display: { font: 'display', size: '44px', line: '1.05', weight: '400', tracking: '-0.02em' }, title: { font: 'display', size: '26px', line: '1.15', weight: '400', tracking: '-0.01em' },
    body: { font: 'text', size: '16px', line: '1.5', weight: '400' }, label: { font: 'text', size: '14px', line: '1.2', weight: '600', tracking: '0.01em' },
    caption: { font: 'mono', size: '11px', line: '1.3', weight: '500', tracking: '0.08em', case: 'uppercase' },
  },
  space: { 1: '4px', 2: '8px', 3: '12px', 4: '16px', 5: '24px', 6: '32px', 7: '48px', 8: '64px' },
  radius: { sm: '6px', md: '12px', lg: '20px', pill: '999px' },
  size: { control: '48px', 'control-sm': '36px', icon: '20px', hit: '44px' },
  border: { hairline: '1px', strong: '1.5px' },
  shadow: { focus: '0 0 0 2px {color.bg}, 0 0 0 4px {color.focus}', sm: '0 1px 1px rgba(0,0,0,.5)', md: '0 1px 1px rgba(0,0,0,.5), 0 8px 24px rgba(0,0,0,.35)' },
  motion: { duration: { touch: '90ms', move: '240ms', enter: '420ms' }, ease: { out: 'cubic-bezier(0.22, 1, 0.36, 1)', spring: 'cubic-bezier(0.34, 1.4, 0.64, 1)' } },
  material: { blur: '18px' },
  component: {},
};

const boardHtml = (name, bg, fg, accent) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>
<style>
  html { background: ${bg}; color: ${fg}; font: 16px/1.5 Georgia, serif; }
  body { margin: 0 auto; max-width: 980px; padding: 56px 40px 80px; display: grid; gap: 40px; }
  h1 { font-size: 72px; line-height: 1; margin: 0; font-weight: 400; letter-spacing: -0.03em; }
  p { max-width: 52ch; opacity: .75; margin: 0; }
  .row { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
  button { height: 48px; padding: 0 24px; border-radius: 999px; border: 0; background: ${accent}; color: ${bg}; font: 600 14px/1 Helvetica, sans-serif; cursor: pointer; box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 8px 20px ${accent}44; transition: transform 90ms ease-out; }
  button:active { transform: scale(.975); }
  button.ghost { background: transparent; color: ${fg}; box-shadow: inset 0 0 0 1px ${fg}44; }
  .sw { display: flex; gap: 8px; } .sw i { width: 56px; height: 56px; border-radius: 12px; display: block; }
  .track { width: 280px; height: 6px; border-radius: 3px; background: ${fg}22; position: relative; } .track i { position: absolute; inset: 0 40% 0 0; background: ${accent}; border-radius: 3px; }
  .track b { position: absolute; left: 60%; top: 50%; width: 22px; height: 22px; margin: -11px; border-radius: 50%; background: ${fg}; box-shadow: 0 2px 8px rgba(0,0,0,.5); }
</style></head><body>
<h1>${name}</h1><p>A direction board made by the test stand-in. The working parts below are real buttons and a drawn slider, so the app has something to show, scale and click.</p>
<div class="row"><button>Begin</button><button class="ghost">Not now</button><div class="track"><i></i><b></b></div></div>
<div class="sw"><i style="background:${bg}; box-shadow: inset 0 0 0 1px ${fg}33"></i><i style="background:${fg}"></i><i style="background:${accent}"></i></div>
<p style="font-size: 28px; opacity: 1; max-width: 24ch; line-height: 1.2">Stillness, with one warm light left on.</p>
${'<p>Filler so the page has some length to it and the checks pass comfortably.</p>'.repeat(6)}
</body></html>`;

const partId = (prompt.match(/this part is `([a-z0-9-]+)`/) || prompt.match(/components\/([a-z0-9-]+)\/spec\.md/) || [])[1];
const screenId = (prompt.match(/the moment `([a-z0-9-]+)`/) || prompt.match(/screens\/([a-z0-9-]+)\.(?:tsx|html)/) || [])[1];
const takeId = (prompt.match(/chose take `([abc])`/) || [])[1];
const pascal = (id) => id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('');

async function buildPart(id, refine) {
  const name = pascal(id);
  const tokens = json('tokens/tokens.json', TOKENS);
  tokens.component ||= {};
  tokens.component[id] ||= { height: '{size.control}', radius: '{radius.pill}', 'pad-x': '{space.5}', fill: '{color.accent}', label: '{color.on-accent}', lift: '8px' };
  if (!refine) {
    await read('tokens/tokens.json');
    await write(`components/${id}/spec.md`, `# ${name}\n## What it is for\nThe main action on a screen. Use one per view.\n## Reference\nNo clip in the test run; derived from the tokens.\n## Anatomy\n- surface\n- label\n- top highlight\n## States\nRest, hover, pressed, focus, disabled.\n## Edge cases\nLong labels do not wrap.\n## Dials\nheight, radius, pad-x, fill, label, lift.\n## Token gaps\nNone.\n`);
    await tool('Edit', { file_path: path.join(cwd, 'tokens/tokens.json') }, () => fs.writeFileSync(path.join(cwd, 'tokens/tokens.json'), JSON.stringify(tokens, null, 2)));
  }
  const css = `[data-slot="${id}"], .${id} {
  height: var(--${id}-height); padding-inline: var(--${id}-pad-x); border-radius: var(--${id}-radius);
  border: 0; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px; white-space: nowrap;
  color: var(--${id}-label); font: 600 14px/1 var(--font-text);
  background: linear-gradient(to bottom, color-mix(in oklab, var(--${id}-fill) 92%, white), var(--${id}-fill));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 1px 1px rgba(0,0,0,.5), 0 var(--${id}-lift) calc(var(--${id}-lift) * 2.5) color-mix(in oklab, var(--${id}-fill) 30%, transparent);
  transition: filter var(--dur-touch) var(--ease-out), box-shadow var(--dur-touch) var(--ease-out), transform var(--dur-touch) var(--ease-out);
}
[data-slot="${id}"]:hover, [data-slot="${id}"].is-hover, .${id}:hover, .${id}.is-hover { filter: brightness(1.06); }
[data-slot="${id}"]:active, [data-slot="${id}"].is-pressed, .${id}:active, .${id}.is-pressed { transform: scale(.975); box-shadow: inset 0 1px 0 rgba(255,255,255,.2), 0 1px 1px rgba(0,0,0,.5); }
[data-slot="${id}"]:focus-visible, [data-slot="${id}"].is-focus, .${id}:focus-visible, .${id}.is-focus { outline: none; box-shadow: var(--shadow-focus); }
[data-slot="${id}"]:disabled, [data-slot="${id}"].is-disabled, .${id}:disabled, .${id}.is-disabled { opacity: .45; box-shadow: none; pointer-events: none; }
${refine ? '/* refined */\n' : ''}`;
  await write(`components/${id}/${id}.css`, css);
  if (react) {
    await write(`components/${id}/${id}.tsx`, `import * as React from "react"\nimport { motion } from "motion/react"\nimport { cn } from "@/lib/utils"\nimport "./${id}.css"\n\nexport function ${name}({ className, ...props }: React.ComponentProps<typeof motion.button>) {\n  return <motion.button data-slot="${id}" whileTap={{ scale: 0.975 }} transition={{ type: "spring", stiffness: 300, damping: 30 }} className={cn("select-none", className)} {...props} />\n}\n`);
    await write(`components/${id}/demo.tsx`, `import { createRoot } from "react-dom/client"\nimport { MotionConfig } from "motion/react"\nimport { ${name} } from "./${id}"\n\nfunction Demo() {\n  return (\n    <MotionConfig reducedMotion="user">\n      <section className="demo-hero"><${name}>Begin session</${name}></section>\n      <section className="demo-states">\n        <figure><div className="demo-cell"><${name}>Rest</${name}></div><figcaption>Rest</figcaption></figure>\n        <figure><div className="demo-cell"><${name} className="is-hover">Hover</${name}></div><figcaption>Hover</figcaption></figure>\n        <figure><div className="demo-cell"><${name} className="is-pressed">Pressed</${name}></div><figcaption>Pressed</figcaption></figure>\n        <figure><div className="demo-cell"><${name} className="is-focus">Focus</${name}></div><figcaption>Focus</figcaption></figure>\n        <figure><div className="demo-cell"><${name} disabled>Disabled</${name}></div><figcaption>Disabled</figcaption></figure>\n      </section>\n      <section className="demo-context"><div className="flex items-center justify-between gap-4"><span className="text-sm text-muted-foreground">Evening wind-down, 12 minutes</span><${name}>Begin</${name}></div></section>\n    </MotionConfig>\n  )\n}\n\ncreateRoot(document.getElementById("root")!).render(<Demo />)\n`);
    const bundler = cmdAfter('Bundler, run from the brand folder: ');
    if (bundler && !process.env.NSD_FAKE_SKIP_BUNDLE) await bash(`${bundler} components/${id}/demo.tsx`);
  } else {
    await write(`components/${id}/index.html`, `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${name}</title>\n<link rel="stylesheet" href="../../tokens/tokens.css">\n<link rel="stylesheet" href="../demo.css">\n<link rel="stylesheet" href="${id}.css">\n</head>\n<body class="demo">\n  <section class="demo-hero"><button class="${id}">Begin session</button></section>\n  <section class="demo-states">\n    <figure><div class="demo-cell"><button class="${id}">Rest</button></div><figcaption>Rest</figcaption></figure>\n    <figure><div class="demo-cell"><button class="${id} is-hover">Hover</button></div><figcaption>Hover</figcaption></figure>\n    <figure><div class="demo-cell"><button class="${id} is-pressed">Pressed</button></div><figcaption>Pressed</figcaption></figure>\n    <figure><div class="demo-cell"><button class="${id} is-focus">Focus</button></div><figcaption>Focus</figcaption></figure>\n    <figure><div class="demo-cell"><button class="${id}" disabled>Disabled</button></div><figcaption>Disabled</figcaption></figure>\n  </section>\n  <section class="demo-context"><div style="display:flex;justify-content:space-between;align-items:center;gap:16px"><span style="color:var(--color-text-muted)">Evening wind-down, 12 minutes</span><button class="${id}">Begin</button></div></section>\n</body>\n</html>\n`);
  }
  if (CAMERA) await bash(`${CAMERA} components/${id}/index.html components/${id}/render.png --width 900`);
  if (cook) {
    await write(`components/${id}/cook/BRIEF.md`, '# Brief\nTarget: the clips. Bar: 92. Floor and cap as given.\n');
    await write(`components/${id}/cook/ROUNDS.md`, '| Round | Silhouette | Light | Colour | Type | Spacing | Detail | Lowest | Fixed this round | Next |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n| 1 | 78 | 64 | 82 | 88 | 80 | 55 | detail 55 | first build | the top highlight |\n| 2 | 88 | 86 | 90 | 92 | 90 | 84 | detail 84 | highlight and contact shadow | the label weight |\n| 3 | 93 | 92 | 94 | 95 | 93 | 92 | light 92 | label weight, shadow tint | nothing above the bar |\n');
  }
  await write(`components/${id}/review.md`, `# ${name}: review\n${cook ? 'Three rounds, lowest final score 92 (light).\n' : 'Compared by eye, one round.\n'}\n## Matches\n- Height and corner follow the tokens.\n- Two-layer shadow with a tinted glow.\n\n## Still different\n- This is the test stand-in, so there was no real reference to match.\n\n## Token gaps\n- None.\n`);
}

async function buildScreen(id, refine) {
  const built = json('components/plan.json', { parts: [] }).parts.filter((p) => fs.existsSync(path.join(cwd, 'components', p.id, 'index.html')));
  const first = built[0]?.id || 'button';
  if (react) {
    const tsxPart = fs.existsSync(path.join(cwd, 'components', first, `${first}.tsx`));
    await write(`screens/${id}.css`, `.screen { min-height: 100dvh; display: grid; align-content: end; gap: var(--space-5); padding: 47px var(--space-5) calc(34px + var(--space-5)); background: var(--color-bg); color: var(--color-text); }\n.screen h1 { margin: 0; font: var(--type-display-weight) var(--type-display-size)/var(--type-display-line) var(--font-display); letter-spacing: var(--type-display-tracking); }\n.screen p { margin: 0; color: var(--color-text-muted); }\n`);
    await write(`screens/${id}.tsx`, `import { createRoot } from "react-dom/client"\n${tsxPart ? `import { ${pascal(first)} } from "../components/${first}/${first}"\n` : `import "../components/${first}/${first}.css"\n`}import "./${id}.css"\n\nfunction Screen() {\n  return (\n    <main className="screen">\n      <h1>${refine ? 'Good evening, again' : 'Good evening'}</h1>\n      <p>Twelve minutes of quiet, when you are ready.</p>\n      ${tsxPart ? `<${pascal(first)}>Begin</${pascal(first)}>` : `<button className="${first}">Begin</button>`}\n    </main>\n  )\n}\n\ncreateRoot(document.getElementById("root")!).render(<Screen />)\n`);
    const bundler = cmdAfter('Bundler, run from the brand folder: ');
    if (bundler) await bash(`${bundler} screens/${id}.tsx`);
  } else {
    await write(`screens/${id}.html`, `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${id}</title>\n<link rel="stylesheet" href="../tokens/tokens.css">\n<link rel="stylesheet" href="../components/${first}/${first}.css">\n<style>\n  html, body { width: 100%; min-height: 100dvh; margin: 0; background: var(--color-bg); color: var(--color-text); font-family: var(--font-text); }\n  main { min-height: 100dvh; box-sizing: border-box; display: grid; align-content: end; gap: var(--space-5); padding: 47px var(--space-5) calc(34px + var(--space-5)); }\n  h1 { margin: 0; font: var(--type-display-weight) var(--type-display-size)/var(--type-display-line) var(--font-display); letter-spacing: var(--type-display-tracking); }\n  p { margin: 0; color: var(--color-text-muted); }\n</style></head>\n<body><main><h1>${refine ? 'Good evening, again' : 'Good evening'}</h1><p>Twelve minutes of quiet, when you are ready.</p><button class="${first}">Begin</button></main></body></html>\n`);
  }
  await write(`screens/${id}.review.md`, `# ${id}: review\nChecked against the restraint list. One action, two text sizes.\n`);
}

try {
  if (!stage) {
    // A repair turn: the app sent the problems it found. Put back the file the test asked to be broken.
    await say('Fixing what the app found.');
    if (FLAGS.corrupt && fs.existsSync(BACKUP)) await write(FLAGS.corrupt, fs.readFileSync(BACKUP, 'utf8'));
    done('Fixed the file the app flagged.');
  } else if (stage === 'read-board') {
    await read('board/board.md');
    await read('board/contact-sheet.jpg');
    if (fontpool) {
      await tool('mcp__fontpool__list_fonts', { category: 'serif', tag: 'editorial', exclude: ['google'] });
      await tool('mcp__fontpool__font_properties', { family: 'Zodiak' });
      // The stand-in cannot download, so it writes the stylesheet the real tool would have written.
      await tool('mcp__fontpool__install_font', { family: 'Zodiak', targetDir: './fonts', cssPath: './fonts/fonts.css', urlPrefix: '.' }, () => {
        fs.mkdirSync(path.join(cwd, 'fonts'), { recursive: true });
        fs.writeFileSync(path.join(cwd, 'fonts', 'fonts.css'), ['Zodiak', 'Switzer', 'Gambarino'].map((f) => `@font-face {\n  font-family: '${f}';\n  src: url('./${f.toLowerCase()}-variable.woff2') format('woff2');\n  font-weight: 300 900;\n  font-style: normal;\n  font-display: swap;\n}`).join('\n\n') + '\n');
      });
    }
    const faces = fontpool
      ? [['Zodiak', 'serif', 'fontshare', 'Sturdy and bookish, with enough warmth for a calm product.'], ['Switzer', 'sans', 'fontshare', 'A neo-grotesk that is classic without being Helvetica.'], ['Gambarino', 'display', 'fontshare', 'High contrast and a little theatrical: the surprising choice.']].map(([family, kind, provider, why]) => ({ family, kind, source: 'fontpool', provider, why, upgrade: '' }))
      : [['Fraunces', 'serif'], ['Instrument Sans', 'sans'], ['Syne', 'display']].map(([family, kind]) => ({ family, kind, source: 'google', url: `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}&display=swap`, why: 'A test suggestion.', upgrade: '' }));
    await write('board/reading.json', {
      headline: 'Low light, warm stone and one gold thing to touch.',
      facets: Object.fromEntries(['light', 'colour', 'pace', 'materials', 'type', 'mood'].map((f, i) => [f, { summary: `What the board says about ${f}: mostly dusk, with a single warm source and long soft shadows.`, refs: [r(i), r(i + 1)] }])),
      tensions: [{ title: 'Soft against sharp', detail: 'Most references are soft and hazy, two are hard-edged and graphic.', refs: [r(0), r(2)] }],
      gaps: [{ title: 'No controls', detail: 'Nothing on the board shows a slider or a player yet.' }],
      words: ['still', 'warm', 'unhurried'],
      essences: [{ phrase: 'Warm stillness', why: 'Every favourite is quiet and lit from one side.' }, { phrase: 'Evening light', why: 'The palette is dusk.' }],
      iteration: { heart: [{ ref: r(0), why: 'The light everything else is measured against.' }], cut: refs.length > 3 ? [{ ref: r(3), why: 'Brighter and busier than the rest.' }] : [], missing: [{ what: 'A slider or dial you love', why: 'It would settle how controls are built.' }] },
      system: {
        colours: [['#0E0D0B', 'Soot', 'background'], ['#171613', 'Ash', 'surface'], ['#F3EFE6', 'Bone', 'text'], ['#A9A396', 'Dust', 'quiet text'], ['#2B2823', 'Seam', 'line'], ['#D9B26A', 'Lamp', 'accent'], ['#8FBF8A', 'Moss', 'support']].map(([hex, name, job], i) => ({ hex, name, job, ref: r(i), why: `Taken from reference ${r(i)}.` })),
        typefaces: faces,
        shape: { pick: 'round', why: 'Everything on the board is softened.', refs: [r(0)] }, material: { pick: ['depth', 'grain'], why: 'Lit surfaces with a little texture.', refs: [r(1)] },
        density: { pick: 'airy', why: 'Lots of empty space.', refs: [] }, tempo: { pick: 'calm', why: 'Nothing on the board hurries.', refs: [] }, contrast: { pick: 'medium', why: 'Readable but never harsh.', refs: [] },
        parts_spotted: refs.length ? [{ ref: r(1), what: 'A round control near the bottom of the image', part: 'button' }] : [],
      },
    });
    done('I read the board as dusk and warm stone with one gold action. The heart of it is your first favourite. Look at the typeface candidates first.');
  } else if (stage === 'character-questions') {
    await read('board/reading.json');
    const q = (id, ask, why, opts, multi = false) => ({ id, ask, why, options: opts.map(([label, detail]) => ({ label, detail })), multi, allow_text: true });
    await write('brief/questions.json', { intro: 'Your board is calm and warm. A few choices only you can make.', questions: [
      q('essence', 'If this brand were two words, which?', 'Everything else is held against this.', [['Warm stillness', 'Quiet, lit from one side.'], ['Evening light', 'The end of the day.'], ['Soft ritual', 'Something you return to.']]),
      q('audience', 'Who is it for?', 'Decides how much it explains.', [['People new to this', 'It should be gentle and clear.'], ['People who already practise', 'It can be spare.']]),
      q('world', 'What else do they love?', 'Sets the company it keeps.', [['Aesop', 'Understated and tactile.'], ['Kinfolk', 'Slow and editorial.'], ['Teenage Engineering', 'Playful precision.']], true),
      q('tone', 'How should it speak?', 'Sets the wording everywhere.', [['Few words', 'Says the least it can.'], ['Warm and plain', 'Like a friend.']]),
      q('moments', 'Which moments matter most?', 'These become your key screens.', [['Home', 'Where the day starts.'], ['Session', 'The thing itself.'], ['Wind-down', 'Ending well.'], ['Library', 'Choosing what next.']], true),
      q('never', 'What must it never be?', 'The lines it will not cross.', [['Clinical', 'No hospital white.'], ['Gamified', 'No streak pressure.'], ['Loud', 'No shouting colours.']], true),
    ] });
    done('Six questions, drawn from your board. The first one matters most.');
  } else if (stage === 'character-write') {
    const a = json('brief/answers.json', { answers: {} }).answers || {};
    const pick = (id, d) => a[id]?.text || a[id]?.picks?.[0] || d;
    const moments = (a.moments?.picks?.length ? a.moments.picks : ['Home', 'Session', 'Wind-down']).slice(0, 5);
    await write('brief/brief.json', {
      essence: pick('essence', 'Warm stillness'), character: 'Someone who lowers the lights before speaking. Unhurried, exact, and kind without being soft.',
      audience: { who: pick('audience', 'People who want ten quiet minutes.'), world: a.world?.picks?.length ? a.world.picks : ['Aesop', 'Kinfolk'], tone: pick('tone', 'Few words, said warmly.') },
      feel: [{ word: 'Still', means: 'Nothing moves unless you touch it.' }, { word: 'Warm', means: 'Dark surfaces lit by one gold source.' }, { word: 'Exact', means: 'Tight spacing and one type size per job.' }],
      never: (a.never?.picks?.length ? a.never.picks : ['Clinical', 'Gamified', 'Loud']).slice(0, 3),
      voice: { summary: 'Short, plain and warm.', pairs: [{ say: 'Begin', not: 'Start your mindfulness journey' }, { say: 'Ten minutes', not: 'A quick 10-min sesh' }, { say: 'Well done', not: 'You crushed it!' }] },
      moments: moments.map((m) => ({ id: m.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: m, job: `What ${m} is for.`, action: 'Begin' })),
    });
    done('The character is written around your own words. Check the three "feel" words first.');
  } else if (stage === 'takes') {
    const takes = [['a', 'classic', 'Lamp', '#0E0D0B', '#F3EFE6', '#D9B26A'], ['b', 'stretch', 'Stone', '#E9E4DA', '#1B1915', '#8A5A2B'], ['c', 'experiment', 'Ember', '#1A0F0C', '#FFE9DC', '#FF6A3D']];
    for (const [id, tier, name, bg, fg, accent] of takes) {
      await write(`directions/${id}/direction.json`, {
        id, tier, name, feeling: `Feels like ${name.toLowerCase()} at the end of the day.`, essence_link: 'Holds the stillness and changes the warmth.', refs: [r(0), r(1)],
        typeface: { display: { family: 'Georgia', fallback: 'serif', source: fontpool ? 'fontpool' : 'google' }, text: { family: 'Helvetica', fallback: 'system-ui, sans-serif', source: fontpool ? 'fontpool' : 'google' }, upgrade: '' },
        colours: [[bg, 'Ground', 'background'], [fg, 'Ink', 'text'], [accent, 'Light', 'accent'], ['#8A8478', 'Quiet', 'quiet text'], ['#3D3932', 'Seam', 'line']].map(([hex, n2, job]) => ({ name: n2, hex, job, ref: r(0) })),
        shape: 'round', material: ['depth'], density: 'airy', tempo: 'calm', contrast: 'medium', logo: 'Set small, lowercase, never animated.',
        motion: { summary: 'Slow fades, one spring on the main action.', timings: [{ what: 'A control answers a touch', ms: 90, ease: 'ease-out' }] },
        parts: 'Pill controls with a lit top edge.', never: ['Pure white', 'More than one accent', 'Bouncy motion'], hero_ref: r(0),
      });
      await write(`directions/${id}/board.html`, boardHtml(name, bg, fg, accent));
    }
    done('Three takes: Lamp is the classic, Stone the stretch, Ember the experiment. I would pick Lamp: it is the board, tightened.');
  } else if (stage === 'take-refine') {
    const d = json(`directions/${takeId}/direction.json`, {});
    d.feeling = `${d.feeling || ''} (refined)`;
    await write(`directions/${takeId}/direction.json`, d);
    await write(`directions/${takeId}/board.html`, boardHtml(`${d.name || 'Take'} refined`, '#0E0D0B', '#F3EFE6', '#E2C07A'));
    done('Refined as you asked. The accent is a touch lighter.');
  } else if (stage === 'tokens') {
    await read(path.join(path.dirname(path.dirname(cwd)), 'pack', 'method', 'tokens.md'));
    await write('tokens/tokens.json', TOKENS);
    done('Dark, warm and quiet: Georgia for display, one gold accent taken from your second reference. I lightened the muted text to reach 4.5 to 1.');
  } else if (stage === 'tokens-adjust') {
    const t = json('tokens/tokens.json', TOKENS);
    t.palette['gold-500'] = '#E6C27A';
    await tool('Edit', { file_path: path.join(cwd, 'tokens/tokens.json') }, () => fs.writeFileSync(path.join(cwd, 'tokens/tokens.json'), JSON.stringify(t, null, 2)));
    done('The gold is lighter and a little cooler. Nothing else changed.');
  } else if (stage === 'kit-plan') {
    const clips = (board.clips || []).map((c) => c.id);
    await write('components/plan.json', { summary: 'A small kit built from the three moments: one signature control and the parts around it.', parts: [
      { id: 'button', name: 'Button', kind: 'signature', why: 'The one action on every screen.', used_in: ['Home', 'Session'], clips: clips.slice(0, 1), notes: 'Pill, lit from above.' },
      { id: 'slider', name: 'Slider', kind: 'core', why: 'Session length and volume.', used_in: ['Session'], clips: clips.slice(1, 2), notes: '' },
      { id: 'switch', name: 'Switch', kind: 'core', why: 'Settings and wind-down.', used_in: ['Wind-down'], clips: [], notes: '' },
      { id: 'card', name: 'Session card', kind: 'support', why: 'The library and home.', used_in: ['Home', 'Library'], clips: [], notes: '' },
    ] });
    done('Four parts. The button is the signature: it is on every screen. I left navigation out until a second screen needs it.');
  } else if (stage === 'component' || stage === 'component-refine') {
    await buildPart(partId, stage === 'component-refine');
    done(cook ? 'Three rounds. It finished at 92 or above on every dimension; light was the last to get there.' : stage === 'component' ? 'Built from the tokens with a lit top edge and a tinted shadow. It follows the chosen take, held against your clip where there is one.' : 'Changed as you asked. Everything else is as it was.');
  } else if (stage === 'screen' || stage === 'screen-refine') {
    await buildScreen(screenId, stage === 'screen-refine');
    done(stage === 'screen' ? 'One heading, one line and one action, bottom-weighted for the thumb.' : 'Changed as you asked.');
  } else if (stage === 'lock') {
    const b = json('brief/brief.json', {});
    await write('DESIGN.md', `# ${NAME} design system\n\n## The character\n${b.essence || 'Warm stillness'}. ${b.character || ''}\n\n## Rules\n- One accent. It marks the one action on a screen.\n- Surfaces are dark and lit from above.\n- Two or three text sizes per screen.\n${'- A further rule, written out so the file has real length and the checks have something to read.\n'.repeat(8)}\n## Never\n- Pure white.\n- A second accent.\n- Bouncy motion.\n\n## Tokens\nSee \`tokens/tokens.json\`. Three tiers: palette, roles, part variables.\n\n## Parts\nSee \`components/\`. Each part has a spec.\n`);
    done('DESIGN.md is written: the character, nine rules, three nevers, and where the tokens and parts live.');
  } else {
    done(`The stand-in does not know the step "${stage}".`);
  }
  if (stage && FLAGS.break === stage && FLAGS.corrupt && !FLAGS.used) {
    // The test asked for this step to go wrong once, to exercise the app's check-and-repair turn.
    fs.copyFileSync(path.join(cwd, FLAGS.corrupt), BACKUP);
    fs.writeFileSync(path.join(cwd, FLAGS.corrupt), 'broken');
    fs.writeFileSync(process.env.NSD_FAKE_FLAGS, JSON.stringify({ ...FLAGS, used: true }));
  }
} catch (err) {
  out({ type: 'result', subtype: 'error', is_error: true, result: `Fake Claude failed: ${err.message}`, session_id: session });
  process.exit(1);
}
