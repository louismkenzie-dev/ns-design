// The frame of the app: the left rail, the home screen, and which step is showing.
import { h, icon, api, oops, modal, confirmBox, bfile, plural, ago, clear, toast, VERSION, fill } from './lib.js';
import { S, STEPS, on, parseRoute, go, loadApp, loadDoctor, loadBrand, busy, ai, here, engineNow, signedOut } from './state.js';
import { resume } from './run.js';
import { openSettings } from './views/settings.js';
import inspiration from './views/inspiration.js';
import moodboard from './views/moodboard.js';
import character from './views/character.js';
import system from './views/system.js';
import parts from './views/parts.js';
import screens from './views/screens.js';
import lock from './views/lock.js';

const VIEWS = { inspiration, moodboard, character, system, parts, screens, lock };
const app = document.getElementById('app');
let stageEl = null;
let railEl = null;
let shown = '';
let cleanup = null;

// ---------- the rail ----------

function rail() {
  const b = S.brand;
  const id = b.brand.id;
  const cover = b.board.items.find((i) => !i.hidden && i.star) || b.board.items.find((i) => !i.hidden);
  const c = b.progress.counts;
  const counts = { inspiration: c.references || '', parts: c.parts ? `${c.partsBuilt}/${c.parts}` : '', screens: c.screensBuilt ? `${c.screensBuilt}/${c.screens}` : '' };
  const working = busy() ? stepOfRun(S.run) : null;
  const engine = engineNow();
  return h('nav.rail', { 'aria-label': 'Steps' },
    h('button.brandmark', { onclick: () => go(), title: 'All brands' }, h('img', { src: '/web/img/mark.svg', alt: '' }), h('span', 'NS Design'), h('small', 'Home')),
    h('button.switcher', { onclick: () => go(), title: 'Switch brand' },
      h('span.cover', { style: cover ? { backgroundImage: `url("${bfile(id, cover.thumb)}")` } : {} }),
      h('div.grow', h('b', b.brand.name), h('span', b.brand.oneLiner || S.app.options.PLATFORMS[b.brand.platform] || '')),
    ),
    h('div.steps', STEPS.map((s, i) => {
      const state = b.progress[s.id] === 'done' ? 'done' : b.progress[s.id] === 'started' ? 'started' : 'todo';
      return h(`button.step.${state}${S.route.step === s.id ? '.on' : ''}${working === s.id ? '.working' : ''}`, {
        onclick: () => go(id, s.id), 'aria-current': S.route.step === s.id ? 'step' : null, title: s.hint,
      }, h('span.n', state === 'done' ? icon('check') : String(i + 1)), h('b', s.name), h('i', String(counts[s.id] || '')));
    })),
    h('div.rail-foot',
      h('button.engine', { onclick: () => api.post('/api/reveal', { brand: id }).then((r) => { if (!S.app.mac) toast(r.path); }).catch(oops), title: 'Open this brand\'s folder' }, icon('folder'), h('span', 'Brand folder')),
      h('button.engine', { onclick: () => openSettings(), title: 'Settings' },
        h(`span.dot${engine ? (engine.ok && engine.signedIn !== false ? '.ok' : '.bad') : ''}`),
        h('span', !engine ? `Checking ${ai()}` : !engine.ok ? `${engine.product} not found` : signedOut() ? `${ai()} needs signing in` : engineLine()),
      ),
    ),
  );
}
const engineLine = () => {
  const s = S.app.settings;
  if (s.mode === 'handoff') return 'Copy-the-prompt mode';
  const codex = engineNow()?.id === 'codex';
  const [modelId, effortId, kind] = codex ? [s.codexModel, s.codexEffort, 'codex'] : [s.model, s.effort, 'claude'];
  const model = S.app.models[kind].find((m) => m.id === modelId)?.name || modelId;
  const effort = S.app.efforts[kind].find((e) => e.id === effortId)?.name || effortId;
  return [codex && !modelId ? 'Codex' : model, effortId ? effort.toLowerCase() : ''].filter(Boolean).join(', ');
};
function stepOfRun(run) {
  if (!run) return null;
  if (run.stage === 'read-board') return 'moodboard';
  if (run.stage.startsWith('character')) return 'character';
  if (['takes', 'take-refine', 'tokens', 'tokens-adjust'].includes(run.stage)) return 'system';
  if (['kit-plan', 'component', 'component-refine'].includes(run.stage)) return 'parts';
  if (run.stage.startsWith('screen')) return 'screens';
  return 'lock';
}

// ---------- home ----------

