// Pieces several screens share.
import { h, icon, ago, modal, bfile, clamp, fill } from './lib.js';
import { S, go, itemByN, noteFor, busy, ai, STEPS } from './state.js';

/** The heading of a step. */
export function head({ step, title, text, acts }) {
  const n = STEPS.findIndex((s) => s.id === step) + 1;
  return h('header.stage-head',
    h('div', n ? h('div.eyebrow', `Step ${n} of ${STEPS.length}`) : null, h('h1', title), text ? h('p', text) : null),
    acts ? h('div.acts', acts) : null,
  );
}

export const body = (kids, { flush = false, cls = '', key = 'body' } = {}) => h(`div.stage-body${flush ? '.flush' : ''}`, { data: { scroll: key }, class: cls }, kids);

export function empty({ glyph = 'spark', title, text, action }) {
  return h('div.empty', h('div.glyph', icon(glyph)), h('h3', title), text ? h('p', text) : null, action || null);
}

export const hint = (kids, { warn = false, glyph } = {}) => h(`div.hint${warn ? '.warn' : ''}`, icon(glyph || (warn ? 'warn' : 'info')), h('div', kids));

/** The last note for a step, from whoever did it, with anything the app's checks found. */
export function note(key, { always = false } = {}) {
  const n = noteFor(key);
  if (!n || (!n.text && !n.problems?.length)) return always ? h('div') : null;
  const partial = n.status && n.status !== 'done';
  return h(`div.note${partial ? '.partial' : ''}`,
    h('div.who', n.by === 'codex' ? 'Codex' : n.by === 'claude' || !n.by ? 'Claude' : ai(), h('span', ago(n.at))),
    n.text ? h('div', n.text) : null,
    n.problems?.length ? h('ul', n.problems.map((p) => h('li', p))) : null,
  );
}

/** Little numbered chips that point back at references on the board. */
export function refs(list) {
  const nums = [...new Set((Array.isArray(list) ? list : [list]).map(Number).filter(Boolean))];
  if (!nums.length) return null;
  return h('span.refs', nums.map((n) => refChip(n)));
}
export function refChip(n) {
  const item = itemByN(n);
  return h('button.ref', {
    title: item ? `Reference ${n}. Click to open it.` : `Reference ${n} is no longer on the board.`,
    style: { cursor: item ? 'pointer' : 'default' },
    onclick: () => { if (item) { sessionStorage.setItem('nsd:select', item.id); go(S.brand.brand.id, 'inspiration'); } },
    onmouseenter: (e) => item && peek(e.currentTarget, item),
    onmouseleave: unpeek, onfocus: (e) => item && peek(e.currentTarget, item), onblur: unpeek,
  }, `#${n}`);
}
let peekEl = null;
function peek(anchor, item) {
  unpeek();
  const r = anchor.getBoundingClientRect();
  peekEl = h('div', { style: { position: 'fixed', zIndex: '95', left: `${clamp(r.left - 60, 8, innerWidth - 176)}px`, top: `${r.top > 190 ? r.top - 178 : r.bottom + 8}px`, width: '168px', height: '168px', borderRadius: '10px', overflow: 'hidden', background: `#151616 center/cover url("${bfile(S.brand.brand.id, item.thumb)}")`, boxShadow: '0 16px 40px rgba(0,0,0,.6), 0 0 0 1px rgba(120,255,181,.2)', pointerEvents: 'none', animation: 'pop 160ms both' } });
  document.body.append(peekEl);
}
function unpeek() { peekEl?.remove(); peekEl = null; }

