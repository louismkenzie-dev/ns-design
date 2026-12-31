// Step 5. The kit of parts: build each one to match your clip, compare, tune with sliders, or let it cook.
import { h, icon, api, oops, toast, modal, debounce, bfile, frame, tellFrame, confirmBox, md, clamp, plural, fill } from '../lib.js';
import { S, go, busy, on, refreshBrand, ai } from '../state.js';
import { head, body, empty, note, ask, cookDialog, roundsView, stackTag } from '../ui.js';
import { startRun } from '../run.js';
import { aliasToVar, aliasOf, resolver, setToken, getToken, isColour, measure, toHex } from '../tokens.js';
import { PART_NAMES } from './inspiration.js';

const local = { brand: null, sel: null, tab: 'preview' };
const KIND = { signature: 'Signature', core: 'Core', support: 'Support' };
const planOf = (brand) => ({ summary: brand.plan?.summary || '', parts: brand.parts.map(({ id, name, kind, why, used_in, clips, notes }) => ({ id, name, kind, why, used_in, clips, notes })) });

export default function parts({ id, brand, sub, rerender }) {
  if (local.brand !== id) Object.assign(local, { brand: id, sel: null, tab: 'preview' });
  const { tokens, board } = brand;
  const list = brand.parts;
  if (sub && list.some((p) => p.id === sub)) { local.sel = sub; }
  if (!list.some((p) => p.id === local.sel)) local.sel = (list.find((p) => !p.status.built) || list[0])?.id || null;
  const part = list.find((p) => p.id === local.sel) || null;
  const working = busy() && S.run?.target?.kind === 'part' ? S.run.target.id : null;
  const savePlan = async () => { try { await api.doc(id, 'components/plan.json', planOf(brand)); } catch (err) { oops(err); } };
  let cleanup = null;

  // ----- nothing planned yet -----
  if (!list.length) {
    return {
      nodes: [
        head({ step: 'parts', title: 'Parts', text: 'The buttons, sliders, switches and cards this brand is made of, each built to look like your own references.' }),
        body(h('div.narrow', empty({
          glyph: 'layers', title: 'Plan the kit',
          text: tokens ? `${ai()} works out which parts this brand needs from its key moments and from what you clipped, and names the one signature part that will carry the brand. You can add, remove and rename before anything is built.` : 'Build the design tokens first. Every part is made from them.',
          action: tokens ? h('button.btn.primary', { disabled: busy(), onclick: () => startRun('kit-plan') }, icon('spark'), 'Plan the kit') : h('button.btn.primary', { onclick: () => go(id, 'system') }, 'Go to Design system'),
        }), note('kit-plan'),
        board.clips.length ? null : h('div', { style: { marginTop: '16px' } }, h('div.hint', icon('crop'), h('div', h('b', 'Clip the parts you love first. '), `In Inspiration, open a picture and drag a box around a button or a slider. A part built from your clip looks like your reference. A part built without one is only ${ai()}'s guess.`))))),
      ],
    };
  }

  const build = (cook) => startRun('component', { part: part.id, ...(cook ? { cook } : {}) });
  const refine = (text, cook) => startRun('component-refine', { part: part.id, ...(text ? { note: text } : {}), ...(cook ? { cook } : {}) });

  // ----- the list -----
  const builtCount = list.filter((p) => p.status.built).length;
  const side = h('div.parts-list', { data: { scroll: 'parts' } },
    h('div.row', { style: { padding: '4px 10px 10px' } }, h('span.label.grow', `${builtCount} of ${list.length} built`)),
    list.map((p) => h(`button.part-row${p.id === local.sel ? '.on' : ''}${p.status.built ? '.built' : ''}${working === p.id ? '.working' : ''}`, {
      'aria-current': p.id === local.sel ? 'true' : null, title: p.why || '',
      onclick: () => { local.sel = p.id; local.tab = 'preview'; rerender(); },
    }, h('span.st'), h('b', p.name), h(`span.k${p.kind === 'signature' ? '.sig' : ''}`, p.kind === 'signature' ? 'Signature' : (p.clips?.length ? 'Clip' : '')))),
    h('div.stack', { style: { padding: '14px 6px 0', gap: '6px' } },
      h('button.btn.sm', { onclick: addPart }, icon('plus'), 'Add a part'),
      h('button.btn.sm.quiet', { disabled: busy(), title: `Have ${ai()} look at the plan again. Built parts are kept.`, onclick: () => startRun('kit-plan') }, icon('refresh'), 'Plan again'),
    ),
    h('div', { style: { padding: '14px 6px 0' } }, note('kit-plan')),
  );

  // ----- references for this part -----
  const visible = new Set(board.items.filter((i) => !i.hidden).map((i) => i.id));
  const myClips = board.clips.filter((c) => visible.has(c.itemId) && (part.clips || []).includes(c.id));
  function chooseClips() {
    const all = board.clips.filter((c) => visible.has(c.itemId));
    const picked = new Set(part.clips || []);
    const grid = h('div.clips', { style: { gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' } });
    const paint = () => fill(grid, ...all.map((c) => h('button.clip', { 'aria-pressed': String(picked.has(c.id)), style: { outline: picked.has(c.id) ? '2px solid var(--mint)' : 'none', outlineOffset: '1px' }, onclick: () => { if (picked.has(c.id)) picked.delete(c.id); else picked.add(c.id); paint(); } }, h('img', { src: bfile(id, c.file), alt: c.part }), h('span', c.part))));
    paint();
    modal({
      title: `References for the ${part.name}`, wide: true,
      body: all.length ? [h('p.muted', 'Choose the clips this part should look like. More than one is fine: say in the note below the build which matters most.'), grid]
        : [h('p.muted', 'You have not clipped any parts yet. In Inspiration, open a picture and drag a box around the part you want.')],
      foot: (close) => [
        h('button.btn.quiet', { onclick: () => { close(); go(id, 'inspiration'); } }, icon('crop'), 'Clip a new one'),
        h('div.grow'),
        h('button.btn.quiet', { onclick: () => close() }, 'Cancel'),
        all.length ? h('button.btn.primary', { onclick: async () => { part.clips = [...picked]; await savePlan(); close(); rerender(); } }, 'Use these') : null,
      ],
    });
  }
  function addPart() {
    let kind = 'core';
    const name = h('input.input', { placeholder: 'Slider', maxlength: '40', autofocus: true, 'aria-label': 'Name of the part' });
    const why = h('input.input', { placeholder: 'Where it is used and what it does (optional)', maxlength: '200', 'aria-label': 'What it is for' });
    const quick = h('div.chips', PART_NAMES.filter((n) => !list.some((p) => p.name.toLowerCase() === n.toLowerCase())).slice(0, 8).map((n) => h('button.chip', { onclick: () => { name.value = n; name.focus(); } }, n)));
    const kinds = h('div.chips');
    const paint = () => fill(kinds, ...Object.entries(KIND).map(([k, label]) => h(`button.chip${kind === k ? '.on' : ''}`, { onclick: () => { kind = k; paint(); } }, label)));
    paint();
    modal({
      title: 'Add a part',
      body: [h('label.field', h('span', 'Name'), name), quick, h('label.field', h('span', 'What it is for'), why), h('div.field', h('span', 'How important'), kinds), h('p.faint', { style: { fontSize: '12.5px' } }, 'Signature means the one part people will remember the brand by. Most brands have one.')],
      foot: (close) => [h('button.btn.quiet', { onclick: () => close() }, 'Cancel'), h('button.btn.primary', { onclick: async () => {
        const n = name.value.trim(); if (!n) { name.focus(); return; }
        const slug = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'part';
        if (list.some((p) => p.id === slug)) { toast('There is already a part with that name.', { bad: true }); return; }
        const auto = board.clips.filter((c) => c.part.toLowerCase() === n.toLowerCase()).map((c) => c.id);
        brand.parts.push({ id: slug, name: n, kind, why: why.value.trim(), used_in: [], clips: auto, notes: '', status: { built: false, stack: 'html' } });
        await savePlan(); local.sel = slug; close(); await refreshBrand();
      } }, 'Add')],
    });
  }

  // ----- the middle: reference beside the built part -----
  const st = part.status;
  const src = () => bfile(id, `components/${part.id}/index.html`, Date.now());
  const built = st.built ? frame(bfile(id, `components/${part.id}/index.html`, st.updatedAt), { title: `${part.name}, as built` }) : null;
  const tabs = st.built ? h('div.subnav', [['preview', 'Preview'], part.spec ? ['spec', 'Spec'] : null, part.review ? ['review', 'Review'] : null, part.rounds ? ['rounds', 'Rounds'] : null].filter(Boolean).map(([k, label]) => h(`button${local.tab === k ? '.on' : ''}`, { onclick: () => { local.tab = k; rerender(); } }, label))) : null;
  if (!['preview', 'spec', 'review', 'rounds'].includes(local.tab) || (local.tab !== 'preview' && !part[local.tab])) local.tab = 'preview';

  const refPane = h('div.ref-pane',
    h('div.pane-h', 'Your reference', h('div.grow'), h('button.btn.quiet.sm', { style: { textTransform: 'none', letterSpacing: '0', fontFamily: 'var(--sans)' }, onclick: chooseClips }, myClips.length ? 'Change' : 'Choose')),
    h('div.ref-scroll', { data: { scroll: 'refs' } },
      myClips.length ? myClips.map((c) => {
        const item = board.items.find((i) => i.id === c.itemId);
        return h('figure', h('img', { src: bfile(id, c.file), alt: `Clip of the ${c.part}` }), h('figcaption', `${c.part}, from reference ${item?.n ?? '?'}`, c.note ? `. ${c.note}` : ''));
      }) : h('div.stack', { style: { padding: '8px 4px', color: 'var(--muted)', fontSize: '13px' } },
        h('p', `No reference chosen. ${ai()} will design this part from the tokens and the take you picked, so it stays in the family.`),
        h('p', 'For a part that looks like something you have seen, clip that thing in Inspiration and choose it here.'),
        h('button.btn.sm', { style: { justifySelf: 'start' }, onclick: chooseClips }, icon('crop'), 'Choose a reference')),
    ),
  );
  let builtBody;
  if (!st.built) {
    builtBody = h('div', { style: { flex: '1', display: 'grid', placeItems: 'center', padding: '24px' } }, h('div.stack', { style: { justifyItems: 'center', textAlign: 'center', maxWidth: '46ch', gap: '14px' } },
      h('h3', { style: { fontSize: '18px', fontWeight: '550', color: 'var(--pale)' } }, working === part.id ? `Building the ${part.name}` : `The ${part.name} is not built yet`),
      part.why ? h('p.muted', part.why) : null,
      working === part.id ? h('p.muted', 'It will appear here as soon as there is something to see.') : h('div.row.wrap', { style: { justifyContent: 'center' } },
        h('button.btn.primary', { disabled: busy(), onclick: () => build() }, icon('spark'), 'Build it'),
        h('button.btn', { disabled: busy() || !myClips.length, title: myClips.length ? 'Build, compare and fix in a loop until it matches' : 'Cooking needs a reference to match. Choose a clip first.', onclick: () => cookDialog({ what: part.name, onstart: build }) }, icon('flame'), 'Let it cook'),
      ),
      S.app.sources.stack === 'react' ? h('p.faint', { style: { fontSize: '12.5px' } }, 'It will be built on shadcn/ui', S.app.sources.list.find((x) => x.id === 'animate')?.on ? ', with Animate UI for motion.' : '.') : null,
    ));
  } else if (local.tab === 'preview') builtBody = built;
  else if (local.tab === 'rounds') builtBody = h('div', { style: { flex: '1', overflow: 'auto', padding: '16px' }, data: { scroll: 'doc' } }, roundsView(part.rounds) || md(part.rounds));
  else builtBody = h('div', { style: { flex: '1', overflow: 'auto', padding: '20px 24px', maxWidth: '760px' }, data: { scroll: 'doc' } }, md(part[local.tab]));

  const main = h('div.part-main',
    h('div.part-head',
      h('h2', part.name), h(`span.tag${part.kind === 'signature' ? '.mint' : ''}`, KIND[part.kind] || part.kind), st.built ? stackTag(st.stack) : null, st.cooked ? h('span.tag', { title: 'This part has been through the cook loop' }, 'Cooked') : null,
      h('div.acts', tabs,
        st.built ? h('button.btn.sm.quiet.icon', { title: 'Open the demo page full size', 'aria-label': 'Open full size', onclick: () => fullSize(id, part) }, icon('expand')) : null,
        h('button.btn.sm.quiet.icon', { title: 'Remove this part', 'aria-label': 'Remove this part', onclick: async () => {
          if (!(await confirmBox({ title: `Remove the ${part.name}?`, text: 'It leaves the kit. Anything built for it is moved to the brand\'s trash folder.', yes: 'Remove', danger: true }))) return;
          try { await api.del(`/api/brands/${id}/part?id=${encodeURIComponent(part.id)}`); local.sel = null; await refreshBrand(); } catch (err) { oops(err); }
        } }, icon('trash')),
      ),
    ),
    h('div.compare', refPane, h('div.built-pane', h('div.pane-h', st.built ? 'As built' : 'Not built yet'), builtBody)),
    h('div', { style: { padding: '0 16px', borderTop: '1px solid var(--line)' } }, noteRow(part)),
    st.built ? ask({
      placeholder: 'What should change? "Thicker track." "Softer glow." "Corners like the clip."', button: 'Refine', required: true,
      onsend: (text, done) => { done(); refine(text); },
      extra: h('button.btn', { disabled: busy(), title: 'Keep comparing and fixing until it matches the reference', onclick: () => cookDialog({ what: part.name, onstart: (cook) => refine('', cook) }) }, icon('flame'), 'Let it cook'),
    }) : null,
  );

  // ----- the right: sliders -----
  const dials = tokens?.component?.[part.id];
  const hasDials = st.built && dials && Object.keys(dials).length;
  const tunePane = hasDials ? tune({ id, part, tokens, base: brand.tokensBase, iframe: () => (local.tab === 'preview' ? built : null) }) : null;

  const off = on((what, file) => {
    if (what === 'file' && built && typeof file === 'string' && file.startsWith(`components/${part.id}/`)) built.src = src();
  });
  cleanup = off;

  const done = builtCount === list.length;
  return {
    nodes: [
      head({
        step: 'parts', title: 'Parts',
        text: 'Each part is built to match your clip, shown beside it, and tuned until it is right. The sliders change it live.',
        acts: [done ? h('button.btn', { onclick: () => go(id, 'screens') }, 'Next: screens', icon('right')) : null],
      }),
      h('div.stage-body.flush', h(`div.parts-wrap${tunePane ? '' : '.notune'}`, side, main, tunePane)),
    ],
    cleanup,
  };
}

function noteRow(part) {
  const n = note(`part:${part.id}`);
  return n ? h('div', { style: { padding: '12px 0' } }, n) : null;
}

function fullSize(id, part) {
  const key = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { el.remove(); document.removeEventListener('keydown', key); };
  const el = h('div.viewer', { role: 'dialog', 'aria-label': part.name }, h('div.bar', h('b', part.name), h('span.muted', 'Every state, and the part in use'), h('div.acts', h('button.btn.sm', { onclick: close }, icon('x'), 'Close'))), frame(bfile(id, `components/${part.id}/index.html`, Date.now()), { title: part.name }));
  document.addEventListener('keydown', key);
  document.body.append(el);
}

// ---------- the sliders ----------

const pretty = (key) => key.replace(/-/g, ' ').replace(/\bpad\b/, 'padding').replace(/\bx\b/, 'sideways').replace(/\by\b/, 'up and down');

function tune({ id, part, tokens, base, iframe }) {
  const dials = tokens.component[part.id];
  let resolve = resolver(tokens);
  const status = h('span.elapsed');
  const save = debounce(async () => {
    status.textContent = 'Saving';
    try { await api.doc(id, 'tokens/tokens.json', tokens); status.textContent = 'Saved'; } catch (err) { status.textContent = 'Not saved'; toast(err.message, { bad: true }); }
  }, 400);
  const changed = () => base?.component?.[part.id] && JSON.stringify(base.component[part.id]) !== JSON.stringify(tokens.component[part.id]);
  const undo = h('button.btn.quiet.sm', { hidden: !changed(), onclick: async () => { try { await save.flush(); await api.post(`/api/brands/${id}/tokens-reset`, { part: part.id }); await refreshBrand(); toast(`Back to how ${ai()} built it.`); } catch (err) { oops(err); } } }, icon('refresh'), 'Undo my changes');

  const set = (key, value) => {
    setToken(tokens, ['component', part.id, key], value);
    resolve = resolver(tokens);
    tellFrame(iframe(), { type: 'nsd:vars', vars: { [`--${part.id}-${key}`]: aliasToVar(value) } });
    undo.hidden = !changed();
    save();
  };
  const linkButtons = (group, key, current, onpick) => {
    const entries = Object.keys(tokens[group] || {});
    if (!entries.length) return null;
    return h('div.links', entries.map((k) => h(`button.txt${aliasOf(current()) === `${group}.${k}` ? '.on' : ''}`, { title: `Link to ${group}.${k} (${resolve(`{${group}.${k}}`)})`, onclick: () => onpick(`{${group}.${k}}`) }, k)));
  };

  const dial = (key) => {
    const box = h('div.dial');
    const paint = () => {
      const raw = String(getToken(tokens, ['component', part.id, key]) ?? '');
      const val = resolve(raw);
      const alias = aliasOf(raw);
      const top = h('div.top', h('b', pretty(key)), h('code', { title: raw }, alias ? `${alias.split('.').slice(1).join('.')} · ${val}` : val.length > 22 ? `${val.slice(0, 20)}…` : val));
      const m = measure(val);
      if (isColour(val)) {
        const custom = h('input', { type: 'color', value: toHex(val), 'aria-label': `Pick a colour for ${pretty(key)}`, style: { position: 'absolute', inset: '0', opacity: '0', width: '100%', height: '100%', cursor: 'pointer' } });
        custom.addEventListener('input', () => { set(key, custom.value); top.querySelector('code').textContent = custom.value; });
        custom.addEventListener('change', paint);
        fill(box, top, h('div.links',
          Object.keys(tokens.color || {}).map((k) => h(`button${alias === `color.${k}` ? '.on' : ''}`, { style: { background: resolve(`{color.${k}}`) }, title: `${k} (${resolve(`{color.${k}}`)})`, 'aria-label': `Use the ${k} colour`, onclick: () => { set(key, `{color.${k}}`); paint(); } })),
          h('span', { style: { position: 'relative', width: '20px', height: '20px', borderRadius: '5px', background: 'conic-gradient(#f66, #fd6, #6f8, #6cf, #a7f, #f66)', display: 'inline-block' }, title: 'Any colour' }, custom),
        ));
      } else if (m && ['px', 'ms', '', '%', 'rem', 'em'].includes(m.unit)) {
        const k = key.toLowerCase();
        let max; let step = 1;
        if (m.unit === 'ms') { max = Math.max(800, m.n * 2); step = 10; }
        else if (m.unit === '%') max = 100;
        else if (m.unit === '' && m.n <= 1 && !/weight/.test(k)) { max = 1; step = 0.01; }
        else if (/weight/.test(k)) { max = 900; step = 50; }
        else if (m.unit === 'rem' || m.unit === 'em') { max = Math.max(4, m.n * 2); step = 0.05; }
        else if (/radius|corner/.test(k)) max = Math.max(48, Math.min(m.n, 64) * 1.5);
        else if (/border|stroke|hairline|line-w/.test(k)) { max = 8; step = 0.5; }
        else if (/pad|gap|inset|space|margin/.test(k)) max = Math.max(48, m.n * 2);
        else if (/blur|lift|glow|shadow|offset|spread|elev/.test(k)) max = Math.max(40, m.n * 2.5);
        else max = Math.max(96, m.n * 2);
        const shown = clamp(m.n, 0, max);
        const range = h('input', { type: 'range', min: /weight/.test(k) ? '100' : '0', max: String(max), step: String(step), value: String(shown), 'aria-label': pretty(key), style: { '--p': `${(shown / max) * 100}%` } });
        range.addEventListener('input', () => {
          const n = Number(range.value);
          range.style.setProperty('--p', `${(n / max) * 100}%`);
          const value = `${n}${m.unit}`;
          set(key, value);
          top.querySelector('code').textContent = value;
          for (const b of box.querySelectorAll('.links .on')) b.classList.remove('on');
        });
        const links = /radius|corner/.test(k) ? linkButtons('radius', key, () => String(getToken(tokens, ['component', part.id, key])), (v) => { set(key, v); paint(); })
          : /pad|gap|inset|space|margin/.test(k) ? linkButtons('space', key, () => String(getToken(tokens, ['component', part.id, key])), (v) => { set(key, v); paint(); })
            : /height|size/.test(k) && m.unit === 'px' ? linkButtons('size', key, () => String(getToken(tokens, ['component', part.id, key])), (v) => { set(key, v); paint(); }) : null;
        fill(box, top, range, links);
      } else {
        const input = h('input.input', { value: raw, spellcheck: 'false', 'aria-label': pretty(key), style: { font: '400 11.5px/1.3 var(--mono)', padding: '6px 8px' } });
        input.addEventListener('change', () => { if (input.value.trim()) { set(key, input.value.trim()); paint(); } });
        fill(box, top, input);
      }
    };
    paint();
    return box;
  };

  return h('aside.tune', { 'aria-label': `Tune the ${part.name}`, data: { scroll: 'tune' } },
    h('div.row', h('h3.grow', icon('sliders'), 'Tune it'), status),
    h('p.faint', { style: { fontSize: '12.5px', marginTop: '-8px' } }, `Drag and watch it change. Your settings are kept when ${ai()} refines the part.`),
    Object.keys(dials).map(dial),
    h('div.row', undo),
    h('p.faint', { style: { fontSize: '12px' } }, `${plural(Object.keys(dials).length, 'dial')}. Need one that is not here? Ask in the box under the part: "give me a slider for the glow".`),
  );
}
