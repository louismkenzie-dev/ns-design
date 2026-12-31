#!/usr/bin/env node
// NS Design bundler: turns a React page (a part's demo, or a screen) into one script and one
// stylesheet that open straight from disk, so the app can show it and the camera can photograph it.
//
// Usage, from the brand folder:
//   bundle components/<id>/demo.tsx     ->  components/<id>/demo.bundle.js + demo.bundle.css + index.html
//   bundle screens/<id>.tsx             ->  screens/<id>.bundle.js + <id>.bundle.css + <id>.html
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WB = path.join(APP_DIR, 'workbench');
const NM = path.join(WB, 'node_modules');
const fail = (msg, code = 1) => { console.error(`bundle: ${msg}`); process.exit(code); };

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const quiet = process.argv.includes('--quiet');
if (args.length !== 1) fail('give one page to build, like: bundle components/button/demo.tsx');
const root = fs.realpathSync(process.cwd());
const entry = path.resolve(root, args[0]);
if (!entry.startsWith(root + path.sep)) fail('the page must be inside the brand folder');
if (!/\.(tsx|jsx)$/.test(entry)) fail('the page must be a .tsx file');
if (!fs.existsSync(entry)) fail(`cannot find ${args[0]}`);
if (!fs.existsSync(path.join(NM, 'esbuild')) || !fs.existsSync(path.join(NM, '@tailwindcss', 'cli'))) {
  fail('the React sources are not installed yet. Open NS Design, go to Settings, Sources, and press Install.', 3);
}

const rel = (p) => path.relative(root, p).split(path.sep).join('/');
const base = entry.replace(/\.(tsx|jsx)$/, '');
const outJs = `${base}.bundle.js`;
const outCss = `${base}.bundle.css`;
const outMeta = `${base}.bundle.json`;
const require = createRequire(path.join(WB, 'package.json'));
const esbuild = require('esbuild');

