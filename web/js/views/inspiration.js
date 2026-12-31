// Step 1. Drop in pictures, say what you love about each, and cut out the parts you want built.
import { h, icon, api, oops, toast, modal, bfile, plural, clamp, fill } from '../lib.js';
import { S, on, go, saveBoard, boardSettled, busy, boardSig, ai } from '../state.js';
import { addPicture, openPicture, fingerprintOf, picturesFrom, fetchPicture, saveClip } from '../images.js';
import { head } from '../ui.js';
import { startRun } from '../run.js';

// What outlives one drawing of the page: the selection, pictures still being added, and which column each picture sits in.
// The tiles themselves are kept too, so when the page is redrawn (a step finished, a check came back)
// the pictures already on screen are moved across as they are, instead of being loaded and drawn again.
const local = { brand: null, board: null, sel: null, showHidden: false, adding: 0, repaint: null, tiles: new Map(), cols: new Map(), colCount: 0, reveal: null, revealPending: false, filling: null };
export const PART_NAMES = ['Button', 'Slider', 'Switch', 'Card', 'Input', 'Tab bar', 'Player', 'Chip', 'List row', 'Dial', 'Progress', 'Icon'];

let lastBatch = { sig: '', at: 0 };
let dragInside = false; // a picture being dragged from inside NS Design is not a new picture
addEventListener('dragstart', () => { dragInside = true; });
addEventListener('dragend', () => { dragInside = false; });

const glide = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const boardOf = (id) => (S.brand?.brand.id === id ? S.brand.board : null);
const hasClips = (board, item) => board.clips.some((c) => c.itemId === item.id);

/** Pictures added before fingerprints were kept get one now, so a second copy of them is noticed too. */
function backfill(id) {
  const board = boardOf(id);
  if (!board || !board.items.some((i) => !i.hash)) return Promise.resolve();
  if (local.filling?.id === id) return local.filling.done;
  const done = (async () => {
    let changed = false;
    for (const item of board.items.filter((i) => !i.hash)) {
      if (!boardOf(id)) break;
      try { item.hash = await fingerprintOf(id, item); changed = true; } catch { /* the file is not there */ }
    }
    local.filling = null;
    if (changed && boardOf(id)) { saveBoard(); local.repaint?.(); }
  })();
  local.filling = { id, done };
  return done;
}

/** Second and later copies of the same picture, keeping the copy the person has done the most with. */
function extraCopies(board) {
  const groups = new Map();
  for (const i of board.items) if (i.hash) groups.set(i.hash, [...(groups.get(i.hash) || []), i]);
  const weight = (i) => (i.star ? 8 : 0) + (hasClips(board, i) ? 8 : 0) + (i.note ? 2 : 0) + (i.idea ? 2 : 0) + i.loves.length - (i.hidden ? 4 : 0);
  const extra = [];
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const keep = [...g].sort((a, b) => weight(b) - weight(a) || (a.n ?? 1e9) - (b.n ?? 1e9))[0];
    extra.push(...g.filter((i) => i !== keep));
  }
  return extra;
}

/**
 * Add pictures one after another. This lives outside the page on purpose: the page is redrawn whenever a step
 * reports progress, and an add that was half way through must carry on and show up on whatever is on screen now.
 */
