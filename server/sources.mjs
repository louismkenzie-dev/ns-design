// Sources: the outside libraries and skills parts are built with inside NS Design.
// Each one is on by default and can be switched off in Settings. They are installed once, into
// NS Design's own workbench folder, and nothing is added to the person's other projects.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { WORKBENCH_DIR, CACHE_DIR, APP_DIR, HOME, NODE, readSettings, childEnv } from './config.mjs';

const NM = path.join(WORKBENCH_DIR, 'node_modules');
const UI_DIR = path.join(WORKBENCH_DIR, 'src', 'components', 'ui');
const COOK_DIR = path.join(WORKBENCH_DIR, 'skills', 'cook');
const COOK_REPO = 'https://github.com/Leonxlnx/cook';
const MARK = path.join(WORKBENCH_DIR, '.installed.json');

/**
 * Design skills that are read as notes. Only their text is fetched: no scripts, no hooks and nothing that runs.
 * Each is held at one exact commit that has been read through, because what they say goes to an engine that can
 * write files. To move one on, read what changed upstream, then change the commit and the version together.
 */
const NOTES = {
  impeccable: {
    repo: 'pbakaus/impeccable', commit: '98b3a9d307d5e2477bac5fba66b557c8728bf3ad', version: '4.13.22',
    files: {
      LICENSE: 'LICENSE', 'NOTICE.md': 'NOTICE.md',
      ...Object.fromEntries(['craft-floor', 'typeset', 'colorize', 'layout', 'animate', 'polish', 'bolder', 'quieter', 'distill', 'delight', 'clarify']
        .map((n) => [`${n}.md`, `.claude/skills/impeccable/reference/${n}.md`])),
    },
  },
  taste: {
    repo: 'Leonxlnx/taste-skill', commit: '033b4aa63209158a6a8dd90c8a20bc2e782efbca', version: '2.6',
    files: {
      LICENSE: 'LICENSE', 'SKILL.md': 'skills/taste-skill/SKILL.md',
      ...Object.fromEntries(['craft', 'writing', 'copy-tells'].map((n) => [`${n}.md`, `skills/taste-skill/references/${n}.md`])),
    },
  },
};
const notesDir = (id) => path.join(WORKBENCH_DIR, 'skills', id);
const hasNotes = (id) => Object.keys(NOTES[id].files).every((f) => exists(path.join(notesDir(id), f)));

export const SOURCES = [
  {
    id: 'fontpool', name: 'Fontpool', job: 'Typefaces',
    what: 'A catalogue of over two thousand real typefaces. It is searched instead of guessed at, and the font files are saved inside the brand so they always load.',
    url: 'https://github.com/travisvaleri/fontpool', licence: 'MIT',
  },
  {
    id: 'shadcn', name: 'shadcn/ui', job: 'Parts',
    what: 'Every part starts from shadcn/ui: its structure, keyboard behaviour and accessibility. It is then restyled to your brand and your reference.',
    url: 'https://ui.shadcn.com', licence: 'MIT',
  },
  {
    id: 'animate', name: 'Animate UI', job: 'Motion',
    what: 'Animated versions of the same parts, plus buttons, text and number effects, built on Motion. Used wherever a part opens, moves or answers a touch.',
    url: 'https://animate-ui.com', licence: 'MIT with Commons Clause (free to use in your products, not to resell as a kit)',
  },
  {
    id: 'cook', name: 'Cook', job: 'Matching',
    what: 'The "let it cook" loop: build, photograph, have a fresh pair of eyes score it against your reference, fix the weakest thing, and repeat until it reaches the bar you set.',
    url: COOK_REPO, licence: 'MIT',
  },
  {
    id: 'impeccable', name: 'Impeccable', job: 'Finish',
    what: 'Paul Bakaus\'s design playbooks for type, colour, layout, motion and polish. Read before anything is built, and again when you ask for a change such as bolder, quieter or simpler.',
    url: 'https://github.com/pbakaus/impeccable', licence: 'Apache 2.0',
  },
  {
    id: 'taste', name: 'Taste', job: 'Eye',
    what: 'Leon Lin\'s Taste Skill: an eye for what makes a picture, a page or a line of words work. Used to read your taste from the board, then to design the takes, write the voice and compose the screens.',
    url: 'https://github.com/Leonxlnx/taste-skill', licence: 'MIT',
  },
];