// Every import of a package is answered from the workbench, whichever folder the file lives in,
// so a brand always builds against the one installed copy of React, Motion and the rest.
const fromWorkbench = {
  name: 'ns-workbench',
  setup(build) {
    build.onResolve({ filter: /^@\// }, (a) => build.resolve(`./src/${a.path.slice(2)}`, { resolveDir: WB, kind: a.kind }));
    build.onResolve({ filter: /^[^./]/ }, (a) => {
      if (a.pluginData?.nsd || a.path.startsWith('@/') || a.kind === 'entry-point') return undefined;
      if (a.importer.includes(`${path.sep}node_modules${path.sep}`)) return undefined;
      if (/^(data:|https?:)/.test(a.path) || path.isAbsolute(a.path)) return undefined;
      return build.resolve(a.path, { resolveDir: WB, kind: a.kind, pluginData: { nsd: true } });
    });
  },
};

let result;
try {
  result = await esbuild.build({
    absWorkingDir: root,
    entryPoints: [entry],
    outfile: outJs,
    bundle: true, format: 'iife', platform: 'browser', target: ['es2020', 'safari15'],
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [fromWorkbench],
    loader: { '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.jpeg': 'dataurl', '.webp': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl' },
    metafile: true, write: false, minify: true, legalComments: 'none', charset: 'utf8',
    logLevel: 'silent',
  });
} catch (err) {
  const errors = err.errors || [];
  if (!errors.length) fail(err.message || String(err));
  const text = esbuild.formatMessagesSync(errors.slice(0, 12), { kind: 'error', color: false, terminalWidth: 100 }).join('\n');
  console.error(`bundle: ${args[0]} did not build. Fix these and run it again:\n\n${text}`);
  process.exit(1);
}

const jsFile = result.outputFiles.find((f) => f.path.endsWith('.js'));
const cssFile = result.outputFiles.find((f) => f.path.endsWith('.css'));
const inputs = Object.keys(result.metafile.inputs).map((p) => path.resolve(root, p.replace(/^[a-z-]+:/, '')));
const inPkg = (p) => p.includes(`${path.sep}node_modules${path.sep}`);
const own = inputs.filter((p) => !inPkg(p) && fs.existsSync(p));
const pkgOf = (p) => {
  const tail = p.split(`${path.sep}node_modules${path.sep}`).pop().split(path.sep);
  return tail[0].startsWith('@') ? `${tail[0]}/${tail[1]}` : tail[0];
};
const packages = [...new Set(inputs.filter(inPkg).map(pkgOf))].sort();
// The packages the brand's own files import by name: what a project needs installed to use these parts.
const direct = new Set();
for (const [file, info] of Object.entries(result.metafile.inputs)) {
  const abs = path.resolve(root, file.replace(/^[a-z-]+:/, ''));
  if (inPkg(abs)) continue;
  for (const imp of info.imports || []) {
    const target = path.resolve(root, String(imp.path).replace(/^[a-z-]+:/, ''));
    if (inPkg(target)) direct.add(pkgOf(target));
  }
}

// Tailwind: build only the classes these files use, with the brand's theme on top.
const themeFile = path.join(root, 'tokens', 'tailwind.css');
const q = (p) => JSON.stringify(p.split(path.sep).join('/'));
const tw = [
  '@import "tailwindcss" source(none);',
  '@import "tw-animate-css";',
  '@import "shadcn/tailwind.css";',
  '@custom-variant dark (&:is([data-theme="dark"] *, .dark *));',
  fs.existsSync(themeFile) ? `@import ${q(themeFile)};` : '',
  ...own.filter((p) => /\.(tsx|jsx|ts|js|mjs|html)$/.test(p)).map((p) => `@source ${q(p)};`),
  packages.includes('@animate-ui/react') ? `@source ${q(path.join(NM, '@animate-ui', 'react', 'dist'))};` : '',
  '@layer base {',
  '  *, ::before, ::after { border-color: var(--border, currentColor); }',
  '  :focus-visible { outline-color: var(--ring, currentColor); }',
  '}',
].filter(Boolean).join('\n');
// A theme is names and values. "@plugin" and "@config" would have Tailwind run code from the brand folder, so they are refused.
if (fs.existsSync(themeFile) && /@(plugin|config)\b/.test(fs.readFileSync(themeFile, 'utf8'))) fail(`${rel(themeFile)} may only set design tokens, not load plugins`);
const tmpDir = path.join(WB, '.tmp');
fs.mkdirSync(tmpDir, { recursive: true });
const key = crypto.createHash('sha1').update(entry).digest('hex').slice(0, 12);
const twIn = path.join(tmpDir, `${key}.css`);
const twOut = path.join(tmpDir, `${key}.out.css`);
fs.writeFileSync(twIn, tw);
const cli = path.join(NM, '@tailwindcss', 'cli', 'dist', 'index.mjs');
const run = spawnSync(process.env.NSD_NODE || process.execPath, [cli, '-i', twIn, '-o', twOut], { cwd: WB, encoding: 'utf8', timeout: 120000 });
if (run.status !== 0 || !fs.existsSync(twOut)) {
  const why = String(run.stderr || run.stdout || run.error?.message || '').split('\n').filter((l) => l.trim() && !/^≈|Done in/.test(l)).slice(-12).join('\n');
  console.error(`bundle: the styles for ${args[0]} did not build.\n\n${why}`);
  process.exit(1);
}
const css = `${fs.readFileSync(twOut, 'utf8')}\n/* The part's own styles */\n${cssFile ? cssFile.text : ''}`;
try { fs.unlinkSync(twIn); fs.unlinkSync(twOut); } catch { /* fine */ }

fs.writeFileSync(outJs, jsFile.text);
fs.writeFileSync(outCss, css);
fs.writeFileSync(outMeta, JSON.stringify({
  entry: rel(entry), builtAt: Date.now(), packages: [...direct].sort(),
  files: own.filter((p) => p.startsWith(root + path.sep)).map(rel),
  library: own.filter((p) => p.startsWith(WB + path.sep)).map((p) => path.relative(WB, p).split(path.sep).join('/')),
}, null, 2));

// The page that loads the bundle. Written once, so it is always wired up the same way.
const isPart = path.basename(entry).startsWith('demo.') && path.basename(path.dirname(path.dirname(entry))) === 'components';
const html = isPart ? path.join(path.dirname(entry), 'index.html') : `${base}.html`;
const up = path.relative(path.dirname(html), root).split(path.sep).join('/') || '.';
const name = path.basename(base);
const title = (isPart ? path.basename(path.dirname(entry)) : name).replace(/-/g, ' ');
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<link rel="stylesheet" href="${up}/tokens/tokens.css">
<link rel="stylesheet" href="${name}.bundle.css">
${isPart ? '<link rel="stylesheet" href="../demo.css">\n' : ''}</head>
<body${isPart ? ' class="demo"' : ''}>
<div id="root"></div>
<script src="${name}.bundle.js"></script>
</body>
</html>
`;
if (!fs.existsSync(html) || fs.readFileSync(html, 'utf8') !== page) fs.writeFileSync(html, page);

if (!quiet) {
  const kb = (n) => `${Math.round(n / 1024)} KB`;
  console.log(`Built ${rel(html)} (script ${kb(jsFile.text.length)}, styles ${kb(css.length)}). Photograph that page with the camera to see it.`);
  const warns = (result.warnings || []).filter((w) => !/use client|Module level directives/i.test(w.text));
  if (warns.length) console.log(esbuild.formatMessagesSync(warns.slice(0, 5), { kind: 'warning', color: false, terminalWidth: 100 }).join('\n'));
}
