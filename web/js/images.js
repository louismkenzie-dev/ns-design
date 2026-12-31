// Everything done to pictures in the browser: shrinking them for the board, reading their colours,
// drawing the numbered sheet the engine looks at, and cutting out a part.
import { api, uid, bfile } from './lib.js';

const VIEW_MAX = 1600;
const THUMB_MAX = 520;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/heic': 'heic', 'image/heif': 'heic' };

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That picture could not be opened.'));
    img.src = src;
  });
}

async function decode(blob) {
  const url = URL.createObjectURL(blob);
  try { return await loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 30000); }
}

function draw(img, max, { fill = null } = {}) {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  if (fill) { g.fillStyle = fill; g.fillRect(0, 0, w, h); }
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  return canvas;
}
const toBlob = (canvas, type = 'image/jpeg', q = 0.86) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be saved.'))), type, q));

// ---------- colours ----------

const toHex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const dist2 = (a, b) => (a[0] - b[0]) ** 2 * 0.3 + (a[1] - b[1]) ** 2 * 0.59 + (a[2] - b[2]) ** 2 * 0.11;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sat = (c) => { const mx = Math.max(...c); const mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };

/** The handful of colours a picture is made of, most-used first, with one vivid accent kept even when it is small. */
export function paletteOf(img, count = 6) {
  const size = 56;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, size, size);
  let data;
  try { data = g.getImageData(0, 0, size, size).data; } catch { return []; }
  const px = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) px.push([data[i], data[i + 1], data[i + 2]]);
  if (px.length < 16) return [];
  // Start the groups spread across light to dark, so the result is the same every time.
  const sorted = [...px].sort((a, b) => lum(a) - lum(b));
  const k = Math.min(count + 2, 8);
  let centres = Array.from({ length: k }, (_, i) => [...sorted[Math.floor(((i + 0.5) / k) * sorted.length)]]);
  let groups = [];
  for (let round = 0; round < 10; round++) {
    groups = centres.map(() => ({ sum: [0, 0, 0], n: 0 }));
    for (const p of px) {
      let best = 0; let bestD = Infinity;
      for (let c = 0; c < centres.length; c++) { const d = dist2(p, centres[c]); if (d < bestD) { bestD = d; best = c; } }
      const grp = groups[best]; grp.sum[0] += p[0]; grp.sum[1] += p[1]; grp.sum[2] += p[2]; grp.n++;
    }
    centres = groups.map((grp, i) => (grp.n ? grp.sum.map((v) => v / grp.n) : centres[i]));
  }
  let list = centres.map((c, i) => ({ c, n: groups[i].n })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  // Fold near-twins together.
  const kept = [];
  for (const x of list) { if (!kept.some((y) => dist2(x.c, y.c) < 260)) kept.push(x); }
  // The most vivid pixel group deserves a place: it is usually the accent.
  const vivid = [...px].sort((a, b) => sat(b) * (0.4 + lum(b) / 255) - sat(a) * (0.4 + lum(a) / 255))[Math.floor(px.length * 0.01)];
  if (vivid && sat(vivid) > 0.45 && !kept.some((y) => dist2(vivid, y.c) < 900)) kept.splice(Math.min(kept.length, count - 1), 0, { c: vivid, n: 1 });
  return kept.slice(0, count).map((x) => toHex(x.c));
}

// ---------- adding pictures ----------

/**
 * A fingerprint of a picture's exact bytes, used to notice the same file being added twice.
 * Two files with the same fingerprint are the same picture; a re-saved or resized copy is not.
 * It is worked out the same way in every browser (four running sums over every byte, plus the length),
 * so a board made in the app window and opened in a browser still recognises its own pictures.
 */
export async function fingerprint(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let h1 = 1779033703; let h2 = 3144134277; let h3 = 1013904242; let h4 = 2773480762;
  for (let i = 0; i < bytes.length; i++) {
    const k = bytes[i];
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067); h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213); h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  return [h1, h2, h3, h4, bytes.length].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

/**
 * Check a picture can be added and work out its fingerprint, without saving anything yet.
 * A kind of picture the board does not keep as it is (TIFF, BMP: what some apps hand over when you drag
 * a picture out of them) is turned into a PNG first, as long as this browser can open it.
 */
