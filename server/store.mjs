// Brands on disk. Each brand is a plain folder that people and agents can both read.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { BRANDS_DIR } from './config.mjs';
import * as T from './tokens.mjs';
import { demoCss, tokenSheetHtml } from './preview.mjs';

export const KINDS = ['app', 'identity', 'film', 'space', 'object', 'print', 'photo', 'other'];
export const KIND_LABEL = {
  app: 'App or website', identity: 'Brand identity', film: 'Film or video', space: 'Place or interior',
  object: 'Object or product', print: 'Print or poster', photo: 'Photograph', other: 'Something else',
};
export const LOVES = ['colour', 'type', 'layout', 'light', 'material', 'shape', 'parts', 'motion', 'mood'];
export const PLATFORMS = { ios: 'an iPhone app', web: 'a website', both: 'an app and a website', desktop: 'a desktop app' };
const IMG_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic']);
const ID_RE = /^[a-z0-9][a-z0-9\-]{0,60}$/;

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const newId = (prefix = '') => prefix + crypto.randomBytes(5).toString('hex');

export function slugify(name) {
  const s = String(name || '').toLowerCase().normalize('NFKD').replace(/[^\x00-\x7f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'brand';
}

export function brandDir(id) {
  if (!ID_RE.test(String(id))) throw new HttpError(400, 'That brand name is not valid.');
  return path.join(BRANDS_DIR, id);
}

/** Resolve a brand-relative path and refuse anything that escapes the brand folder. */
export function safePath(id, rel) {
  const base = brandDir(id);
  const clean = String(rel || '').replace(/\\/g, '/');
  if (!clean || clean.startsWith('/') || clean.split('/').some((seg) => seg === '..' || seg === '' || seg.startsWith('.'))) {
    throw new HttpError(400, 'That file path is not allowed.');
  }
  const full = path.resolve(base, clean);
  if (full !== base && !full.startsWith(base + path.sep)) throw new HttpError(400, 'That file path is not allowed.');
  return full;
}

const readJson = (file, fallback = null) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
};
const readText = (file, fallback = null) => {
  try { return fs.readFileSync(file, 'utf8'); } catch { return fallback; }
};
const exists = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };
const mtime = (file) => { try { return fs.statSync(file).mtimeMs; } catch { return 0; } };

export function writeFileAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}
const writeJson = (file, value) => writeFileAtomic(file, JSON.stringify(value, null, 2) + '\n');

// ---------- brands ----------

