// Shared by the tests: start NS Design on a spare port with its own empty folders and a stand-in for Claude.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const hasWorkbench = fs.existsSync(path.join(APP, 'workbench', 'node_modules', 'esbuild'));

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
};
/** A real PNG, drawn by a function that returns [r, g, b] for each pixel. */
export function png(w, h, pixel) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pixel(x / w, y / h);
      raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
    }
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const lerp = (a, b, t) => Math.round(a + (b - a) * t);
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
/** Stand-in "inspiration": soft two-colour pictures with a lit spot, in a few shapes. */
export const SAMPLES = [
  ['#0e0d0b', '#d9b26a', 480, 640], ['#1b2a2f', '#e7c9a0', 640, 420], ['#2a1a14', '#ff6a3d', 420, 600], ['#101418', '#8fbf8a', 600, 600],
  ['#e9e4da', '#8a5a2b', 520, 700], ['#14110f', '#f3efe6', 700, 440], ['#231c2b', '#c9a0e7', 440, 560], ['#0b1512', '#78ffb5', 560, 380],
  ['#2b2823', '#a9a396', 500, 500], ['#1a0f0c', '#ffe9dc', 380, 620],
].map(([a, b, w, h], i) => ({
  name: `sample-${i + 1}.png`, w, h,
  bytes: () => png(w, h, (x, y) => {
    const d = Math.hypot(x - 0.3 - (i % 3) * 0.2, y - 0.35 - (i % 2) * 0.2);
    const base = mix(hex(a), hex(b), Math.max(0, Math.min(1, y * 0.35 + (i % 2 ? x * 0.2 : 0))));
    return mix(hex(b), base, Math.min(1, d * 2.6));
  }),
}));

// One camera cache for every server a test run starts, so the Mac camera is compiled once, not per server.
const SHARED_CACHE = fs.mkdtempSync(path.join(os.tmpdir(), 'nsd-test-cache-'));
process.on('exit', () => { try { fs.rmSync(SHARED_CACHE, { recursive: true, force: true }); } catch { /* best effort */ } });

