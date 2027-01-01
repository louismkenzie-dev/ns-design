// Sources: the outside libraries and skills parts are built with inside NS Design.
// Each one is on by default and can be switched off in Settings. They are installed once, into
// NS Design's own workbench folder, and nothing is added to the person's other projects.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { WORKBENCH_DIR, CACHE_DIR, APP_DIR, PACK_DIR, HOME, NODE, readSettings, childEnv } from './config.mjs';

const NM = path.join(WORKBENCH_DIR, 'node_modules');
const UI_DIR = path.join(WORKBENCH_DIR, 'src', 'components', 'ui');
const COOK_DIR = path.join(WORKBENCH_DIR, 'skills', 'cook');
const COOK_REPO = 'https://github.com/Leonxlnx/cook';
const MARK = path.join(WORKBENCH_DIR, '.installed.json');

const files = (names, from) => Object.fromEntries(names.map((n) => [n, from(n)]));
/** The list of pieces NS Design offers from a library. The engine reads the same list, so nothing is named that is not fetched. */
export const libraryList = (id) => JSON.parse(fs.readFileSync(path.join(PACK_DIR, 'libraries', `${id}.json`), 'utf8'));
const pieces = (id) => Object.keys(libraryList(id).pieces);

/**
 * Sources that are read, never run. Only their text is fetched: no scripts, no hooks and no packages.
 * Each is held at one exact commit that has been looked through, because what they say goes to an engine that can
 * write files. To move one on, read what changed upstream, then change the commit and the version together.
 * `files` maps the name a file has here to where it is upstream. `archive` fetches the lot in one download.
 */