export async function openPicture(blob) {
  if (blob.size > 40e6) throw new Error('That picture is larger than 40 MB.');
  let ext = EXT[blob.type] || (blob.name || '').split('.').pop()?.toLowerCase() || '';
  if (ext === 'jpeg') ext = 'jpg';
  if (ext === 'heif') ext = 'heic';
  const hash = await fingerprint(blob);
  if (Object.values(EXT).includes(ext)) return { blob, ext, hash };
  if (!blob.type.startsWith('image/') && !/\.(tiff?|bmp)$/i.test(blob.name || '')) throw new Error('Only pictures can be added to the board.');
  let img;
  try { img = await decode(blob); } catch { throw new Error('This kind of picture cannot be opened here. Save it as a PNG or JPEG and add that.'); }
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  canvas.getContext('2d').drawImage(img, 0, 0);
  const png = await toBlob(canvas, 'image/png');
  return { blob: png, ext: 'png', hash, name: blob.name || '' };
}

/**
 * Turn a dropped or pasted picture into a board item: saves the original, a view and a thumbnail.
 * Returns the item to add to the board. Pass what openPicture returned to skip the checks it already made.
 */
export async function addPicture(brandId, blob, { source = '', opened = null } = {}) {
  const ready = opened || await openPicture(blob);
  const { ext, hash } = ready;
  const original = ready.blob;
  let img;
  try { img = await decode(original); } catch { throw new Error(ext === 'heic' ? 'This browser cannot open HEIC pictures. Open NS Design in Safari, or export the picture as JPEG.' : 'That picture could not be opened.'); }
  const id = uid('', 10);
  const view = await toBlob(draw(img, VIEW_MAX, { fill: '#ffffff' }), 'image/jpeg', 0.88);
  const thumb = await toBlob(draw(img, THUMB_MAX, { fill: '#ffffff' }), 'image/jpeg', 0.8);
  const file = `inspiration/${id}.${ext}`;
  await Promise.all([api.upload(brandId, file, original), api.upload(brandId, `inspiration/${id}.view.jpg`, view), api.upload(brandId, `inspiration/${id}.thumb.jpg`, thumb)]);
  return {
    id, file, view: `inspiration/${id}.view.jpg`, thumb: `inspiration/${id}.thumb.jpg`,
    w: img.naturalWidth, h: img.naturalHeight, kind: guessKind(img, blob), note: '', idea: '', loves: [], star: false, hidden: false,
    palette: paletteOf(img), source: String(source).slice(0, 300), hash, fresh: true,
  };
}

/** Work out the fingerprint of a picture that was added before fingerprints were kept. */
export async function fingerprintOf(brandId, item) {
  const res = await fetch(bfile(brandId, item.file));
  if (!res.ok) throw new Error('missing');
  return fingerprint(await res.blob());
}

/** A first guess at what kind of picture this is, from its shape. The person can change it. */
function guessKind(img, blob) {
  const r = img.naturalWidth / img.naturalHeight;
  const name = (blob.name || '').toLowerCase();
  if (/screenshot|screen shot|simulator|img_\d+\.png/.test(name)) return 'app';
  if (blob.type === 'image/png' && (r < 0.6 || (r > 1.5 && r < 1.8))) return 'app';
  if (blob.type === 'image/jpeg' || blob.type === 'image/heic') return 'photo';
  return 'other';
}

/**
 * Pull pictures out of a drop or a paste, including pictures dragged in from a web page.
 * Each one comes back as { blob, source }, or as { url, source } for a web picture that still has to be fetched.
 * When a dragged web picture arrives both as a file and as a link, the link is kept as a second way in, for the
 * case where this browser cannot open the file.
 */