async function addAll(id, list) {
  if (!list.length) return;
  // The same drop or paste arriving twice in a moment is one drop.
  const sig = list.map(({ blob, source }) => `${blob?.name || ''}:${blob?.size || ''}:${blob?.lastModified || ''}:${source || ''}`).join('|');
  if (sig === lastBatch.sig && Date.now() - lastBatch.at < 1500) return;
  lastBatch = { sig, at: Date.now() };
  local.adding += list.length;
  // Show where the new pictures are going, even when that is below what is on screen. Without that sign
  // it is easy to think nothing happened and add the same picture again.
  local.revealPending = true;
  local.repaint?.();
  await backfill(id).catch(() => {});
  let added = 0; let skipped = 0; let twin = null; let latest = null;
  const inBatch = new Set();
  for (const entry of list) {
    try {
      const board = boardOf(id);
      if (!board) continue; // the person moved to another brand
      let blob = entry.blob || await fetchPicture(id, entry.url);
      let opened;
      try { opened = await openPicture(blob); } catch (err) {
        // A dragged web picture this browser cannot open as a file is fetched from its link instead.
        if (!entry.blob || !entry.url) throw err;
        blob = await fetchPicture(id, entry.url);
        opened = await openPicture(blob);
      }
      const same = board.items.find((i) => i.hash && i.hash === opened.hash);
      if (same || inBatch.has(opened.hash)) { skipped++; twin = same || twin; continue; }
      inBatch.add(opened.hash);
      const item = await addPicture(id, blob, { source: entry.source || '', opened });
      const now = boardOf(id);
      if (!now) continue;
      now.items.push(item);
      added++;
      latest = item;
      saveBoard({ sheet: true });
    } catch (err) { oops(err); } finally {
      local.adding = Math.max(0, local.adding - 1);
      local.repaint?.();
    }
  }
  if (!boardOf(id)) return;
  if (latest) { local.reveal = latest.id; local.repaint?.(); }
  else if (skipped && twin) {
    // Nothing new went on: show the copy that is already there.
    if (twin.hidden) local.showHidden = true;
    local.sel = twin.id;
    local.reveal = twin.id;
    local.repaint?.();
  }
  if (added && !skipped) toast(added === 1 ? 'Added to the board.' : `${added} pictures added to the board.`);
  else if (added) toast(`${plural(added, 'picture')} added. ${skipped === 1 ? 'One was' : `${skipped} were`} already on the board, so ${skipped === 1 ? 'it was' : 'they were'} left out.`, { ms: 5200 });
  else if (skipped) toast(skipped === 1 ? `That picture is already on the board${twin?.n ? ` as reference ${twin.n}` : ''}${twin?.hidden ? ', hidden' : ''}.` : 'Those pictures are already on the board.', { ms: 4600 });
}

/**
 * Take pictures off the board straight away, with a few seconds to change your mind.
 * Their files are only moved to the brand's trash once the chance to undo has passed.
 */
function removeItems(id, items, text) {
  const board = boardOf(id);
  items = items.filter(Boolean);
  if (!board || !items.length) return;
  const ids = new Set(items.map((i) => i.id));
  const places = items.map((item) => ({ item, at: board.items.indexOf(item) })).sort((a, b) => a.at - b.at);
  const clips = board.clips.filter((c) => ids.has(c.itemId));
  if (ids.has(local.sel)) {
    // Move on to the neighbour, so going through a board and weeding it is one click per picture.
    const shown = board.items.filter((i) => local.showHidden || !i.hidden);
    const at = shown.findIndex((i) => i.id === local.sel);
    const next = [...shown.slice(at + 1), ...shown.slice(0, at).reverse()].find((i) => !ids.has(i.id));
    local.sel = next ? next.id : null;
  }
  board.items = board.items.filter((i) => !ids.has(i.id));
  board.clips = board.clips.filter((c) => !ids.has(c.itemId));
  saveBoard({ sheet: true });
  local.repaint?.();
  const finish = () => {
    for (const rel of [...items.flatMap((i) => [i.file, i.view, i.thumb]), ...clips.map((c) => c.file)]) api.del(`/api/brands/${id}/file?path=${encodeURIComponent(rel)}`).catch(() => {});
  };
  const timer = setTimeout(finish, 9000);
  toast(text || (items.length === 1 ? `Reference ${items[0].n ?? ''} removed.`.replace('  ', ' ') : `${items.length} pictures removed.`), {
    ms: 7500,
    action: { label: 'Undo', run: () => {
      clearTimeout(timer);
      const b = boardOf(id);
      if (!b) { finish(); return; }
      for (const { item, at } of places) b.items.splice(Math.min(Math.max(at, 0), b.items.length), 0, item);
      b.clips.push(...clips);
      if (items.length === 1) { local.sel = items[0].id; local.reveal = items[0].id; if (items[0].hidden) local.showHidden = true; }
      saveBoard({ sheet: true });
      local.repaint?.();
    } },
  });
}