const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const pkgVersion = (name) => {
  try { return JSON.parse(fs.readFileSync(path.join(NM, ...name.split('/'), 'package.json'), 'utf8')).version || ''; } catch { return ''; }
};
const countUi = () => { try { return fs.readdirSync(UI_DIR).filter((f) => /\.(tsx|jsx)$/.test(f)).length; } catch { return 0; } };
const readMark = () => { try { return JSON.parse(fs.readFileSync(MARK, 'utf8')); } catch { return null; } };

/** What is installed and switched on right now. Cheap enough to call for every run. */
export function activeSources() {
  const on = readSettings().sources;
  const workbench = !!(pkgVersion('esbuild') && pkgVersion('@tailwindcss/cli') && pkgVersion('react') && pkgVersion('react-dom'));
  const fontpoolServer = path.join(NM, 'fontpool', 'server.mjs');
  const fontpool = on.fontpool && exists(fontpoolServer);
  const shadcn = on.shadcn && workbench;
  const animate = shadcn && on.animate && !!pkgVersion('@animate-ui/react');
  const cookDir = exists(path.join(COOK_DIR, 'SKILL.md')) ? COOK_DIR : null;
  return {
    fontpool, fontpoolServer: fontpool ? fontpoolServer : null,
    shadcn, animate, cook: on.cook, cookDir: on.cook ? cookDir : null,
    impeccableDir: on.impeccable && hasNotes('impeccable') ? notesDir('impeccable') : null,
    tasteDir: on.taste && hasNotes('taste') ? notesDir('taste') : null,
    stack: shadcn ? 'react' : 'html', library: shadcn ? countUi() : 0,
    workbench, workbenchDir: WORKBENCH_DIR, uiDir: UI_DIR,
  };
}

const notesDetail = (id) => (hasNotes(id)
  ? { installed: true, version: readMark()?.[id] || '', note: '' }
  : { installed: false, version: '', note: 'Not fetched yet. Until it is, NS Design works from its own rules.' });

/** For the Settings screen. */
export function sourcesStatus() {
  const on = readSettings().sources;
  const a = activeSources();
  const library = countUi();
  const mark = readMark();
  const detail = {
    fontpool: () => (pkgVersion('fontpool') ? { installed: true, version: pkgVersion('fontpool'), note: '' } : { installed: false, version: '', note: 'Not installed yet.' }),
    shadcn: () => (a.workbench
      ? { installed: true, version: pkgVersion('shadcn'), note: library ? `${library} parts of source on hand.` : 'Installed. The component source has not been fetched yet, so parts are written from what the engine knows of shadcn/ui.' }
      : { installed: false, version: '', note: 'Not installed yet. Until it is, parts are built as plain HTML and CSS.' }),
    animate: () => (pkgVersion('@animate-ui/react') ? { installed: true, version: pkgVersion('@animate-ui/react'), note: on.shadcn ? '' : 'Needs shadcn/ui switched on.' } : { installed: false, version: '', note: 'Not installed yet.' }),
    cook: () => (exists(path.join(COOK_DIR, 'SKILL.md'))
      ? { installed: true, version: mark?.cook || '', note: '' }
      : { installed: false, version: '', note: 'Not fetched yet. "Let it cook" still works, using NS Design\'s own version of the loop.' }),
    impeccable: () => notesDetail('impeccable'),
    taste: () => notesDetail('taste'),
  };
  return {
    list: SOURCES.map((s) => ({ ...s, on: on[s.id] !== false, ...detail[s.id]() })),
    workbench: a.workbench, stack: a.stack, library, installedAt: mark?.at || null,
    job: publicJob(), folder: WORKBENCH_DIR,
  };
}

/** How Fontpool is started, for an engine that takes it as part of the command. */
export function fontpoolServer() {
  const a = activeSources();
  return a.fontpool ? { name: 'fontpool', command: NODE, args: [a.fontpoolServer] } : null;
}
/** The same as a file, which is how Claude Code takes it. */
export function fontpoolMcpConfig() {
  const a = activeSources();
  if (!a.fontpool) return null;
  const file = path.join(CACHE_DIR, 'mcp-fontpool.json');
  const body = JSON.stringify({ mcpServers: { fontpool: { command: NODE, args: [a.fontpoolServer] } } }, null, 2);
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    if (!exists(file) || fs.readFileSync(file, 'utf8') !== body) fs.writeFileSync(file, body);
  } catch { return null; }
  return file;
}
export const FONTPOOL_TOOLS = ['mcp__fontpool__list_fonts', 'mcp__fontpool__font_properties', 'mcp__fontpool__install_font'];

