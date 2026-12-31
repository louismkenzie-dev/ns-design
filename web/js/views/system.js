// Step 4. The board as a design system: pull what you want from it, see three takes, then the tokens.
import { h, add, icon, api, oops, toast, debounce, bfile, frame, tellFrame, confirmBox, fill } from '../lib.js';
import { S, go, busy, itemByN, on, refreshBrand, ai } from '../state.js';
import { head, body, empty, hint, note, refs, refChip, ask } from '../ui.js';
import { startRun } from '../run.js';
import { aliasToVar, resolver, setToken, isColour, isHex6, toHex, contrast } from '../tokens.js';

const local = { brand: null, viewer: null, open: new Set(['color', 'palette']) };
const TIER = { classic: 'Classic', stretch: 'Stretch', experiment: 'Experiment' };

// ---------- typefaces need their files loaded before they can be shown ----------

function loadFaces(id, brand) {
  for (const old of document.querySelectorAll('link[data-nsd-face]')) old.remove();
  const sheets = new Set();
  if (brand.fonts?.length) sheets.add(bfile(id, 'fonts/fonts.css', brand.fontsUpdatedAt));
  for (const t of brand.pull?.typefaces || []) if (/^https:\/\/(fonts\.googleapis\.com|api\.fontshare\.com)\//.test(t.url || '')) sheets.add(t.url);
  for (const href of sheets) document.head.append(h('link', { rel: 'stylesheet', href, data: { nsdFace: '1' } }));
}

// ---------- little drawings for the choices ----------

const glyph = {
  shape: (v) => h('span.shape-demo', { style: { borderRadius: { sharp: '0', soft: '6px', round: '12px', pill: '999px' }[v] } }),
  material: (v) => h('span', { style: { width: '44px', height: '28px', borderRadius: '6px', display: 'block', ...({
    flat: { background: 'currentColor', opacity: '.55' },
    depth: { background: 'linear-gradient(rgba(255,255,255,.5), rgba(255,255,255,.15))', boxShadow: '0 6px 10px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.6)' },
    glass: { background: 'rgba(255,255,255,.12)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.4)', backdropFilter: 'blur(4px)' },
    grain: { background: 'repeating-conic-gradient(rgba(255,255,255,.34) 0% 25%, rgba(255,255,255,.14) 0% 50%) 0 0 / 3px 3px' },
    metal: { background: 'linear-gradient(100deg, #6e6e6e, #f0f0f0 30%, #8a8a8a 55%, #e2e2e2 75%, #6a6a6a)' },
    paper: { background: '#e9e4da', boxShadow: '2px 2px 0 rgba(0,0,0,.25)' },
  }[v] || {}) } }),
  density: (v) => h('span', { style: { display: 'grid', gap: { airy: '8px', balanced: '5px', dense: '2px' }[v], width: '40px' } }, [0, 1, 2].map(() => h('i', { style: { height: '3px', borderRadius: '2px', background: 'currentColor', opacity: '.7' } }))),
  tempo: (v) => h('span', { style: { font: '500 11px/1 var(--mono)' } }, { calm: '420 ms', measured: '240 ms', quick: '120 ms' }[v]),
  contrast: (v) => h('span', { style: { width: '44px', height: '28px', borderRadius: '6px', background: '#101211', display: 'grid', placeItems: 'center', color: { low: '#5d6662', medium: '#a9b5b0', high: '#ffffff' }[v], font: '600 13px/1 var(--sans)' } }, 'Aa'),
};
const MEANS = {
  shape: { sharp: 'Square corners', soft: 'A slight curve', round: 'Clearly rounded', pill: 'Fully rounded' },
  material: { flat: 'Flat colour', depth: 'Lit, with shadow', glass: 'See-through blur', grain: 'Fine texture', metal: 'Brushed sheen', paper: 'Matte, printed' },
  density: { airy: 'Lots of room', balanced: 'In between', dense: 'Compact' },
  tempo: { calm: 'Slow, settled', measured: 'Brisk, even', quick: 'Snappy' },
  contrast: { low: 'Soft, tonal', medium: 'Clear', high: 'Stark' },
};

export default function system({ id, brand, sub, rerender }) {
  if (local.brand !== id) Object.assign(local, { brand: id, viewer: null, open: new Set(['color', 'palette']) });
  const tab = ['pull', 'takes', 'tokens'].includes(sub) ? sub : (brand.tokens ? 'tokens' : brand.directions.length ? 'takes' : 'pull');
  const opts = S.app.options;
  const { pull, reading, directions, chosen, tokens } = brand;
  const chosenTake = directions.find((d) => d.id === chosen?.id) || null;
  let cleanup = null;
  let mounted = null;
  let flush = false;
  const kids = [];

  const tabs = h('div.subnav', { role: 'tablist' }, [['pull', 'From your board'], ['takes', 'Three takes'], ['tokens', 'Tokens']].map(([k, label]) => h(`button${tab === k ? '.on' : ''}`, { role: 'tab', 'aria-selected': String(tab === k), onclick: () => go(id, 'system', k) }, label)));
  const designTakes = async (noteText = '') => { go(id, 'system', 'takes'); await startRun('takes', noteText ? { note: noteText } : {}); };
  const buildTokens = async (from) => { go(id, 'system', 'tokens'); await startRun('tokens', from ? { from } : {}); };

  // =====================================================================================
  if (tab === 'pull') {
    if (!pull) {
      kids.push(empty({ glyph: 'layers', title: 'Your board, as a design system', text: `Once ${ai()} has read the board, everything it found is laid out here: the colours, typefaces that suit it, its shapes and materials. You keep what you want and that becomes the system.`, action: h('button.btn.primary', { onclick: () => go(id, 'moodboard') }, 'Go to the mood board') }));
    } else {
      loadFaces(id, brand);
      cleanup = () => { for (const l of document.querySelectorAll('link[data-nsd-face]')) l.remove(); };
      pull.colours ||= []; pull.typefaces ||= [];
      const save = debounce(() => api.doc(id, 'system/pull.json', pull).catch(oops), 350);

      // Colours kept on the board in step 1 belong here too.
      for (const p of brand.board.palette) {
        if (!pull.colours.some((c) => c.hex.toLowerCase() === p.hex.toLowerCase())) { pull.colours.push({ hex: p.hex.toLowerCase(), name: p.name || '', job: 'support', ref: p.from || null, why: 'You kept this on the board.', keep: true, by: 'you' }); save(); }
      }

      // ----- colours -----
      const grid = h('div.colour-grid');
      const tally = h('p.why');
      const paintColours = () => {
        const kept = pull.colours.filter((c) => c.keep);
        const accents = kept.filter((c) => c.job === 'accent').length;
        tally.textContent = `${kept.length} kept. ${accents > 1 ? `${accents} accents: strong brands usually have one, used only for the main action.` : accents === 1 ? 'One accent, which is how it should be.' : 'No accent yet: choose the one colour that marks the main action.'}`;
        tally.style.color = accents > 1 || accents === 0 ? 'var(--warn)' : '';
        fill(grid, ...pull.colours.map((c) => {
          const job = h('select', { 'aria-label': `What ${c.name || c.hex} is for` }, opts.JOBS.map((j) => h('option', { value: j, selected: c.job === j }, j)));
          job.addEventListener('change', () => { c.job = job.value; c.by = 'you'; save(); paintColours(); });
          return h(`div.colour${c.keep ? '.on' : '.off'}`,
            h('button.chipc', { style: { background: c.hex }, 'aria-pressed': String(!!c.keep), 'aria-label': `${c.keep ? 'Drop' : 'Keep'} ${c.name || c.hex}`, title: c.why || '', onclick: () => { c.keep = !c.keep; save(); paintColours(); } }, h('span.tickc', icon('check'))),
            h('div.info', h('div.row', { style: { gap: '6px' } }, h('b.grow', c.name || 'Unnamed'), c.ref ? refChip(c.ref) : null), h('code', c.hex), job),
          );
        }), addColour());
      };
      const addColour = () => {
        const pick = h('input', { type: 'color', value: '#78ffb5', 'aria-label': 'Add a colour of your own', style: { position: 'absolute', inset: '0', width: '100%', height: '100%', opacity: '0', cursor: 'pointer' } });
        pick.addEventListener('change', () => { if (!pull.colours.some((c) => c.hex === pick.value.toLowerCase())) { pull.colours.push({ hex: pick.value.toLowerCase(), name: 'Yours', job: 'support', ref: null, why: '', keep: true, by: 'you' }); save(); paintColours(); } });
        return h('div.colour', { style: { borderStyle: 'dashed', placeItems: 'center', minHeight: '132px', position: 'relative', color: 'var(--muted)' } }, h('div.stack', { style: { justifyItems: 'center', gap: '6px', fontSize: '12.5px' } }, icon('plus'), 'Add your own'), pick);
      };
      paintColours();

      // ----- typefaces -----
      const faces = h('div.faces');
      const sample = brand.brief?.essence || brand.brand.name;
      const paintFaces = () => fill(faces, ...pull.typefaces.map((t) => {
        const use = h('select.input', { style: { padding: '5px 26px 5px 8px', fontSize: '12.5px', width: 'auto' }, 'aria-label': `Where ${t.family} is used` }, [['', `Let ${ai()} decide`], ['display', 'Headlines'], ['text', 'Reading text'], ['both', 'Everything']].map(([v, l]) => h('option', { value: v, selected: (t.use || '') === v }, l)));
        use.addEventListener('change', () => { t.use = use.value; save(); });
        return h(`div.face${t.keep ? '.on' : ''}`,
          h('button.heart', { 'aria-pressed': String(!!t.keep), 'aria-label': `${t.keep ? 'Drop' : 'Keep'} ${t.family}`, onclick: () => { t.keep = !t.keep; t.by = 'you'; save(); paintFaces(); } }, icon('heart', { fill: !!t.keep })),
          h('div.aa', { style: { fontFamily: `"${t.family}", var(--sans)` } }, sample),
          h('div', { style: { fontFamily: `"${t.family}", var(--sans)`, fontSize: '14px', color: 'var(--muted)', lineHeight: '1.4' } }, 'The quick brown fox jumps over the lazy dog. 0123456789'),
          h('div.name', t.family, h('span.tag', t.kind), t.provider || t.source ? h('span.tag', t.provider || t.source) : null),
          t.why ? h('div.why', t.why) : null,
          t.upgrade ? h('div.why', h('b', { style: { fontWeight: '500', color: 'var(--text)' } }, 'If you licensed a paid face: '), t.upgrade) : null,
          t.keep ? h('div.row', h('span.label', 'Use it for'), use) : null,
        );
      }));
      paintFaces();

      // ----- the five choices -----
      const choice = (key, list, { multi = false } = {}) => {
        const row = h('div.picks', { role: multi ? 'group' : 'radiogroup' });
        const suggested = reading?.system?.[key]?.pick;
        const paint = () => fill(row, ...list.map((v) => {
          const cur = pull[key]?.pick;
          const onNow = multi ? (cur || []).includes(v) : cur === v;
          const sugg = multi ? (suggested || []).includes(v) : suggested === v;
          return h(`button.pick${onNow ? '.on' : ''}`, { role: multi ? 'checkbox' : 'radio', 'aria-checked': String(onNow), title: MEANS[key][v], onclick: () => {
            const base = pull[key] || { pick: multi ? [] : v, why: '', refs: [] };
            base.pick = multi ? (onNow ? (cur || []).filter((x) => x !== v) : [...(cur || []), v]) : v;
            base.pinned = true; pull[key] = base; save(); paint();
          } }, sugg ? h('span.sugg-dot', { title: `What ${ai()} read from your board` }, 'board') : null, h('span.glyphbox', glyph[key](v)), h('span', v[0].toUpperCase() + v.slice(1)));
        }));
        paint();
        return row;
      };
      const pullRow = (title, why, refList, content) => h('div.pull-row', h('div', h('h3', title), why ? h('p.why', why) : null, refs(refList)), h('div', content));
      const spotted = (reading?.system?.parts_spotted || []).filter((p) => itemByN(p.ref));
      const notes = h('textarea.input', { placeholder: 'Anything else the system should hold to. A colour that must be exact. A typeface you already own.', 'aria-label': 'Notes for the system' });
      notes.value = pull.notes || '';
      notes.addEventListener('input', () => { pull.notes = notes.value; save(); });

      kids.push(h('div', { style: { maxWidth: '1180px', margin: '0 auto' } },
        hint([`This is everything ${ai()} found in your board, laid out as a system. `, h('b', 'Keep what is yours, drop what is not.'), ` Nothing here is decided until you say so, and your choices always beat ${ai()}'s.`]),
        h('div', { style: { marginTop: '8px' } },
          pullRow('Colours', 'Taken from your pictures. Click a colour to keep or drop it, and say what job it does.', null, [grid, tally]),
          pullRow('Typefaces', S.app.sources.list.find((x) => x.id === 'fontpool')?.on ? 'Found in the Fontpool catalogue to suit this board. The font files are saved inside the brand.' : 'Suggested to suit this board. Heart the ones you would use.', reading?.facets?.type?.refs, pull.typefaces.length ? faces : h('p.muted', 'None suggested. Read the board again to get some.')),
          pullRow('Shape', pull.shape?.why, pull.shape?.refs, choice('shape', opts.SHAPES)),
          pullRow('Material', pull.material?.why, pull.material?.refs, choice('material', opts.MATERIALS, { multi: true })),
          pullRow('Density', pull.density?.why, pull.density?.refs, choice('density', opts.DENSITIES)),
          pullRow('Tempo', pull.tempo?.why || 'How fast things move.', pull.tempo?.refs, choice('tempo', opts.TEMPOS)),
          pullRow('Contrast', pull.contrast?.why, pull.contrast?.refs, choice('contrast', opts.CONTRASTS)),
          spotted.length ? pullRow('Parts spotted', 'Things in your pictures worth building. Clip the ones you want and they become the references in Parts.', null, h('div.sugg', spotted.map((p) => {
            const item = itemByN(p.ref);
            return h('div.sugg-item', h('div.th', { style: { backgroundImage: `url("${bfile(id, item.thumb)}")` } }), h('div', h('b', p.part || 'Part'), h('span', p.what)), h('button.btn.sm', { onclick: () => { sessionStorage.setItem('nsd:select', item.id); go(id, 'inspiration'); } }, icon('crop'), 'Clip it'));
          }))) : null,
          pullRow('Anything else', 'In your own words.', null, notes),
        ),
        h('div.card.pad', { style: { marginTop: '12px', display: 'grid', gap: '14px' } },
          h('div', h('h3', { style: { fontSize: '16px', fontWeight: '550', color: 'var(--pale)' } }, 'What next?'), h('p.muted', { style: { marginTop: '4px' } }, 'See your picks pushed three ways, from safe to surprising, each with real working parts. Or go straight to the numbers.')),
          h('div.row.wrap',
            h('button.btn.primary', { disabled: busy(), onclick: async () => { await save.flush(); designTakes(); } }, icon('spark'), directions.length ? 'Design three new takes' : 'Design three takes'),
            h('button.btn', { disabled: busy(), onclick: async () => { await save.flush(); buildTokens('pull'); } }, 'Skip the takes: build tokens from my picks'),
          ),
        ),
      ));
    }
  }

  // =====================================================================================
  if (tab === 'takes') {
    if (!directions.length) {
      kids.push(empty({
        glyph: 'layers', title: 'Three takes on your board',
        text: 'One classic, one that stretches, one experiment. Each is a full page with real, working parts in its own colours and type, so you judge finished things and not descriptions.',
        action: reading || pull ? h('button.btn.primary', { disabled: busy(), onclick: () => designTakes() }, icon('spark'), 'Design three takes') : h('button.btn.primary', { onclick: () => go(id, 'moodboard') }, 'Read the mood board first'),
      }), note('takes'));
    } else {
      const choose = async (take) => {
        try { await api.doc(id, 'directions/chosen.json', { id: take.id, at: Date.now() }); await api.patch(`/api/brands/${id}`, { chosenDirection: take.id }); brand.chosen = { id: take.id }; local.viewer = null; rerender(); toast(`${take.name} chosen.`); } catch (err) { oops(err); }
      };
      const thumbs = [];
      kids.push(h('div', { style: { maxWidth: '1280px', margin: '0 auto' } },
        h('div.takes', directions.map((d) => {
          const f = frame(bfile(id, `directions/${d.id}/board.html`, d.updatedAt), { title: `Take ${d.id.toUpperCase()}`, cls: 'scaled' });
          f.tabIndex = -1;
          const thumb = h('div.thumb', f);
          thumbs.push([thumb, f]);
          return h(`div.take${chosen?.id === d.id ? '.on' : ''}`,
            h('button', { style: { display: 'block', width: '100%', cursor: 'zoom-in' }, 'aria-label': `Open ${d.name} full size`, onclick: () => { local.viewer = d.id; rerender(); } }, thumb),
            h('div.info',
              h('div.row', h('span.tag' + (chosen?.id === d.id ? '.mint' : ''), chosen?.id === d.id ? 'Chosen' : TIER[d.tier] || d.tier || `Take ${d.id.toUpperCase()}`), h('div.grow'), h('div.dots', (d.colours || []).slice(0, 6).map((c) => h('i', { style: { background: c.hex }, title: `${c.name || ''} ${c.hex}` })))),
              h('b', d.name), h('p', d.feeling),
              h('p', { style: { fontSize: '12px' } }, [d.typeface?.display?.family, d.typeface?.text?.family].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' with ')),
              h('div.row', { style: { marginTop: '6px' } },
                h('button.btn.sm', { onclick: () => { local.viewer = d.id; rerender(); } }, icon('expand'), 'Open'),
                chosen?.id === d.id ? null : h('button.btn.sm.primary', { onclick: () => choose(d) }, 'Choose this one'),
              ),
            ),
          );
        })),
        h('div', { style: { marginTop: '16px' } }, note('takes')),
        chosenTake ? h('div.card', { style: { marginTop: '16px', overflow: 'hidden' } },
          h('div', { style: { padding: '16px 16px 4px' } }, h('h3', { style: { fontSize: '15px', fontWeight: '550', color: 'var(--pale)' } }, `${chosenTake.name} is the one`), h('p.muted', { style: { fontSize: '13px', marginTop: '4px' } }, 'Ask for changes until it is right, then turn it into tokens: the real numbers every part is built from.')),
          ask({ placeholder: `What would you change about ${chosenTake.name}? Warmer. Less gold. A heavier headline face.`, button: 'Refine it', onsend: (text, done) => { done(); startRun('take-refine', { take: chosenTake.id, note: text }); },
            extra: h('button.btn', { disabled: busy(), onclick: () => buildTokens() }, brand.tokens ? 'Rebuild the tokens from it' : 'Build the tokens from it', icon('right')) }),
          h('div', { style: { padding: '0 16px 16px' } }, note('take-refine')),
        ) : hint('Open each take, then choose the one closest to what you want. It does not have to be perfect: you can ask for changes next.'),
        h('div.row', { style: { marginTop: '16px' } }, h('button.btn.quiet', { disabled: busy(), onclick: async () => { if (await confirmBox({ title: 'Design three new takes?', text: 'The three you have now are replaced, along with your choice.', yes: 'Design new takes' })) designTakes(); } }, icon('refresh'), 'None of these: design three new ones')),
      ));
      mounted = () => {
        const fit = () => { for (const [thumb, f] of thumbs) { const scale = thumb.clientWidth / 1100; f.style.width = '1100px'; f.style.height = `${Math.ceil(thumb.clientHeight / scale)}px`; f.style.transform = `scale(${scale})`; } };
        fit();
        const ro = new ResizeObserver(fit);
        for (const [thumb] of thumbs) ro.observe(thumb);
        const prev = cleanup; cleanup = () => { ro.disconnect(); prev?.(); };
        if (local.viewer) openViewer();
      };
      const openViewer = () => {
        const d = directions.find((x) => x.id === local.viewer);
        document.querySelector('.viewer')?.remove();
        if (!d) return;
        const close = () => { local.viewer = null; el.remove(); document.removeEventListener('keydown', key); };
        const key = (e) => { if (e.key === 'Escape') close(); };
        const el = h('div.viewer', { role: 'dialog', 'aria-label': d.name },
          h('div.bar', h('span.tag', TIER[d.tier] || ''), h('b', d.name), h('span.muted', d.feeling), h('div.acts',
            chosen?.id === d.id ? h('span.tag.mint', 'Chosen') : h('button.btn.primary.sm', { onclick: () => { el.remove(); document.removeEventListener('keydown', key); choose(d); } }, 'Choose this one'),
            h('button.btn.sm', { onclick: close }, icon('x'), 'Close'))),
          frame(bfile(id, `directions/${d.id}/board.html`, d.updatedAt), { title: d.name }),
        );
        document.addEventListener('keydown', key);
        document.body.append(el);
      };
    }
  }

  // =====================================================================================
  if (tab === 'tokens') {
    if (!tokens) {
      kids.push(empty({
        glyph: 'sliders', title: 'Design tokens',
        text: 'Tokens are the brand as numbers: every colour, size, corner, shadow and timing, each with a name and a job. Parts are built only from these, which is what keeps a brand consistent.',
        action: h('div.row.wrap', { style: { justifyContent: 'center' } },
          chosenTake ? h('button.btn.primary', { disabled: busy(), onclick: () => buildTokens() }, icon('spark'), `Build them from ${chosenTake.name}`) : null,
          pull ? h(`button.btn${chosenTake ? '' : '.primary'}`, { disabled: busy(), onclick: () => buildTokens('pull') }, chosenTake ? 'Build them from my picks' : 'Build the tokens from my picks') : h('button.btn.primary', { onclick: () => go(id, 'moodboard') }, 'Read the mood board first'),
        ),
      }), note('tokens'));
    } else {
      flush = true;
      const sheet = frame(bfile(id, 'tokens/sheet.html', brand.tokensUpdatedAt), { title: 'The design system on one page' });
      const base = brand.tokensBase ? new Map(flattenRows(brand.tokensBase).map((r) => [r.name, r.raw])) : new Map();
      const rows = brand.tokenRows || [];
      let resolve = resolver(tokens);
      const status = h('span.elapsed');
      const checksBox = h('div.checks');
      const paintChecks = (check) => fill(checksBox, 
        ...(check?.errors || []).map((e) => h('div.hint.warn', icon('warn'), h('div', e))),
        ...(check?.warnings || []).slice(0, 6).map((w) => h('div.hint', icon('info'), h('div', w))),
      );
      paintChecks(brand.tokenCheck);
      const save = debounce(async () => {
        status.textContent = 'Saving';
        try { const check = await api.doc(id, 'tokens/tokens.json', tokens); paintChecks(check); status.textContent = 'Saved'; for (const el of list.querySelectorAll('input.v.bad')) el.classList.remove('bad'); }
        catch (err) { status.textContent = 'Not saved'; toast(err.message, { bad: true }); }
      }, 450);

      const row = (r) => {
        const el = h('div.tok');
        const label = r.path.slice(1).join(' ');
        const sw = h('span.sw');
        const paintSw = () => {
          const val = resolve(r.raw);
          if (isColour(val)) { sw.className = 'sw'; sw.style.background = val; } else { sw.className = 'sw none'; sw.style.background = 'none'; }
        };
        const mark = () => el.classList.toggle('changed', base.has(r.name) && base.get(r.name) !== r.raw);
        const apply = (value) => {
          r.raw = value;
          setToken(tokens, r.path, value);
          resolve = resolver(tokens);
          tellFrame(sheet, { type: 'nsd:vars', vars: { [`--${r.name}`]: aliasToVar(value) } });
          for (const fn of repaint) fn();
          mark(); save();
        };
        let control;
        if (r.group === 'font') {
          control = h('input.v', { value: r.meta?.family || '', disabled: true, title: `Typefaces are chosen in "From your board" or by asking ${ai()} below` });
        } else if (r.group === 'type' && r.path[2] === 'font') {
          control = h('select.v', { class: 'v', 'aria-label': label, style: { width: '100%', padding: '5px 7px', borderRadius: '7px', border: '1px solid var(--line)', background: 'var(--coal)', font: '400 11.5px/1.3 var(--mono)' } }, Object.keys(tokens.font || {}).map((k) => h('option', { value: k, selected: tokens.type[r.path[1]].font === k }, `${k} (${tokens.font[k].family})`)));
          control.addEventListener('change', () => { tokens.type[r.path[1]].font = control.value; r.raw = `{font.${control.value}}`; tellFrame(sheet, { type: 'nsd:vars', vars: { [`--${r.name}`]: `var(--font-${control.value})` } }); mark(); save(); });
        } else {
          control = h('input.v', { value: r.raw, spellcheck: 'false', 'aria-label': label });
          control.addEventListener('input', () => {
            const v = control.value.trim();
            const badAlias = [...v.matchAll(/\{([^}]+)\}/g)].some((m) => resolve(`{${m[1]}}`) === `{${m[1]}}`);
            control.classList.toggle('bad', !v || badAlias || (v.includes('{') !== v.includes('}')));
            if (!control.classList.contains('bad')) apply(v);
          });
          if (r.group === 'palette' || isHex6(r.raw)) {
            const pick = h('input', { type: 'color', 'aria-label': `Pick ${label}`, value: toHex(resolve(r.raw)) });
            pick.addEventListener('input', () => { control.value = pick.value; control.classList.remove('bad'); apply(pick.value); });
            sw.append(pick);
          }
        }
        repaint.push(paintSw);
        paintSw(); mark();
        el.append(sw, h('span.name', { title: `${r.path.join('.')}${r.meta?.role ? `: ${r.meta.role}` : ''}` }, label), control);
        return el;
      };
      const repaint = [];
      const GROUPS = [
        ['color', 'Colour roles', 'What each colour is for. Parts use these.', 'Roles'],
        ['palette', 'Palette', 'The raw colours the roles point at.', 'Raw'],
        ['font', 'Typefaces', '', 'Raw'], ['type', 'Type styles', 'Size, line height, weight and spacing for each kind of text.', 'Roles'],
        ['space', 'Spacing', 'The steps every gap and padding comes from.', 'Raw'], ['radius', 'Corners', '', 'Raw'], ['size', 'Sizes', '', 'Raw'],
        ['border', 'Borders', '', 'Raw'], ['shadow', 'Shadows', '', 'Raw'], ['motion', 'Motion', 'How long things take and how they ease.', 'Raw'], ['material', 'Material', '', 'Raw'],
        ['component', 'Part dials', 'The settings of each built part. Easier to change with the sliders in Parts.', 'Parts'],
      ];
      const list = h('div.tok-list', { data: { scroll: 'tokens' } });
      const adjust = h('textarea.input', { placeholder: `Or tell ${ai()}: "make it warmer", "tighter spacing", "a softer accent".`, rows: '2', 'aria-label': `Ask ${ai()} to adjust the tokens` });
      add(list, [
        h('div.stack', { style: { paddingBottom: '12px' } },
          note('tokens-adjust') || note('tokens'),
          checksBox,
          adjust,
          h('div.row', status, h('div.grow'), h('button.btn.sm.primary', { disabled: busy(), onclick: async () => { const text = adjust.value.trim(); if (!text) { adjust.focus(); return; } await save.flush(); adjust.value = ''; adjust.blur(); startRun('tokens-adjust', { note: text }); } }, icon('spark'), 'Adjust')),
        ),
        ...GROUPS.map(([g, title, text, tier]) => {
          const mine = rows.filter((r) => r.group === g);
          if (!mine.length) return null;
          const d = h('details.tok-group', { open: local.open.has(g) }, h('summary', icon('chev'), title, h('span.faint', { style: { fontWeight: '400', fontSize: '12px' } }, String(mine.length)), h('span.tag.tier', tier)));
          d.addEventListener('toggle', () => { if (d.open) local.open.add(g); else local.open.delete(g); });
          const fill = () => { if (d.dataset.filled) return; d.dataset.filled = '1'; d.append(h('div.tok-rows', text ? h('p.faint', { style: { fontSize: '12px', margin: '0 0 4px' } }, text) : null, mine.map(row))); };
          if (d.open) fill(); else d.addEventListener('toggle', fill, { once: true });
          return d;
        }),
      ]);
      const textC = contrastLine(resolve);
      const preview = h('div.tok-preview',
        h('div.pane-h', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 14px', borderBottom: '1px solid var(--line)', background: 'var(--night)', font: '500 10.5px/1 var(--mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--faint)' } },
          'The system on one page', textC, h('div.grow'),
          brand.tokensBase ? h('button.btn.quiet.sm', { style: { textTransform: 'none', letterSpacing: '0', fontFamily: 'var(--sans)' }, onclick: async () => { if (!(await confirmBox({ title: `Go back to ${ai()}'s version?`, text: 'Every change you made by hand to the tokens is undone, including sliders you moved in Parts.', yes: 'Go back' }))) return; try { await api.post(`/api/brands/${id}/tokens-reset`, {}); await refreshBrand(); } catch (err) { oops(err); } } }, icon('refresh'), 'Undo my changes') : null,
          h('button.btn.quiet.sm', { style: { textTransform: 'none', letterSpacing: '0', fontFamily: 'var(--sans)' }, onclick: () => go(id, 'parts') }, 'Next: parts', icon('right')),
        ),
        sheet,
      );
      kids.push(h('div.tok-wrap', list, preview));
      const off = on((what, file) => { if (what === 'file' && (file === 'tokens/tokens.json' || file === 'fonts/fonts.css')) sheet.src = bfile(id, 'tokens/sheet.html', Date.now()); });
      cleanup = off;
    }
  }

  return {
    nodes: [
      head({ step: 'system', title: 'Design system', text: tab === 'pull' ? 'See your mood board as a design system and pull out what you want.' : tab === 'takes' ? 'Your picks, pushed three ways. Judge the finished parts, not the description.' : 'The brand as numbers. Change any value and watch the page on the right follow.', acts: tabs }),
      flush ? h('div.stage-body.flush', kids) : body(kids),
    ],
    cleanup: () => { cleanup?.(); document.querySelector('.viewer')?.remove(); },
    mounted: (el) => mounted?.(el),
  };
}