export function listBrands() {
  let names = [];
  try { names = fs.readdirSync(BRANDS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && ID_RE.test(d.name)).map((d) => d.name); } catch { /* none yet */ }
  return names.map((id) => {
    const dir = path.join(BRANDS_DIR, id);
    const brand = readJson(path.join(dir, 'brand.json'));
    if (!brand) return null;
    const board = readJson(path.join(dir, 'board.json'), { items: [] });
    const visible = (board.items || []).filter((i) => !i.hidden);
    const cover = visible.filter((i) => i.star).concat(visible).slice(0, 4).map((i) => i.thumb);
    return {
      id, name: brand.name, oneLiner: brand.oneLiner || '', platform: brand.platform || 'ios',
      updatedAt: brand.updatedAt || brand.createdAt, count: visible.length, cover,
      progress: progressOf(id),
    };
  }).filter(Boolean).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function createBrand({ name, oneLiner = '', platform = 'ios' }) {
  const clean = String(name || '').trim().slice(0, 60);
  if (!clean) throw new HttpError(400, 'Give the brand a name.');
  let id = slugify(clean);
  for (let n = 2; fs.existsSync(path.join(BRANDS_DIR, id)); n++) id = `${slugify(clean)}-${n}`;
  const dir = brandDir(id);
  for (const sub of ['inspiration', 'clips', 'board', 'brief', 'system', 'directions', 'tokens', 'fonts', 'components', 'screens', 'runs']) {
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  }
  const now = Date.now();
  writeJson(path.join(dir, 'brand.json'), {
    id, name: clean, oneLiner: String(oneLiner).trim().slice(0, 160),
    platform: PLATFORMS[platform] ? platform : 'ios', createdAt: now, updatedAt: now, notes: {}, sessions: {},
  });
  writeJson(path.join(dir, 'board.json'), { nextN: 1, items: [], clips: [], palette: [], words: [], never: [], canvas: 'dark', iterations: [] });
  writeFileAtomic(path.join(dir, 'components', 'demo.css'), demoCss());
  writeBoardMd(id);
  return id;
}

export function touchBrand(id, patch = {}) {
  const file = path.join(brandDir(id), 'brand.json');
  const brand = readJson(file);
  if (!brand) throw new HttpError(404, 'That brand does not exist.');
  const allowed = ['name', 'oneLiner', 'platform', 'chosenDirection', 'tokensFrom'];
  for (const k of allowed) if (patch[k] !== undefined) brand[k] = typeof patch[k] === 'string' ? patch[k].slice(0, 200) : patch[k];
  if (patch.note) brand.notes = { ...(brand.notes || {}), [patch.note.key]: patch.note.value };
  if (patch.session) brand.sessions = { ...(brand.sessions || {}), [patch.session.key]: patch.session.value };
  brand.updatedAt = Date.now();
  writeJson(file, brand);
  return brand;
}

export function trashBrand(id) {
  const dir = brandDir(id);
  if (!fs.existsSync(dir)) throw new HttpError(404, 'That brand does not exist.');
  const trash = path.join(BRANDS_DIR, '.trash');
  fs.mkdirSync(trash, { recursive: true });
  fs.renameSync(dir, path.join(trash, `${id}-${Date.now()}`));
}

// ---------- board ----------

export function readBoard(id) {
  const board = readJson(path.join(brandDir(id), 'board.json'), null);
  if (!board) throw new HttpError(404, 'That brand does not exist.');
  board.items ||= []; board.clips ||= []; board.palette ||= []; board.words ||= []; board.never ||= []; board.iterations ||= [];
  board.nextN ||= board.items.reduce((m, i) => Math.max(m, i.n || 0), 0) + 1;
  return board;
}

const str = (v, max = 400) => String(v ?? '').slice(0, max);
const hex = (v) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : null);

/** Save the board. The client sends the whole document; the server keeps it well-formed. */
export function saveBoard(id, incoming) {
  const dir = brandDir(id);
  const prev = readBoard(id);
  const byId = new Map(prev.items.map((i) => [i.id, i]));
  let nextN = prev.nextN;
  const items = [];
  const used = new Set();
  const byN = new Set(prev.items.map((i) => i.n));
  for (const raw of Array.isArray(incoming.items) ? incoming.items : []) {
    if (!raw || !/^[a-z0-9]{6,20}$/.test(String(raw.id))) continue;
    const old = byId.get(raw.id);
    const file = str(raw.file, 120);
    if (!/^inspiration\/[a-z0-9]+\.[a-z0-9]+$/i.test(file)) continue;
    // A picture that was removed and then put back (Undo) keeps the number it had, so notes that mention it stay true.
    const back = Number(raw.n);
    const keepsN = !old && Number.isInteger(back) && back > 0 && back < prev.nextN && !used.has(back) && !byN.has(back);
    const n = old?.n || (keepsN ? back : nextN++);
    used.add(n);
    items.push({
      id: raw.id,
      n,
      file,
      view: `inspiration/${raw.id}.view.jpg`,
      thumb: `inspiration/${raw.id}.thumb.jpg`,
      w: Number(raw.w) || 0, h: Number(raw.h) || 0,
      kind: KINDS.includes(raw.kind) ? raw.kind : 'other',
      note: str(raw.note, 600), idea: str(raw.idea, 600),
      loves: (Array.isArray(raw.loves) ? raw.loves : []).filter((l) => LOVES.includes(l)),
      star: !!raw.star, hidden: !!raw.hidden,
      palette: (Array.isArray(raw.palette) ? raw.palette : []).map(hex).filter(Boolean).slice(0, 8),
      source: str(raw.source, 300),
      // The fingerprint of the original file, so the same picture is not added twice.
      hash: /^[a-f0-9]{16,64}$/.test(String(raw.hash || '')) ? String(raw.hash) : (old?.hash || ''),
      addedAt: old?.addedAt || (keepsN && Number(raw.addedAt) > 0 ? Number(raw.addedAt) : Date.now()),
    });
  }
  const itemIds = new Set(items.map((i) => i.id));
  const clips = (Array.isArray(incoming.clips) ? incoming.clips : []).filter((c) => c && /^c[a-z0-9]{6,20}$/.test(String(c.id)) && itemIds.has(c.itemId)).map((c) => ({
    id: c.id, itemId: c.itemId, file: `clips/${c.id}.png`,
    part: str(c.part, 60) || 'part', note: str(c.note, 400),
    rect: { x: +c.rect?.x || 0, y: +c.rect?.y || 0, w: +c.rect?.w || 0, h: +c.rect?.h || 0 },
    w: Number(c.w) || 0, h: Number(c.h) || 0,
  }));
  const board = {
    nextN, items, clips,
    palette: (Array.isArray(incoming.palette) ? incoming.palette : []).map((p) => ({ hex: hex(p?.hex), name: str(p?.name, 40), from: Number(p?.from) || null })).filter((p) => p.hex).slice(0, 24),
    words: (Array.isArray(incoming.words) ? incoming.words : []).map((w) => str(w, 30).trim()).filter(Boolean).slice(0, 12),
    never: (Array.isArray(incoming.never) ? incoming.never : []).map((w) => str(w, 120).trim()).filter(Boolean).slice(0, 12),
    canvas: ['dark', 'mid', 'light'].includes(incoming.canvas) ? incoming.canvas : 'dark',
    iterations: (Array.isArray(incoming.iterations) ? incoming.iterations : prev.iterations).slice(-20),
  };
  writeJson(path.join(dir, 'board.json'), board);
  writeBoardMd(id, board);
  touchBrand(id);
  return board;
}

