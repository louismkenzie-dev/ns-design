#!/usr/bin/env node
// Usage: shot <page.html> <out.png> [--width 900] [--height 0] [--wait 600]
// Paths are relative to the folder you run it from (the brand folder).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { relay, reallyInside } from './door.mjs';

relay('shot');

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = process.env.NSD_CACHE ? path.resolve(process.env.NSD_CACHE) : path.join(APP_DIR, '.cache');

const args = process.argv.slice(2);
const positional = [];
const opt = { width: 900, height: 0, wait: 600 };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--width' || a === '--height' || a === '--wait') opt[a.slice(2)] = Number(args[++i]) || 0;
  else positional.push(a);
}
const fail = (msg, code = 1) => { console.error(`camera: ${msg}`); process.exit(code); };
if (positional.length < 2) fail('give a page and a file to save to, like: shot components/slider/index.html components/slider/render.png --width 900');

const page = path.resolve(positional[0]);
const out = path.resolve(positional[1]);
const root = process.cwd();
if (!fs.existsSync(page)) fail(`cannot find the page ${positional[0]}`);
if (!page.startsWith(root + path.sep) || !out.startsWith(root + path.sep)) fail('the page and the picture must both be inside the brand folder');
if (!reallyInside(root, page) || !reallyInside(root, out)) fail('the page and the picture must both be inside the brand folder, not linked from somewhere else');
if (!/\.png$/i.test(out)) fail('the picture must be a .png file');
opt.width = Math.min(Math.max(opt.width || 900, 240), 2400);
opt.height = Math.min(Math.max(opt.height || 0, 0), 6000);
opt.wait = Math.min(Math.max(opt.wait || 600, 0), 8000);

let camera = { kind: 'none' };
try { camera = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, 'camera.json'), 'utf8')); } catch { /* none */ }
if (camera.kind === 'none' || !camera.path) fail('no camera is available on this computer. Do the written comparison instead.', 3);

fs.mkdirSync(path.dirname(out), { recursive: true });
try { fs.unlinkSync(out); } catch { /* fine */ }

const done = (error, stdout, stderr) => {
  if (!fs.existsSync(out) || fs.statSync(out).size < 200) fail(`the picture was not taken. ${String(stderr || error?.message || '').split('\n').filter(Boolean).slice(-2).join(' ')}`, 2);
  console.log(`Saved ${positional[1]} (page width ${opt.width}px${opt.height ? `, height ${opt.height}px` : ', full page'}). Open it and look at it.`);
};

if (camera.kind === 'swift') {
  execFile(camera.path, [page, out, String(opt.width), String(opt.height), String(opt.wait), root], { timeout: 60000 }, done);
} else {
  // Any Chromium browser, run without a window. It gets its own throwaway profile and no background chatter,
  // and one more try if it stalls, because a stalled camera would otherwise hold up the whole step.
  const height = opt.height || 2000;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nsd-camera-'));
  const flags = [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking',
    '--disable-component-update', '--disable-dev-shm-usage', '--metrics-recording-only', `--user-data-dir=${profile}`,
    `--window-size=${opt.width},${height}`, `--virtual-time-budget=${Math.max(opt.wait, 1500) + 2500}`,
    `--screenshot=${out}`, pathToFileURL(page).href,
  ];
  const tidy = () => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* best effort */ } };
  const attempt = (left) => execFile(camera.path, flags, { timeout: 25000, killSignal: 'SIGKILL' }, (error, stdout, stderr) => {
    const taken = fs.existsSync(out) && fs.statSync(out).size >= 200;
    if (!taken && left > 0) return attempt(left - 1);
    tidy();
    done(error, stdout, stderr);
  });
  attempt(1);
}
