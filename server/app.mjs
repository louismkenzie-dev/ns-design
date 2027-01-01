// The local web server. It only listens on this computer (127.0.0.1) and only answers the app's own page.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { APP_DIR, WEB_DIR, BRANDS_DIR, DEFAULT_PORT, VERSION, IS_MAC, MODELS, EFFORTS, CODEX_MODELS, CODEX_EFFORTS, readSettings, writeSettings, ensureDirs } from './config.mjs';
import * as store from './store.mjs';
import * as engine from './engine.mjs';
import { detectEngines, openSignIn, engineName } from './engines.mjs';
import { detectCamera, cameraState } from './camera.mjs';
import { FRAME_JS } from './preview.mjs';
import { buildPack, installPack, checkTarget } from './exporter.mjs';
import { skillsStatus, installSkills, removeSkills } from './skills.mjs';
import { OPTIONS } from './stages.mjs';
import { sourcesStatus, installSources } from './sources.mjs';

const TOKEN = crypto.randomBytes(24).toString('hex');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif', '.heic': 'image/heic', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.tsx': 'text/plain; charset=utf-8', '.jsx': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.ts': 'text/plain; charset=utf-8', '.swift': 'text/plain; charset=utf-8',
};
let PORT = DEFAULT_PORT;

const send = (res, status, body, headers = {}) => {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': typeof body === 'string' || Buffer.isBuffer(body) ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers,
  });
  res.end(data);
};

