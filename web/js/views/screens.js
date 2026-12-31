// Step 6. The key moments, composed only from the tokens and the kit.
import { h, icon, bfile, frame, md } from '../lib.js';
import { S, go, busy, on } from '../state.js';
import { head, body, empty, note, ask, cookDialog, roundsView, stackTag } from '../ui.js';
import { startRun } from '../run.js';

const local = { brand: null, sel: null, tab: 'preview' };

export default function screens({ id, brand, sub, rerender }) {
  if (local.brand !== id) Object.assign(local, { brand: id, sel: null, tab: 'preview' });
  const list = brand.screens;
  const anyPart = brand.parts.some((p) => p.status.built);
  const title = 'Screens';
  const text = 'The moments that matter most, made only from your tokens and parts. If a screen needs something the kit lacks, that is a part to go and build.';

  if (!list.length || !brand.tokens || !anyPart) {
    const need = !list.length ? ['The key moments come from the brand\'s character. Write that first.', 'Go to Character', 'character']
      : !brand.tokens ? ['Screens are made from the design tokens. Build those first.', 'Go to Design system', 'system']
        : ['Screens are made from the kit. Build at least one part first.', 'Go to Parts', 'parts'];
    return { nodes: [head({ step: 'screens', title, text }), body(h('div.narrow', empty({ glyph: 'phone', title: 'Not yet', text: need[0], action: h('button.btn.primary', { onclick: () => go(id, need[2]) }, need[1]) })))] };
  }

  if (sub && list.some((m) => m.id === sub)) local.sel = sub;
  if (!list.some((m) => m.id === local.sel)) local.sel = (list.find((m) => !m.built) || list[0]).id;
  const m = list.find((x) => x.id === local.sel);
  const working = busy() && S.run?.target?.kind === 'screen' ? S.run.target.id : null;
  const phone = brand.brand.platform === 'ios' || brand.brand.platform === 'both';
  if (local.tab !== 'preview' && !m[local.tab]) local.tab = 'preview';

  const compose = (cook) => startRun('screen', { screen: m.id, ...(cook ? { cook } : {}) });
  const refine = (textIn, cook) => startRun('screen-refine', { screen: m.id, ...(textIn ? { note: textIn } : {}), ...(cook ? { cook } : {}) });

  const side = h('div.parts-list', { data: { scroll: 'screens' } },
    h('div.row', { style: { padding: '4px 10px 10px' } }, h('span.label', `${list.filter((x) => x.built).length} of ${list.length} composed`)),
    list.map((x) => h(`button.part-row${x.id === local.sel ? '.on' : ''}${x.built ? '.built' : ''}${working === x.id ? '.working' : ''}`, { title: x.job || '', onclick: () => { local.sel = x.id; local.tab = 'preview'; rerender(); } }, h('span.st'), h('b', x.name), h('span.k', ''))),
    h('p.faint', { style: { padding: '14px 10px 0', fontSize: '12.5px' } }, 'Moments are edited in Character.'),
  );

  const shot = m.built ? frame(bfile(id, `screens/${m.id}.html`, m.updatedAt), { title: `${m.name} screen` }) : null;
  const device = shot ? (phone ? h('div.phone', shot) : h('div.desk', shot)) : null;
  const stage = h('div.device-stage', { data: { scroll: 'device' } });
  if (!m.built) {
    stage.append(h('div.stack', { style: { justifyItems: 'center', textAlign: 'center', maxWidth: '46ch', gap: '14px', alignSelf: 'center' } },
      h('h3', { style: { fontSize: '18px', fontWeight: '550', color: 'var(--pale)' } }, working === m.id ? `Composing ${m.name}` : `${m.name} is not composed yet`),
      m.job ? h('p.muted', m.job) : null,
      m.action ? h('div.row', h('span.tag', 'One action'), h('span', m.action)) : null,
      working === m.id ? h('p.muted', 'It will appear here as soon as there is something to see.') : h('button.btn.primary', { disabled: busy(), onclick: () => compose() }, icon('spark'), 'Compose it'),
    ));
  } else if (local.tab === 'preview') stage.append(device);
  else stage.append(h('div', { style: { width: '100%', maxWidth: '760px', justifySelf: 'center' } }, local.tab === 'rounds' ? (roundsView(m.rounds) || md(m.rounds)) : md(m.review)));

  const tabs = m.built ? h('div.subnav', [['preview', 'Preview'], m.review ? ['review', 'Review'] : null, m.rounds ? ['rounds', 'Rounds'] : null].filter(Boolean).map(([k, label]) => h(`button${local.tab === k ? '.on' : ''}`, { onclick: () => { local.tab = k; rerender(); } }, label))) : null;
  const n = note(`screen:${m.id}`);
  const main = h('div.part-main',
    h('div.part-head', h('h2', m.name), m.built ? stackTag(m.stack) : null, m.action ? h('span.muted', { style: { fontSize: '13px' } }, `One action: ${m.action}`) : null,
      h('div.acts', tabs, m.built ? h('button.btn.sm', { disabled: busy(), title: 'Throw this away and compose it again', onclick: () => compose() }, icon('refresh'), 'Compose again') : null)),
    stage,
    n ? h('div', { style: { padding: '12px 16px', borderTop: '1px solid var(--line)' } }, n) : null,
    m.built ? ask({
      placeholder: 'What should change? "Less on it." "The button lower, for the thumb."', button: 'Refine',
      onsend: (t, done) => { done(); refine(t); },
      extra: h('button.btn', { disabled: busy(), title: 'Keep improving it against the board until it reaches the bar', onclick: () => cookDialog({ what: `${m.name} screen`, onstart: (cook) => refine('', cook) }) }, icon('flame'), 'Let it cook'),
    }) : null,
  );

  let ro = null;
  const mounted = () => {
    if (!device) return;
    const fit = () => {
      if (phone) {
        const scale = Math.min(1, Math.max(0.4, (stage.clientHeight - 56) / 844), (stage.clientWidth - 56) / 390);
        device.style.transform = `scale(${scale})`;
        device.style.marginBottom = `${-(1 - scale) * 844}px`;
      } else {
        const scale = device.clientWidth / 1280;
        shot.style.transform = `scale(${scale})`;
      }
    };
    fit();
    ro = new ResizeObserver(fit);
    ro.observe(stage);
  };
  const off = on((what, file) => { if (what === 'file' && shot && typeof file === 'string' && file.startsWith(`screens/${m.id}.`)) shot.src = bfile(id, `screens/${m.id}.html`, Date.now()); });
  const done = list.every((x) => x.built);

  return {
    nodes: [
      head({ step: 'screens', title, text, acts: done ? h('button.btn', { onclick: () => go(id, 'lock') }, 'Next: lock it', icon('right')) : null }),
      h('div.stage-body.flush', h('div.screens-wrap', side, main)),
    ],
    mounted,
    cleanup: () => { off(); ro?.disconnect(); },
  };
}