/** Commands the engine may run. Linked from a path without spaces when the app's own path has them. */
function linked(name) {
  const direct = path.join(APP_DIR, 'bin', name);
  if (!/\s/.test(direct)) return direct;
  const link = path.join(HOME, `.nsd-${name}`);
  try {
    let current = '';
    try { current = fs.readlinkSync(link); } catch { /* not there */ }
    if (current !== direct) { try { fs.unlinkSync(link); } catch { /* fine */ } fs.symlinkSync(direct, link); }
    return link;
  } catch { return direct; }
}
export const bundleCommand = () => linked('bundle');
export const sideCommand = () => linked('side');

// ---------- installing ----------

let job = null;
const publicJob = () => (job ? { status: job.status, startedAt: job.startedAt, endedAt: job.endedAt || null, steps: job.steps.map((s) => ({ id: s.id, label: s.label, status: s.status, note: s.note || '' })) } : null);

function sh(cmd, args, { cwd, timeout = 600000 } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let child;
    try { child = spawn(cmd, args, { cwd, env: { ...childEnv(), CI: '1', npm_config_fund: 'false', npm_config_audit: 'false', npm_config_update_notifier: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (err) { resolve({ ok: false, out: err.message }); return; }
    const timer = setTimeout(() => { try { child.kill('SIGTERM'); } catch { /* gone */ } }, timeout);
    const add = (c) => { out = (out + c).slice(-6000); };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    child.on('error', (err) => { clearTimeout(timer); resolve({ ok: false, out: err.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0, out }); });
  });
}
const lastLines = (text, n = 3) => String(text).split('\n').map((l) => l.trim()).filter(Boolean).slice(-n).join(' ').slice(0, 400);

async function stepPackages(step) {
  fs.mkdirSync(WORKBENCH_DIR, { recursive: true });
  const lock = exists(path.join(WORKBENCH_DIR, 'package-lock.json'));
  let r = await sh('npm', [lock ? 'ci' : 'install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: WORKBENCH_DIR, timeout: 900000 });
  if (!r.ok && lock) r = await sh('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: WORKBENCH_DIR, timeout: 900000 });
  if (!r.ok) throw new Error(/ENOENT|not found/i.test(r.out) ? 'npm was not found on this computer. NS Design needs Node.js with npm.' : `The download did not finish. ${lastLines(r.out)}`);
  step.note = `React ${pkgVersion('react')}, Tailwind ${pkgVersion('tailwindcss')}, Motion ${pkgVersion('motion')}, Animate UI ${pkgVersion('@animate-ui/react')}, Fontpool ${pkgVersion('fontpool')}.`;
}

async function stepLibrary(step) {
  const cli = path.join(NM, 'shadcn', 'dist', 'index.js');
  if (!exists(cli)) throw new Error('The shadcn tool is not installed.');
  fs.mkdirSync(UI_DIR, { recursive: true });
  const r = await sh(NODE, [cli, 'add', '--all', '--yes', '--overwrite'], { cwd: WORKBENCH_DIR, timeout: 420000 });
  const n = countUi();
  if (!n) throw new Error(`The shadcn/ui source could not be fetched (it needs the internet). Parts still build, from what the engine already knows of it. ${lastLines(r.out, 2)}`);
  step.note = `${n} parts of shadcn/ui source saved.`;
}

async function stepCook(step) {
  fs.mkdirSync(path.dirname(COOK_DIR), { recursive: true });
  let sha = '';
  if (exists(path.join(COOK_DIR, '.git'))) {
    await sh('git', ['-C', COOK_DIR, 'pull', '--ff-only', '--quiet'], { timeout: 120000 });
  } else if (!exists(path.join(COOK_DIR, 'SKILL.md'))) {
    const r = await sh('git', ['clone', '--depth', '1', '--quiet', `${COOK_REPO}.git`, COOK_DIR], { timeout: 180000 });
    if (!r.ok || !exists(path.join(COOK_DIR, 'SKILL.md'))) {
      // No git, or it was refused: fetch the same files as an archive instead.
      fs.mkdirSync(COOK_DIR, { recursive: true });
      const res = await fetch('https://codeload.github.com/Leonxlnx/cook/tar.gz/refs/heads/main', { redirect: 'follow' }).catch(() => null);
      if (res?.ok) {
        const tgz = path.join(CACHE_DIR, 'cook.tgz');
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        fs.writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
        await sh('tar', ['-xzf', tgz, '--strip-components=1', '-C', COOK_DIR], { timeout: 60000 });
      }
    }
  }
  if (!exists(path.join(COOK_DIR, 'SKILL.md'))) throw new Error('The Cook skill could not be fetched (it needs the internet). "Let it cook" still works with NS Design\'s own loop.');
  const head = await sh('git', ['-C', COOK_DIR, 'rev-parse', '--short', 'HEAD'], { timeout: 10000 });
  if (head.ok) sha = head.out.trim().split('\n').pop();
  step.sha = sha;
  step.note = sha ? `Saved (version ${sha}).` : 'Saved.';
}

/** Fetch the text of a design skill. All of it arrives or none of it does, so a half-fetched set is never read. */
async function stepNotes(step) {
  const { repo, commit, version, files } = NOTES[step.id];
  const name = SOURCES.find((s) => s.id === step.id).name;
  step.version = version;
  if (hasNotes(step.id) && readMark()?.[step.id] === version) { step.note = `Already here (version ${version}).`; return; }
  const got = await Promise.all(Object.entries(files).map(async ([to, from]) => {
    const res = await fetch(`https://raw.githubusercontent.com/${repo}/${commit}/${from}`, { signal: AbortSignal.timeout(60000) }).catch(() => null);
    return res?.ok ? [to, await res.text().catch(() => '')] : [to, ''];
  }));
  if (got.some(([, text]) => !text.trim())) throw new Error(`${name} could not be fetched (it needs the internet). NS Design works from its own rules until it is.`);
  const dir = notesDir(step.id);
  fs.mkdirSync(dir, { recursive: true });
  for (const [to, text] of got) fs.writeFileSync(path.join(dir, to), text);
  step.note = `Saved (version ${version}).`;
}

/** Download and set up everything. Safe to run again: it only fetches what is missing or out of date. */
export function installSources({ only } = {}) {
  if (job?.status === 'running') return publicJob();
  const steps = [
    { id: 'packages', label: 'Downloading shadcn/ui, Animate UI, Fontpool and what they are built on', run: stepPackages, must: true },
    { id: 'library', label: 'Fetching the shadcn/ui component source', run: stepLibrary },
    { id: 'cook', label: 'Fetching the Cook skill', run: stepCook, alone: true },
    { id: 'impeccable', label: 'Fetching the Impeccable playbooks', run: stepNotes, alone: true },
    { id: 'taste', label: 'Fetching the Taste skill', run: stepNotes, alone: true },
  ].filter((s) => !only || only.includes(s.id)).map((s) => ({ ...s, status: 'waiting', note: '' }));
  job = { status: 'running', startedAt: Date.now(), steps };
  (async () => {
    let failed = false;
    for (const step of steps) {
      if (failed && !step.alone) { step.status = 'skipped'; continue; }
      step.status = 'running';
      try { await step.run(step); step.status = 'done'; } catch (err) { step.status = 'failed'; step.note = String(err.message || err).slice(0, 500); if (step.must) failed = true; }
    }
    try {
      const mark = { ...readMark(), at: Date.now() };
      for (const s of steps) if (s.alone && s.status === 'done') mark[s.id] = s.sha || s.version || mark[s.id] || '';
      fs.writeFileSync(MARK, JSON.stringify(mark, null, 2));
    } catch { /* read-only install */ }
    job.status = steps.some((s) => s.status === 'failed') ? (failed ? 'failed' : 'partial') : 'done';
    job.endedAt = Date.now();
  })();
  return publicJob();
}

/** A short list of what is on hand, for prompts. */
export function libraryIndex() {
  let ui = [];
  try { ui = fs.readdirSync(UI_DIR).filter((f) => /\.(tsx|jsx)$/.test(f)).map((f) => f.replace(/\.(tsx|jsx)$/, '')).sort(); } catch { /* none */ }
  const prim = path.join(NM, '@animate-ui', 'react', 'dist', 'primitives');
  const ls = (d) => { try { return fs.readdirSync(path.join(prim, d)).filter((f) => !f.startsWith('_') && !f.includes('.')).sort(); } catch { return []; } };
  let top = [];
  try { top = fs.readdirSync(prim).filter((f) => !f.includes('.') && !['radix-ui', 'base-ui', 'react-aria', 'buttons', 'texts', 'effects', 'slot'].includes(f)).sort(); } catch { /* none */ }
  return { ui, animate: { radix: ls('radix-ui'), base: ls('base-ui'), buttons: ls('buttons'), texts: ls('texts'), effects: ls('effects'), more: top } };
}