function home() {
  const brands = S.app.brands;
  const flow = [
    ['Drop', 'Screenshots, identities, photos. Anything you love.'], ['Board', 'It becomes one mood board you can prune.'], ['Character', 'A few questions fix who the brand is.'],
    ['System', 'Your board as colours, type and tokens.'], ['Parts', 'Buttons and sliders built to match your references.'], ['Screens', 'The key moments, made from the kit.'], ['Lock', 'Rules every new session follows.'],
  ];
  return h('div.home-wrap', h('div.home-inner',
    h('div.home-top',
      h('div.brandmark', { style: { padding: '0' } }, h('img', { src: '/web/img/mark.svg', alt: '' }), h('span', 'NS Design')),
      h('div.grow'),
      h('button.btn.quiet', { onclick: () => openSettings() }, icon('gear'), 'Settings'),
    ),
    signedOut() ? h('div.hint.warn', { style: { marginBottom: '28px', alignItems: 'center' } },
      icon('warn'), h('div.grow', h('b', `${ai()} needs signing in once. `), 'It takes about a minute, and then every step can run from here.'),
      h('button.btn.sm', { onclick: () => openSettings('engine') }, 'Open Settings'),
    ) : null,
    brands.length ? null : h('div.hero.view',
      h('h1', 'Drop in what you love. ', h('em', 'Leave with a design system.')),
      h('p', `NS Design turns your inspiration into a mood board, a brand character, design tokens and a kit of parts built to look like your references. It runs on ${here()}, using the ${engineNow()?.ok ? ai() : 'Claude or Codex'} you already have.`),
      h('div.row', { style: { marginTop: '28px' } }, h('button.btn.primary', { onclick: newBrand }, icon('plus'), 'Start a brand')),
      h('div.flow', flow.map(([name, text], i) => h('div', h('i', `0${i + 1}`), h('b', name), h('span', text)))),
    ),
    brands.length ? h('div.view',
      h('div.sec', h('h2', 'Your brands'), h('p', plural(brands.length, 'brand'))),
      h('div.brands',
        brands.map((b) => h('div.brand-slot',
          h('button.brand-card', { onclick: () => go(b.id, firstOpenStep(b)) },
            h('div.covers', [0, 1, 2].map((i) => h('div', { style: b.cover[i] ? { backgroundImage: `url("${bfile(b.id, b.cover[i])}")` } : {} }))),
            h('div.meta',
              h('b', b.name),
              h('span.muted', { style: { fontSize: '12.5px' } }, [b.oneLiner, plural(b.count, 'reference'), ago(b.updatedAt)].filter(Boolean).join(' · ')),
              h('div.bar', { title: STEPS.map((s) => `${s.name}: ${b.progress[s.id] === 'done' ? 'done' : b.progress[s.id] === 'started' ? 'started' : 'not yet'}`).join('\n') }, STEPS.map((s) => h(`i.${b.progress[s.id] === 'done' ? 'done' : b.progress[s.id] === 'started' ? 'started' : 'todo'}`))),
            ),
          ),
          h('button.brand-x', { 'aria-label': `Put ${b.name} away`, title: 'Put this brand away', onclick: () => putAway(b) }, icon('trash')),
        )),
        h('button.brand-card.new', { onclick: newBrand }, icon('plus'), h('span', 'New brand')),
      ),
    ) : null,
    h('p.faint', { style: { marginTop: '56px', font: '500 10.5px/1.6 var(--mono)', letterSpacing: '.06em' } }, `NS DESIGN ${VERSION} · YOUR BRANDS ARE KEPT ON ${here().toUpperCase()} IN ${S.app.brandsDir}`),
  ));
}
/** Nothing is deleted: the brand's folder moves into ".trash" inside the brands folder. */
async function putAway(b) {
  const yes = await confirmBox({
    title: `Put "${b.name}" away?`,
    text: 'It leaves this list. Nothing is deleted: its folder moves into a folder called ".trash" inside your brands folder, and you can move it back from there.',
    yes: 'Put it away', danger: true,
  });
  if (!yes) return;
  try { await api.del(`/api/brands/${b.id}`); await loadApp(); toast(`"${b.name}" was put away.`); } catch (err) { oops(err); }
}
const firstOpenStep = (b) => (STEPS.find((s) => b.progress[s.id] !== 'done') || STEPS.at(-1)).id;

