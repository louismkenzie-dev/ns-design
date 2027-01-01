import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BRANDS_DIR = process.env.NSD_BRANDS ? path.resolve(process.env.NSD_BRANDS) : path.join(APP_DIR, 'brands');
export const PACK_DIR = path.join(APP_DIR, 'pack');
export const WEB_DIR = path.join(APP_DIR, 'web');
export const CACHE_DIR = process.env.NSD_CACHE ? path.resolve(process.env.NSD_CACHE) : path.join(APP_DIR, '.cache');
// The workbench holds the sources parts are built with (shadcn/ui, Animate UI, Tailwind, Fontpool) and the text it reads (Cook, Impeccable, Taste, useLayouts and the others).
export const WORKBENCH_DIR = process.env.NSD_WORKBENCH ? path.resolve(process.env.NSD_WORKBENCH) : path.join(APP_DIR, 'workbench');
export const HOME = os.homedir();
export const IS_MAC = process.platform === 'darwin';
export const THIS_COMPUTER = IS_MAC ? 'this Mac' : 'this computer';
export const VERSION = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'package.json'), 'utf8')).version;
export const DEFAULT_PORT = 4747;

const SETTINGS_FILE = process.env.NSD_SETTINGS
  ? path.resolve(process.env.NSD_SETTINGS)
  : path.join(APP_DIR, 'settings.json');

export const MODELS = [
  { id: 'claude-fable-5-2', name: 'Fable 5.2', hint: 'Best eye for design. Slower.' },
  { id: 'opus', name: 'Opus', hint: 'Strong and a little quicker.' },
  { id: 'sonnet', name: 'Sonnet', hint: 'Fast drafts.' },
];
export const EFFORTS = [
  { id: 'high', name: 'High' },
  { id: 'xhigh', name: 'Extra high' },
  { id: 'max', name: 'Max' },
];

// Codex names its own recommended model when none is given, which is the safest start on any plan.
export const CODEX_MODELS = [
  { id: '', name: 'Codex\'s pick', hint: 'Whichever model Codex recommends for your plan.' },
  { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', hint: 'For the hardest work. Smaller plans limit its effort.' },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', hint: 'For everyday work.' },
];
export const CODEX_EFFORTS = [
  { id: '', name: 'Codex\'s pick' },
  { id: 'medium', name: 'Medium' },
  { id: 'high', name: 'High' },
  { id: 'xhigh', name: 'Extra high' },
];
const MODEL_ID = /^[a-z0-9][a-z0-9.\-_/:]{0,80}$/i;

const DEFAULTS = {
  engine: '', // claude or codex. Empty: whichever is on this computer, Claude Code first.
  model: 'claude-fable-5-2',
  effort: 'xhigh',
  codexModel: '',
  codexEffort: 'high',
  mode: 'auto', // auto: NS Design runs the engine. handoff: copy a prompt into your own session.
  claudePath: '',
  codexPath: '',
  isolate: true, // run without the person's other skills and plugins so rules do not conflict
  credit: true, // exports carry a note saying a credit to Nullshift is appreciated, not required
  // What parts are built with. Each is on unless the person switches it off, apart from Transitions.dev: its free
  // licence does not cover a kit that is sold or given away, which is something people do with what they make here.
  sources: {
    fontpool: true, shadcn: true, animate: true, cook: true, impeccable: true, taste: true,
    motion: true, uselayouts: true, brew: true, tactile: true, transitions: false, subframe: true,
  },
};

/**
 * Node as it was started (for example /opt/homebrew/bin/node), not the versioned folder behind that link.
 * Homebrew removes the versioned folder when it upgrades Node, which would strand the camera and Fontpool
 * of a copy that is still open.
 */
function stableNode() {
  const real = process.execPath;
  let target = real;
  try { target = fs.realpathSync(real); } catch { /* keep */ }
  for (const p of [path.isAbsolute(process.argv0) ? process.argv0 : '', '/opt/homebrew/bin/node', '/usr/local/bin/node']) {
    try { if (p && fs.realpathSync(p) === target) return p; } catch { /* not there */ }
  }
  return real;
}
export const NODE = stableNode();

const EXTRA_PATH = [
  path.join(os.homedir(), '.local', 'bin'), path.join(os.homedir(), '.claude', 'local'), '/opt/homebrew/bin', '/usr/local/bin',
  path.join(os.homedir(), '.npm-global', 'bin'), path.join(os.homedir(), '.volta', 'bin'), path.join(os.homedir(), '.bun', 'bin'),
  path.dirname(process.execPath),
];
/** The environment for anything NS Design starts: the person's PATH plus the usual places tools live on a Mac. */
export const childEnv = () => ({
  ...process.env,
  PATH: [...new Set([...(process.env.PATH || '').split(path.delimiter), ...EXTRA_PATH])].filter(Boolean).join(path.delimiter),
  NSD_NODE: NODE,
});

export function readSettings() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) || {}; } catch { /* first run */ }
  const sources = { ...DEFAULTS.sources };
  for (const k of Object.keys(sources)) if (typeof saved.sources?.[k] === 'boolean') sources[k] = saved.sources[k];
  return { ...DEFAULTS, ...saved, sources };
}

export function writeSettings(patch) {
  const next = { ...readSettings() };
  for (const key of Object.keys(DEFAULTS)) {
    if (key === 'sources') continue;
    if (patch[key] !== undefined && typeof patch[key] === typeof DEFAULTS[key]) next[key] = patch[key];
  }
  for (const k of Object.keys(DEFAULTS.sources)) if (typeof patch.sources?.[k] === 'boolean') next.sources = { ...next.sources, [k]: patch.sources[k] };
  if (!MODEL_ID.test(next.model)) next.model = DEFAULTS.model;
  if (!EFFORTS.some((e) => e.id === next.effort)) next.effort = DEFAULTS.effort;
  if (next.codexModel && !MODEL_ID.test(next.codexModel)) next.codexModel = '';
  if (!CODEX_EFFORTS.some((e) => e.id === next.codexEffort)) next.codexEffort = DEFAULTS.codexEffort;
  if (!['', 'claude', 'codex'].includes(next.engine)) next.engine = '';
  if (!['auto', 'handoff'].includes(next.mode)) next.mode = DEFAULTS.mode;
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2));
  return next;
}

export function ensureDirs() {
  fs.mkdirSync(BRANDS_DIR, { recursive: true });
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}
