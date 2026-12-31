// The camera: how the engine photographs a page it built so it can compare it with the reference.
// On a Mac this is a small WebKit tool compiled once from mac/shot.swift with the Xcode already installed.
// Elsewhere (and as a fallback) it is any Chromium-family browser run headless.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { APP_DIR, CACHE_DIR, IS_MAC, HOME } from './config.mjs';

const SWIFT_SRC = path.join(APP_DIR, 'mac', 'shot.swift');
const SWIFT_BIN = path.join(CACHE_DIR, 'nsd-shot');
const STATE_FILE = path.join(CACHE_DIR, 'camera.json');

let state = { kind: 'none', path: '', detail: 'Not checked yet.' };
let compiling = null;

const run = (cmd, args, opts = {}) => new Promise((resolve) => {
  execFile(cmd, args, { timeout: 180000, ...opts }, (error, stdout, stderr) => resolve({ error, stdout: String(stdout), stderr: String(stderr) }));
});
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

function chromeCandidates() {
  const list = [];
  if (process.env.NSD_CHROME) list.push(process.env.NSD_CHROME);
  if (IS_MAC) {
    for (const base of ['/Applications', path.join(HOME, 'Applications')]) {
      list.push(
        `${base}/Google Chrome.app/Contents/MacOS/Google Chrome`,
        `${base}/Chromium.app/Contents/MacOS/Chromium`,
        `${base}/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`,
        `${base}/Brave Browser.app/Contents/MacOS/Brave Browser`,
      );
    }
  } else {
    list.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable');
    try {
      const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
      for (const d of fs.readdirSync(root)) {
        list.push(path.join(root, d, 'chrome-linux', 'chrome'), path.join(root, d, 'chrome-linux', 'headless_shell'));
      }
    } catch { /* no playwright browsers */ }
  }
  return list;
}

function save(next) {
  state = next;
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2)); } catch { /* best effort */ }
  return state;
}

async function compileSwift() {
  if (!isFile(SWIFT_SRC)) return { ok: false, why: 'The camera source file is missing.' };
  const fresh = isFile(SWIFT_BIN) && fs.statSync(SWIFT_BIN).mtimeMs >= fs.statSync(SWIFT_SRC).mtimeMs;
  if (fresh) return { ok: true };
  const found = await run('/usr/bin/xcrun', ['--find', 'swiftc'], { timeout: 20000 });
  if (found.error) return { ok: false, why: 'Xcode\'s Swift compiler was not found.' };
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const built = await run('/usr/bin/xcrun', ['swiftc', '-swift-version', '5', '-O', '-o', SWIFT_BIN, SWIFT_SRC]);
  // If a newer camera source does not compile, the camera that already works stays in use.
  if (built.error && isFile(SWIFT_BIN)) return { ok: true, stale: true };
  if (built.error || !isFile(SWIFT_BIN)) return { ok: false, why: (built.stderr || built.error?.message || 'The camera did not compile.').split('\n').slice(0, 6).join('\n') };
  return { ok: true };
}

export async function detectCamera({ force = false } = {}) {
  if (!force && state.kind !== 'none') return state;
  if (IS_MAC) {
    compiling ||= compileSwift().finally(() => { compiling = null; });
    const result = await compiling;
    if (result.ok) return save({ kind: 'swift', path: SWIFT_BIN, detail: 'Built-in Mac camera (WebKit).' });
    const chrome = chromeCandidates().find(isFile);
    if (chrome) return save({ kind: 'chrome', path: chrome, detail: 'Using a Chromium browser as the camera.' });
    return save({ kind: 'none', path: '', detail: result.why });
  }
  const chrome = chromeCandidates().find(isFile);
  if (chrome) return save({ kind: 'chrome', path: chrome, detail: 'Using a Chromium browser as the camera.' });
  return save({ kind: 'none', path: '', detail: 'No camera found.' });
}

export const cameraState = () => state;

/** The exact command the engine is told to run, and the permission rule that allows only that. */
export function cameraCommand() {
  let bin = path.join(APP_DIR, 'bin', 'shot');
  if (/\s/.test(bin)) {
    // Permission rules match on a plain prefix, so give the tool a path with no spaces.
    const link = path.join(HOME, '.nsd-shot');
    try {
      let current = null;
      try { current = fs.readlinkSync(link); } catch { /* not there */ }
      if (current !== bin) { try { fs.unlinkSync(link); } catch { /* fine */ } fs.symlinkSync(bin, link); }
      bin = link;
    } catch { /* fall back to the spaced path; the rule may not match */ }
  }
  return bin;
}