/** The plain-text manifest the agent reads. Hidden references are left out entirely. */
export function writeBoardMd(id, board = readBoard(id)) {
  const dir = brandDir(id);
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const visible = board.items.filter((i) => !i.hidden);
  const L = [];
  L.push(`# Mood board: ${brand.name || id}`, '');
  if (brand.oneLiner) L.push(`What it is: ${brand.oneLiner}`);
  L.push(`Made for: ${PLATFORMS[brand.platform] || 'an app'}`, '');
  L.push(`${visible.length} references. The whole board is in \`board/contact-sheet.jpg\`, numbered to match this list.`, '');
  if (board.words.length) L.push(`Mood words the person chose: ${board.words.join(', ')}`);
  if (board.never.length) L.push(`The person said never: ${board.never.join('; ')}`);
  if (board.palette.length) L.push(`Colours the person kept: ${board.palette.map((p) => p.hex + (p.name ? ` (${p.name})` : '')).join(', ')}`);
  L.push('', '## References', '');
  const fav = visible.filter((i) => i.star);
  if (fav.length) L.push(`Favourites (these carry the most weight): ${fav.map((i) => i.n).join(', ')}`, '');
  for (const i of visible) {
    L.push(`### ${i.n}${i.star ? ' (favourite)' : ''}`);
    L.push(`- File: \`${i.view}\``);
    L.push(`- Kind: ${KIND_LABEL[i.kind] || 'Something else'}`);
    if (i.loves.length) L.push(`- They love its: ${i.loves.join(', ')}`);
    if (i.note) L.push(`- Their note: ${i.note.replace(/\s+/g, ' ')}`);
    if (i.idea) L.push(`- Idea it gave them: ${i.idea.replace(/\s+/g, ' ')}`);
    if (i.palette.length) L.push(`- Sampled colours: ${i.palette.join(', ')}`);
    L.push('');
  }
  const visibleIds = new Set(visible.map((i) => i.id));
  const clips = board.clips.filter((c) => visibleIds.has(c.itemId));
  L.push('## Clipped parts', '');
  if (!clips.length) L.push('None yet.', '');
  for (const c of clips) {
    const item = board.items.find((i) => i.id === c.itemId);
    L.push(`### ${c.id}`);
    L.push(`- File: \`${c.file}\``);
    L.push(`- Part: ${c.part}`);
    L.push(`- Clipped from reference ${item?.n ?? '?'}`);
    if (c.note) L.push(`- Their note: ${c.note.replace(/\s+/g, ' ')}`);
    L.push('');
  }
  writeFileAtomic(path.join(dir, 'board', 'board.md'), L.join('\n'));
}