export async function picturesFrom(dataTransfer) {
  const out = [];
  const html = dataTransfer.getData?.('text/html') || '';
  const list = dataTransfer.getData?.('text/uri-list') || dataTransfer.getData?.('text/plain') || '';
  const fromHtml = (html.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1];
  const url = [fromHtml, ...list.split('\n')].map((s) => (s || '').trim().replace(/&amp;/g, '&')).find((s) => /^https?:\/\//i.test(s)) || '';
  const files = [...(dataTransfer.files || [])].filter((f) => f.type.startsWith('image/') || /\.(heic|heif|avif|tiff?|bmp)$/i.test(f.name));
  // Some apps hand over one picture as two files (say a PNG and a TIFF of it). One picture, one file.
  const one = files.length > 1 && url && new Set(files.map((f) => f.name.replace(/\.[a-z0-9]+$/i, ''))).size === 1 ? [files.find((f) => EXT[f.type]) || files[0]] : files;
  for (const f of one) out.push({ blob: f, source: one.length === 1 ? url : '', url: one.length === 1 ? url : '' });
  if (!out.length && url) out.push({ blob: null, source: url, url });
  return out;
}

/** Fetch a web picture through NS Design (the page itself may not, and the picture's site would refuse it anyway). */
export const fetchPicture = (brandId, url) => api.post(`/api/brands/${brandId}/import-url`, { url });

// ---------- the numbered sheet the engine reads ----------

/** Draw every visible reference into one numbered picture and save it as board/contact-sheet.jpg. */
export async function saveContactSheet(brandId, items) {
  const visible = items.filter((i) => !i.hidden);
  if (!visible.length) return false;
  const cols = Math.min(7, Math.max(2, Math.ceil(Math.sqrt(visible.length * 1.25))));
  const cell = Math.min(340, Math.floor(1900 / cols));
  const gap = 10;
  const rows = Math.ceil(visible.length / cols);
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell + (cols + 1) * gap;
  canvas.height = rows * cell + (rows + 1) * gap;
  const g = canvas.getContext('2d');
  g.fillStyle = '#101111'; g.fillRect(0, 0, canvas.width, canvas.height);
  const imgs = await Promise.all(visible.map((i) => loadImage(bfile(brandId, i.thumb)).catch(() => null)));
  visible.forEach((item, idx) => {
    const x = gap + (idx % cols) * (cell + gap);
    const y = gap + Math.floor(idx / cols) * (cell + gap);
    g.fillStyle = '#1a1b1b'; g.fillRect(x, y, cell, cell);
    const img = imgs[idx];
    if (img) {
      const s = Math.min(cell / img.naturalWidth, cell / img.naturalHeight);
      const w = img.naturalWidth * s; const hh = img.naturalHeight * s;
      g.drawImage(img, x + (cell - w) / 2, y + (cell - hh) / 2, w, hh);
    }
    const label = String(item.n ?? idx + 1) + (item.star ? ' ★' : '');
    g.font = '600 20px ui-monospace, Menlo, monospace';
    const tw = g.measureText(label).width + 16;
    g.fillStyle = item.star ? '#78ffb5' : 'rgba(6,13,11,0.86)';
    g.fillRect(x + 8, y + 8, tw, 30);
    g.fillStyle = item.star ? '#060d0b' : '#e9fff3';
    g.textBaseline = 'middle';
    g.fillText(label, x + 16, y + 24);
  });
  await api.upload(brandId, 'board/contact-sheet.jpg', await toBlob(canvas, 'image/jpeg', 0.84));
  return true;
}

// ---------- cutting out a part ----------

/** Cut a rectangle (given as fractions of the picture) out of a reference and save it as a clip. */
export async function saveClip(brandId, item, rect) {
  let img;
  try { img = await loadImage(bfile(brandId, item.file)); } catch { img = await loadImage(bfile(brandId, item.view)); }
  const sx = Math.round(rect.x * img.naturalWidth); const sy = Math.round(rect.y * img.naturalHeight);
  const sw = Math.max(8, Math.round(rect.w * img.naturalWidth)); const sh = Math.max(8, Math.round(rect.h * img.naturalHeight));
  // Small clips are enlarged so fine detail can be measured; large ones are capped.
  const scale = Math.min(Math.max(1, 900 / Math.max(sw, sh)), 3) * Math.min(1, 2000 / (Math.max(sw, sh) * Math.min(Math.max(1, 900 / Math.max(sw, sh)), 3)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale); canvas.height = Math.round(sh * scale);
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  const id = uid('c', 9);
  await api.upload(brandId, `clips/${id}.png`, await toBlob(canvas, 'image/png'));
  return { id, itemId: item.id, file: `clips/${id}.png`, rect, w: canvas.width, h: canvas.height };
}