function readBody(req, max = 1e6) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > max) { reject(new store.HttpError(413, 'That is too large.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const readJsonBody = async (req, max) => {
  const buf = await readBody(req, max);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw new store.HttpError(400, 'That request was not understood.'); }
};

function serveFile(res, file, { inject = false, headers = {} } = {}) {
  let stat;
  try { stat = fs.statSync(file); } catch { return send(res, 404, 'Not found'); }
  if (!stat.isFile()) return send(res, 404, 'Not found');
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  if (inject && type.startsWith('text/html')) {
    let html = fs.readFileSync(file, 'utf8');
    const tag = '<script src="/nsd-frame.js"></script>';
    html = /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${tag}</body>`) : html + tag;
    return send(res, 200, html, { 'Content-Type': type, ...headers });
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  fs.createReadStream(file).pipe(res);
}

function appState() {
  return {
    version: VERSION, brands: store.listBrands(), settings: readSettings(), models: { claude: MODELS, codex: CODEX_MODELS }, efforts: { claude: EFFORTS, codex: CODEX_EFFORTS },
    options: { ...OPTIONS, KINDS: store.KINDS, KIND_LABEL: store.KIND_LABEL, LOVES: store.LOVES, PLATFORMS: store.PLATFORMS },
    home: APP_DIR, brandsDir: BRANDS_DIR, mac: IS_MAC, sources: sourcesStatus(),
  };
}

const engineFacts = (e) => ({ id: e.id, name: e.name, product: e.product, getIt: e.getIt, ok: e.ok, path: e.path, version: e.version, problem: e.problem, signedIn: e.signedIn ?? null, authMethod: e.authMethod || '' });
/** Both engines, and which one is in use. */
async function engines(force) {
  const { claude, codex, active } = await detectEngines({ force });
  return { claude: engineFacts(claude), codex: engineFacts(codex), active: active.id };
}

async function doctor(force) {
  const [found, camera] = await Promise.all([engines(force), detectCamera({ force })]);
  return { engines: found, camera, skills: skillsStatus(), sources: sourcesStatus(), node: process.version };
}

const run = (cmd, args, opts = {}) => new Promise((resolve) => execFile(cmd, args, { timeout: 120000, ...opts }, (error, stdout, stderr) => resolve({ error, stdout: String(stdout), stderr: String(stderr) })));

async function pickFolder() {
  if (!IS_MAC) throw new store.HttpError(501, 'Type the folder path instead.');
  const r = await run('/usr/bin/osascript', ['-e', 'POSIX path of (choose folder with prompt "Choose the project to install this design system into")'], { timeout: 300000 });
  if (r.error) return { cancelled: true };
  return { path: r.stdout.trim().replace(/\/$/, '') };
}

/** A link out on the web. Anything that points back at this computer or its network is refused. */
export function webAddress(url) {
  let u;
  try { u = new URL(String(url)); } catch { throw new store.HttpError(400, 'That link is not valid.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new store.HttpError(400, 'Only web links can be added.');
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  const own = host === 'localhost' || /\.(localhost|local|internal|lan|home)$/.test(host) || (!host.includes('.') && !host.startsWith('['))
    || /^(127|10|0)\./.test(host) || /^(192\.168|169\.254)\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    || host.startsWith('[');
  if (own) throw new store.HttpError(400, 'That link points at this computer or network, so it was skipped.');
  return u;
}

/** Fetch a picture the person dragged in from a web page (browsers do not hand over the file itself). */
async function importUrl(url) {
  let u = webAddress(url);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    let r;
    for (let hop = 0; ; hop++) {
      r = await fetch(u, { signal: ctrl.signal, redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) NSDesign', Accept: 'image/*' } });
      const next = r.status >= 300 && r.status < 400 && r.headers.get('location');
      if (!next || hop >= 5) break;
      u = webAddress(new URL(next, u)); // every stop on the way is checked, not only the first
    }
    if (!r.ok) throw new store.HttpError(502, 'That picture could not be downloaded.');
    const type = (r.headers.get('content-type') || '').split(';')[0].trim();
    if (!type.startsWith('image/')) throw new store.HttpError(415, 'That link is a web page, not a picture. Save or screenshot the picture and drop the file in.');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 40e6) throw new store.HttpError(413, 'That picture is too large.');
    return { buf, type };
  } catch (err) {
    if (err instanceof store.HttpError) throw err;
    throw new store.HttpError(502, 'That picture could not be downloaded.');
  } finally {
    clearTimeout(timer);
  }
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // after "api"
  const method = req.method;
  const q = url.searchParams;

  if (parts[0] === 'state' && method === 'GET') return send(res, 200, appState());
  if (parts[0] === 'doctor') return send(res, 200, await doctor(method === 'POST'));
  if (parts[0] === 'engines' && !parts[1] && method === 'GET') return send(res, 200, await engines(true));
  // Opens the person's own Terminal on the tool's own sign-in. NS Design never sees what is typed or printed there.
  if (parts[0] === 'engines' && parts[2] === 'sign-in' && method === 'POST') return send(res, 200, await openSignIn(parts[1]));

  if (parts[0] === 'settings' && method === 'POST') {
    const next = writeSettings(await readJsonBody(req));
    await detectEngines({ force: true });
    return send(res, 200, next);
  }

  if (parts[0] === 'sources') {
    if (method === 'GET') return send(res, 200, sourcesStatus());
    if (method === 'POST' && parts[1] === 'install') {
      const body = await readJsonBody(req);
      installSources({ only: Array.isArray(body.only) ? body.only.map(String) : undefined });
      return send(res, 200, sourcesStatus());
    }
  }

  if (parts[0] === 'skills' && method === 'POST') {
    const body = await readJsonBody(req);
    return send(res, 200, body.remove ? removeSkills() : installSkills());
  }

  if (parts[0] === 'pick-folder' && method === 'POST') return send(res, 200, await pickFolder());

  if (parts[0] === 'reveal' && method === 'POST') {
    const body = await readJsonBody(req);
    let target = APP_DIR;
    if (body.brand) target = body.rel ? store.safePath(body.brand, body.rel) : store.brandDir(body.brand);
    if (!fs.existsSync(target)) throw new store.HttpError(404, 'That is not there yet.');
    if (IS_MAC) spawn('/usr/bin/open', fs.statSync(target).isDirectory() ? [target] : ['-R', target], { detached: true, stdio: 'ignore' }).unref();
    return send(res, 200, { path: target });
  }

  if (parts[0] === 'brands' && parts.length === 1) {
    if (method === 'GET') return send(res, 200, store.listBrands());
    if (method === 'POST') {
      const id = store.createBrand(await readJsonBody(req));
      return send(res, 200, { id });
    }
  }

  if (parts[0] === 'brands' && parts[1]) {
    const id = parts[1];
    const sub = parts[2];
    if (!sub) {
      if (method === 'GET') return send(res, 200, { ...store.readBrand(id), run: engine.activeRun(id) });
      if (method === 'PATCH') return send(res, 200, store.touchBrand(id, await readJsonBody(req)));
      if (method === 'DELETE') {
        if (engine.activeRun(id)) throw new store.HttpError(409, `${engineName()} is working on this brand. Stop it first.`);
        store.trashBrand(id);
        return send(res, 200, { ok: true });
      }
    }
    if (sub === 'board' && method === 'POST') return send(res, 200, store.saveBoard(id, await readJsonBody(req, 4e6)));
    if (sub === 'file' && method === 'PUT') {
      store.saveUpload(id, q.get('path') || '', await readBody(req, 41e6));
      return send(res, 200, { ok: true });
    }
    if (sub === 'file' && method === 'DELETE') {
      const rel = q.get('path') || '';
      if (!/^(inspiration|clips)\/[a-z0-9.]+$/i.test(rel)) throw new store.HttpError(400, 'That file cannot be removed from the app.');
      store.trashFile(id, rel);
      return send(res, 200, { ok: true });
    }
    if (sub === 'import-url' && method === 'POST') {
      const { buf, type } = await importUrl((await readJsonBody(req)).url);
      return send(res, 200, buf, { 'Content-Type': type });
    }
    if (sub === 'doc' && method === 'PUT') return send(res, 200, store.saveDoc(id, q.get('path') || '', await readJsonBody(req, 4e6)));
    if (sub === 'part' && method === 'DELETE') {
      const pid = q.get('id') || '';
      const plan = store.readJson(store.safePath(id, 'components/plan.json')) || { parts: [] };
      plan.parts = plan.parts.filter((p) => p.id !== pid);
      store.saveDoc(id, 'components/plan.json', plan);
      if (/^[a-z0-9\-]+$/.test(pid)) store.trashDir(id, `components/${pid}`);
      return send(res, 200, { ok: true });
    }
    if (sub === 'tokens-reset' && method === 'POST') {
      const { part } = await readJsonBody(req);
      const base = store.readJson(store.safePath(id, 'tokens/tokens.base.json'));
      const now = store.readTokens(id);
      if (!base || !now) throw new store.HttpError(404, 'There is no earlier version to go back to.');
      if (part) { now.component ||= {}; if (base.component?.[part]) now.component[part] = base.component[part]; else delete now.component[part]; }
      return send(res, 200, store.saveDoc(id, 'tokens/tokens.json', part ? now : base));
    }
    if (sub === 'run' && method === 'POST') {
      const body = await readJsonBody(req);
      return send(res, 200, await engine.startRun(id, String(body.stage || ''), body.params || {}));
    }
    if (sub === 'prompt' && method === 'POST') {
      const body = await readJsonBody(req);
      return send(res, 200, { prompt: engine.handoffPrompt(id, String(body.stage || ''), body.params || {}) });
    }
    if (sub === 'settle' && method === 'POST') {
      const body = await readJsonBody(req);
      return send(res, 200, await engine.settleHandoff(id, String(body.stage || ''), body.params || {}));
    }
    if (sub === 'export' && method === 'POST') return send(res, 200, buildPack(id));
    if (sub === 'install' && method === 'POST') {
      const body = await readJsonBody(req);
      return send(res, 200, installPack(id, body.target));
    }
    if (sub === 'check-target' && method === 'POST') {
      const body = await readJsonBody(req);
      return send(res, 200, { path: checkTarget(body.target) });
    }
  }

  if (parts[0] === 'runs' && parts[1]) {
    const runRec = engine.getRun(parts[1]);
    if (!runRec) throw new store.HttpError(404, 'That run is not known. It may be from before the app was restarted.');
    if (parts[2] === 'stop' && method === 'POST') return send(res, 200, { stopped: engine.stopRun(parts[1]) });
    if (parts[2] === 'events' && method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      const write = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`);
      for (const e of runRec.events) write(e);
      if (runRec.status !== 'running') { res.end(); return; }
      const onEvent = (e) => { write(e); if (e.t === 'done') { cleanup(); res.end(); } };
      const beat = setInterval(() => res.write(': keep-alive\n\n'), 15000);
      const cleanup = () => { clearInterval(beat); engine.bus.off(`run:${runRec.id}`, onEvent); };
      engine.bus.on(`run:${runRec.id}`, onEvent);
      req.on('close', cleanup);
      return;
    }
  }

  throw new store.HttpError(404, 'Not found');
}

