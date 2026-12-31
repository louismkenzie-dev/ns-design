// Step 2. The references as one board, what the engine reads in it, and how to tighten it.
import { h, icon, bfile, plural, ago, fill } from '../lib.js';
import { go, saveBoard, visibleItems, itemByN, busy, boardSig, ai } from '../state.js';
import { head, body, empty, hint, note, refs, next } from '../ui.js';
import { readBoard } from './inspiration.js';

/** A row of words you can add to and remove from. */
export function chipInput(list, { placeholder, onchange, max = 12 }) {
  const row = h('div.chips');
  const input = h('input.input', { placeholder, maxlength: '40', style: { width: '180px', height: '28px', padding: '0 10px', borderRadius: '999px' }, 'aria-label': placeholder });
  const paint = () => fill(row, 
    ...list.map((w, i) => h('span.chip.static', w, h('button.x', { 'aria-label': `Remove ${w}`, onclick: () => { list.splice(i, 1); onchange(); paint(); } }, icon('x')))),
    ...(list.length < max ? [input] : []),
  );
  const commit = () => {
    const v = input.value.trim().replace(/,$/, '');
    if (v && !list.some((w) => w.toLowerCase() === v.toLowerCase())) { list.push(v); onchange(); }
    input.value = ''; paint(); input.focus();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); } else if (e.key === 'Backspace' && !input.value && list.length) { list.pop(); onchange(); paint(); input.focus(); } });
  input.addEventListener('blur', () => { if (input.value.trim()) commit(); });
  paint();
  return row;
}

