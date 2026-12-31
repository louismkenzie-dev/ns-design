// Pages the app generates itself: the demo-page layout, the token sheet and the kit gallery.
import * as T from './tokens.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Layout for every part's demo page. Brand-neutral: everything comes from tokens. */
export function demoCss() {
  return `/* Demo page layout. Part of NS Design. Do not edit: the app rewrites this file. */
*, *::before, *::after { box-sizing: border-box; }
html { background: var(--color-bg); color: var(--color-text); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
body.demo {
  margin: 0 auto; max-width: 900px;
  padding: var(--space-7, 48px) var(--space-6, 32px);
  display: grid; gap: var(--space-7, 48px);
  font-family: var(--font-text, system-ui, sans-serif);
  font-size: var(--type-body-size, 16px); line-height: var(--type-body-line, 1.5);
}
/* React demo pages mount inside #root: let its children sit on the page grid as if they were direct children. */
body.demo > #root { display: contents; }
.demo-hero { min-height: 260px; display: grid; place-items: center; padding: var(--space-6, 32px); }
.demo-states { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--space-5, 24px); }
.demo-states figure { margin: 0; display: grid; gap: var(--space-3, 12px); }
.demo-cell {
  min-height: 132px; display: grid; place-items: center; padding: var(--space-4, 16px);
  border-radius: var(--radius-md, 12px); background: var(--color-surface, transparent);
}
.demo-states figcaption {
  font-family: var(--font-mono, var(--font-text, system-ui, sans-serif));
  font-size: 11px; line-height: 1.3; letter-spacing: 0.08em; text-transform: uppercase; text-align: center;
  color: var(--color-text-faint, var(--color-text-muted, currentColor));
}
.demo-context {
  display: grid; gap: var(--space-5, 24px); padding: var(--space-6, 32px);
  border-radius: var(--radius-lg, 20px); background: var(--color-surface, transparent);
}
`;
}

/** A small script added to brand pages when the app shows them, so the app can tune them live. */
export const FRAME_JS = `(() => {
  const root = document.documentElement;
  const send = (msg) => { try { parent.postMessage(msg, '*'); } catch (e) {} };
  addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type === 'nsd:vars' && d.vars) {
      for (const k in d.vars) {
        if (!/^--[a-z0-9-]+$/i.test(k)) continue;
        if (d.vars[k] === null) root.style.removeProperty(k); else root.style.setProperty(k, String(d.vars[k]));
      }
    }
    if (d.type === 'nsd:theme') { if (d.theme) root.dataset.theme = d.theme; else delete root.dataset.theme; }
    if (d.type === 'nsd:measure') report();
  });
  const report = () => send({ type: 'nsd:size', h: Math.ceil(Math.max(root.scrollHeight, document.body ? document.body.scrollHeight : 0)), w: root.scrollWidth });
  addEventListener('load', () => { report(); setTimeout(report, 400); setTimeout(report, 1500); });
  if (window.ResizeObserver) new ResizeObserver(report).observe(root);
  send({ type: 'nsd:ready' });
})();`;