const TEXTS = {
  impeccable: {
    repo: 'pbakaus/impeccable', commit: '98b3a9d307d5e2477bac5fba66b557c8728bf3ad', version: '4.13.22',
    files: () => ({
      LICENSE: 'LICENSE', 'NOTICE.md': 'NOTICE.md',
      ...files(['craft-floor', 'typeset', 'colorize', 'layout', 'animate', 'polish', 'bolder', 'quieter', 'distill', 'delight', 'clarify'].map((n) => `${n}.md`), (n) => `.claude/skills/impeccable/reference/${n}`),
    }),
  },
  taste: {
    repo: 'Leonxlnx/taste-skill', commit: '033b4aa63209158a6a8dd90c8a20bc2e782efbca', version: '2.6',
    files: () => ({
      LICENSE: 'LICENSE', 'SKILL.md': 'skills/taste-skill/SKILL.md',
      ...files(['craft.md', 'writing.md', 'copy-tells.md'], (n) => `skills/taste-skill/references/${n}`),
    }),
  },
  motion: {
    repo: 'motiondivision/ai-kit', commit: '293de53a125d2f1626a5a315fe33d99b0b5349a6', version: '14.5.0',
    files: () => files(['SKILL.md', 'css-or-motion.md', 'react.md', 'base-ui.md'], (n) => `skills/animate/${n}`),
  },
  subframe: {
    repo: 'SubframeApp/subframe', commit: '9876ccbd65cb913160c0f8b13f56d117363b49f8', version: '9876ccb',
    files: () => ({
      LICENSE: 'LICENSE',
      ...files(['principles', 'timing', 'enter-exit', 'feedback', 'scroll', 'ambient', 'text-and-numbers', 'performance', 'accessibility'].map((n) => `${n}.md`), (n) => `plugins/subframe/skills/motion/${n}`),
    }),
  },
  uselayouts: {
    repo: 'iurvish/uselayouts', commit: 'a3a4e46d03f21ce268ad0d508306c0acd5585dd4', version: 'a3a4e46', archive: true,
    files: () => ({
      LICENSE: 'LICENSE',
      ...files([...pieces('uselayouts'), 'get-in-touch-button', 'liquid-index-canvas', 'prompt-box-icons', 'slide-subscribe-unlock', 'slide-subscribe-shimmer'].map((n) => `${n}.tsx`), (n) => `registry/default/example/${n}`),
    }),
  },
  brew: {
    repo: 'easiblu/motion-brew-components', commit: '033a18ffde1270659dd462a65544ed99daaacc87', version: '0.2.1', archive: true,
    files: () => ({ LICENSE: 'LICENSE', ...files(pieces('brew').map((n) => `${n}.tsx`), (n) => `components/${n}`) }),
  },
  tactile: {
    repo: 'cipriantitire/tactile-ui-free', commit: '6c096db8ef5df8d008c32de461a57cd72342d96b', version: '6c096db',
    files: () => ({ LICENSE: 'LICENSE', ...files(pieces('tactile').flatMap((n) => [`${n}.mjs`, `${n}.css`]), (n) => `${n.replace(/\.\w+$/, '')}/${n}`) }),
  },
  transitions: {
    repo: 'Jakubantalik/transitions.dev', commit: 'cc33d357f8b58122b30d722fd08468a16ca30716', version: '0.6.0',
    files: () => ({
      'LICENSE.txt': 'LICENSE', 'polish.md': 'skills/transitions-polish/SKILL.md',
      ...files(pieces('transitions').map((n) => `${n}.md`), (n) => `skills/transitions-dev/${n}`),
    }),
  },
};
/** The names of the files a source that is read as text has here. */
export const textFiles = (id) => Object.keys(TEXTS[id].files());
const textDir = (id) => path.join(WORKBENCH_DIR, 'skills', id);
const hasText = (id) => textFiles(id).every((f) => exists(path.join(textDir(id), f)));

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
  {
    id: 'motion', name: 'Motion', job: 'Motion',
    what: 'The animation library every moving part already runs on, now with its makers\' own notes: when to use it, when plain CSS is better, and how to keep movement smooth.',
    url: 'https://motion.dev', licence: 'MIT',
    mind: 'Motion+ is a separate paid membership with hundreds more examples. It is not included and not needed.',
  },
  {
    id: 'uselayouts', group: 'pieces', name: 'useLayouts', job: 'Pieces',
    what: 'Seventy-three finished interactive pieces by Urvish Mali: docks, folders, wheels, card stacks, buttons. When one moves the way your reference does, it is studied and rebuilt in your brand.',
    url: 'https://uselayouts.com', licence: 'MIT',
  },
  {
    id: 'brew', group: 'pieces', name: 'Motion Brew', job: 'Pieces',
    what: 'Eighty-four finished animated pieces by Md Eftakher: cards, charts, tabs, text and carousels. Used in the same way.',
    url: 'https://motion-brew.com', licence: 'MIT',
    mind: 'Nineteen of its pieces need GSAP or Three.js, which NS Design does not carry. Those are left out.',
  },
  {
    id: 'tactile', group: 'pieces', name: 'Tactile UI', job: 'Objects',
    what: 'Six controls by Ciprian Titire that behave like real hardware: a compass, a drum counter, a pull-cord lamp, engraved plates, a card-index drawer and a machined footer.',
    url: 'https://tactileui.dev', licence: 'MIT for these six',
    mind: 'The rest of Tactile UI is paid, or needs an account. None of it is included.',
  },
  {
    id: 'transitions', group: 'pieces', name: 'Transitions.dev', job: 'Motion',
    what: 'Fifty-one small, careful transitions by Jakub Antalik, for the moments between states: a menu opening, a number changing, a label becoming a tick.',
    url: 'https://transitions.dev', licence: 'Its own licence: free in your own and your clients\' products',
    mind: 'Starts switched off. If you will sell or give away the kit itself, as a template or UI kit, its maker asks for a paid plan. Using the brand in a real product needs no plan.',
  },
  {
    id: 'subframe', group: 'next', name: 'Subframe', job: 'Handover',
    what: 'Short motion notes from Subframe\'s own skill, read while parts are built. Exports also gain the steps, and a theme file, for taking your brand into Subframe to edit it there.',
    url: 'https://www.subframe.com', licence: 'MIT for the notes',
    mind: 'Subframe itself is a separate design app. It needs your own account, with a free plan or a paid one, and NS Design never signs in to it.',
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
    texts: Object.fromEntries(Object.keys(TEXTS).filter((id) => on[id] && hasText(id)).map((id) => [id, textDir(id)])),
    subframe: on.subframe,
    stack: shadcn ? 'react' : 'html', library: shadcn ? countUi() : 0,
    workbench, workbenchDir: WORKBENCH_DIR, uiDir: UI_DIR,
  };
}