function newBrand() {
  let platform = 'ios';
  const name = h('input.input', { placeholder: 'Ember', maxlength: '60', autofocus: true, 'aria-label': 'Brand name' });
  const line = h('input.input', { placeholder: 'A slow evening ritual app', maxlength: '160', 'aria-label': 'What it is, in a line' });
  const plats = h('div.platforms');
  const labels = { ios: 'iPhone app', web: 'Website', both: 'App and website', desktop: 'Desktop app' };
  const paint = () => fill(plats, ...Object.keys(S.app.options.PLATFORMS).map((p) => h(`button.chip${p === platform ? '.on' : ''}`, { style: { justifyContent: 'center', height: '36px' }, onclick: () => { platform = p; paint(); } }, labels[p] || p)));
  paint();
  const create = async (close) => {
    if (!name.value.trim()) { name.focus(); return; }
    try {
      const { id } = await api.post('/api/brands', { name: name.value, oneLiner: line.value, platform });
      await loadApp();
      close();
      go(id, 'inspiration');
    } catch (err) { oops(err); }
  };
  const m = modal({
    title: 'New brand',
    body: [
      h('label.field', h('span', 'Name'), name),
      h('label.field', h('span', 'What it is, in a line (optional)'), line),
      h('div.field', h('span', 'What you are designing'), plats),
      h('p.faint', { style: { fontSize: '12.5px' } }, 'A working name is fine. You can change all of this later.'),
    ],
    foot: (close) => [h('button.btn.quiet', { onclick: () => close() }, 'Cancel'), h('button.btn.primary', { onclick: () => create(close) }, 'Create')],
  });
  m.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') create(m.close); });
}

// ---------- putting it on screen ----------

function keepScroll(root) {
  const saved = new Map();
  for (const el of root?.querySelectorAll('[data-scroll]') || []) saved.set(el.dataset.scroll, [el.scrollTop, el.scrollLeft]);
  return (next) => { for (const el of next.querySelectorAll('[data-scroll]')) { const s = saved.get(el.dataset.scroll); if (s) { el.scrollTop = s[0]; el.scrollLeft = s[1]; } } };
}

function render({ fresh = false } = {}) {
  const r = S.route;
  if (r.view === 'home' || !S.brand) {
    cleanup?.(); cleanup = null;
    app.className = 'home';
    clear(app).append(home());
    stageEl = railEl = null; shown = 'home';
    document.title = 'NS Design';
    return;
  }
  const key = `${r.id}/${r.step}`;
  const first = fresh || shown !== key;
  app.className = '';
  const nextRail = rail();
  const restore = first ? null : keepScroll(stageEl);
  const active = document.activeElement;
  const typing = !first && active && stageEl?.contains(active) && /^(INPUT|TEXTAREA)$/.test(active.tagName) ? active : null;
  if (typing) { railEl?.replaceWith(nextRail); railEl = nextRail; return; } // never rebuild a screen under someone's cursor
  cleanup?.(); cleanup = null;
  const made = VIEWS[r.step]({ id: r.id, sub: r.sub, brand: S.brand, rerender: () => render() });
  const nextStage = h(`main.stage${first ? '.view' : ''}`, made.nodes);
  cleanup = made.cleanup || null;
  clear(app).append(nextRail, nextStage);
  railEl = nextRail; stageEl = nextStage;
  restore?.(nextStage);
  made.mounted?.(nextStage);
  shown = key;
  document.title = `${S.brand.brand.name} · NS Design`;
}

async function route() {
  const r = parseRoute();
  if (r.view === 'brand' && S.brand?.brand.id !== r.id) {
    try { await loadBrand(r.id); } catch (err) { oops(err); S.brand = null; location.hash = '#/'; return; }
    resume();
  }
  if (r.view === 'home') { S.brand = null; await loadApp().catch(oops); }
  S.route = r;
  render({ fresh: true });
}

on((what, detail) => {
  if (what === 'route') route();
  else if (what === 'brand' || what === 'app') render();
  else if (what === 'board-saved' && railEl && S.brand) { const next = rail(); railEl.replaceWith(next); railEl = next; }
  else if (what === 'run' && detail?.phase !== 'tick' && detail?.phase !== 'clear') render();
});
addEventListener('hashchange', route);
// Dropping a picture anywhere except the board should never navigate the whole app away.
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => { if (!e.defaultPrevented) e.preventDefault(); });

(async function boot() {
  try {
    await loadApp();
    loadDoctor().catch(() => {});
    await route();
  } catch (err) {
    clear(app).append(h('div.home-wrap', h('div.home-inner', h('div.empty', h('h3', 'NS Design could not load'), h('p', err.message), h('button.btn', { onclick: () => location.reload() }, 'Reload')))));
  }
})();
