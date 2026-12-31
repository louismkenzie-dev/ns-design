#!/usr/bin/env node
// NS Design side-by-side: put the reference and what was built in one picture, so they can be judged together.
// Usage, from the brand folder:  side <reference image> <built picture> <out.png>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { relay, reallyInside } from './door.mjs';

relay('side');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const fail = (msg, code = 1) => { console.error(`side: ${msg}`); process.exit(code); };
const args = process.argv.slice(2);
if (args.length < 3) fail('give the reference, the built picture and where to save, like: side clips/c1a2b3c.png components/slider/render.png components/slider/compare.png');
const root = fs.realpathSync(process.cwd());
const [ref, built, out] = args.slice(0, 3).map((a) => path.resolve(root, a));
for (const [p, label] of [[ref, args[0]], [built, args[1]]]) {
  if (!p.startsWith(root + path.sep)) fail('all three paths must be inside the brand folder');
  if (!fs.existsSync(p)) fail(`cannot find ${label}`);
  if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(p)) fail(`${label} is not a picture`);
}
if (!out.startsWith(root + path.sep) || !/\.png$/i.test(out)) fail('the result must be a .png inside the brand folder');
if (![ref, built, out].every((p) => reallyInside(root, p))) fail('all three paths must be inside the brand folder, not linked from somewhere else');

fs.mkdirSync(path.dirname(out), { recursive: true });
const page = out.replace(/\.png$/i, '.side.html');
const src = (p) => encodeURI(path.relative(path.dirname(page), p).split(path.sep).join('/'));
fs.writeFileSync(page, `<!doctype html><html><head><meta charset="utf-8"><style>
  html { background: #1c1c1c; color: #d8d8d8; font: 500 13px/1 ui-monospace, Menlo, monospace; letter-spacing: .08em; text-transform: uppercase; }
  body { margin: 0; padding: 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: start; }
  figure { margin: 0; display: grid; gap: 12px; }
  .frame { background: #111; border-radius: 6px; padding: 16px; display: grid; place-items: center; min-height: 200px; }
  img { max-width: 100%; height: auto; display: block; }
</style></head><body>
<figure><figcaption>Reference</figcaption><div class="frame"><img src="${src(ref)}"></div></figure>
<figure><figcaption>Built</figcaption><div class="frame"><img src="${src(built)}"></div></figure>
</body></html>`);
const r = spawnSync(process.env.NSD_NODE || process.execPath, [path.join(HERE, 'shot.mjs'), path.relative(root, page), path.relative(root, out), '--width', '1600', '--wait', '300'], { cwd: root, encoding: 'utf8', timeout: 90000 });
try { fs.unlinkSync(page); } catch { /* fine */ }
if (r.status !== 0) fail(String(r.stderr || r.stdout || 'the picture was not taken').trim(), r.status || 2);
console.log(`Saved ${path.relative(root, out)}: reference on the left, built on the right. Open it and look at it.`);