const textDetail = (id) => (hasText(id)
  ? { installed: true, version: readMark()?.[id] || '', note: '' }
  : { installed: false, version: '', note: readSettings().sources[id] ? 'Not fetched yet. Until it is, NS Design works without it.' : '' });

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
  };
  return {
    // `small` ones can be fetched by themselves, without the packages from npm.
    list: SOURCES.map((s) => ({ ...s, on: on[s.id] !== false, small: s.id === 'cook' || !!TEXTS[s.id], ...(detail[s.id] || (() => textDetail(s.id)))() })),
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

/** One file at a time, a few at once. */
async function fetchEach({ repo, commit }, wanted) {
  const queue = Object.entries(wanted);
  const got = {};
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const res = await fetch(`https://raw.githubusercontent.com/${repo}/${commit}/${next[1]}`, { signal: AbortSignal.timeout(60000) }).catch(() => null);
      got[next[0]] = res?.ok ? await res.text().catch(() => '') : '';
    }
  }));
  return got;
}

/** The whole repository as one archive, of which only the named files are taken out. */
async function fetchArchive({ repo, commit }, wanted) {
  const res = await fetch(`https://codeload.github.com/${repo}/tar.gz/${commit}`, { signal: AbortSignal.timeout(300000) }).catch(() => null);
  const bytes = res?.ok ? Buffer.from(await res.arrayBuffer().catch(() => [])) : null;
  if (!bytes?.length) return {};
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(CACHE_DIR, 'fetch-'));
  try {
    const tgz = path.join(tmp, 'all.tgz');
    fs.writeFileSync(tgz, bytes);
    const top = `${repo.split('/')[1]}-${commit}`;
    await sh('tar', ['-xzf', tgz, '-C', tmp, ...Object.values(wanted).map((f) => `${top}/${f}`)], { timeout: 120000 });
    return Object.fromEntries(Object.entries(wanted).map(([to, from]) => {
      const file = path.join(tmp, top, from);
      try { return [to, fs.lstatSync(file).isFile() ? fs.readFileSync(file, 'utf8') : '']; } catch { return [to, '']; }
    }));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** Fetch a source that is read as text. All of it arrives or none of it does, so a half-fetched set is never used. */
async function stepText(step) {
  const text = TEXTS[step.id];
  const { version } = text;
  const wanted = text.files();
  const name = SOURCES.find((s) => s.id === step.id).name;
  step.version = version;
  if (hasText(step.id) && readMark()?.[step.id] === version) { step.note = `Already here (version ${version}).`; return; }
  const got = await (text.archive ? fetchArchive : fetchEach)(text, wanted);
  if (Object.keys(wanted).some((to) => !got[to]?.trim())) throw new Error(`${name} could not be fetched (it needs the internet). NS Design works without it until it is.`);
  const dir = textDir(step.id);
  fs.mkdirSync(dir, { recursive: true });
  for (const to of Object.keys(wanted)) fs.writeFileSync(path.join(dir, to), got[to]);
  step.note = `Saved (version ${version}).`;
}

/** Download and set up everything that is switched on. Safe to run again: it only fetches what is missing or out of date. */
export function installSources({ only } = {}) {
  if (job?.status === 'running') return publicJob();
  const on = readSettings().sources;
  const steps = [
    { id: 'packages', label: 'Downloading shadcn/ui, Animate UI, Fontpool and what they are built on', run: stepPackages, must: true },
    { id: 'library', label: 'Fetching the shadcn/ui component source', run: stepLibrary },
    { id: 'cook', label: 'Fetching the Cook skill', run: stepCook, alone: true },
    ...SOURCES.filter((s) => TEXTS[s.id]).map((s) => ({ id: s.id, label: `Fetching ${s.name}`, run: stepText, alone: true })),
  ].filter((s) => (only ? only.includes(s.id) : !s.alone || on[s.id])).map((s) => ({ ...s, status: 'waiting', note: '' }));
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
