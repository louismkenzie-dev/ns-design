// What the app knows right now, and the few ways it changes.
import { api, debounce, oops } from './lib.js';
import { saveContactSheet } from './images.js';

export const STEPS = [
  { id: 'inspiration', name: 'Inspiration', hint: 'Drop in what you love' },
  { id: 'moodboard', name: 'Mood board', hint: 'See it as one board' },
  { id: 'character', name: 'Character', hint: 'Who the brand is' },
  { id: 'system', name: 'Design system', hint: 'Colours, type, tokens' },
  { id: 'parts', name: 'Parts', hint: 'Buttons, sliders, cards' },
  { id: 'screens', name: 'Screens', hint: 'The key moments' },
  { id: 'lock', name: 'Lock and export', hint: 'Rules for every session' },
];

export const S = {
  app: null,      // settings, brands, options, sources
  doctor: null,   // which engines are there, is the camera there
  brand: null,    // everything about the open brand
  route: { view: 'home' },
  run: null,      // the step being worked on (or just finished)
};

const listeners = new Set();
export const on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emit = (what, detail) => { for (const fn of [...listeners]) { try { fn(what, detail); } catch (err) { console.error(err); } } };

// ---------- where you are ----------

export function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'b' && parts[1]) {
    return { view: 'brand', id: parts[1], step: STEPS.some((s) => s.id === parts[2]) ? parts[2] : 'inspiration', sub: parts[3] || null };
  }
  return { view: 'home' };
}
export function go(id, step, sub) {
  const next = id ? `#/b/${id}/${step || 'inspiration'}${sub ? `/${sub}` : ''}` : '#/';
  if (location.hash === next) emit('route'); else location.hash = next;
}

// ---------- loading ----------

export async function loadApp() {
  S.app = await api.get('/api/state');
  emit('app');
  return S.app;
}
export async function loadDoctor(force = false) {
  S.doctor = force ? await api.post('/api/doctor') : await api.get('/api/doctor');
  emit('app');
  return S.doctor;
}
export async function loadBrand(id) {
  S.brand = await api.get(`/api/brands/${id}`);
  return S.brand;
}
/** Read the brand again from disk, keeping the board that is in hand. */
export async function refreshBrand() {
  if (!S.brand) return null;
  const id = S.brand.brand.id;
  const next = await api.get(`/api/brands/${id}`);
  if (S.brand?.brand.id !== id) return null;
  // The board is only ever changed from this page, so the copy in hand is the newest one.
  next.board = S.brand.board;
  S.brand = next;
  emit('brand');
  return next;
}

// ---------- the board ----------

let boardDirty = false;
let boardSaving = false;
let sheetDirty = false;

async function pushBoard() {
  if (!S.brand || boardSaving) return;
  const id = S.brand.brand.id;
  const board = S.brand.board;
  boardSaving = true; boardDirty = false;
  try {
    const saved = await api.post(`/api/brands/${id}/board`, board);
    if (S.brand?.brand.id === id) {
      // Keep the person's in-flight edits; take only what the server decides (the numbers).
      const byId = new Map(saved.items.map((i) => [i.id, i]));
      for (const item of S.brand.board.items) { const s = byId.get(item.id); if (s) { item.n = s.n; item.addedAt = s.addedAt; delete item.fresh; } }
      S.brand.board.nextN = saved.nextN;
      const count = saved.items.filter((i) => !i.hidden).length;
      S.brand.progress.inspiration = count >= 8 ? 'done' : count > 0 ? 'started' : 'empty';
      S.brand.progress.counts.references = count;
      emit('board-saved');
    }
  } catch (err) {
    boardDirty = true;
    oops(err);
  } finally {
    boardSaving = false;
    if (boardDirty) queueBoard(); else if (sheetDirty) queueSheet();
  }
}
const queueBoard = debounce(pushBoard, 350);
const queueSheet = debounce(async () => {
  if (!S.brand || boardSaving || boardDirty) { if (S.brand) queueSheet(); return; }
  sheetDirty = false;
  try { await saveContactSheet(S.brand.brand.id, S.brand.board.items); } catch (err) { console.warn('contact sheet', err); }
  emit('sheet-saved');
}, 900);

/** Save the board soon. Pass sheet: true when what is on the board changed, so the numbered sheet is redrawn. */
export function saveBoard({ sheet = false } = {}) {
  boardDirty = true;
  if (sheet) sheetDirty = true;
  queueBoard();
}
/** Wait until the board and its numbered sheet are both on disk. Used before asking for it to be read. */
export async function boardSettled() {
  for (let i = 0; i < 80; i++) {
    if (boardDirty && !boardSaving) await queueBoard.flush();
    if (!boardDirty && !boardSaving && sheetDirty) { await queueSheet.flush(); }
    if (!boardDirty && !boardSaving && !sheetDirty) return true;
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
}
/** Redraw the sheet now (for brands whose sheet was never made). */
export const redrawSheet = () => { sheetDirty = true; return boardSettled(); };

// ---------- small conveniences ----------

export const visibleItems = () => (S.brand?.board.items || []).filter((i) => !i.hidden);
/** A fingerprint of what is on the board, to tell whether it changed since it was last read. */
export const boardSig = () => visibleItems().map((i) => i.id + (i.star ? '*' : '')).sort().join(',');
export const itemByN = (n) => (S.brand?.board.items || []).find((i) => i.n === Number(n));
export const busy = () => S.run?.status === 'running';
/** The engine in use, as last checked. Null until the first check comes back. */
export const engineNow = () => S.doctor?.engines[S.doctor.engines.active] || null;
/** What to call whoever does the work: Claude or Codex. */
export const ai = () => engineNow()?.name || (S.app?.settings.engine === 'codex' ? 'Codex' : 'Claude');
export const here = () => (S.app?.mac ? 'this Mac' : 'this computer');
/** The engine is there but nobody is signed in to it. */
export const signedOut = () => !!engineNow()?.ok && engineNow().signedIn === false && S.app.settings.mode !== 'handoff';
export const noteFor = (key) => S.brand?.brand.notes?.[key] || null;

export async function saveSettings(patch) {
  S.app.settings = await api.post('/api/settings', patch);
  S.app.sources = await api.get('/api/sources');
  emit('app');
}