function flattenRows(tokens) {
  // The base version only needs names and raw values, to mark what the person changed.
  const out = [];
  const walk = (node, parts) => { for (const [k, v] of Object.entries(node || {})) { const p = [...parts, k]; if (v && typeof v === 'object' && !('value' in v)) walk(v, p); else out.push({ name: nameOf(p), raw: p[0] === 'type' && k === 'font' ? `{font.${v}}` : String(v && typeof v === 'object' ? v.value : v) }); } };
  for (const g of ['palette', 'color', 'type', 'space', 'radius', 'size', 'border', 'shadow', 'motion', 'material', 'component']) walk(tokens[g], [g]);
  return out;
}
const nameOf = (p) => (p[0] === 'motion' && p[1] === 'duration' ? ['dur', ...p.slice(2)] : p[0] === 'motion' && p[1] === 'ease' ? ['ease', ...p.slice(2)] : p[0] === 'component' ? p.slice(1) : p).join('-');

function contrastLine(resolve) {
  const text = resolve('{color.text}'); const bg = resolve('{color.bg}');
  if (!isColour(text) || !isColour(bg)) return null;
  const c = contrast(text, bg);
  return h(`span.tag${c >= 4.5 ? '.mint' : '.warn'}`, { title: 'Contrast between the main text and the background. 4.5 to 1 or more is comfortably readable.' }, `Text ${c.toFixed(1)} : 1`);
}