export default function moodboard({ id, brand, rerender }) {
  const board = brand.board;
  const items = visibleItems();
  const reading = brand.reading;
  const canRead = items.length >= 3;
  const lastRead = (board.iterations || []).at(-1);
  const changed = reading && lastRead?.sig && lastRead.sig !== boardSig();

  // ----- the collage -----
  const ordered = [...items].sort((a, b) => Number(b.star) - Number(a.star) || a.n - b.n);
  const palette = board.palette.length ? board.palette.map((p) => p.hex) : [...new Set(ordered.flatMap((i) => i.palette.slice(0, 2)))].slice(0, 7);
  const cells = ordered.map((item, idx) => {
    // Favourites sit largest, and every cell keeps roughly the shape of its picture so little is cropped away.
    const ratio = item.w / item.h;
    const cls = item.star ? (ratio < 0.8 ? '.w2.h6' : ratio > 1.35 ? '.w4.h4' : '.w3.h5') : ratio > 1.35 ? '.w2.h2' : ratio < 0.62 ? '.h3' : ratio < 0.9 ? '.w2.h4' : '.w2.h3';
    return h(`button.cell${cls}`, {
      style: { backgroundImage: `url("${bfile(id, item.star ? item.view : item.thumb)}")`, animationDelay: `${Math.min(idx * 28, 500)}ms` },
      title: `Reference ${item.n}${item.note ? `: ${item.note}` : ''}`, 'aria-label': `Reference ${item.n}`,
      onclick: () => { sessionStorage.setItem('nsd:select', item.id); go(id, 'inspiration'); },
    }, h('span.num', `#${item.n}`));
  });
  const words = board.words.length ? board.words : (reading?.words || []);
  if (words.length) cells.splice(Math.min(2, cells.length), 0, h('div.words', words.slice(0, 4).join(', ')));
  if (palette.length) cells.splice(Math.min(6, cells.length), 0, h('div.strip', palette.map((c) => h('i', { style: { background: c }, title: c }))));
  const collage = h(`div.collage.${board.canvas}`, cells);

  const tones = h('div.subnav', { role: 'group', 'aria-label': 'Board background' }, ['dark', 'mid', 'light'].map((t) => h(`button${board.canvas === t ? '.on' : ''}`, { onclick: (e) => {
    board.canvas = t; saveBoard();
    collage.classList.remove('dark', 'mid', 'light'); collage.classList.add(t);
    for (const b of e.currentTarget.parentElement.children) b.classList.toggle('on', b === e.currentTarget);
  } }, t[0].toUpperCase() + t.slice(1))));

  // ----- iterate -----
  const sugg = (list, action) => h('div.sugg', list.map((x) => {
    const item = itemByN(x.ref);
    if (!item) return null;
    return h('div.sugg-item', h('div.th', { style: { backgroundImage: `url("${bfile(id, item.thumb)}")` } }), h('div', h('b', `Reference ${item.n}`), h('span', x.why)), action(item));
  }));
  const it = reading?.iteration || {};
  const heart = (it.heart || []).filter((x) => itemByN(x.ref));
  const cut = (it.cut || []).filter((x) => itemByN(x.ref) && !itemByN(x.ref).hidden);

  const kids = [];
  if (!items.length) {
    kids.push(empty({ glyph: 'image', title: 'The board is empty', text: 'Add your inspiration first. The mood board is made from it.', action: h('button.btn.primary', { onclick: () => go(id, 'inspiration') }, 'Go to Inspiration') }));
  } else {
    kids.push(collage);
    kids.push(h('div.two', { style: { marginTop: '20px' } },
      h('div.field', h('span', 'Mood words. Yours, in a few words.'), chipInput(board.words, { placeholder: 'Add a word', onchange: () => saveBoard() })),
      h('div.field', h('span', 'Never. What this brand must not be.'), chipInput(board.never, { placeholder: 'Add a never', onchange: () => saveBoard() })),
    ));
    if (board.palette.length) {
      kids.push(h('div.field', { style: { marginTop: '16px' } }, h('span', 'Colours you kept. Click one to let it go.'), h('div.swatches', board.palette.map((p) => h('button.swatch.kept', { style: { background: p.hex }, title: `${p.hex}${p.from ? `, from reference ${p.from}` : ''}`, 'aria-label': `Remove ${p.hex}`, onclick: () => { board.palette = board.palette.filter((x) => x.hex !== p.hex); saveBoard(); rerender(); } })))));
    }

    if (!reading) {
      kids.push(h('div', { style: { marginTop: '32px' } }, empty({
        glyph: 'spark', title: `Have ${ai()} read the board`,
        text: canRead ? 'It looks at every picture and your notes, then tells you what the board is saying: its light, colour, pace and materials, where it pulls in two directions, and what to cut or add.' : 'Add at least three pictures first. Eight or more gives a much better reading.',
        action: h('button.btn.primary', { disabled: !canRead || busy(), onclick: readBoard }, icon('spark'), 'Read my board'),
      })));
      kids.push(note('read-board'));
    } else {
      if (changed) kids.push(h('div', { style: { marginTop: '20px' } }, hint([`The board has changed since ${ai()} last read it. `, h('b', 'Read it again'), ' so the next steps use the board as it is now.'], { warn: true })));
      kids.push(
        h('div.sec', h('h2', 'What the board is saying'), h('p', lastRead ? `Read ${ago(lastRead.at)}` : '')),
        h('p.headline', reading.headline),
        reading.essences?.length ? h('div.chips', { style: { marginTop: '14px' } }, reading.essences.map((e) => h('span.chip.static', { title: e.why }, e.phrase))) : null,
        h('div.reading', { style: { marginTop: '20px' } }, ['light', 'colour', 'pace', 'materials', 'type', 'mood'].map((f) => {
          const facet = reading.facets?.[f];
          return facet ? h('div', h('h4', f), h('p', facet.summary), refs(facet.refs)) : null;
        })),
      );
      if (reading.tensions?.length || reading.gaps?.length) {
        kids.push(h('div.two', { style: { marginTop: '16px' } },
          h('div.card.pad.stack', h('span.label', 'Where it pulls two ways'), (reading.tensions || []).map((t) => h('div', h('b', { style: { fontWeight: '500' } }, t.title), h('p.muted', { style: { fontSize: '13px' } }, t.detail), refs(t.refs))), reading.tensions?.length ? null : h('p.muted', 'Nothing pulling against anything else.')),
          h('div.card.pad.stack', h('span.label', 'What it does not say yet'), (reading.gaps || []).map((g) => h('div', h('b', { style: { fontWeight: '500' } }, g.title), h('p.muted', { style: { fontSize: '13px' } }, g.detail))), reading.gaps?.length ? null : h('p.muted', 'No obvious gaps.')),
        ));
      }
      kids.push(
        h('div.sec', h('h2', 'Tighten it'), h('p', 'A board says more with less on it. Then read it again.')),
        h('div.three',
          h('div.stack', h('span.label', 'The heart of the board'), heart.length ? sugg(heart, (item) => h(`button.btn.sm${item.star ? '.primary' : ''}`, { onclick: () => { item.star = !item.star; saveBoard({ sheet: true }); rerender(); } }, icon('star', { fill: item.star }), item.star ? 'Favourite' : 'Make favourite')) : h('p.muted', 'Nothing singled out.')),
          h('div.stack', h('span.label', 'Consider cutting'), cut.length ? sugg(cut, (item) => h('button.btn.sm', { onclick: () => { item.hidden = true; saveBoard({ sheet: true }); rerender(); } }, icon('eyeoff'), 'Hide')) : h('p.muted', 'Nothing to cut. Everything is pulling the same way.')),
          h('div.stack', h('span.label', 'Worth adding'), (it.missing || []).length ? h('div.sugg', it.missing.map((m) => h('div.sugg-item', { style: { gridTemplateColumns: '1fr' } }, h('div', h('b', m.what), h('span', m.why))))) : h('p.muted', 'Nothing missing.'), (it.missing || []).length ? h('button.btn.sm', { style: { justifySelf: 'start' }, onclick: () => go(id, 'inspiration') }, icon('plus'), 'Add pictures') : null),
        ),
      );
      if ((board.iterations || []).length > 1) {
        kids.push(h('div.sec', h('h2', 'Readings so far')), h('div.iters', board.iterations.map((x, i) => h('div.iter', h('b', `Reading ${i + 1}`), h('span', `${plural(x.count, 'reference')} · ${ago(x.at)}`), x.headline ? h('span', { style: { maxWidth: '260px' } }, x.headline) : null))));
      }
      kids.push(h('div', { style: { marginTop: '20px' } }, note('read-board')));
      kids.push(h('div.row', { style: { marginTop: '28px' } }, h('div.grow'), next('Next: the character', 'character')));
    }
  }

  return {
    nodes: [
      head({
        step: 'moodboard', title: 'Mood board',
        text: 'Your references as one board. Favourites sit largest. Prune it until it says one thing.',
        acts: [items.length ? tones : null, items.length ? h(`button.btn${reading && !changed ? '' : '.primary'}`, { disabled: !canRead || busy(), onclick: readBoard }, icon('spark'), reading ? 'Read it again' : 'Read my board') : null],
      }),
      body(h('div.mb', kids)),
    ],
  };
}