function handler(req, res) {
  // Only answer requests that were addressed to this computer by name. This shuts out other websites
  // that try to reach the app through a look-alike address.
  const host = String(req.headers.host || '');
  if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return send(res, 403, 'Forbidden');

  Promise.resolve().then(async () => {
    // Read the address in here, so one that is badly formed gets an answer instead of stopping the app.
    let url, p;
    try { url = new URL(req.url, `http://127.0.0.1:${PORT}`); p = decodeURIComponent(url.pathname); } catch { throw new store.HttpError(400, 'That address was not understood.'); }
    if (p.startsWith('/api/')) {
      const token = req.headers['x-nsd-token'] || url.searchParams.get('t');
      if (token !== TOKEN) throw new store.HttpError(403, 'This page is out of date. Reload it.');
      const origin = req.headers.origin;
      if (origin && origin !== `http://127.0.0.1:${PORT}` && origin !== `http://localhost:${PORT}`) throw new store.HttpError(403, 'Forbidden');
      return api(req, res, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new store.HttpError(405, 'Not allowed');
    if (p === '/' || p === '/index.html') {
      const html = fs.readFileSync(path.join(WEB_DIR, 'index.html'), 'utf8').replace('__NSD_BOOT__', JSON.stringify({ token: TOKEN, version: VERSION }));
      return send(res, 200, html, { 'Content-Type': MIME['.html'], 'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://api.fontshare.com; font-src 'self' https://fonts.gstatic.com https://cdn.fontshare.com data:; frame-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'" });
    }
    if (p === '/nsd-frame.js') return send(res, 200, FRAME_JS, { 'Content-Type': MIME['.js'] });
    if (p.startsWith('/web/')) {
      const file = path.resolve(WEB_DIR, p.slice(5));
      if (!file.startsWith(WEB_DIR + path.sep)) throw new store.HttpError(403, 'Forbidden');
      return serveFile(res, file);
    }
    if (p.startsWith('/b/')) {
      const [, , id, ...rest] = p.split('/');
      const file = store.safePath(id, rest.join('/'));
      // Brand pages are written by the engine. They are shown in a locked-down frame and cannot call the app.
      // The frame has no origin of its own, so the brand's saved font files need to be marked as loadable from it.
      const font = /\.(woff2?|ttf|otf)$/i.test(file);
      // References and clips are saved once under their own names and never rewritten, so the browser may keep them.
      const keeps = /^(inspiration|clips)$/.test(rest[0] || '') && rest.length === 2;
      return serveFile(res, file, { inject: true, headers: { 'Content-Security-Policy': pagePolicy(), ...(font ? { 'Access-Control-Allow-Origin': '*' } : {}), ...(keeps ? { 'Cache-Control': 'private, max-age=31536000, immutable' } : {}) } });
    }
    throw new store.HttpError(404, 'Not found');
  }).catch((err) => {
    if (res.headersSent) { try { res.end(); } catch { /* closed */ } return; }
    const status = err instanceof store.HttpError ? err.status : 500;
    if (status === 500) console.error(err);
    send(res, status, { error: status === 500 ? 'Something went wrong inside NS Design. Check the Terminal window for details.' : err.message });
  });
}

function listen(server, port, tries = 10) {
  return new Promise((resolve, reject) => {
    const attempt = (p, left) => {
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE' && left > 0) attempt(p + 1, left - 1);
        else reject(err);
      });
      server.listen(p, '127.0.0.1');
    };
    // Ask the server where it ended up: when a port was taken, that is not the one first asked for.
    server.once('listening', () => resolve(server.address().port));
    attempt(port, tries);
  });
}

/**
 * What a page the engine wrote may load: files from this app, and typefaces from the two font libraries. Nothing else,
 * so a page can neither pull anything in from the internet nor send anything out. The address is written in full because
 * a sealed page has no origin of its own for 'self' to mean.
 */
function pagePolicy() {
  const here = `http://127.0.0.1:${PORT} http://localhost:${PORT}`;
  return ['sandbox allow-scripts allow-forms', `default-src ${here} data: blob:`, `script-src ${here} 'unsafe-inline' 'unsafe-eval' blob:`,
    `style-src ${here} 'unsafe-inline' https://fonts.googleapis.com https://api.fontshare.com`, `font-src ${here} data: https://fonts.gstatic.com https://cdn.fontshare.com`,
    "connect-src 'none'", `frame-src ${here}`, "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
}

export async function start({ port, open = true } = {}) {
  ensureDirs();
  const server = http.createServer(handler);
  server.requestTimeout = 0;
  PORT = await listen(server, port || Number(process.env.NSD_PORT) || DEFAULT_PORT);
  const address = `http://127.0.0.1:${PORT}`;
  // .runtime.json is how the Mac app window finds a copy that is already running. It belongs to the real app only:
  // a test or trial copy (its brands kept somewhere else) never writes it, and nobody removes another copy's file.
  const runtimeFile = path.join(APP_DIR, '.runtime.json');
  const runtimeOwner = () => { try { return Number(JSON.parse(fs.readFileSync(runtimeFile, 'utf8')).pid) || 0; } catch { return 0; } };
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } };
  const owner = runtimeOwner();
  if (!process.env.NSD_BRANDS && !(owner && owner !== process.pid && alive(owner))) {
    try { fs.writeFileSync(runtimeFile, JSON.stringify({ port: PORT, pid: process.pid, url: address, startedAt: Date.now() })); } catch { /* read-only install */ }
  }

  console.log(`\n  NS Design ${VERSION} is running at ${address}`);
  console.log('  Leave this window open while you work. Close it to stop NS Design.\n');
  console.log(`NSD_READY ${address}`);

  // Warm up in the background: find the engines and get the camera ready.
  detectEngines().then(({ claude, codex, active }) => { for (const e of [claude, codex]) console.log(`  ${e.product}: ${e.ok ? e.version : 'not found'}${e.ok && e.id === active.id ? ' (in use)' : ''}`); }).catch(() => {});
  detectCamera().then((c) => console.log(`  Camera: ${c.kind === 'none' ? `not available (${c.detail})` : c.detail}`)).catch(() => {});

  if (open && IS_MAC) spawn('/usr/bin/open', [address], { detached: true, stdio: 'ignore' }).unref();
  else if (open && (process.env.DISPLAY || process.env.WAYLAND_DISPLAY)) { const b = spawn('xdg-open', [address], { detached: true, stdio: 'ignore' }); b.on('error', () => {}); b.unref(); }

  const shutdown = () => { engine.stopAll(); try { if (runtimeOwner() === process.pid) fs.unlinkSync(runtimeFile); } catch { /* gone */ } process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return { server, port: PORT, address, token: TOKEN };
}

void cameraState;
