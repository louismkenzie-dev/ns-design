// Small helpers the whole app shares: building elements, talking to the local server, toasts and dialogs.

const BOOT = window.__NSD__ || {};
export const VERSION = BOOT.version || '';
export const TOKEN = BOOT.token || '';

// ---------- elements ----------

const SVG_NS = 'http://www.w3.org/2000/svg';

/** h('button.btn.primary', { onclick }, 'Label') */
export function h(spec, props, ...kids) {
  if (props instanceof Node || typeof props === 'string' || typeof props === 'number' || Array.isArray(props)) { kids.unshift(props); props = null; }
  const [tag, ...classes] = String(spec).split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = `${el.className} ${v}`.trim();
    else if (k === 'style' && typeof v === 'object') { for (const [p, val] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val; } }
    else if (k === 'data') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden' || k === 'open' || k === 'selected' || k === 'srcdoc') el[k] = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  add(el, kids);
  return el;
}
export function add(el, kids) {
  for (const kid of [kids].flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false || kid === '') continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const clear = (el) => { el.replaceChildren(); return el; };
/** Replace an element's contents. Unlike the browser's own replaceChildren, null and false are skipped, never printed. */
export const fill = (el, ...kids) => add(clear(el), kids);

const ICONS = {
  plus: 'M12 5v14M5 12h14',
  check: 'M4.5 12.5l5 5L19.5 7',
  x: 'M6 6l12 12M18 6L6 18',
  star: 'M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  eyeoff: 'M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c5 0 8.5 4.2 9.5 6-.4.8-1.4 2.2-2.9 3.5M6.5 7.6C4.500 9 3 11 2.500 12c1 1.800 4.500 6 9.500 6 1.300 0 2.500-.3 3.600-.7M9.900 9.900a3 3 0 0 0 4.200 4.200',
  eye: 'M2.5 12C3.500 10.200 7 6 12 6s8.500 4.200 9.500 6c-1 1.800-4.500 6-9.500 6s-8.500-4.200-9.500-6zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  crop: 'M7 3v14h14M3 7h14v14',
  image: 'M4 5h16v14H4zM4 15l4.500-4.500 4 4 3-3L20 16M9 9.500a1 1 0 1 0 0-.01',
  spark: 'M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM18.500 15.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z',
  flame: 'M12 21c3.900 0 6.500-2.600 6.500-6.200 0-3.300-2.300-5-3.300-7.300-.4 1.600-1.400 2.600-2.400 3.100.3-2.600-.8-5.300-3.300-7.100.2 3-1.300 4.700-2.500 6.300C6 11.100 5.500 12.800 5.500 14.800 5.500 18.400 8.100 21 12 21z',
  stop: 'M7 7h10v10H7z',
  play: 'M8 5.500v13l11-6.500z',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  folder: 'M3.500 6.500h6l2 2h9v10h-17z',
  refresh: 'M19.500 12a7.500 7.500 0 1 1-2.200-5.300M19.500 4.500v4h-4',
  right: 'M5 12h14M13 6l6 6-6 6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  chev: 'M9 6l6 6-6 6',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  gear: 'M12 15.200a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400zM19.400 13.500l1.600 1.200-1.800 3.200-1.900-.7a7.400 7.400 0 0 1-1.900 1.100l-.3 2h-3.800l-.3-2a7.400 7.400 0 0 1-1.900-1.100l-1.900.7-1.800-3.200 1.600-1.200a7 7 0 0 1 0-2.200L4.400 9.300l1.800-3.200 1.900.7a7.400 7.400 0 0 1 1.900-1.100l.3-2h3.800l.3 2c.7.3 1.300.7 1.900 1.100l1.900-.7 1.800 3.200-1.600 1.200c.1.700.1 1.500 0 2.200z',
  lock: 'M6.500 11h11v9h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  download: 'M12 4v11M7.500 10.500L12 15l4.500-4.500M5 19.500h14',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.500M12 7.700v.1',
  warn: 'M12 4l9 16H3zM12 10v4.500M12 17.300v.1',
  type: 'M5 7V5h14v2M12 5v14M9.500 19h5',
  phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13',
  external: 'M14 5h5v5M19 5l-8 8M11 7H5v12h12v-6',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  layers: 'M12 4l8.500 4.500L12 13 3.500 8.500zM3.500 12.500L12 17l8.500-4.500M3.500 16.500L12 21l8.500-4.500',
  expand: 'M5 9V5h4M19 9V5h-4M5 15v4h4M19 15v4h-4',
};
const FILLED = new Set(['play', 'stop']);
export function icon(name, { fill = false } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', ICONS[name] || ICONS.info);
  const solid = fill || FILLED.has(name);
  p.setAttribute('fill', solid ? 'currentColor' : 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', solid ? '1' : '1.7');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.append(p);
  return svg;
}

// ---------- server ----------

async function request(method, route, body, { raw = false } = {}) {
  let res;
  try {
    res = await fetch(route, {
      method,
      headers: { 'x-nsd-token': TOKEN, ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error('NS Design is not running. Open it again from its icon, then reload this page.');
  }
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.blob();
  if (!res.ok) {
    const err = new Error((data && data.error) || `Something went wrong (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}
export const api = {
  get: (route) => request('GET', route),
  post: (route, body = {}) => request('POST', route, body),
  put: (route, body) => request('PUT', route, body),
  patch: (route, body) => request('PATCH', route, body),
  del: (route) => request('DELETE', route),
  upload: (id, rel, blob) => request('PUT', `/api/brands/${id}/file?path=${encodeURIComponent(rel)}`, blob, { raw: true }),
  doc: (id, rel, value) => request('PUT', `/api/brands/${id}/doc?path=${encodeURIComponent(rel)}`, value),
};
/** A file inside a brand folder, as a URL the page can show. */
export const bfile = (id, rel, v) => `/b/${id}/${rel}${v ? `?v=${Math.round(v)}` : ''}`;

// ---------- small things ----------

export const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
export const uid = (prefix = '', len = 10) => prefix + Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
export function debounce(fn, ms = 300) {
  let t = 0;
  const wrapped = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  wrapped.flush = (...a) => { clearTimeout(t); return fn(...a); };
  return wrapped;
}
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export function ago(ms) {
  if (!ms) return '';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
export const elapsed = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
  ta.value = text; document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

// ---------- toasts and dialogs ----------

/** A short message at the foot of the window. Pass action: { label, run } for a button on it, such as Undo. */
export function toast(text, { bad = false, ms = 3200, action = null } = {}) {
  const el = h(`div.toast${bad ? '.bad' : ''}${action ? '.with-action' : ''}`, { role: bad ? 'alert' : 'status' }, h('span', text));
  let timer = 0;
  const leave = () => { clearTimeout(timer); el.style.transition = 'opacity 240ms'; el.style.opacity = '0'; setTimeout(() => el.remove(), 260); };
  if (action) el.append(h('button', { onclick: () => { leave(); action.run(); } }, action.label));
  document.getElementById('toasts').append(el);
  const wait = () => { timer = setTimeout(() => (el.matches(':hover') ? wait() : leave()), bad ? ms * 1.8 : ms); };
  wait();
  return leave;
}
export const oops = (err) => toast(err?.message || String(err), { bad: true });

/** A dialog. Returns { el, close }. `foot` may be a function that receives close. */
export function modal({ title, body, foot, wide = false, onclose } = {}) {
  const previous = document.activeElement;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); onclose?.(); previous?.focus?.(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const focusable = [...box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((n) => !n.disabled && n.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0]; const lastEl = focusable.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
  };
  const box = h(`div.modal${wide ? '.wide' : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Dialog' },
    h('div.modal-h', h('h2', title || ''), h('button.btn.quiet.sm.icon', { 'aria-label': 'Close', onclick: () => close() }, icon('x'))),
    h('div.modal-b', typeof body === 'function' ? body(close) : body),
    foot ? h('div.modal-f', typeof foot === 'function' ? foot(close) : foot) : null,
  );
  const back = h('div.modal-back', { onmousedown: (e) => { if (e.target === back) close(); } }, box);
  document.body.append(back);
  document.addEventListener('keydown', onKey);
  setTimeout(() => (box.querySelector('[autofocus]') || box.querySelector('.modal-b input, .modal-b textarea, .modal-f .btn.primary') || box.querySelector('button'))?.focus(), 30);
  return { el: box, close };
}

export function confirmBox({ title, text, yes = 'Yes', danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    modal({
      title, body: h('p.muted', text), onclose: () => { if (!answered) resolve(false); },
      foot: (close) => [
        h('button.btn.quiet', { onclick: () => close() }, 'Cancel'),
        h(`button.btn${danger ? '.danger' : '.primary'}`, { onclick: () => { answered = true; resolve(true); close(); } }, yes),
      ],
    });
  });
}

// ---------- a small, safe Markdown reader (for specs, reviews and DESIGN.md) ----------

function inline(el, text) {
  const re = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > lastIndex) el.append(text.slice(lastIndex, m.index));
    const tok = m[0];
    el.append(tok.startsWith('`') ? h('code', tok.slice(1, -1)) : h('b', tok.slice(2, -2)));
    lastIndex = m.index + tok.length;
  }
  if (lastIndex < text.length) el.append(text.slice(lastIndex));
  return el;
}
export function md(text) {
  const root = h('div.md');
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith('```')) {
      const buf = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) buf.push(lines[i]);
      i++;
      root.append(h('pre', h('code', buf.join('\n'))));
      continue;
    }
    const head = line.match(/^(#{1,4})\s+(.*)$/);
    if (head) { root.append(inline(h(`h${Math.min(head[1].length, 3)}`), head[2])); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const table = h('table', h('thead', h('tr', cells(line).map((c) => inline(h('th'), c)))));
      const body = h('tbody');
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) body.append(h('tr', cells(lines[i]).map((c) => inline(h('td'), c))));
      table.append(body);
      root.append(table);
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const list = h(ordered ? 'ol' : 'ul');
      for (; i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i]); i++) list.append(inline(h('li'), lines[i].replace(/^\s*([-*]|\d+\.)\s+/, '')));
      root.append(list);
      continue;
    }
    if (line.startsWith('>')) {
      const buf = [];
      for (; i < lines.length && lines[i].startsWith('>'); i++) buf.push(lines[i].replace(/^>\s?/, ''));
      root.append(inline(h('blockquote'), buf.join(' ')));
      continue;
    }
    const buf = [];
    for (; i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>|\s*([-*]|\d+\.)\s)/.test(lines[i]); i++) buf.push(lines[i].trim());
    root.append(inline(h('p'), buf.join(' ')));
  }
  return root;
}

/** A sandboxed frame for a page the engine wrote. It can run its own scripts and nothing else. */
export function frame(src, { title = 'Preview', cls = '' } = {}) {
  return h(`iframe${cls ? `.${cls}` : ''}`, { src, title, sandbox: 'allow-scripts allow-forms', loading: 'lazy', referrerpolicy: 'no-referrer' });
}
/** Send live values into a preview frame. */
export const tellFrame = (iframe, msg) => { try { iframe?.contentWindow?.postMessage(msg, '*'); } catch { /* not loaded yet */ } };