/** A box for saying what to change, with its button. */
export function ask({ placeholder, button = `Ask ${ai()}`, glyph = 'spark', onsend, extra, required = true, value = '' }) {
  const ta = h('textarea.input', { placeholder, rows: '1', 'aria-label': placeholder });
  ta.value = value;
  const send = () => {
    const text = ta.value.trim();
    if (required && !text) { ta.focus(); return; }
    onsend(text, () => { ta.value = ''; ta.style.height = ''; });
  };
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } });
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight + 2, 168)}px`; });
  const btn = h('button.btn.primary', { disabled: busy(), onclick: send, title: 'Command and Return also sends' }, icon(glyph), button);
  return h('div.part-foot', ta, h('div.row', extra || null, btn));
}

/** "Let it cook": choose how close and how long, then go. */
export function cookDialog({ what, onstart }) {
  const src = S.app.sources.list.find((s) => s.id === 'cook');
  let bar = 92; let minutes = 45;
  const barOut = h('code', '92');
  const say = h('p.muted');
  const describe = () => { say.textContent = bar >= 96 ? 'Very strict. Expect many rounds and use the long setting.' : bar >= 90 ? 'Close enough that side by side you have to look for the difference.' : 'A good likeness. Quicker.'; };
  describe();
  const times = [[20, 'About 20 minutes'], [45, 'About 45 minutes'], [90, 'Up to an hour and a half'], [180, 'Up to three hours']];
  const timeRow = h('div.chips');
  const paintTimes = () => fill(timeRow, ...times.map(([m, label]) => h(`button.chip${m === minutes ? '.on' : ''}`, { onclick: () => { minutes = m; paintTimes(); } }, label)));
  paintTimes();
  const range = h('input', { type: 'range', min: '80', max: '98', step: '1', value: '92', 'aria-label': 'How close it must get, out of 100', style: { '--p': '66.6%' } });
  range.addEventListener('input', () => { bar = Number(range.value); barOut.textContent = String(bar); range.style.setProperty('--p', `${((bar - 80) / 18) * 100}%`); describe(); });
  modal({
    title: `Let it cook: ${what}`,
    body: [
      h('p.muted', `${ai()} builds it, photographs it, puts the picture beside your reference and has a fresh pair of eyes score the match. Then it fixes the weakest thing and goes again, until every score reaches the bar or the time runs out.`),
      h('div.dial', h('div.top', h('b', 'The bar'), barOut), range, say),
      h('div.field', h('span', 'Time to spend'), timeRow),
      src && !src.on ? h('div.hint.warn', icon('warn'), h('div', 'Cook is switched off in Settings, Sources. It will still run, using NS Design\'s own version of the loop.')) : null,
      h('p.faint', { style: { fontSize: '12.5px' } }, `This uses much more of your ${ai()} allowance than a normal build. You can stop it at any time and keep what it has made.`),
    ],
    foot: (close) => [
      h('button.btn.quiet', { onclick: () => close() }, 'Cancel'),
      h('button.btn.primary', { onclick: () => { close(); onstart({ bar, minutes }); } }, icon('flame'), 'Start cooking'),
    ],
  });
}

/** The rounds table Cook leaves behind, as a compact scoreboard. */
export function roundsView(text) {
  const rows = String(text || '').split('\n').filter((l) => /^\s*\|\s*\d+\s*\|/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
  if (!rows.length) return null;
  const names = ['Silhouette', 'Light', 'Colour', 'Type', 'Spacing', 'Detail'];
  return h('div.stack', rows.map((r) => {
    const scores = r.slice(1, 7).map(Number);
    const low = Math.min(...scores.filter((n) => Number.isFinite(n)));
    return h('div.note',
      h('div.who', `Round ${r[0]}`, h('span', Number.isFinite(low) ? `lowest ${low}` : '')),
      h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px', margin: '4px 0 8px' } }, scores.map((s, i) => h('div', { title: names[i] },
        h('div', { style: { height: '4px', borderRadius: '2px', background: 'rgba(255,255,255,.1)', overflow: 'hidden' } }, h('i', { style: { display: 'block', height: '100%', width: `${clamp(s, 0, 100)}%`, background: s >= 90 ? 'var(--mint)' : s >= 75 ? 'var(--warn)' : 'var(--danger)' } })),
        h('div.faint', { style: { font: '500 9.5px/1.6 var(--mono)', letterSpacing: '.04em' } }, `${names[i].slice(0, 5)} ${Number.isFinite(s) ? s : ''}`),
      ))),
      r[8] ? h('div.muted', { style: { fontSize: '12.5px' } }, r[8]) : null,
    );
  }));
}

/** A button that moves on to the next step. */
export const next = (label, step, sub) => h('button.btn', { onclick: () => go(S.brand.brand.id, step, sub) }, label, icon('right'));

/** One line that says which source a thing was built with. */
export const stackTag = (stack) => (stack === 'react' ? h('span.tag.mint', { title: 'Built on shadcn/ui, with Animate UI for motion' }, 'shadcn/ui') : h('span.tag', { title: 'Built as plain HTML and CSS' }, 'HTML'));