/** Talk to an NS Design server that is already running at this address. */
export async function connect(url) {
  const page = await (await fetch(url)).text();
  const token = (page.match(/"token":"([a-f0-9]+)"/) || [])[1];
  if (!token) throw new Error('The page did not carry a token.');

  const call = async (method, route, body, { raw = false, headers = {} } = {}) => {
    const res = await fetch(url + route, {
      method, headers: { 'x-nsd-token': token, ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
  const ok = async (...a) => {
    const r = await call(...a);
    if (r.status !== 200) throw new Error(`${a[0]} ${a[1]} answered ${r.status}: ${JSON.stringify(r.data)}`);
    return r.data;
  };

  return {
    url, token, call, ok,
    get: (route) => ok('GET', route),
    post: (route, body = {}) => ok('POST', route, body),
    brand: (id) => ok('GET', `/api/brands/${id}`),
    doc: (id, rel, value) => ok('PUT', `/api/brands/${id}/doc?path=${encodeURIComponent(rel)}`, value),
    upload: (id, rel, bytes) => ok('PUT', `/api/brands/${id}/file?path=${encodeURIComponent(rel)}`, bytes, { raw: true }),
    /** Run a step and wait for it. Returns { status, note, problems, events }. */
    async run(id, stage, params = {}) {
      const started = await call('POST', `/api/brands/${id}/run`, { stage, params });
      if (started.status !== 200) return { status: 'refused', code: started.status, problems: [started.data.error], events: [] };
      const res = await fetch(`${url}/api/runs/${started.data.id}/events?t=${token}`);
      const events = (await res.text()).split('\n\n').map((b) => b.replace(/^data: /, '')).filter((b) => b.startsWith('{')).map((b) => JSON.parse(b));
      const end = events.find((e) => e.t === 'done') || {};
      return { id: started.data.id, started: started.data, status: end.status, note: end.note, problems: end.problems || [], events };
    },
  };
}

export async function startServer({ settings = {}, fake = true, env = {}, port = 4900 + Math.floor(Math.random() * 140) } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nsd-test-'));
  const dirs = { brands: path.join(tmp, 'brands'), cache: SHARED_CACHE, settings: path.join(tmp, 'settings.json'), log: path.join(tmp, 'fake.log'), flags: path.join(tmp, 'flags.json') };
  fs.mkdirSync(dirs.brands); fs.mkdirSync(dirs.cache, { recursive: true });
  fs.writeFileSync(dirs.settings, JSON.stringify(settings));
  // The port is below 5060 on purpose: fetch refuses 5060 and 5061, which are reserved for phone calls.
  const child = spawn(process.execPath, [path.join(APP, 'server.mjs'), '--no-open', '--port', String(port)], {
    cwd: APP, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env, NSD_BRANDS: dirs.brands, NSD_CACHE: dirs.cache, NSD_SETTINGS: dirs.settings,
      ...(fake ? { NSD_CLAUDE: path.join(APP, 'test', 'fake-claude.mjs'), NSD_CODEX: path.join(APP, 'test', 'fake-codex.mjs'), NSD_FAKE_LOG: dirs.log, NSD_FAKE_FLAGS: dirs.flags, NSD_FAKE_DELAY: '5' } : {}),
      ...env,
    },
  });
  let logs = '';
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`The server did not start.\n${logs}`)), 15000);
    const on = (c) => {
      logs += c;
      const m = logs.match(/NSD_READY (\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    };
    child.stdout.on('data', on); child.stderr.on('data', on);
    child.on('exit', (code) => reject(new Error(`The server stopped (${code}).\n${logs}`)));
  });
  const base = await connect(url).catch((err) => { child.kill('SIGTERM'); throw err; });
  // Warm the camera before any step needs it (on a Mac this is where it gets compiled, once per test run).
  await base.call('GET', '/api/doctor');
  const api = {
    ...base, tmp, dirs, logs: () => logs,
    fakeCalls: () => (fs.existsSync(dirs.log) ? fs.readFileSync(dirs.log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []),
    setFlags: (flags) => fs.writeFileSync(dirs.flags, JSON.stringify(flags)),
    async stop() {
      child.kill('SIGTERM');
      await new Promise((r) => { child.on('exit', r); setTimeout(r, 3000); });
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
  return api;
}

/** Put pictures on a brand's board the way the app does: the original, a view, a thumbnail and the contact sheet. */
export async function seedBoard(api, id, count = 5, { clips = 0 } = {}) {
  const items = [];
  for (const [i, s] of SAMPLES.slice(0, count).entries()) {
    const itemId = `t${String(i).padStart(2, '0')}sample`;
    const bytes = s.bytes();
    await api.upload(id, `inspiration/${itemId}.png`, bytes);
    await api.upload(id, `inspiration/${itemId}.view.jpg`, bytes);
    await api.upload(id, `inspiration/${itemId}.thumb.jpg`, bytes);
    items.push({ id: itemId, file: `inspiration/${itemId}.png`, w: s.w, h: s.h, kind: i % 2 ? 'photo' : 'app', note: i === 0 ? 'The light in this one.' : '', loves: i === 0 ? ['light', 'colour'] : [], star: i < 2, palette: ['#0e0d0b', '#d9b26a'] });
  }
  const clipList = [];
  for (let c = 0; c < clips; c++) {
    const cid = `c${String(c).padStart(2, '0')}clipped`;
    await api.upload(id, `clips/${cid}.png`, SAMPLES[c].bytes());
    clipList.push({ id: cid, itemId: items[c].id, part: c ? 'slider' : 'button', note: 'Like this.', rect: { x: 0.1, y: 0.1, w: 0.4, h: 0.2 }, w: 200, h: 80 });
  }
  await api.upload(id, 'board/contact-sheet.jpg', SAMPLES[0].bytes());
  return api.post(`/api/brands/${id}/board`, { items, clips: clipList, palette: [{ hex: '#d9b26a', name: 'Lamp', from: 1 }], words: ['still', 'warm'], never: ['clinical'], canvas: 'dark' });
}
