#!/usr/bin/env node
// A real check on a real computer: one step with the real Claude Code or Codex, against an NS Design that is already running.
//
//   node test/smoke.mjs [http://127.0.0.1:4747]
//
// It makes a brand called "Self test", gives it six made-up pictures and one clip, asks the engine picked in Settings to read the board,
// and prints what happened. It uses a little of your allowance. The brand is left in place so you can look at it.
import { connect, seedBoard } from './helpers.mjs';

const url = process.argv.slice(2).find((a) => a.startsWith('http')) || 'http://127.0.0.1:4747';
const say = (...a) => console.log(...a);
const api = await connect(url);

const doctor = await api.get('/api/doctor');
const engine = doctor.engines[doctor.engines.active];
for (const e of [doctor.engines.claude, doctor.engines.codex]) say(`${`${e.product}:`.padEnd(13)}${e.ok ? `${e.version}${e.signedIn === false ? ', NOT SIGNED IN' : ''}` : 'not found'}${e.id === engine.id ? '  <- in use' : ''}`);
say(`Camera:      ${doctor.camera.kind} (${doctor.camera.detail})`);
for (const s of doctor.sources.list) say(`Source:      ${s.name}: ${s.on ? 'on' : 'off'}, ${s.installed ? `installed ${s.version || ''}` : 'not installed'}${s.note ? ` (${s.note})` : ''}`);
if (!engine.ok) process.exit(1);

const stamp = new Date().toISOString().slice(11, 16).replace(':', '');
const { id } = await api.post('/api/brands', { name: `Self test ${stamp}`, oneLiner: 'A check that NS Design works here', platform: 'ios' });
await seedBoard(api, id, 6, { clips: 1 });
say(`\nBrand "${id}" made with six pictures. Asking ${engine.name} to read the board (this is the real thing, so it takes a few minutes).\n`);

const started = await api.call('POST', `/api/brands/${id}/run`, { stage: 'read-board', params: {} });
if (started.status !== 200) { say(`The run was refused: ${JSON.stringify(started.data)}`); process.exit(1); }

// Follow the run as it happens.
const t0 = Date.now();
const res = await fetch(`${url}/api/runs/${started.data.id}/events?t=${api.token}`);
const reader = res.body.getReader();
const decoder = new TextDecoder();
let buffer = '';
let end = null;
while (!end) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });
  let cut;
  while ((cut = buffer.indexOf('\n\n')) >= 0) {
    const block = buffer.slice(0, cut).replace(/^data: /, '');
    buffer = buffer.slice(cut + 2);
    if (!block.startsWith('{')) continue;
    const e = JSON.parse(block);
    if (e.t === 'done') end = e;
    else if (e.text) say(`  ${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s  ${e.t.padEnd(6)} ${String(e.text).slice(0, 160)}`);
  }
}

const brand = await api.brand(id);
say(`\nResult: ${end?.status || 'unknown'} after ${Math.round((Date.now() - t0) / 1000)} seconds`);
if (end?.note) say(`${engine.name}'s note: ${end.note}`);
for (const p of end?.problems || []) say(`Problem: ${p}`);
if (brand.reading) {
  say(`\nHeadline: ${brand.reading.headline}`);
  say(`Typefaces: ${(brand.reading.typefaces || brand.pull?.typefaces || []).map((t) => `${t.family || t.name}${t.provider ? ` [${t.provider}]` : ''}`).join(', ') || 'none named'}`);
  say(`Font files saved in the brand: ${brand.fonts ? 'yes' : 'no'}`);
}
process.exit(end?.status === 'done' ? 0 : 2);