export default function inspiration({ id, brand }) {
  if (local.brand !== id) Object.assign(local, { brand: id, sel: null, showHidden: false, cols: new Map(), colCount: 0, reveal: null });
  if (local.board !== brand.board) Object.assign(local, { board: brand.board, tiles: new Map() });
  const jump = sessionStorage.getItem('nsd:select');
  if (jump) { sessionStorage.removeItem('nsd:select'); local.sel = jump; local.reveal = jump; }
  const board = brand.board;
  const opts = S.app.options;

  const wrap = h('div.board-wrap');
  const scroll = h(`div.board-scroll.${board.canvas}`, { data: { scroll: 'board' } });
  const tools = h('div.board-tools');
  const masonry = h('div.masonry');
  const picker = h('input', { type: 'file', accept: 'image/*,.heic,.heif,.avif', multiple: true, hidden: true });
  picker.addEventListener('change', () => { const files = [...picker.files]; picker.value = ''; addAll(id, files.map((f) => ({ blob: f, source: '' }))); });

  // ----- adding -----
  const onDrop = async (e) => {
    e.preventDefault();
    scroll.classList.remove('dragover');
    if (dragInside) return;
    try { await addAll(id, await picturesFrom(e.dataTransfer)); } catch (err) { oops(err); }
  };
  scroll.addEventListener('dragover', (e) => { e.preventDefault(); if (!dragInside) scroll.classList.add('dragover'); });
  scroll.addEventListener('dragleave', (e) => { if (!scroll.contains(e.relatedTarget)) scroll.classList.remove('dragover'); });
  scroll.addEventListener('drop', onDrop);
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || !!document.querySelector('.modal-back');
  const onPaste = async (e) => {
    if (typing()) return;
    try {
      const list = await picturesFrom(e.clipboardData);
      if (list.length) { e.preventDefault(); addAll(id, list); }
    } catch (err) { oops(err); }
  };
  document.addEventListener('paste', onPaste);

  // ----- keys: Escape closes, arrows walk the board, Delete removes -----
  const shownItems = () => board.items.filter((i) => local.showHidden || !i.hidden);
  const onKey = (e) => {
    if (!local.sel || typing() || e.metaKey || e.ctrlKey || e.altKey) return;
    const item = board.items.find((i) => i.id === local.sel);
    if (e.key === 'Escape') { local.sel = null; paint(); return; }
    if (!item) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeItems(id, [item]); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const list = shownItems();
      const at = list.indexOf(item);
      const next = list[(at + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length];
      if (next && next !== item) { e.preventDefault(); local.sel = next.id; local.reveal = next.id; paint(); }
    }
  };
  document.addEventListener('keydown', onKey);

  // The read button follows the board: it wakes up at the third picture.
  const readBtn = h('button.btn.primary', { onclick: readBoard }, icon('spark'), brand.reading ? 'Read the board again' : 'Read my board');
  function syncRead() {
    const enough = board.items.filter((i) => !i.hidden).length >= 3;
    readBtn.disabled = !enough || busy() || local.adding > 0;
    readBtn.title = enough ? '' : 'Add at least three pictures first';
  }

  // ----- the board -----
  // Every picture keeps its own tile for as long as this brand is open. Selecting, starring, adding and removing change
  // only the tiles involved, so nothing flickers and nothing else moves.
  const tiles = local.tiles;
  let columns = [];
  let zone = null;
  let shownSel; // the picture the side panel is showing
  let panel = null;

  function tileFor(item) {
    let t = tiles.get(item.id);
    if (t) return t;
    const pick = h('button.pick', { onclick: () => { local.sel = local.sel === item.id ? null : item.id; local.repaint?.(); } },
      h('img', { src: bfile(id, item.thumb), alt: '', width: item.w || null, height: item.h || null, loading: 'lazy', draggable: 'false' }));
    const num = h('span.num');
    const star = h('button.act.star', { onclick: () => { item.star = !item.star; saveBoard({ sheet: true }); local.repaint?.({ panel: true }); } }, icon('star'));
    const bin = h('button.act.bin', { title: 'Remove from the board', onclick: () => removeItems(id, [item]) }, icon('trash'));
    const el = h(`div.tile${item.fresh ? '.fresh' : ''}`, { data: { id: item.id }, style: item.fresh ? {} : { animation: 'none' } },
      pick, num,
      h('span.acts', h('span.mark', { title: 'Has clipped parts' }, icon('crop')), star, bin),
      h('span.pal', item.palette.map((c) => h('i', { style: { background: c } }))),
    );
    if (item.fresh) setTimeout(() => { el.classList.remove('fresh'); el.style.animation = 'none'; }, 2800);
    t = { el, pick, num, star, bin };
    tiles.set(item.id, t);
    return t;
  }
  function syncTile(t, item) {
    const on = item.id === local.sel;
    t.el.classList.toggle('on', on);
    t.el.classList.toggle('hidden-item', !!item.hidden);
    t.el.classList.toggle('starred', !!item.star);
    t.el.classList.toggle('clipped', hasClips(board, item));
    const n = String(item.n ?? '…');
    if (t.num.textContent !== n) t.num.textContent = n;
    t.pick.setAttribute('aria-pressed', String(on));
    t.pick.setAttribute('aria-label', `Reference ${item.n ?? 'new'}${item.star ? ', favourite' : ''}${item.hidden ? ', hidden' : ''}`);
    t.star.setAttribute('aria-pressed', String(!!item.star));
    t.star.setAttribute('aria-label', item.star ? `Reference ${item.n ?? ''} is a favourite. Click to undo` : `Make reference ${item.n ?? ''} a favourite`);
    t.star.title = item.star ? 'A favourite. Click to undo.' : 'Make it a favourite';
    t.bin.setAttribute('aria-label', `Remove reference ${item.n ?? ''}`);
  }

  // Until the board is on screen its width is not known, so the last known number of columns is used.
  const columnCount = () => {
    if (!scroll.clientWidth) return local.colCount || clamp(Math.floor((Math.max(360, innerWidth - 248 - (local.sel ? 340 : 0)) - 44) / 212), 2, 8);
    const width = scroll.clientWidth - 56;
    return clamp(Math.floor((width + 12) / 212), width >= 300 ? 2 : 1, 8);
  };
  const tall = (item) => (item.w && item.h ? clamp(item.h / item.w, 0.2, 4) : 0.75) + 0.055;

  function layout(items) {
    const count = columnCount();
    if (count !== columns.length) {
      columns = Array.from({ length: count }, () => h('div.col'));
      fill(masonry, ...columns);
    }
    if (count !== local.colCount) { local.cols = new Map(); local.colCount = count; }
    // A picture stays in the column it was first put in. New ones go to whichever column is shortest.
    let heights = new Array(count).fill(0);
    for (const item of items) { const c = local.cols.get(item.id); if (c !== undefined) heights[c] += tall(item); }
    // After a lot of weeding the columns can end up lopsided. Then, and only then, everything is dealt out again.
    if (count > 1 && local.cols.size && Math.max(...heights) - Math.min(...heights) > 2.6) { local.cols = new Map(); heights = new Array(count).fill(0); }
    const lists = columns.map(() => []);
    for (const item of items) {
      let c = local.cols.get(item.id);
      if (c === undefined) { c = heights.indexOf(Math.min(...heights)); local.cols.set(item.id, c); heights[c] += tall(item); }
      lists[c].push(tileFor(item).el);
    }
    for (let k = 0; k < local.adding; k++) {
      const c = heights.indexOf(Math.min(...heights));
      heights[c] += 0.8;
      lists[c].push(h('div.tile.pending', { style: { aspectRatio: '4 / 3' } }, h('span.busy', 'Adding…')));
    }
    columns.forEach((col, c) => {
      const want = lists[c];
      for (const child of [...col.children]) if (!want.includes(child)) child.remove();
      want.forEach((el, k) => { if (col.children[k] !== el) col.insertBefore(el, col.children[k] || null); });
    });
  }

  function paint({ panel: redoPanel = false } = {}) {
    syncRead();
    const items = shownItems();
    const visible = board.items.filter((i) => !i.hidden).length;
    const hidden = board.items.length - visible;
    const sel = board.items.find((i) => i.id === local.sel) || null;
    if (!sel) local.sel = null;
    wrap.classList.toggle('solo', !sel);

    if (!board.items.length && !local.adding) {
      zone ||= h('div.dropzone',
        h('div.glyph', icon('image')),
        h('h3', 'Drop your inspiration here'),
        h('p', 'Screenshots of apps you admire, brand identities, film stills, photographs, objects. Anything whose colour, light, type or detail you want in this brand. Aim for 8 to 24.'),
        h('div.row', h('button.btn.primary', { onclick: () => picker.click() }, icon('plus'), 'Choose pictures'), h('span.faint', 'or paste with'), h('span.kbd', '⌘V')),
        h('div.kinds', Object.values(opts.KIND_LABEL).slice(0, 7).map((k) => h('span.chip.static', k))),
      );
      if (zone.parentElement !== scroll) fill(scroll, zone);
    } else {
      if (tools.parentElement !== scroll) fill(scroll, tools, masonry);
      const state = visible < 8 ? `${plural(visible, 'reference')}. ${8 - visible} more gives ${ai()} enough to read.` : visible > 24 ? `${visible} references. More than 24 blurs the picture: hide the weaker ones.` : `${visible} references. A good size.`;
      const extra = extraCopies(board);
      fill(tools,
        h(`div.meter${visible > 24 ? '.over' : ''}`, h('div.track', h('i', { style: { width: `${clamp((visible / 16) * 100, 4, 100)}%` } })), h('span', state)),
        h('div.grow'),
        extra.length ? h('button.chip.warn', { title: 'The same picture is on the board more than once', onclick: () => removeItems(id, extra, extra.length === 1 ? 'The extra copy was removed.' : `${extra.length} extra copies were removed.`) }, icon('trash'), extra.length === 1 ? 'One picture is on here twice. Remove the copy' : `${extra.length} copies of pictures already here. Remove them`) : null,
        hidden ? h(`button.chip${local.showHidden ? '.on' : ''}`, { onclick: () => { local.showHidden = !local.showHidden; paint(); } }, icon('eyeoff'), `${hidden} hidden`) : null,
      );
      const want = new Set(items.map((i) => i.id));
      for (const [tid, t] of tiles) if (!want.has(tid)) { t.el.remove(); tiles.delete(tid); local.cols.delete(tid); }
      layout(items);
      for (const item of items) syncTile(tiles.get(item.id), item);
    }

    if (!sel) { if (panel) { panel.remove(); panel = null; } shownSel = null; }
    else if (sel.id !== shownSel || redoPanel || !panel) {
      // The side panel is only rebuilt when it has to be, so typing a note is never cut off by a picture finishing its upload.
      const same = sel.id === shownSel && !!panel;
      const top = same ? panel.scrollTop : 0;
      const next = inspector(sel);
      if (same) next.style.animation = 'none';
      if (panel) panel.replaceWith(next); else wrap.append(next);
      panel = next; shownSel = sel.id;
      panel.scrollTop = top;
    } else {
      const tag = panel.querySelector('.insp-bar .tag');
      const label = `Reference ${sel.n ?? '…'}`;
      if (tag && tag.textContent !== label) tag.textContent = label;
    }
    if (scroll.parentElement !== wrap) wrap.prepend(scroll);

    if (local.reveal) {
      const t = tiles.get(local.reveal);
      local.reveal = null; local.revealPending = false;
      if (t) requestAnimationFrame(() => t.el.scrollIntoView({ block: 'nearest', behavior: glide() }));
    } else if (local.revealPending) {
      const waiting = masonry.querySelector('.tile.pending');
      if (waiting || !local.adding) local.revealPending = false;
      if (waiting) requestAnimationFrame(() => waiting.scrollIntoView({ block: 'nearest', behavior: glide() }));
    }
  }
  local.repaint = paint;

  // ----- one reference -----
  function inspector(item) {
    const save = (sheet = false) => saveBoard({ sheet });
    const clips = board.clips.filter((c) => c.itemId === item.id);
    const kept = new Set(board.palette.map((p) => p.hex));
    const text = (key, label, placeholder) => {
      const ta = h('textarea.input', { placeholder, 'aria-label': label });
      ta.value = item[key] || '';
      ta.addEventListener('input', () => { item[key] = ta.value; save(); });
      return h('label.field', h('span', label), ta);
    };
    const kind = h('select.input', { 'aria-label': 'What kind of picture this is' }, opts.KINDS.map((k) => h('option', { value: k, selected: item.kind === k }, opts.KIND_LABEL[k])));
    kind.addEventListener('change', () => { item.kind = kind.value; save(); });
    return h('aside.inspector', { 'aria-label': `Reference ${item.n ?? ''}`, data: { scroll: 'inspector' } },
      // Everything you can do to the picture sits in this bar, which stays in view however far the panel is scrolled.
      h('div.row.insp-bar',
        h('span.tag.mint', `Reference ${item.n ?? '…'}`),
        h('div.grow'),
        h(`button.btn.sm${item.star ? '.primary' : ''}`, { title: `Favourites carry the most weight when ${ai()} reads the board`, 'aria-pressed': String(!!item.star), onclick: () => { item.star = !item.star; save(true); paint({ panel: true }); } }, icon('star', { fill: item.star }), 'Favourite'),
        h('button.btn.sm.icon', { title: item.hidden ? 'Put back on the board' : `Hide from the board (kept, but ${ai()} will not read it)`, 'aria-label': item.hidden ? 'Put back on the board' : 'Hide from the board', onclick: () => { item.hidden = !item.hidden; save(true); if (item.hidden && !local.showHidden) local.sel = null; paint({ panel: true }); } }, icon(item.hidden ? 'eye' : 'eyeoff')),
        h('button.btn.sm.icon.danger', { title: 'Remove from the board', 'aria-label': `Remove reference ${item.n ?? ''}`, onclick: () => removeItems(id, [item]) }, icon('trash')),
        h('button.btn.quiet.sm.icon', { 'aria-label': 'Close', title: 'Close', onclick: () => { local.sel = null; paint(); } }, icon('x')),
      ),
      h('div.shot', h('img', { src: bfile(id, item.view), alt: `Reference ${item.n ?? ''}`, draggable: 'false' })),
      h('button.btn', { onclick: () => clipTool(item) }, icon('crop'), 'Clip a part from this'),
      clips.length ? h('div.field', h('span', 'Parts clipped from it'), h('div.clips', clips.map((c) => h('div.clip', { title: c.note || c.part },
        h('img', { src: bfile(id, c.file), alt: c.part, draggable: 'false' }), h('span', c.part),
        h('button.del', { 'aria-label': `Remove the ${c.part} clip`, onclick: () => { board.clips = board.clips.filter((x) => x.id !== c.id); save(); api.del(`/api/brands/${id}/file?path=${encodeURIComponent(c.file)}`).catch(() => {}); paint({ panel: true }); } }, icon('x')),
      )))) : null,
      h('div.field', h('span', 'What you love about it'), h('div.chips', opts.LOVES.map((l) => {
        const chip = h(`button.chip${item.loves.includes(l) ? '.on' : ''}`, { 'aria-pressed': String(item.loves.includes(l)), onclick: () => {
          item.loves = item.loves.includes(l) ? item.loves.filter((x) => x !== l) : [...item.loves, l];
          chip.classList.toggle('on'); chip.setAttribute('aria-pressed', String(item.loves.includes(l))); save();
        } }, l);
        return chip;
      }))),
      text('note', 'In your words', 'The light. How quiet it is. That gold against the black.'),
      text('idea', 'Any idea it gives you', 'The home screen could feel like this.'),
      h('label.field', h('span', 'What it is'), kind),
      item.palette.length ? h('div.field', h('span', 'Its colours. Click one to keep it.'), h('div.swatches', item.palette.map((hex) => {
        const sw = h(`button.swatch${kept.has(hex) ? '.kept' : ''}`, { style: { background: hex }, title: hex, 'aria-label': `${hex}${kept.has(hex) ? ', kept' : ''}`, onclick: () => {
          if (board.palette.some((p) => p.hex === hex)) board.palette = board.palette.filter((p) => p.hex !== hex);
          else board.palette.push({ hex, name: '', from: item.n || null });
          sw.classList.toggle('kept'); save();
        } });
        return sw;
      }))) : null,
      h('p.faint.insp-keys', h('span.kbd', '←'), h('span.kbd', '→'), ' next picture ', h('span.kbd', '⌫'), ' remove ', h('span.kbd', 'esc'), ' close'),
    );
  }

  // ----- cutting out a part -----
  function clipTool(item) {
    let rect = null; let start = null; let part = ''; let saving = false;
    const img = h('img', { src: bfile(id, item.view), alt: '', draggable: 'false' });
    const sel = h('div.sel', { hidden: true });
    const crop = h('div.cropper', img, sel);
    const name = h('input.input', { placeholder: 'or type its name', maxlength: '40', 'aria-label': 'Name of the part' });
    const noteIn = h('input.input', { placeholder: 'The glow under it. How thick the track is. (optional)', maxlength: '300', 'aria-label': 'What matters about it' });
    const chips = h('div.chips');
    const saveBtn = h('button.btn.primary', { disabled: true }, icon('crop'), 'Save the clip');
    const ready = () => { saveBtn.disabled = !(rect && rect.w > 0.02 && rect.h > 0.02 && (part || name.value.trim())) || saving; };
    const paintChips = () => fill(chips, ...PART_NAMES.map((p) => h(`button.chip${p === part ? '.on' : ''}`, { onclick: () => { part = part === p ? '' : p; name.value = ''; paintChips(); ready(); } }, p)));
    paintChips();
    name.addEventListener('input', () => { if (name.value) { part = ''; paintChips(); } ready(); });
    const point = (e) => { const r = img.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) }; };
    const show = () => {
      const r = img.getBoundingClientRect(); const c = crop.getBoundingClientRect();
      sel.hidden = !rect;
      if (rect) Object.assign(sel.style, { left: `${r.left - c.left + rect.x * r.width}px`, top: `${r.top - c.top + rect.y * r.height}px`, width: `${rect.w * r.width}px`, height: `${rect.h * r.height}px` });
    };
    crop.addEventListener('pointerdown', (e) => { e.preventDefault(); crop.setPointerCapture(e.pointerId); start = point(e); rect = { ...start, w: 0, h: 0 }; show(); });
    crop.addEventListener('pointermove', (e) => { if (!start) return; const p = point(e); rect = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) }; show(); });
    const end = () => { start = null; ready(); };
    crop.addEventListener('pointerup', end); crop.addEventListener('pointercancel', end);
    const m = modal({
      title: `Clip a part from reference ${item.n ?? ''}`, wide: true,
      body: [
        h('p.muted', `Drag a box around one part: a button, a slider, a card. ${ai()} measures the clip and builds that part to match it.`),
        crop,
        h('div.field', h('span', 'What is it?'), chips, name),
        h('label.field', h('span', 'What matters about it'), noteIn),
      ],
      foot: (close) => [h('button.btn.quiet', { onclick: () => close() }, 'Cancel'), saveBtn],
    });
    saveBtn.addEventListener('click', async () => {
      saving = true; ready();
      try {
        const clip = await saveClip(id, item, rect);
        board.clips.push({ ...clip, part: (part || name.value.trim()).toLowerCase(), note: noteIn.value.trim() });
        saveBoard();
        toast('Clipped. You will find it in Parts.');
        m.close(); paint({ panel: true });
      } catch (err) { oops(err); saving = false; ready(); }
    });
  }

  paint();
  backfill(id).catch(() => {});

  // Numbers are given out when the board is saved, so the tiles are brought up to date when that lands.
  const off = on((what) => { if (what === 'board-saved' && local.repaint === paint) paint(); });
  // The number of columns follows the width of the board.
  const watch = new ResizeObserver(() => { if (columns.length && columnCount() !== columns.length) paint(); });
  watch.observe(scroll);

  const tones = h('div.subnav', { role: 'group', 'aria-label': 'Board background' }, ['dark', 'mid', 'light'].map((t) => h(`button${board.canvas === t ? '.on' : ''}`, { title: 'See your references on a different background', onclick: (e) => {
    board.canvas = t; saveBoard();
    scroll.classList.remove('dark', 'mid', 'light'); scroll.classList.add(t);
    for (const b of e.currentTarget.parentElement.children) b.classList.toggle('on', b === e.currentTarget);
  } }, t[0].toUpperCase() + t.slice(1))));

  syncRead();
  return {
    nodes: [
      head({
        step: 'inspiration', title: 'Inspiration',
        text: `Everything you love goes on the board. Say what you love about each one and clip the parts you want built. ${ai()} reads all of it.`,
        acts: [tones, h('button.btn', { onclick: () => picker.click() }, icon('plus'), 'Add pictures'), picker,
          readBtn],
      }),
      h('div.stage-body.flush', wrap),
    ],
    cleanup: () => { document.removeEventListener('paste', onPaste); document.removeEventListener('keydown', onKey); off(); watch.disconnect(); if (local.repaint === paint) local.repaint = null; },
  };
}

/** Make sure the board is saved, then ask for it to be read. Used here and on the mood board. */
export async function readBoard() {
  const id = S.brand.brand.id;
  if (!(await boardSettled())) { toast('The board is still saving. Try again in a moment.', { bad: true }); return; }
  go(id, 'moodboard');
  const before = S.brand.board.items.filter((i) => !i.hidden).length;
  const sig = boardSig();
  const run = await startRun('read-board');
  if (run?.status === 'done' && S.brand?.brand.id === id) {
    S.brand.board.iterations = [...(S.brand.board.iterations || []), { at: Date.now(), count: before, sig, headline: S.brand.reading?.headline || '' }].slice(-20);
    saveBoard();
  }
}