/** The token sheet: the design system on one page, drawn from the tokens themselves. */
export function tokenSheetHtml(brand, tokens, brief) {
  const rows = T.describe(tokens);
  const by = (g) => rows.filter((r) => r.group === g);
  const name = esc(tokens.meta?.brand || brand?.name || 'Brand');
  const bg = rows.find((r) => r.name === 'color-bg')?.resolved;
  const surface = rows.find((r) => r.name === 'color-surface')?.resolved;
  const line = brief?.voice?.pairs?.[0]?.say || brief?.essence || tokens.meta?.summary || name;
  const para = brief?.character || tokens.meta?.summary || 'The quick brown fox jumps over the lazy dog.';

  const swatch = (r, big) => {
    const role = r.meta?.role ? `<span class="role">${esc(r.meta.role)}</span>` : '';
    const from = r.meta?.from ? `<span class="from">${esc(r.meta.from)}</span>` : '';
    let ratio = '';
    if (r.group === 'color' && /^color-(text|on-accent)/.test(r.name)) {
      const against = r.name === 'color-on-accent' ? rows.find((x) => x.name === 'color-accent')?.resolved : bg;
      const c = against ? T.contrast(r.resolved, against) : null;
      if (c) ratio = `<span class="ratio ${c >= 4.5 ? 'ok' : 'low'}">${c.toFixed(1)} : 1</span>`;
    }
    return `<div class="sw${big ? ' big' : ''}"><i style="background: var(--${r.name})"></i><b>${esc(r.path.slice(1).join('.'))}</b><code>${esc(r.resolved)}</code>${role}${from}${ratio}</div>`;
  };

  const typeKeys = Object.keys(tokens.type || {});
  const specimen = (k) => {
    const s = tokens.type[k] || {};
    const big = parseFloat(s.size) >= 24;
    return `<div class="spec"><div class="meta"><b>${esc(k)}</b><code>${esc([s.size, s.weight, s.line, s.tracking].filter(Boolean).join(' / '))}</code></div><div class="t-${esc(k)}">${esc(big ? line : para)}</div></div>`;
  };

  const scale = (g, draw) => by(g).map((r) => `<div class="step">${draw(r)}<b>${esc(r.path.slice(1).join('.'))}</b><code>${esc(r.resolved)}</code></div>`).join('');
  const durations = rows.filter((r) => r.name.startsWith('dur-'));
  const eases = rows.filter((r) => r.name.startsWith('ease-'));
  const ease0 = eases[0]?.name || '';
  const comps = Object.keys(tokens.component || {});

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}: design system</title>
<link rel="stylesheet" href="tokens.css">
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html { background: var(--color-bg); color: var(--color-text); -webkit-font-smoothing: antialiased; }
  body { margin: 0 auto; max-width: 1040px; padding: 56px 40px 96px; font-family: var(--font-text, system-ui, sans-serif); font-size: 15px; line-height: 1.5; }
  h1 { margin: 0; font-family: var(--type-display-font, var(--font-display, inherit)); font-size: clamp(44px, 8vw, 96px); line-height: 1; font-weight: var(--type-display-weight, 400); letter-spacing: var(--type-display-tracking, -0.02em); }
  .lede { margin: 16px 0 0; max-width: 56ch; color: var(--color-text-muted, inherit); font-size: 17px; }
  section { margin-top: 72px; }
  h2 { margin: 0 0 20px; font: 500 11px/1.3 var(--font-mono, var(--font-text, system-ui)); letter-spacing: 0.1em; text-transform: uppercase; color: var(--color-text-muted, inherit); display: flex; gap: 12px; align-items: baseline; }
  h2 small { font: inherit; opacity: 0.6; }
  code { font: 400 11px/1.3 var(--font-mono, ui-monospace, monospace); color: var(--color-text-muted, inherit); word-break: break-word; }
  b { font-weight: 500; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 20px 16px; }
  .grid.wide { grid-template-columns: repeat(auto-fill, minmax(208px, 1fr)); }
  .sw { display: grid; gap: 4px; align-content: start; font-size: 13px; }
  .sw i { display: block; height: 64px; border-radius: var(--radius-sm, 8px); box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--color-text) 12%, transparent); }
  .sw.big i { height: 96px; }
  .sw .role { color: var(--color-text-muted, inherit); font-size: 12px; }
  .sw .from { font: 400 10px/1.3 var(--font-mono, ui-monospace, monospace); opacity: 0.6; text-transform: uppercase; letter-spacing: 0.06em; }
  .ratio { justify-self: start; font: 500 10px/1 var(--font-mono, ui-monospace, monospace); padding: 4px 6px; border-radius: 4px; background: color-mix(in oklab, var(--color-text) 10%, transparent); }
  .ratio.low { background: var(--color-danger, #c33); color: var(--color-bg); }
  .spec { display: grid; grid-template-columns: 180px 1fr; gap: 24px; padding: 20px 0; border-top: 1px solid var(--color-line, rgba(128,128,128,.25)); align-items: baseline; }
  .spec .meta { display: grid; gap: 4px; font-size: 13px; }
  .fonts { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 24px; margin-bottom: 24px; }
  .font b { display: block; font-size: 13px; }
  .font .aa { font-size: 72px; line-height: 1.05; margin: 8px 0; }
  .steps { display: flex; flex-wrap: wrap; gap: 24px; align-items: end; }
  .step { display: grid; gap: 6px; justify-items: start; font-size: 13px; }
  .bar { height: 12px; background: var(--color-accent); border-radius: 2px; }
  .box { width: 72px; height: 72px; background: var(--color-surface-raised, var(--color-surface)); box-shadow: inset 0 0 0 1px var(--color-line-strong, var(--color-line, rgba(128,128,128,.3))); }
  .lift { width: 112px; height: 72px; border-radius: var(--radius-md, 12px); background: var(--color-surface-raised, var(--color-surface)); }
  .stage { padding: 32px; border-radius: var(--radius-lg, 20px); background: var(--color-surface); }
  .runway { position: relative; height: 28px; margin: 10px 0 2px; border-radius: 14px; background: color-mix(in oklab, var(--color-text) 8%, transparent); cursor: pointer; }
  .runway i { position: absolute; left: 2px; top: 2px; width: 24px; height: 24px; border-radius: 50%; background: var(--color-accent); transition-property: left; }
  .runway.go i { left: calc(100% - 26px); }
  .mrow { display: grid; grid-template-columns: 180px 1fr; gap: 24px; align-items: center; font-size: 13px; }
  .dials { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 24px; }
  .dial b { display: block; margin-bottom: 8px; }
  .dial div { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px solid var(--color-line, rgba(128,128,128,.25)); font-size: 13px; }
  @media (max-width: 640px) { body { padding: 32px 20px 64px; } .spec, .mrow { grid-template-columns: 1fr; gap: 8px; } }
</style>
</head>
<body>
  <header>
    <h1>${name}</h1>
    ${tokens.meta?.summary ? `<p class="lede">${esc(tokens.meta.summary)}</p>` : ''}
  </header>

  <section>
    <h2>Roles <small>what each colour is for</small></h2>
    <div class="grid wide">${by('color').map((r) => swatch(r, true)).join('')}</div>
  </section>

  <section>
    <h2>Palette <small>the raw brand colours</small></h2>
    <div class="grid">${by('palette').map((r) => swatch(r)).join('')}</div>
  </section>

  <section>
    <h2>Type</h2>
    <div class="fonts">${Object.entries(tokens.font || {}).map(([k, f]) => `<div class="font"><b>${esc(k)}</b><div class="aa" style="font-family: var(--font-${esc(k)})">Aa Gg 27</div><code>${esc(f.family || '')}${f.source ? ' · ' + esc(f.source) : ''}</code></div>`).join('')}</div>
    ${typeKeys.map(specimen).join('')}
  </section>

  <section>
    <h2>Space</h2>
    <div class="steps">${scale('space', (r) => `<div class="bar" style="width: var(--${r.name})"></div>`)}</div>
  </section>

  <section>
    <h2>Corners</h2>
    <div class="steps">${scale('radius', (r) => `<div class="box" style="border-radius: var(--${r.name})"></div>`)}</div>
  </section>

  ${by('shadow').length ? `<section>
    <h2>Light and depth</h2>
    <div class="stage"><div class="steps">${scale('shadow', (r) => `<div class="lift" style="box-shadow: var(--${r.name})"></div>`)}</div></div>
  </section>` : ''}

  ${durations.length ? `<section>
    <h2>Motion <small>click a track to play it</small></h2>
    ${durations.map((d) => `<div class="mrow"><div><b>${esc(d.path.slice(2).join('.'))}</b> <code>${esc(d.resolved)}</code></div><div class="runway" data-run><i style="transition-duration: var(--${d.name}); transition-timing-function: ${ease0 ? `var(--${ease0})` : 'ease'}"></i></div></div>`).join('')}
    ${eases.map((e) => `<div class="mrow"><div><b>${esc(e.path.slice(2).join('.'))}</b> <code>ease</code></div><div class="runway" data-run><i style="transition-duration: 700ms; transition-timing-function: var(--${e.name})"></i></div></div>`).join('')}
  </section>` : ''}

  ${by('size').length || by('border').length ? `<section>
    <h2>Sizes</h2>
    <div class="steps">${scale('size', (r) => `<div class="bar" style="width: var(--${r.name}); height: 4px"></div>`)}${scale('border', (r) => `<div style="width: 72px; border-top: var(--${r.name}) solid var(--color-text)"></div>`)}</div>
  </section>` : ''}

  ${comps.length ? `<section>
    <h2>Part dials <small>each part's own variables</small></h2>
    <div class="dials">${comps.map((c) => `<div class="dial"><b>${esc(c)}</b>${rows.filter((r) => r.group === 'component' && r.path[1] === c).map((r) => `<div><span>${esc(r.path.slice(2).join('.'))}</span><code>${esc(r.raw)}</code></div>`).join('')}</div>`).join('')}</div>
  </section>` : ''}

  <script>
    document.querySelectorAll('[data-run]').forEach((el) => el.addEventListener('click', () => el.classList.toggle('go')));
  </script>
</body>
</html>
`;
  void surface;
}

/** One page that shows every built part, for the design pack. */
export function kitHtml(brandName, parts) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(brandName)}: the kit</title>
<link rel="stylesheet" href="../tokens/tokens.css">
<style>
  html { background: var(--color-bg); color: var(--color-text); }
  body { margin: 0 auto; max-width: 1040px; padding: 48px 32px 96px; font-family: var(--font-text, system-ui, sans-serif); }
  h1 { font-family: var(--font-display, inherit); font-weight: var(--type-title-weight, 500); font-size: 40px; margin: 0 0 8px; }
  h2 { font: 500 11px/1.3 var(--font-mono, var(--font-text, system-ui)); letter-spacing: 0.1em; text-transform: uppercase; color: var(--color-text-muted, inherit); margin: 56px 0 12px; }
  iframe { width: 100%; height: 720px; border: 1px solid var(--color-line, rgba(128,128,128,.25)); border-radius: var(--radius-md, 12px); background: var(--color-bg); }
  a { color: inherit; }
</style>
</head>
<body>
  <h1>${esc(brandName)}: the kit</h1>
  ${parts.map((p) => `<h2>${esc(p.name)} <a href="${esc(p.id)}/index.html">open</a></h2>\n  <iframe src="${esc(p.id)}/index.html" title="${esc(p.name)}" loading="lazy"></iframe>`).join('\n  ')}
</body>
</html>
`;
}