// ---------- files ----------

const UPLOAD_RULES = [
  { re: /^inspiration\/[a-z0-9]{6,20}\.([a-z0-9]{3,4})$/i, ext: true, max: 40e6 },
  { re: /^inspiration\/[a-z0-9]{6,20}\.(view|thumb)\.jpg$/i, max: 8e6 },
  { re: /^clips\/c[a-z0-9]{6,20}\.png$/i, max: 12e6 },
  { re: /^board\/contact-sheet\.jpg$/i, max: 12e6 },
];

export function saveUpload(id, rel, buffer) {
  const rule = UPLOAD_RULES.find((r) => r.re.test(rel));
  if (!rule) throw new HttpError(400, 'That kind of file cannot be saved here.');
  if (rule.ext && !IMG_EXT.has(rel.split('.').pop().toLowerCase())) throw new HttpError(400, 'Only pictures can be added to the board.');
  if (buffer.length > rule.max) throw new HttpError(413, 'That picture is too large.');
  if (!looksLikeImage(buffer)) throw new HttpError(400, 'That file is not a picture.');
  writeFileAtomic(safePath(id, rel), buffer);
}

function looksLikeImage(b) {
  if (b.length < 12) return false;
  const h = b.subarray(0, 12);
  const ascii = h.toString('latin1');
  return (h[0] === 0xff && h[1] === 0xd8) || ascii.startsWith('\x89PNG') || ascii.startsWith('GIF8')
    || (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') || ascii.slice(4, 8) === 'ftyp';
}

const DOC_RULES = {
  'brief/answers.json': 'json',
  'brief/brief.json': 'json',
  'system/pull.json': 'json',
  'components/plan.json': 'json',
  'directions/chosen.json': 'json',
  'tokens/tokens.json': 'tokens',
};

export function saveDoc(id, rel, value) {
  const kind = DOC_RULES[rel];
  if (!kind) throw new HttpError(400, 'That document cannot be saved from the app.');
  const file = safePath(id, rel);
  if (kind === 'tokens') {
    const check = T.validate(value);
    if (!check.ok) throw new HttpError(422, check.errors[0]);
    writeJson(file, value);
    regenerateTokens(id);
    touchBrand(id);
    return check;
  }
  if (rel === 'components/plan.json') value = cleanPlan(value);
  writeJson(file, value);
  touchBrand(id);
  return { ok: true };
}

export function cleanPlan(plan) {
  const seen = new Set();
  const parts = [];
  for (const p of Array.isArray(plan?.parts) ? plan.parts : []) {
    let pid = slugify(p?.id || p?.name || '');
    if (!pid || pid === 'brand' || seen.has(pid) || pid === 'demo') continue;
    seen.add(pid);
    parts.push({
      id: pid, name: str(p.name || pid, 60),
      kind: ['signature', 'core', 'support'].includes(p.kind) ? p.kind : 'core',
      why: str(p.why, 300), used_in: (Array.isArray(p.used_in) ? p.used_in : []).map((s) => str(s, 60)).slice(0, 8),
      clips: (Array.isArray(p.clips) ? p.clips : []).map((c) => str(c, 30)).filter((c) => /^c[a-z0-9]+$/.test(c)).slice(0, 12),
      notes: str(p.notes, 500),
    });
  }
  return { summary: str(plan?.summary, 600), parts: parts.slice(0, 40) };
}

/** Move a file inside the brand to its trash. Nothing is ever deleted outright. */
export function trashFile(id, rel) {
  const full = safePath(id, rel);
  if (!fs.existsSync(full)) return;
  const trash = path.join(brandDir(id), '.trash');
  fs.mkdirSync(trash, { recursive: true });
  fs.renameSync(full, path.join(trash, `${Date.now()}-${path.basename(full)}`));
}

export function trashDir(id, rel) {
  const full = safePath(id, rel);
  if (!fs.existsSync(full)) return;
  const trash = path.join(brandDir(id), '.trash');
  fs.mkdirSync(trash, { recursive: true });
  fs.renameSync(full, path.join(trash, `${Date.now()}-${path.basename(full)}`));
}

// ---------- tokens ----------

export function readTokens(id) {
  return readJson(path.join(brandDir(id), 'tokens', 'tokens.json'));
}

/** Rebuild tokens.css and the token sheet from tokens.json. Returns the validation result. */
export function regenerateTokens(id) {
  const dir = brandDir(id);
  const tokens = readTokens(id);
  if (!tokens) return { ok: false, errors: ['There is no tokens file yet.'], warnings: [] };
  const check = T.validate(tokens);
  if (!check.ok) return check;
  writeFileAtomic(path.join(dir, 'tokens', 'tokens.css'), T.toCss(tokens, { localFonts: exists(path.join(dir, 'fonts', 'fonts.css')) }));
  writeFileAtomic(path.join(dir, 'tokens', 'tailwind.css'), T.toTailwind(tokens));
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const brief = readJson(path.join(dir, 'brief', 'brief.json'));
  writeFileAtomic(path.join(dir, 'tokens', 'sheet.html'), tokenSheetHtml(brand, tokens, brief));
  if (!exists(path.join(dir, 'components', 'demo.css'))) writeFileAtomic(path.join(dir, 'components', 'demo.css'), demoCss());
  return check;
}

/** Keep the last version the engine wrote, so a person's hand-tuning can always be reset. */
export function snapshotTokens(id) {
  const tokens = readTokens(id);
  if (tokens) writeJson(path.join(brandDir(id), 'tokens', 'tokens.base.json'), tokens);
}

// ---------- the whole state of a brand, for the UI ----------

const PART_FILES = (pid) => ({
  spec: `components/${pid}/spec.md`, html: `components/${pid}/index.html`, css: `components/${pid}/${pid}.css`,
  review: `components/${pid}/review.md`, render: `components/${pid}/render.png`,
  tsx: `components/${pid}/${pid}.tsx`, bundle: `components/${pid}/demo.bundle.js`, rounds: `components/${pid}/cook/ROUNDS.md`,
});

export function partStatus(id, pid) {
  const dir = brandDir(id);
  const f = PART_FILES(pid);
  const has = (k) => exists(path.join(dir, f[k]));
  const react = has('tsx');
  return {
    built: has('html') && has('css') && (!react || has('bundle')),
    stack: react ? 'react' : 'html',
    spec: has('spec'), review: has('review'), render: has('render'), cooked: has('rounds'),
    updatedAt: Math.max(mtime(path.join(dir, f.html)), mtime(path.join(dir, f.css)), react ? mtime(path.join(dir, f.bundle)) : 0),
  };
}

/** Typefaces saved inside the brand by Fontpool, read from fonts/fonts.css. */
export function localFonts(id) {
  const css = readText(path.join(brandDir(id), 'fonts', 'fonts.css'), '');
  const map = new Map();
  for (const block of css.match(/@font-face\s*\{[^}]*\}/g) || []) {
    const family = (block.match(/font-family\s*:\s*(['"]?)([^;'"]+)\1/) || [])[2]?.trim();
    if (!family) continue;
    const weight = (block.match(/font-weight\s*:\s*([^;]+)/) || [])[1]?.trim() || '400';
    const style = (block.match(/font-style\s*:\s*([^;]+)/) || [])[1]?.trim() || 'normal';
    const f = map.get(family) || { family, weights: new Set(), styles: new Set() };
    f.weights.add(weight); f.styles.add(style);
    map.set(family, f);
  }
  return [...map.values()].map((f) => ({ family: f.family, weights: [...f.weights], styles: [...f.styles], variable: [...f.weights].some((w) => /\s/.test(w)) }));
}

export function readBrand(id) {
  const dir = brandDir(id);
  const brand = readJson(path.join(dir, 'brand.json'));
  if (!brand) throw new HttpError(404, 'That brand does not exist.');
  const j = (rel) => readJson(path.join(dir, rel));
  const board = readBoard(id);
  const tokens = readTokens(id);
  const plan = j('components/plan.json');
  const brief = j('brief/brief.json');
  const directions = ['a', 'b', 'c'].map((d) => {
    const info = j(`directions/${d}/direction.json`);
    const html = exists(path.join(dir, 'directions', d, 'board.html'));
    return info && html ? { ...info, id: d, updatedAt: mtime(path.join(dir, 'directions', d, 'board.html')) } : null;
  }).filter(Boolean);
  const parts = (plan?.parts || []).map((p) => ({
    ...p, status: partStatus(id, p.id),
    spec: readText(path.join(dir, 'components', p.id, 'spec.md')),
    review: readText(path.join(dir, 'components', p.id, 'review.md')),
    rounds: readText(path.join(dir, 'components', p.id, 'cook', 'ROUNDS.md')),
  }));
  const screens = (brief?.moments || []).map((m) => {
    const react = exists(path.join(dir, 'screens', `${m.id}.tsx`));
    return {
      ...m, stack: react ? 'react' : 'html',
      built: exists(path.join(dir, 'screens', `${m.id}.html`)) && (!react || exists(path.join(dir, 'screens', `${m.id}.bundle.js`))),
      updatedAt: Math.max(mtime(path.join(dir, 'screens', `${m.id}.html`)), react ? mtime(path.join(dir, 'screens', `${m.id}.bundle.js`)) : 0),
      review: readText(path.join(dir, 'screens', `${m.id}.review.md`)),
      rounds: readText(path.join(dir, 'screens', `${m.id}.cook`, 'ROUNDS.md')),
    };
  });
  let tokenCheck = null;
  let tokenRows = null;
  if (tokens) {
    tokenCheck = T.validate(tokens);
    try { tokenRows = T.describe(tokens); } catch { tokenRows = null; }
  }
  return {
    brand, board,
    reading: j('board/reading.json'),
    questions: j('brief/questions.json'),
    answers: j('brief/answers.json'),
    brief,
    pull: j('system/pull.json'),
    fonts: localFonts(id),
    fontsUpdatedAt: mtime(path.join(dir, 'fonts', 'fonts.css')),
    directions,
    chosen: j('directions/chosen.json'),
    tokens, tokenRows, tokenCheck,
    tokensBase: j('tokens/tokens.base.json'),
    tokensUpdatedAt: mtime(path.join(dir, 'tokens', 'tokens.css')),
    plan: plan ? { summary: plan.summary || '' } : null,
    parts, screens,
    designMd: readText(path.join(dir, 'DESIGN.md')),
    exportReady: exists(path.join(dir, 'export', 'manifest.json')) ? j('export/manifest.json') : null,
    progress: progressOf(id),
    dir,
  };
}

/** Which steps are done, for the left rail and the home screen. */
export function progressOf(id) {
  const dir = brandDir(id);
  const board = readJson(path.join(dir, 'board.json'), { items: [] });
  const count = (board.items || []).filter((i) => !i.hidden).length;
  const plan = readJson(path.join(dir, 'components', 'plan.json'));
  const brief = readJson(path.join(dir, 'brief', 'brief.json'));
  const partIds = (plan?.parts || []).map((p) => p.id);
  const built = partIds.filter((pid) => exists(path.join(dir, 'components', pid, 'index.html'))).length;
  const moments = (brief?.moments || []).map((m) => m.id);
  const screens = moments.filter((m) => exists(path.join(dir, 'screens', `${m}.html`))).length;
  return {
    inspiration: count >= 8 ? 'done' : count > 0 ? 'started' : 'empty',
    moodboard: exists(path.join(dir, 'board', 'reading.json')) ? 'done' : 'empty',
    character: brief ? 'done' : exists(path.join(dir, 'brief', 'questions.json')) ? 'started' : 'empty',
    system: exists(path.join(dir, 'tokens', 'tokens.json')) ? 'done' : (exists(path.join(dir, 'system', 'pull.json')) ? 'started' : 'empty'),
    parts: partIds.length && built === partIds.length ? 'done' : (partIds.length ? 'started' : 'empty'),
    screens: moments.length && screens === moments.length ? 'done' : (screens ? 'started' : 'empty'),
    lock: exists(path.join(dir, 'DESIGN.md')) ? 'done' : 'empty',
    counts: { references: count, parts: partIds.length, partsBuilt: built, screens: moments.length, screensBuilt: screens },
  };
}

export { readJson, readText, exists, writeJson };
export const fsPromises = fsp;
